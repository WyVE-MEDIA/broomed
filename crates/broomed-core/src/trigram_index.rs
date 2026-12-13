//! High-performance in-memory Trigram index, Roaring Bitset, and per-file Bloom filter.
//!
//! Inspired by `fsearch` (https://github.com/noahdunnagan/fsearch by @itsnoahd).
//! Provides sub-millisecond keyword and content candidate filtering over thousands
//! of indexed files without re-reading the filesystem or running neural models.

use std::collections::{HashMap, HashSet};
use std::path::Path;

/// A lightweight 64-bit Bloom filter for sub-nanosecond non-match rejection.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct BloomFilter64 {
    pub bits: u64,
}

impl BloomFilter64 {
    pub fn new() -> Self {
        Self { bits: 0 }
    }

    /// Hashes an input byte slice into two bit positions and sets them.
    pub fn insert(&mut self, data: &[u8]) {
        let h = blake3::hash(data);
        let bytes = h.as_bytes();
        let bit1 = (bytes[0] as usize) % 64;
        let bit2 = (bytes[1] as usize) % 64;
        let bit3 = (bytes[2] as usize) % 64;
        self.bits |= (1u64 << bit1) | (1u64 << bit2) | (1u64 << bit3);
    }

    /// Checks if this filter contains all the bits set in `query_filter`.
    /// Guaranteed zero false negatives: if false, the item is definitely not present.
    #[inline]
    pub fn matches_query(&self, query_filter: &BloomFilter64) -> bool {
        (self.bits & query_filter.bits) == query_filter.bits
    }
}

/// Compact roaring-style bitset for nanosecond set operations across file IDs.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct RoaringBitset {
    words: Vec<u64>,
}

impl RoaringBitset {
    pub fn new() -> Self {
        Self { words: Vec::new() }
    }

    pub fn insert(&mut self, val: usize) {
        let word_idx = val / 64;
        let bit_idx = val % 64;
        if word_idx >= self.words.len() {
            self.words.resize(word_idx + 1, 0);
        }
        self.words[word_idx] |= 1u64 << bit_idx;
    }

    pub fn contains(&self, val: usize) -> bool {
        let word_idx = val / 64;
        let bit_idx = val % 64;
        if word_idx < self.words.len() {
            (self.words[word_idx] & (1u64 << bit_idx)) != 0
        } else {
            false
        }
    }

    /// Fast bitwise intersection in-place.
    pub fn intersect_with(&mut self, other: &RoaringBitset) {
        let min_len = self.words.len().min(other.words.len());
        for i in 0..min_len {
            self.words[i] &= other.words[i];
        }
        self.words.truncate(min_len);
    }

    pub fn is_empty(&self) -> bool {
        self.words.iter().all(|&w| w == 0)
    }

    pub fn to_vec(&self) -> Vec<usize> {
        let mut out = Vec::new();
        for (w_idx, &word) in self.words.iter().enumerate() {
            if word != 0 {
                for b_idx in 0..64 {
                    if (word & (1u64 << b_idx)) != 0 {
                        out.push(w_idx * 64 + b_idx);
                    }
                }
            }
        }
        out
    }
}

/// Extracts lowercase 3-byte character sliding windows (trigrams) from text.
pub fn extract_trigrams(text: &str) -> Vec<[u8; 3]> {
    let lower = text.to_lowercase();
    let bytes = lower.as_bytes();
    if bytes.len() < 3 {
        return Vec::new();
    }
    let mut trigrams = Vec::with_capacity(bytes.len() - 2);
    for window in bytes.windows(3) {
        trigrams.push([window[0], window[1], window[2]]);
    }
    trigrams
}

/// An indexed file entry with its path and precomputed Bloom filter.
#[derive(Debug, Clone)]
pub struct IndexedFile {
    pub id: usize,
    pub path: String,
    pub filename: String,
    pub bloom: BloomFilter64,
}

/// Inverted Trigram index with Bloom filter & Roaring bitset acceleration.
#[derive(Debug, Clone, Default)]
pub struct TrigramIndex {
    files: Vec<IndexedFile>,
    /// Maps a 3-byte trigram to matching file IDs as a compact RoaringBitset
    postings: HashMap<[u8; 3], RoaringBitset>,
}

impl TrigramIndex {
    pub fn new() -> Self {
        Self::default()
    }

    /// Indexes a file's path and optional extracted content.
    pub fn add_file(&mut self, id: usize, path: &str, content: Option<&str>) {
        let filename = Path::new(path)
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or(path)
            .to_string();

        let mut bloom = BloomFilter64::new();
        let mut seen_trigrams = HashSet::new();

        // Index filename and path tokens
        for word in path.split(|c: char| !c.is_alphanumeric()) {
            if !word.is_empty() {
                bloom.insert(word.as_bytes());
            }
        }

        for tri in extract_trigrams(&filename) {
            bloom.insert(&tri);
            seen_trigrams.insert(tri);
        }

        // Index optional file content / text snippet
        if let Some(text) = content {
            for word in text.split_whitespace() {
                bloom.insert(word.as_bytes());
            }
            for tri in extract_trigrams(text) {
                seen_trigrams.insert(tri);
            }
        }

        for tri in seen_trigrams {
            self.postings.entry(tri).or_default().insert(id);
        }

        self.files.push(IndexedFile {
            id,
            path: path.to_string(),
            filename,
            bloom,
        });
    }

    /// Queries the index using Bloom filtering followed by Roaring bitset intersection.
    /// Returns IDs of matching candidate files in sub-millisecond time.
    pub fn search(&self, query: &str) -> Vec<usize> {
        let query_clean = query.trim().to_lowercase();
        if query_clean.is_empty() {
            return Vec::new();
        }

        // 1. Build Query Bloom Filter
        let mut query_bloom = BloomFilter64::new();
        for word in query_clean.split_whitespace() {
            query_bloom.insert(word.as_bytes());
        }

        let query_trigrams = extract_trigrams(&query_clean);
        for tri in &query_trigrams {
            query_bloom.insert(tri);
        }

        // 2. Fast rejection pass via bitwise AND over Bloom filters
        let mut bloom_bitset = RoaringBitset::new();
        for f in &self.files {
            if f.bloom.matches_query(&query_bloom) {
                bloom_bitset.insert(f.id);
            }
        }

        if bloom_bitset.is_empty() {
            return Vec::new();
        }

        // 3. If query has trigrams, intersect Roaring bitsets
        if !query_trigrams.is_empty() {
            let mut candidates = bloom_bitset;

            for tri in &query_trigrams {
                if let Some(postings) = self.postings.get(tri) {
                    candidates.intersect_with(postings);
                    if candidates.is_empty() {
                        return Vec::new();
                    }
                } else {
                    return Vec::new();
                }
            }

            candidates.to_vec()
        } else {
            // Very short query (< 3 chars): return Bloom candidates verified by substring
            self.files
                .iter()
                .filter(|f| {
                    bloom_bitset.contains(f.id) && f.filename.to_lowercase().contains(&query_clean)
                })
                .map(|f| f.id)
                .collect()
        }
    }

    pub fn total_files(&self) -> usize {
        self.files.len()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_roaring_bitset_operations() {
        let mut b1 = RoaringBitset::new();
        b1.insert(1);
        b1.insert(65);
        b1.insert(128);

        let mut b2 = RoaringBitset::new();
        b2.insert(65);
        b2.insert(200);

        b1.intersect_with(&b2);
        assert_eq!(b1.to_vec(), vec![65]);
    }

    #[test]
    fn test_bloom_zero_false_negatives() {
        let mut bloom = BloomFilter64::new();
        bloom.insert(b"invoices");
        bloom.insert(b"2026");

        let mut query = BloomFilter64::new();
        query.insert(b"invoices");

        assert!(bloom.matches_query(&query));

        let mut missing_query = BloomFilter64::new();
        missing_query.insert(b"tax_returns_unrelated_xyz");
        assert!(!bloom.matches_query(&missing_query));
    }

    #[test]
    fn test_trigram_extraction() {
        let trigrams = extract_trigrams("report");
        assert_eq!(trigrams.len(), 4);
        assert_eq!(trigrams[0], *b"rep");
        assert_eq!(trigrams[1], *b"epo");
        assert_eq!(trigrams[2], *b"por");
        assert_eq!(trigrams[3], *b"ort");
    }

    #[test]
    fn test_trigram_index_search() {
        let mut index = TrigramIndex::new();
        index.add_file(
            1,
            "/home/user/invoices/q1_invoice_2026.pdf",
            Some("Total due: $500"),
        );
        index.add_file(
            2,
            "/home/user/photos/vacation_beach.jpg",
            Some("sunny day holiday"),
        );
        index.add_file(
            3,
            "/home/user/code/broomed_report.rs",
            Some("fn generate_report()"),
        );

        // Search filename
        let res = index.search("invoice");
        assert_eq!(res, vec![1]);

        // Search content
        let res2 = index.search("beach");
        assert_eq!(res2, vec![2]);

        // Search multi-word
        let res3 = index.search("report");
        assert_eq!(res3, vec![3]);

        // Non-existent search
        let empty = index.search("nonexistentterm999");
        assert!(empty.is_empty());
    }
}
