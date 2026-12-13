# Broomed Desktop — GPUIX (Zed GPUI + React/TypeScript)

> **Status: experimental.** This shell is not part of the shipped app and is not bundled by
> Tauri — `src-tauri/tauri.conf.json` still serves the plain HTML widget in `../src`. Nothing here
> reaches a release build yet, and the model download flow below is simulated. CI type-checks it and
> runs its tests so it keeps compiling.

Broomed desktop user interface being ported to **GPUIX** (`remorses/gpuix`), combining modern React and TypeScript with Zed's ultra-low latency, GPU-accelerated **GPUI** graphics engine.

## Why GPUIX?

- **Zero Chromium / WebView2 Overhead**: Unlike Electron or standard Tauri WebViews, UI primitives render directly to the GPU (Direct3D on Windows, Metal on macOS, Vulkan on Linux) at native 120 FPS.
- **Familiar Frontend Stack**: Built with React 19, TypeScript, and JSX, retaining rich UI component composition and state management.
- **Integrated PGX Ephemeral Sandboxing**: Uses [PGX](https://pgx.dev/) for instant copy-on-write PostgreSQL database branching during multi-agent turns and plan simulations.
- **Local-First Core**: Direct integration with `broomed-core` in Rust for safe atomic file operations, BLAKE3 hash checks, and reversible SQLite journals.

## Architecture

```
broomed-app/gpuix/
├── src/
│   ├── main.tsx              # GPUIX application entrypoint & window config
│   ├── App.tsx               # Main application layout & state machine
│   ├── components/
│   │   ├── MascotWidget.tsx  # Dynamic mascot sprite with emotion states
│   │   ├── CommandBar.tsx    # Natural language prompt & folder picker
│   │   ├── PlanOverlay.tsx   # Visual plan preview, diffs & confidence
│   │   ├── HistoryDrawer.tsx # Reversible journal with one-click undo
│   │   ├── SettingsModal.tsx # AI engine selector & PGX branching toggle
│   │   └── HardwareBadge.tsx # Hardware tier detector (CPU vs GPU Direct3D)
│   └── lib/
│       ├── types.ts          # Core type definitions
│       ├── mascot.ts         # Mascot state transition machine
│       ├── pgx.ts            # PGX (pgx.dev) copy-on-write branching client
│       └── bridge.ts         # High-level bridge to broomed-core
└── test/
    └── pgx_and_mascot.test.ts # Bun unit and integration tests
```

## Getting Started

### Prerequisites

- [Bun](https://bun.sh/) (v1.2+) or Node.js (v20+)
- Rust stable toolchain (for `broomed-core`)

### Installation

```bash
cd broomed-app/gpuix
bun install --frozen-lockfile
```

Build `broomed-core` first (`cargo build --manifest-path ../crates/broomed-core/Cargo.toml`) if you
want the real FFI bridge; without the native library the bridge falls back to its simulator.

### Development

Run with hot reloading:
```bash
bun run dev
```

### Type Checking & Testing

```bash
# Type check with strict GPUIX layout types
bun run typecheck

# Run test suite (PGX branching, mascot states, bridge operations)
bun run test
```

## PGX (pgx.dev) Ephemeral Branching

When dry-running complex multi-step file organization plans with AI agents, Broomed can provision ephemeral copy-on-write Postgres branches in milliseconds:

```typescript
import { EphemeralPgxClient } from './src/lib/pgx';

const pgx = new EphemeralPgxClient();
const branch = pgx.createBranch('agent_turn_preview');
// databaseName: tdl_broomed_agent_template__agent_turn_preview
// connectionString: postgresql://postgres@127.0.0.1:5432/tdl_broomed_agent_template__agent_turn_preview?sslmode=prefer
```
