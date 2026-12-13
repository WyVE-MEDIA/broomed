# Third-party notices

Broomed itself is MIT-licensed (see [LICENSE](LICENSE)). This file lists everything the
repository redistributes that was not written for Broomed, plus what each item's licence is.

## Models

### all-MiniLM-L6-v2

- Files: `src-tauri/resources/models/all-MiniLM-L6-v2/{config.json,tokenizer.json,model.safetensors}`
- Upstream: <https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2>
- Publisher: SentenceTransformers (UKP Lab, Technische Universität Darmstadt)
- Licence: Apache License 2.0 — full text in
  [`src-tauri/resources/licenses/LICENSE-MiniLM`](src-tauri/resources/licenses/LICENSE-MiniLM)
- Distributed unmodified. It is bundled so a fresh install can do semantic embeddings offline;
  the other models listed in `crates/broomed-core/src/neural_loader.rs` are downloaded on demand
  and are **not** part of this repository.

## Artwork

The mascot sprite sets (`src/assets/mascot/**`), the mascot state modules (`src/mascot/`), the app
icon (`src-tauri/icons/`), and the Broomed logo (`src/broomed.svg`) were created for this project
and are covered by the repository's MIT licence. They are not derived from any third-party asset.

## Fonts

The UI references Instrument Sans, DM Sans and JetBrains Mono from Google Fonts by URL; no font
files are redistributed in this repository. Each font keeps its own licence (Instrument Sans and
DM Sans: SIL Open Font License 1.1; JetBrains Mono: SIL Open Font License 1.1), and offline builds
fall back to system fonts.

## Dependencies

Rust crates (`crates/broomed-core/Cargo.lock`, `src-tauri/Cargo.lock`) and npm packages
(`gpuix/bun.lock`) are consumed as dependencies under their own licences; none are vendored here.
Generate a full inventory with `cargo install cargo-license && cargo license --manifest-path
crates/broomed-core/Cargo.toml` or `cargo deny` if you need one for distribution.
