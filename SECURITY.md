# Security Policy

## Architecture

Broomed is a local-first desktop app. The trusted boundary is the local filesystem; no file contents leave the machine unless you explicitly configure a cloud AI provider.

Key primitives in `crates/broomed-core`:

- **`security::validate_path`** (`crates/broomed-core/src/security.rs`) — rejects empty/NUL paths, `..` components, and paths escaping the canonicalized `base`. All planned operations (`operation::plan_move`) go through it.
- **`fs::SafeWalk` / `TraversalBudget`** (`crates/broomed-core/src/fs.rs`) — budgeted walk with `follow_symlinks: false` and `max_files`/`max_depth` caps. Symlinks are not followed; hidden files excluded by default.
- **`operation::execute` / `Journal`** (`crates/broomed-core/src/operation.rs`) — atomic `rename` on same device, cross-device fallback is `copy → hash-verify (BLAKE3) → remove source`. Destination must not exist; undo reverses the same checks and marks `status = 'undone'` in SQLite.
- **`hash`** (`crates/broomed-core/src/hash.rs`) — BLAKE3 hashing for post-copy verification.
- **`watcher::WatchConfig`** (`crates/broomed-core/src/watcher.rs`) — `should_ignore` enforces `excluded` prefixes and restricts events to `watched` roots when configured.

The Tauri widget builds executable previews only from the native planner. The planner validates paths within the selected folder; the apply command still accepts serialized previews from the local widget and does not bind them to a native plan ID. Treat the bundled widget as trusted local UI, not an isolation boundary for untrusted callers. Apply checks whether a destination already exists and verifies file content after moves, but does not revalidate the full plan root at execution time.

No Python-specific hardening remains — the legacy stack was removed.

## Reporting a Vulnerability

Do **not** open a public issue for sensitive reports.

Use **GitHub Security Advisories** (private) on this repository:

https://github.com/warhammered/broomed/security/advisories/new

Include:

- Vulnerability type (path traversal, symlink escape, hash bypass, etc.)
- OS, Rust version (`rustc --version`), and Broomed version (`0.1.0`)
- Reproduction steps and proof-of-concept if available
- Impact assessment

You should receive an acknowledgment within 48 hours. We aim to triage within 7–14 days and will credit you in the advisory if you wish.

## Supported Versions

| Version | Supported |
|---------|-----------|
| 0.1.x   | Yes       |
| < 0.1   | No        |

Only the current `0.1.0` line (Rust/Tauri) is supported. The legacy `2.x` Python line is unmaintained.

## Hardening Notes

- All `plan_move`/`execute` paths reject overwrites and verify with hashing for files.
- `validate_path` canonicalizes the base; callers must pass the intended root (not a symlink).
- Watcher debounce and ignore rules scope watcher events; they are not authorization for applying a plan.
- Environment keys (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`) are read from `.env` only; never logged.
