# driftboard

Local-first, peer-to-peer collaborative whiteboard. Edit offline; changes merge when peers reconnect.

Rust · [iroh](https://iroh.computer) · [Automerge](https://automerge.org) · WebAssembly · React · [Excalidraw](https://excalidraw.com)

> Early development. Drawing, sharing, sync, live cursors with names, a list of saved boards, a network panel, offline use and PNG/SVG export work.
> Images use public Blossom servers by default (see [Images](#images)). See the [roadmap](docs/roadmap.md).

[![CI](https://github.com/l3lackcurtains/driftboard/actions/workflows/ci.yml/badge.svg)](https://github.com/l3lackcurtains/driftboard/actions/workflows/ci.yml)
License: MIT OR Apache-2.0

## Documentation

| Document | Covers |
|---|---|
| **[Guide](docs/guide.md)** | **Start here: how the whole app works** |
| [Architecture](docs/architecture.md) | Components, processes, deployment |
| [Data model](docs/data-model.md) | CRDT document schema and merge rules |
| [Sync protocol](docs/sync-protocol.md) | Wire format, handshake, presence |
| [Workflows](docs/workflows.md) | Sequence diagrams: create, join, edit, reconnect |
| [Security](docs/security.md) | Threat model and limits |
| [Decisions](docs/decisions.md) | Why each technology was chosen |
| [Roadmap](docs/roadmap.md) | Milestones and status |
| [Distribution](docs/distribution.md) | Desktop app, Flatpak, releases, signing |
| [Deploy on Dokploy](docs/deploy-dokploy.md) | Hosting the web app, optionally node/relay/Blossom |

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

Opening the app creates a board. **Share** copies its link; anyone with the link can edit. The
creator's tab hosts the board, so keep it open (or host with `node`) for others to connect.

## Always-on peer

```sh
docker compose up -d --build
docker compose logs node   # shows `ticket (secret): ...`
```

Open the web app with the ticket after `#` to use a board the node keeps available while every
browser is closed. The ticket grants edit access, so treat the logs as secret.

## Images

Image bytes are encrypted in the browser and stored on [Blossom](https://github.com/hzrd149/blossom)
servers; the board only records a hash. Public servers are built into the app
(`apps/web/src/servers.ts`), so production needs no configuration. In development set
`VITE_BLOSSOM=http://localhost:3000` (any Blossom server) to use a local one instead.

## Self-hosted relay

By default peers use n0's public relays. To use your own [iroh-relay](https://github.com/n0-computer/iroh/tree/main/iroh-relay)
server (browsers need it behind HTTPS), give every peer its URL:

```sh
DRIFTBOARD_RELAY=https://relay.example.com ...     # node (or --relay)
VITE_RELAY=https://relay.example.com pnpm moon run web:build
```

Tickets carry the relay they were made with, so all peers of a board must agree.

## Desktop app

A [Tauri](https://tauri.app) shell lives in `apps/desktop` (`pnpm moon run desktop:build`). See
[Distribution](docs/distribution.md).

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md). driftboard has not been
audited; anyone with a board link can edit that board.

## Licence

Licensed under either of [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option.
Unless you state otherwise, contributions are dual licensed the same way.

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
