# Broomed — the local-first AI file organizer

Broomed organizes messy folders into a clean, explainable structure — locally, safely, and
reversibly. A Rust core does the filesystem work; a small always-on-top Tauri widget is the
interface.

> **Status:** early alpha (0.1.0). No tagged release or installer yet — build it from source.
> **Licence:** MIT · **Platforms:** Windows (what it is built and used on); macOS and Linux compile
> and bundle, but have not been exercised by the maintainers

![The Broomed widget with a prompt bar open](docs/screenshots/prompt-bar.png)

_Type what you want in plain language and Broomed finds the folder and proposes a plan._

![A plan waiting for approval](docs/screenshots/plan-ready.png)

_Nothing moves until you say so: the widget shows how many operations a plan contains._

![The plan inspector listing every planned move with its reason](docs/screenshots/plan-inspector.png)

_The plan inspector — every file, its destination and why, individually toggleable before you execute._

![Settings: local AI engine and optional bring-your-own-key](docs/screenshots/settings.png)

_Settings: local embeddings run by default; a cloud or local provider key is optional._

<sub>The screenshots are the real widget frontend (`src/widget.html`) rendered in Chromium at 2×
with the bundled mascot art. The plan rows come from the widget's built-in demo data because the
screenshots were taken outside the Tauri runtime.</sub>

## What Broomed does

- **Scans** a source folder with a budgeted, symlink-safe walk.
- **Classifies** files from their metadata, name and — when the bundled model is available —
  content embeddings.
- **Plans** moves, copies and renames as explicit, previewable operations. Never a bulk rename you
  did not see first.
- **Executes** with hash verification and a journal, so every plan can be undone.
- **Stays local**: no daemon, no account, no network call unless you configure a cloud provider.

Typical flow: pick a folder → read the plan → execute → undo if you change your mind.

Desktop undo history is stored in Broomed's per-user app data. Temporary journals created by earlier
builds are left untouched and are not imported; their moves are unavailable through the new Undo menu.
Undo also leaves files in place when the moved copy has changed, the original location is occupied,
or an earlier journal entry has no saved verification record.

## Core principles

- **Local-first** — works offline; network access is opt-in per provider.
- **Privacy by default** — file contents stay on the device.
- **Safe filesystem operations** — path validation, symlink protection, protected-directory checks,
  bounded traversal, no overwrites.
- **Explainable** — every operation carries a reason and a confidence.
- **Reversible** — journaled history with undo.
- **AI-assisted, not AI-dependent** — heuristics and hashing work with no model at all.

## Architecture

What actually ships today is the Tauri shell plus a plain HTML/CSS/JS frontend. `src-tauri/tauri.conf.json`
points `frontendDist` at `../src`, so the widget (`src/widget.html`) and the target overlay
(`src/overlay.html`) are loaded straight off disk — there is no frontend bundler in the build.

```
src-tauri/               Tauri 2 desktop shell (Rust binary "broomed")
  ├─ src/main.rs         IPC commands + window/drag/overlay plumbing
  └─ ../src              widget.html, overlay.html, widget.css, widget.js (no bundler)
        │  #[tauri::command] IPC
        ▼
crates/broomed-core      Rust library: everything that touches the filesystem
  ├─ fs.rs               SafeWalk, TraversalBudget
  ├─ hash.rs             BLAKE3
  ├─ security.rs         validate_path
  ├─ operation.rs        plan_move / execute / Journal (SQLite)
  ├─ db.rs, cache.rs     SQLite schema (migrations/0001_files_index.sql), analysis cache
  ├─ orchestrator.rs     picks the smallest set of AI specialists per file
  ├─ ai.rs, engines.rs   provider abstraction, candle BERT provider, heuristic stubs
  ├─ models.rs, neural_loader.rs  model manifest, checksums, atomic install, status
  └─ search.rs, trigram_index.rs, fsearch_fastpath.rs, rules_engine.rs, watcher.rs
```

Data flow: `SafeWalk` → `hash` / metadata → `Orchestrator::analyze` (deterministic metadata first,
then only the specialists it needs) → `analysis::FileAnalysis` → `operation::plan_move` →
`operation::execute` (atomic rename, or copy → hash-verify → remove across devices) →
`Journal::record` → `Journal::undo`.

### `gpuix/` — an experimental second shell, not part of the build

`gpuix/` is a separate React 19 + TypeScript UI that renders through
[GPUIX](https://github.com/remorses/gpuix) (Zed's GPU renderer) on Bun instead of a WebView. It
talks to `broomed-core` over `bun:ffi` and falls back to a simulator when the native library is not
built.

It is **not** wired into `tauri.conf.json`, not bundled into the app, and its model-download screen
is still simulated. CI type-checks it and runs its unit tests so it does not rot, but treat it as a
work in progress rather than a shippable interface. See [`gpuix/README.md`](gpuix/README.md).

## AI

Broomed is an AI application, not an AI client: no Ollama, LM Studio, Python, Docker or local server.

- **Bundled today:** `all-MiniLM-L6-v2` (384-dim sentence embeddings, ~87 MB) ships inside
  `src-tauri/resources/models/` and is loaded by `ai::BundledLocalProvider` with candle — it powers
  similarity, duplicate detection and semantic search. Apache-2.0, see
  [`THIRD_PARTY.md`](THIRD_PARTY.md).
- **Declared, not downloaded yet:** `crates/broomed-core/src/neural_loader.rs` lists the models the
  project intends to use (`SmolLM2-360M-Instruct`, `SmolVLM2-256M`, `Whisper tiny`, EmbeddingGemma)
  with URLs, expected sizes and checksum slots, and `models.rs` implements manifest validation,
  BLAKE3 checksums and atomic install. **Nothing fetches them over the network yet** — treat those
  entries as the plan for the download pipeline, not as a feature.
- **Routing** (`orchestrator.rs`): metadata and type first; only files that need more get the
  embedding model. Cache key is file hash + model version.
- **Optional cloud:** set a provider key in Settings (stored via `secure_store`, never written to a
  config file) or export `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` in the environment for the dev path.
  The default path never touches the network.
- **No model?** Everything still works: `HeuristicFallback` classifies by extension and metadata.

## Safety

- **Preview** — `plan_move` validates before any I/O; the widget shows the full operation list.
- **Atomic moves** — `std::fs::rename` on the same device; across devices it copies, verifies the
  BLAKE3 hash, then removes the source.
- **No overwrites** — planning and execution reject an existing destination.
- **Path validation** — `security::validate_path` rejects empty/NUL paths and `..` escapes from a
  canonicalized base.
- **Symlinks** — not followed (`follow_symlinks: false`), no symlink traversal in recursive copies,
  and traversal is capped by file count and depth.
- **Undo** — every operation is journaled in SQLite with the hash it verified, and `undo` reverses
  the move under the same checks.

## Install

There are no published installers yet. Build from source:

```bash
git clone https://github.com/warhammered/broomed.git
cd broomed
cargo build --release --manifest-path src-tauri/Cargo.toml
./src-tauri/target/release/broomed        # Windows: src-tauri\target\release\broomed.exe
```

To produce an installer (`.msi`/`.exe` on Windows, `.dmg`/`.app` on macOS, `.deb`/`.AppImage` on
Linux):

```bash
cargo install tauri-cli --locked   # once
cargo tauri build                  # installers land in src-tauri/target/release/bundle/
```

Prerequisites for Tauri itself: WebView2 on Windows (preinstalled on Windows 11), WebKitGTK 4.1 and
its development headers on Linux, Xcode command line tools on macOS. See the
[Tauri prerequisites](https://tauri.app/start/prerequisites/).

## Development

Requirements: a Rust stable toolchain. Bun (1.2+) only if you work on `gpuix/`.

There is no Cargo workspace at the repository root, so point each command at its manifest:

```bash
# core library
cargo fmt --manifest-path crates/broomed-core/Cargo.toml --check
cargo clippy --manifest-path crates/broomed-core/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path crates/broomed-core/Cargo.toml

# desktop shell (no bundler step; the UI is plain files in src/)
cargo check --manifest-path src-tauri/Cargo.toml --all-targets
cargo run --manifest-path src-tauri/Cargo.toml   # runs the widget
cargo tauri dev                                 # same, via tauri-cli (finds src-tauri/)
```

```bash
# experimental GPUIX shell
cd gpuix
bun install --frozen-lockfile
bun run typecheck
bun test
bun run dev          # needs broomed-core built first for the native bridge
```

### Environment overrides

The app reads the process environment only — it does not load a `.env` file. For testing:

| Variable | Effect |
|---|---|
| `BROOMED_MODEL_DIR` | Look for model weights in this directory instead of the per-OS app data directory |
| `BROOMED_FORCE_GPU` | Force the GPU hardware tier even when detection says otherwise |
| `BROOMED_API_BASE` | Point the online gateway client at a different host |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` | Dev-only bring-your-own-key fallback; the supported path is Settings → BYOK |

## Project structure

```
broomed/
├── crates/broomed-core/        Rust core library (MIT)
│   ├── migrations/             SQLite schema
│   └── src/                    fs, hash, security, operation, ai, models, search, …
├── src-tauri/                  Tauri 2 shell
│   ├── tauri.conf.json         200×210 widget window + target overlay window
│   ├── src/main.rs             IPC commands, window control, overlay tracking
│   ├── icons/                  App icon
│   └── resources/
│       ├── licenses/           Apache-2.0 text for the bundled model
│       └── models/             all-MiniLM-L6-v2 (bundled by `bundle.resources`)
├── src/                        Shipped UI: widget.html, overlay.html, css, js, mascot art
├── gpuix/                      Experimental GPUIX shell (React + Bun), not bundled
├── docs/screenshots/           Images used in this README
├── .github/workflows/          ci.yml (fmt, clippy, test, tauri check, gpuix), release.yml, security.yml
├── THIRD_PARTY.md              Redistributed models, art and fonts
├── LICENSE                     MIT
├── CONTRIBUTING.md, CODE_OF_CONDUCT.md, SECURITY.md
└── .env.example                Optional test overrides (not read automatically)
```

## Contributing

Keep changes small and explain the why.

1. Branch from `main`, make a focused commit with a conventional prefix.
2. Run the core checks above, plus `cargo check --manifest-path src-tauri/Cargo.toml --all-targets`
   if you touched the shell, and `bun run typecheck && bun test` if you touched `gpuix`.
3. Open a pull request with context and the output you ran.

See [CONTRIBUTING.md](CONTRIBUTING.md) for details.

## Security

See [SECURITY.md](SECURITY.md) for the threat model and hardening notes. Report vulnerabilities
through a private GitHub Security Advisory, not a public issue.

## Licence

MIT — see [LICENSE](LICENSE). Redistributed third-party assets are listed in
[THIRD_PARTY.md](THIRD_PARTY.md), including the full Apache-2.0 text for the bundled
`all-MiniLM-L6-v2` model.
