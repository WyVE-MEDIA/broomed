# Security Policy

## Architecture

Broomed is a local-first desktop app. The trusted boundary is the local filesystem; no file contents leave the machine unless you explicitly configure a cloud AI provider.

Key primitives in `crates/broomed-core`:

- **`security::validate_path`** (`crates/broomed-core/src/security.rs`) — rejects empty/NUL paths, `..` components, and paths escaping the canonicalized `base`. All planned operations (`operation::plan_move`) go through it.
- **`fs::SafeWalk` / `TraversalBudget`** (`crates/broomed-core/src/fs.rs`) — budgeted walk with `follow_symlinks: false` and `max_files`/`max_depth` caps. Symlinks are not followed; hidden files excluded by default.
- **`operation::execute` / `Journal`** (`crates/broomed-core/src/operation.rs`) — atomic `rename` on same device, cross-device fallback is `copy → hash-verify (BLAKE3) → remove source`. Destination must not exist; undo reverses the same checks and marks `status = 'undone'` in SQLite.
- **`hash`** (`crates/broomed-core/src/hash.rs`) — BLAKE3 hashing for post-copy verification.
- **`watcher::WatchConfig`** (`crates/broomed-core/src/watcher.rs`) — `should_ignore` enforces `excluded` prefixes and restricts events to `watched` roots when configured.

The Tauri widget builds executable previews from a native plan held in memory. Apply requires its single-use token and selected operation IDs; paths are not read from the renderer payload. The native code rechecks the selected regular files against the original folder before applying. Existing destinations are never replaced during desktop apply: the native path uses no-replace hard links and fails closed on cross-filesystem moves or filesystems that do not support hard links. This is not OS-level isolation from a local process moving directories or changing files concurrently. If destination publication fails, empty directories created by that attempt are removed where possible. A directory that now contains a file is retained. Apply and Undo share the same journal in Broomed's app-local data folder. The desktop renderer cannot choose a journal path. Undo will not open a redirected, corrupt, or unrecognized journal as move history, and creates no new journal on a fresh install. Historical temp journals are left untouched and are not imported; Undo shows only moves made under the new journal.

Native desktop Undo uses the same no-replace file publication in reverse. Successful native Apply records the move's original folder and BLAKE3 digest in its journal before moving data. Undo checks the recorded root and the current destination bytes before restoring them; a new file already at the original path, changed moved content, or a historical row with no verification record blocks automatic Undo. A content digest does not establish inode identity. Moves interrupted before journal completion are not guessed or automatically recovered.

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
