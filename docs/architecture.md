# Architecture

Status: `core`, `net`, `node` and `wasm` are built. `web` is designed, not built, and nothing is
saved in the browser yet.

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
      WASM[wasm] --> C1[core]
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
| `crates/core` | Document schema, merge, sync messages | None |
| `crates/net` | Sync protocol: framing, authentication, sessions, tickets | Streams given to it |
| `crates/wasm` | JS bindings, iroh endpoint in the browser | Network |
| `crates/node` | Always-on peer so boards stay available | Network, disk |
| `web` | Drawing UI, Excalidraw bridge, persistence | DOM, IndexedDB |

`core` performs no I/O so the same code runs on both targets and can be tested without a network.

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
