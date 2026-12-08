# Architecture

Status: all components below are built.

## Goals

- Every peer holds a full copy and works with no network.
- No server decides the outcome of a conflict.
- One Rust implementation of the document and protocol, shared by browser and native peers.

## Components

```mermaid
flowchart LR
  subgraph Browser
    UI[web: React + Excalidraw] <-->|postMessage| W
    subgraph W[Web Worker]
      WASM[wasm] --> NET1[net] --> C1[core]
    end
    W <--> IDB[(IndexedDB)]
  end
  subgraph Server
    N[node: always-on peer] --> NET[net] --> C2[core]
    N <--> FS[(Disk)]
  end
  R{{iroh relay}}
  W <-->|QUIC over WebSocket| R
  R <--> N
```

| Component | Responsibility | I/O |
|---|---|---|
| `packages/core` | Document schema, merge, sync messages | None |
| `packages/net` | Sync protocol: framing, authentication, sessions, tickets | Streams given to it |
| `packages/wasm` | JS bindings, iroh endpoint in the browser | Network |
| `apps/node` | Always-on peer so boards stay available | Network, disk |
| `web` | Excalidraw editor, bridge to the document, persistence (Dexie) | DOM, IndexedDB |

`core` performs no I/O so the same code runs on both targets and can be tested without a network.

## Repository

A moon workspace. Cargo manages the Rust crates, pnpm the web app, moon orders tasks across both.

```mermaid
flowchart LR
  core --> net
  net --> node
  net --> wasm
  wasm -->|generated bindings| web
```

## Hosting

Peers connect in a star around the **host**: the peer named in the share link. The host forwards
changes between the others. A browser tab that creates a board hosts it; `node` hosts one
permanently. While the host is away, others keep editing locally but do not see each other.

Each board has its own stored peer identity. Only one tab per board uses it and writes to IndexedDB; further tabs join as
ordinary peers.

## Connectivity

```mermaid
flowchart TB
  B1[Browser A] <-->|relayed| R{{Relay}}
  B2[Browser B] <-->|relayed| R
  R <--> N1[Native node]
  N1 <-.direct, hole-punched.-> N2[Native peer]
```

Browsers cannot open UDP sockets, so browser connections always go through a relay. Native peers
connect directly when hole punching succeeds. Traffic is encrypted end to end in both cases.

## Deployment

```mermaid
flowchart LR
  S[Static host: web build] --> U((User))
  U <--> R{{iroh relay}}
  R <--> D[Docker: driftboard node]
```

Development uses the public n0 relays. A self-hosted relay is planned. The node container needs
outbound UDP; host networking improves direct connections.

## Board list

The `info` table in IndexedDB holds each board's link, name, preview and date, written by the page.
The document itself is written only by the worker. Deleting a board removes both, from this browser
only; other peers keep their copies.

## Offline

A service worker precaches the whole app, including the WebAssembly module, and the board is read
from IndexedDB. A board created while offline has no relay in its link until it is reopened online.

## Network panel

Click the connection status. It lists each sync connection with its route (relay or direct) and
round-trip time, read from iroh's selected path. Peers heard only through presence are shown as
reached through the creator, since sync is a star.

## Unreachable creator

A joiner who cannot reach the creator can start a new board from its saved copy. It has a new key
and link; the old board is left as it was.
