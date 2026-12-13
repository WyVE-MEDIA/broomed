//! C ABI Foreign Function Interface (FFI) for Bun (`bun:ffi`), Node.js, and GPUIX.
//!
//! Exposes thread-safe native entrypoints with JSON-serialized input/output
//! for directory scanning, hashing, intent parsing, and rule evaluation.

use std::ffi::{CStr, CString};
use std::os::raw::c_char;

use crate::bridge;
use crate::rules_engine::RuleEngine;

/// Returns current version string as a static C string.
#[no_mangle]
pub extern "C" fn broomed_version() -> *const c_char {
    static VERSION: &str = concat!(env!("CARGO_PKG_VERSION"), "\0");
    VERSION.as_ptr() as *const c_char
}

/// Recursively scans a directory with a safety budget and returns a JSON array of paths.
///
/// # Safety
///
/// `base_path` must be null or a valid NUL-terminated string. The returned pointer owns a
/// heap string and must be released with [`broomed_string_free`].
#[no_mangle]
pub unsafe extern "C" fn broomed_scan_directory(
    base_path: *const c_char,
    max_files: usize,
) -> *mut c_char {
    if base_path.is_null() {
        return to_c_string("[]");
    }
    let c_str = unsafe { CStr::from_ptr(base_path) };
    let path = match c_str.to_str() {
        Ok(s) => s,
        Err(_) => return to_c_string("[]"),
    };

    let limit = if max_files == 0 { 10_000 } else { max_files };
    match bridge::scan_directory(path, limit) {
        Ok(files) => {
            let json = serde_json::to_string(&files).unwrap_or_else(|_| "[]".to_string());
            to_c_string(&json)
        }
        Err(_) => to_c_string("[]"),
    }
}

/// Computes BLAKE3 hash of a file path. Returns hex string or empty string on error.
///
/// # Safety
///
/// `path` must be null or a valid NUL-terminated string. The returned pointer must be
/// released with [`broomed_string_free`].
#[no_mangle]
pub unsafe extern "C" fn broomed_hash_file(path: *const c_char) -> *mut c_char {
    if path.is_null() {
        return to_c_string("");
    }
    let c_str = unsafe { CStr::from_ptr(path) };
    let path_str = match c_str.to_str() {
        Ok(s) => s,
        Err(_) => return to_c_string(""),
    };

    match bridge::hash_file_str(path_str) {
        Ok(h) => to_c_string(&h),
        Err(_) => to_c_string(""),
    }
}

/// Parses natural language intent into debug representation.
///
/// # Safety
///
/// `text` must be null or a valid NUL-terminated string. The returned pointer must be
/// released with [`broomed_string_free`].
#[no_mangle]
pub unsafe extern "C" fn broomed_parse_intent(text: *const c_char) -> *mut c_char {
    if text.is_null() {
        return to_c_string("Unknown");
    }
    let c_str = unsafe { CStr::from_ptr(text) };
    let text_str = match c_str.to_str() {
        Ok(s) => s,
        Err(_) => return to_c_string("Unknown"),
    };

    let res = bridge::parse_intent_str(text_str);
    to_c_string(&res)
}

/// Evaluates a file against default organizational rules and returns rule match JSON if any.
///
/// # Safety
///
/// `base_dir`, `path` and `mime_type` must be null or valid NUL-terminated strings. The
/// returned pointer must be released with [`broomed_string_free`].
#[no_mangle]
pub unsafe extern "C" fn broomed_evaluate_rules(
    base_dir: *const c_char,
    path: *const c_char,
    size_bytes: u64,
    mime_type: *const c_char,
) -> *mut c_char {
    if base_dir.is_null() || path.is_null() {
        return to_c_string("null");
    }
    let base_str = unsafe { CStr::from_ptr(base_dir).to_str().unwrap_or("") };
    let path_str = unsafe { CStr::from_ptr(path).to_str().unwrap_or("") };
    let mime_str = if mime_type.is_null() {
        None
    } else {
        unsafe { CStr::from_ptr(mime_type).to_str().ok() }
    };

    let engine = RuleEngine::with_defaults();
    if let Some(m) = engine.evaluate(base_str, path_str, size_bytes, mime_str) {
        let json = serde_json::to_string(&m).unwrap_or_else(|_| "null".to_string());
        to_c_string(&json)
    } else {
        to_c_string("null")
    }
}

/// Checks disk presence and status of a neural model (safetensors/GGUF).
///
/// # Safety
///
/// `model_id` must be null or a valid NUL-terminated string. The returned pointer must be
/// released with [`broomed_string_free`].
#[no_mangle]
pub unsafe extern "C" fn broomed_check_model_status(model_id: *const c_char) -> *mut c_char {
    if model_id.is_null() {
        return to_c_string("{\"status\":\"NotDownloaded\"}");
    }
    let id_str = unsafe { CStr::from_ptr(model_id).to_str().unwrap_or("") };
    let mgr = crate::neural_loader::NeuralWeightsManager::default();
    let status = mgr.check_status(id_str);
    let json = serde_json::to_string(&status)
        .unwrap_or_else(|_| "{\"status\":\"NotDownloaded\"}".to_string());
    to_c_string(&json)
}

/// Lists all available neural model targets with metadata, download URLs, and expected sizes.
#[no_mangle]
pub extern "C" fn broomed_list_models() -> *mut c_char {
    let mgr = crate::neural_loader::NeuralWeightsManager::default();
    let list = mgr.list_targets();
    let json = serde_json::to_string(&list).unwrap_or_else(|_| "[]".to_string());
    to_c_string(&json)
}

/// Frees a string allocated and returned by broomed FFI functions.
///
/// # Safety
///
/// `ptr` must be a pointer returned by one of this module's functions and must not be
/// freed twice or used afterwards.
#[no_mangle]
pub unsafe extern "C" fn broomed_string_free(ptr: *mut c_char) {
    if !ptr.is_null() {
        unsafe {
            let _ = CString::from_raw(ptr);
        }
    }
}

fn to_c_string(s: &str) -> *mut c_char {
    CString::new(s).unwrap_or_default().into_raw()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_version_ffi() {
        let ptr = broomed_version();
        assert!(!ptr.is_null());
        let s = unsafe { CStr::from_ptr(ptr).to_str().unwrap() };
        assert_eq!(s, env!("CARGO_PKG_VERSION"));
    }

    #[test]
    fn test_scan_directory_ffi() {
        let base = CString::new(env!("CARGO_MANIFEST_DIR")).unwrap();
        let ptr = unsafe { broomed_scan_directory(base.as_ptr(), 100) };
        assert!(!ptr.is_null());
        let s = unsafe { CStr::from_ptr(ptr).to_str().unwrap() };
        assert!(s.starts_with('['));
        unsafe { broomed_string_free(ptr) };
    }

    #[test]
    fn test_evaluate_rules_ffi() {
        let base = CString::new("/test").unwrap();
        let path = CString::new("/test/Screenshot 2026.png").unwrap();
        let mime = CString::new("image/png").unwrap();
        let ptr =
            unsafe { broomed_evaluate_rules(base.as_ptr(), path.as_ptr(), 1024, mime.as_ptr()) };
        assert!(!ptr.is_null());
        let s = unsafe { CStr::from_ptr(ptr).to_str().unwrap() };
        assert!(s.contains("Screenshots"));
        unsafe { broomed_string_free(ptr) };
    }
}
