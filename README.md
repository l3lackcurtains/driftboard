# driftboard

Local-first, peer-to-peer collaborative whiteboard. Edit offline; changes merge when peers reconnect.

Rust · [iroh](https://iroh.computer) · [Automerge](https://automerge.org) · WebAssembly · [Solid](https://solidjs.com) · [Konva](https://konvajs.org)

> Early development. Drawing, sharing, sync, live cursors, offline use and PNG export work.
> No images or self-hosted relay yet. See the [roadmap](docs/roadmap.md).

## Documentation

| Document | Covers |
|---|---|
| [Architecture](docs/architecture.md) | Components, processes, deployment |
| [Data model](docs/data-model.md) | CRDT document schema and merge rules |
| [Sync protocol](docs/sync-protocol.md) | Wire format, handshake, presence |
| [Workflows](docs/workflows.md) | Sequence diagrams: create, join, edit, reconnect |
| [Security](docs/security.md) | Threat model and limits |
| [Decisions](docs/decisions.md) | Why each technology was chosen |
| [Roadmap](docs/roadmap.md) | Milestones and status |

## Try it

```sh
cargo run -p driftboard-node -- --data a put one '{"x":1}'
cargo run -p driftboard-node -- --data a serve              # prints a ticket
cargo run -p driftboard-node -- --data b join '<ticket>' --once
cargo run -p driftboard-node -- --data b show
```

The ticket contains the board key. Treat it as a password.

## Setup

Needs stable Rust with the `wasm32-unknown-unknown` target, `clang` on `PATH`, Node, pnpm and
`cargo install wasm-bindgen-cli --version 0.2.130 --locked`.

```sh
pnpm install
```

The repository is a [moon](https://moonrepo.dev) workspace. moon uses the toolchains already
installed; it downloads none.

## Run

```sh
pnpm moon run web:dev      # builds the Rust module, then starts the app
```

Opening the app creates a board. **Copy link** shares it; anyone with the link can edit. The
creator's tab hosts the board, so keep it open (or host with `node`) for others to connect.

## Layout

```
apps/       node (native peer), web (browser app)
packages/   core, net, wasm (Rust libraries)
docs/       design documents
```

## Develop

```sh
pnpm moon run :format :lint :test web:build
```

| Project | Path | Tasks |
|---|---|---|
| `core` | `packages/core` | `lint`, `test` |
| `net` | `packages/net` | `lint`, `test` |
| `node` | `apps/node` | `lint`, `test`, `build`, `serve` |
| `wasm` | `packages/wasm` | `lint`, `build` |
| `web` | `apps/web` | `dev`, `typecheck`, `test`, `build` |
