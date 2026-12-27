<div align="center">

<img src="docs/assets/logo.svg" width="88" height="88" alt="driftboard logo">

# driftboard

**A collaborative whiteboard with no application server.**

[![CI](https://github.com/l3lackcurtains/driftboard/actions/workflows/ci.yml/badge.svg)](https://github.com/l3lackcurtains/driftboard/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/tag/l3lackcurtains/driftboard?label=release)](https://github.com/l3lackcurtains/driftboard/releases)
[![Licence](https://img.shields.io/badge/licence-MIT%20OR%20Apache--2.0-blue)](#licence)

[Live Demo](https://driftboard-phi.vercel.app) · [Download](https://github.com/l3lackcurtains/driftboard/releases) · [Documentation](docs/guide.md) · [Report Bug](https://github.com/l3lackcurtains/driftboard/issues) · [Request Feature](https://github.com/l3lackcurtains/driftboard/issues)

</div>

---

Every participant keeps a full copy of the board, edits it directly — online or offline — and
merges changes with everyone else's when they reconnect. Nobody's edits can be rejected by a
server, because there is no server deciding outcomes: conflicts are resolved by the data
structure itself.

Rust · [iroh](https://iroh.computer) (P2P transport) · [Automerge](https://automerge.org) (CRDT) ·
WebAssembly · React · [Excalidraw](https://excalidraw.com)

> Early development, but usable: drawing, sharing, live sync, offline editing, named cursors, a
> board list, a network panel, PNG/SVG export, and encrypted images all work. See the
> [roadmap](#roadmap) for what's next.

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

![Two users connect through a public relay, then sync directly peer-to-peer when they can](docs/assets/how-it-works.png)

A board is identified by a secret key embedded in its share link (the "ticket") — never written
anywhere a server could read it. Opening a link spins up a peer identity in a Web Worker, which
dials the other peer directly when it can and falls back to a public relay when it can't (NAT
hole-punching via iroh, same as the rest of the stack). Both sides exchange CRDT changes until
they're quiet, then stay connected and gossip every new edit live. `core` is pure — no I/O, no
platform APIs — so the exact same Rust code merges documents in the browser (via WASM), in the
native `node` peer, and in tests, with no network involved at all.

The share link itself is the access control: whoever holds it can open and edit the board, and
there is no revocation — making a new board is how you drop someone. See
[architecture](docs/architecture.md) for the full component breakdown, [sync protocol](docs/sync-protocol.md)
for the wire format and handshake, and [workflows](docs/workflows.md) for sequence diagrams of
creating a board, joining one, and reconnecting after being offline.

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

## Security and limits

driftboard has **not been audited**. This is the honest threat model, not a marketing claim:

| Party | Can see | Cannot see |
|---|---|---|
| Web host | Static asset requests | Board key, content |
| Relay | Peer ids, IP addresses, timing, volume | Content |
| Anyone with the link | Everything on the board, and can edit | |
| Always-on node | **Board content in plaintext** | |

- Transport is QUIC with TLS 1.3; peers authenticate by public key. Gossip payloads (live cursors,
  presence) are separately encrypted with XChaCha20-Poly1305 under a key derived from the board key.
- The board key in the link is the only access control, and there's no revocation — make a new
  board to remove someone.
- A `node` peer needs the document in plaintext, because Automerge sync compares history. Only
  run a node you trust.
- Local copies (IndexedDB in the browser, disk for `node`) are **not encrypted at rest**, and
  the browser's own peer secret key lives in IndexedDB too. The share link stays in your address
  bar and browser history.
- Frame size, session count, and per-session bandwidth are all capped, and untrusted input
  (frames, tickets, remote documents) is covered by property and fuzz-style tests that require
  rejection rather than a panic. Document growth from legitimate-looking edits by a link holder
  is not yet limited. See [security](docs/security.md) for the full list.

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
docker compose up -d --build node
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

The `web` service in `compose.yaml` is the production stack — public relays and public Blossom
servers, no environment variables needed. See [Deploy on Dokploy](docs/deploy-dokploy.md) for
that, plus how to self-host the relay or run an always-on `node` alongside it.

## Why these technologies

A few of the choices behind driftboard, condensed from [decisions](docs/decisions.md):

| Choice | Why | Trade-off |
|---|---|---|
| [Automerge](https://automerge.org) over Yjs/Loro | Rust-native, full history, built-in sync protocol | Larger documents and bundle |
| [iroh](https://iroh.computer) over libp2p/Hyperswarm | Dial by public key, hole punching, relay fallback, runs in the browser | The browser itself can only ever be relay-dialed, never dial-direct |
| One shared Rust core | A single implementation of merge logic and wire protocol, used everywhere | The WASM build needs `clang` |
| [Excalidraw](https://excalidraw.com) over a custom canvas | A complete, MIT-licensed editor — effort goes into sync, not canvas rendering | Large bundle; the data schema follows the editor's |
| Images on [Blossom](https://github.com/hzrd149/blossom) over `iroh-blobs`/IPFS | Plain HTTP, no accounts, files stay available while every peer is offline | Needs a server; a server can delete a file; it sees the uploader's IP and the file size |

## Roadmap

Condensed from [roadmap](docs/roadmap.md):

| Milestone | Status |
|---|---|
| Core sync, `node`, `wasm`, the web editor | Done |
| Offline PWA, live cursors, export, encrypted images | Done |
| Network panel, node Docker image | Done |
| CI | Done |
| Self-hosted relay | Client-side option done; running your own relay server is on you |
| Desktop app (Tauri) | Shell and Windows installer built; macOS/Linux untested |
| No single host, view-only links, a storage peer that never sees plaintext | Not started |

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
