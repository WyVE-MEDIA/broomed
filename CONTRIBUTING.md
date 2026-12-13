# Contributing to Broomed

Thanks for helping improve Broomed.

## Prerequisites

- Rust stable via `rustup` (`cargo`, `rustc`, `rustfmt`, `clippy`).
- Tauri system dependencies for your OS: WebView2 on Windows, WebKitGTK 4.1 development packages on
  Linux, Xcode command line tools on macOS. See <https://tauri.app/start/prerequisites/>.
- Bun 1.2+ only if you work on `gpuix/`.

No Python, `pip`, `uv`, Docker or Node build step is required for the shipped app — its UI is plain
files in `src/`.

## Setup

```bash
git clone https://github.com/warhammered/broomed.git
cd broomed

# core library
cargo test --manifest-path crates/broomed-core/Cargo.toml

# desktop shell
cargo check --manifest-path src-tauri/Cargo.toml --all-targets
```

There is no Cargo workspace at the repository root, so every command needs a `--manifest-path`
(or a `cd` into `crates/broomed-core` / `src-tauri`).

## Workflow

1. Branch from `main`: `git checkout -b feature/short-name`
2. Make a focused change, with a test where behaviour is involved.
3. Run the same checks CI runs:

```bash
cargo fmt --manifest-path crates/broomed-core/Cargo.toml --check
cargo clippy --manifest-path crates/broomed-core/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path crates/broomed-core/Cargo.toml

# if you touched the shell
cargo check --manifest-path src-tauri/Cargo.toml --all-targets

# if you touched the GPUIX shell
cd gpuix && bun install --frozen-lockfile && bun run typecheck && bun test
```

4. Commit with a conventional prefix (`feat:`, `fix:`, `docs:`, `chore:`) and a clear message.
5. Open a PR against `main` with context, the checks you ran, and screenshots when the UI changes.

## Code style

- `cargo fmt` before pushing; CI runs `cargo fmt --check` in `crates/broomed-core`.
- `cargo clippy -- -D warnings`; CI treats warnings as errors.
- Keep modules small and follow the conventions already in `crates/broomed-core/src/`.
- Safety-critical code (`fs.rs`, `security.rs`, `operation.rs`) needs explicit tests for path
  validation, no-overwrite behaviour and hash verification.

## Project map

- `crates/broomed-core/` — filesystem safety, hashing, operations, journal, AI abstraction.
- `src-tauri/` — Tauri shell; commands in `src/main.rs`, windows in `tauri.conf.json`.
- `src/` — the shipped widget and overlay UI (HTML/CSS/JS, no bundler).
- `gpuix/` — experimental React/GPUIX shell, not part of the bundle. Keep it type-checking.
- `.github/workflows/` — CI, release, security scans.

## Things not to commit

Model weights (`*.safetensors`, `*.gguf`, `*.onnx`), `target/`, `node_modules/`, editor or agent
tool configuration, and anything under `src-tauri/gen/`.

## Pull requests

- One concern per PR.
- Include the test output or a CI link.
- Update `README.md` when a command, path or config key changes.

## Questions

Open a GitHub issue. For security-sensitive reports, use a private Security Advisory instead of a
public issue.
