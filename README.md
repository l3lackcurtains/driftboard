# driftboard

A collaborative whiteboard with no application server. Every participant keeps a full copy of
the board, edits it directly — online or offline — and merges changes with everyone else's when
they reconnect. Nobody's edits can be rejected by a server, because there is no server deciding
outcomes: conflicts are resolved by the data structure itself.

Rust · [iroh](https://iroh.computer) (P2P transport) · [Automerge](https://automerge.org) (CRDT) ·
WebAssembly · React · [Excalidraw](https://excalidraw.com)

[![CI](https://github.com/l3lackcurtains/driftboard/actions/workflows/ci.yml/badge.svg)](https://github.com/l3lackcurtains/driftboard/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/tag/l3lackcurtains/driftboard?label=release)](https://github.com/l3lackcurtains/driftboard/releases)
License: MIT OR Apache-2.0

> Early development, but usable: drawing, sharing, live sync, offline editing, named cursors, a
> board list, a network panel, PNG/SVG export, and encrypted images all work. See the
> [roadmap](docs/roadmap.md) for what's next.

![Swift Fox's screen: the diagram she drew, with the network panel open showing her peer connected over the relay](docs/assets/p2p-diagram-peer-a.png)

![Luna's screen, far away: the same diagram, synced, with her own network panel showing the same peer connection](docs/assets/p2p-diagram-peer-b.png)

*Two users, anywhere in the world ("Swift Fox" and "Luna"), each with the network panel open on
the right showing the other peer connected over the relay — no app server in between. The diagram
itself is the point: it was drawn live on Swift Fox's screen and is the same pixels, synced over
Automerge, on Luna's.*

## Why

Most whiteboard apps need an account and a server that owns the data. driftboard doesn't:

- **No server to trust or pay for.** A board is just a link. Whoever has the link can open and
  edit it; nobody else can even know it exists.
- **Works offline.** Keep drawing on a plane. Reconnect later and your edits merge automatically
  with everyone else's — no "sync conflict" dialog, no lost work.
- **One board, every platform.** The same Rust core compiles to native code and to WebAssembly,
  so the browser, the CLI node, and the desktop app all speak the exact same protocol.
- **Images without an image host you have to trust with plaintext.** Pasted pictures are encrypted
  in the browser before they leave it; the storage server only ever sees ciphertext.

## How it works

```mermaid
flowchart LR
    subgraph Usual["A typical web app"]
        direction LR
        uA[User A] --> S[("Server\nowns the data")]
        uB[User B] --> S
    end
    subgraph Drift["driftboard"]
        direction LR
        pA["Peer A\n(full copy)"] <-->|changes,\nboth ways| pB["Peer B\n(full copy)"]
    end
```

Offline in the usual model means stuck. Offline in driftboard means keep drawing — your copy is
the whole document, not a cache of someone else's.

```mermaid
flowchart TB
    subgraph tab["Browser tab"]
        direction TB
        UI["Excalidraw editor\n(React, main thread)"]
        subgraph worker["Web Worker"]
            wasm["wasm bindings"] --> net["net: sync protocol"] --> core["core: CRDT document"]
        end
        UI <-->|postMessage| worker
        worker <--> idb[("IndexedDB\ndocument, peer key")]
    end
    relay{{"iroh relay"}}
    worker <-->|QUIC over\nWebSocket| relay
    relay <--> others["Other browser tabs,\nor a native node"]
```

`core` is pure — no I/O, no platform APIs — so the exact same Rust code runs the merge logic in
the browser (via WASM) and in the native `node` peer, and is tested without any network at all.
See the [architecture](docs/architecture.md) doc for the full component breakdown, and the
[guide](docs/guide.md) for a complete walk-through from one pen stroke to the same stroke landing
on another screen.

### Creating and joining a board

```mermaid
sequenceDiagram
    actor A as Alice
    participant PA as Alice's peer
    participant PB as Bob's peer
    actor B as Bob
    A->>PA: New board
    PA->>PA: Generate board key, genesis document
    PA-->>A: Share link
    A-->>B: Send link out of band
    B->>PB: Open link
    PB->>PA: Connect via relay
    PB->>PA: AUTH
    PA->>PB: AUTH
    loop until both are quiet
        PB->>PA: SYNC
        PA->>PB: SYNC
    end
    PB-->>B: Board rendered
```

The link (a "ticket") contains the board's only secret key — it's the password. Nothing is
written anywhere a server could read it: boards are addressed by a hash of the key, never the key
itself.

## Features

| | |
|---|---|
| **Real-time + offline** | Edits sync live over a direct connection when peers are online, and merge automatically (CRDT, no conflicts dialog) whenever they next connect. |
| **No accounts** | A board is a link. Opening it creates a peer identity for you; nothing to sign up for. |
| **Named live cursors** | See who else is drawing, in real time, while they're drawing. |
| **Works offline** | A PWA — installable, keeps working with no network, syncs when you're back. |
| **Encrypted images** | Pasted images are encrypted client-side and stored on [Blossom](https://github.com/hzrd149/blossom) servers; the board only ever holds a hash. Public servers work out of the box, zero config. |
| **Self-hostable, end to end** | Run your own relay, your own Blossom server, and an always-on `node` peer — or use none of them and rely on the public defaults. |
| **One protocol, every platform** | Browser (WASM), native CLI (`node`), and desktop (Tauri) all speak the same sync protocol against the same Rust core. |
| **Export** | PNG and SVG export via Excalidraw. |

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

## Deploying

A production Docker Compose stack (`compose.prod.yaml`) defaults to the `web` service alone —
public relays and public Blossom servers, no environment variables needed. See
[Deploy on Dokploy](docs/deploy-dokploy.md) for that, plus how to self-host the relay, Blossom,
or an always-on `node` instead.

## Documentation

| Document | Covers |
|---|---|
| **[Guide](docs/guide.md)** | **Start here: how the whole app works, end to end** |
| [Architecture](docs/architecture.md) | Components, processes, deployment |
| [Data model](docs/data-model.md) | CRDT document schema and merge rules |
| [Sync protocol](docs/sync-protocol.md) | Wire format, handshake, presence |
| [Workflows](docs/workflows.md) | Sequence diagrams: create, join, edit, reconnect |
| [Security](docs/security.md) | Threat model and limits |
| [Decisions](docs/decisions.md) | Why each technology was chosen |
| [Roadmap](docs/roadmap.md) | Milestones and status |
| [Distribution](docs/distribution.md) | Desktop app, Flatpak, releases, signing |
| [Deploy on Dokploy](docs/deploy-dokploy.md) | Hosting the web app, optionally node/relay/Blossom |

## Layout

```mermaid
flowchart TB
    subgraph packages["packages/ — Rust libraries"]
        core["core\nCRDT document, merge logic.\nNo I/O: the same code runs everywhere."]
        net["net\nSync protocol: framing, auth, sessions, tickets, rate limits."]
        wasm["wasm\nJS bindings; the iroh endpoint in the browser."]
    end
    subgraph apps["apps/ — binaries and shells"]
        node["node\nAlways-on native peer (CLI)."]
        web["web\nReact + Excalidraw editor, bridge, IndexedDB."]
        desktop["desktop\nTauri shell around the web build."]
    end
    node --> net
    wasm --> net
    net --> core
    web -.wraps.-> wasm
    desktop -.wraps.-> web
```

```
apps/       node (native peer), web (browser app), desktop (Tauri shell)
packages/   core, net, wasm (Rust libraries)
docs/       design documents
```

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md). driftboard has not been
audited; anyone with a board link can edit that board.

## Licence

Licensed under either of [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option.
Unless you state otherwise, contributions are dual licensed the same way.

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
| `desktop` | `apps/desktop` | `dev`, `build` |
