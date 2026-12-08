# driftboard

Local-first, peer-to-peer collaborative whiteboard. Edit offline; changes merge when peers reconnect.

Rust · [iroh](https://iroh.computer) · [Automerge](https://automerge.org) · WebAssembly · [Excalidraw](https://excalidraw.com) UI

> Early development. `core`, `net` and the native `node` work; there is no browser UI yet. See the [roadmap](docs/roadmap.md).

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

## Develop

Requires stable Rust. WebAssembly builds also need the `wasm32-unknown-unknown` target and `clang`.

```sh
cargo test
cargo clippy --all-targets -- -D warnings
cargo build -p driftboard-core --target wasm32-unknown-unknown
```
