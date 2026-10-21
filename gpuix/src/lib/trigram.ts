/**
 * Client-side Trigram & Bloom filter fast-path matcher.
 * Matches `broomed-core::trigram_index` for sub-millisecond local filtering.
 */

export function extractTrigrams(text: string): string[] {
  const clean = text.toLowerCase();
  if (clean.length < 3) return [];
  const trigrams: string[] = [];
  for (let i = 0; i <= clean.length - 3; i++) {
    trigrams.push(clean.slice(i, i + 3));
  }
  return trigrams;
}

export class TrigramBloomMatcher {
  private fileIndex: Map<string, Set<string>> = new Map();
  private allFiles: string[] = [];

  public indexFiles(files: string[]) {
    this.allFiles = files;
    this.fileIndex.clear();

    for (const file of files) {
      const trigrams = extractTrigrams(file);
      for (const tri of trigrams) {
        if (!this.fileIndex.has(tri)) {
          this.fileIndex.set(tri, new Set());
        }
        this.fileIndex.get(tri)!.add(file);
      }
    }
  }

  public fastSearch(query: string): string[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const queryTrigrams = extractTrigrams(q);

    if (queryTrigrams.length === 0) {
      return this.allFiles.filter((f) => f.toLowerCase().includes(q));
    }

    let candidates: Set<string> | null = null;
    for (const tri of queryTrigrams) {
      const matches = this.fileIndex.get(tri);
      if (!matches || matches.size === 0) {
        return [];
      }
      if (candidates === null) {
        candidates = new Set(matches);
      } else {
        const nextCandidates = new Set<string>();
        for (const item of candidates) {
          if (matches.has(item)) {
            nextCandidates.add(item);
          }
        }
        candidates = nextCandidates;
      }
      if (candidates.size === 0) return [];
    }

    return Array.from(candidates || []);
  }
}
