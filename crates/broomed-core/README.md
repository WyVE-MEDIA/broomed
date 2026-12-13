# broomed-core

Rust core for [Broomed](https://github.com/warhammered/broomed) — the local-first AI file
organizer. It owns everything that touches the disk; the desktop shells only render.

- **Safe traversal** — `fs::SafeWalk` with a file/depth budget, symlinks not followed.
- **Hashing** — BLAKE3 (`hash`), used to verify every cross-device copy.
- **Planning and execution** — `operation::plan_move` validates source and destination under a
  canonicalized base and refuses to overwrite; `operation::execute` uses atomic `rename` with a
  copy → hash-verify → remove fallback, and journals every change in SQLite so it can be undone.
- **Path safety** — `security::validate_path` rejects `..`, escapes, empty and NUL paths.
- **Classification** — `orchestrator` routes each file to the smallest set of AI specialists
  (`engines`), falling back to heuristics when no model is available. `ai` holds the provider
  abstraction and the bundled candle BERT provider for `all-MiniLM-L6-v2`.
- **Model lifecycle** — `models` (manifest, checksum, atomic install) and `neural_loader`
  (download targets, status, atomic install) keep model weights outside the binary.
- **Index and search** — `db` (SQLite schema in `migrations/`), `cache`, `search`,
  `trigram_index`, `fsearch_fastpath`.

## Use it

```bash
cargo check --all-targets
cargo test
cargo clippy --all-targets -- -D warnings
```

Default features enable `local-ai` (candle + tokenizers). `cloud-ai` and `online-ai` are opt-in
and off by default in the desktop shell's own feature set.

Licensed under MIT. See [LICENSE](../../LICENSE) and [THIRD_PARTY.md](../../THIRD_PARTY.md) for
redistributed models and assets.
