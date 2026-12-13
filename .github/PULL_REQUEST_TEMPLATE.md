## What this changes

<!-- One or two sentences. Link the issue this closes, if there is one. -->

Fixes #

## How it was tested

- [ ] `crates/broomed-core`: `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`,
      `cargo test`
- [ ] `src-tauri`: `cargo check --all-targets`
- [ ] `gpuix` (only if you touched it): `bun run typecheck`, `bun test`

## Checklist

- [ ] Behaviour change is described above, and any filesystem operation involved still goes through
      `security::validate_path` and the journal
- [ ] No model weights, build output or editor/agent files added to the commit
- [ ] Docs updated if a command, path or config key changed
