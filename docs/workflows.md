# Workflows

Status: connect, authenticate, sync and reconnect work between native peers and from a browser
worker to a node. UI steps and browser persistence are designed, not built.

## Create and join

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

## Local edit

```mermaid
sequenceDiagram
  participant E as Excalidraw
  participant Br as Bridge
  participant W as Worker (core)
  participant P as Peers
  E->>Br: onChange(elements)
  Br->>Br: Keep elements whose version increased
  Br->>W: Batched upserts
  W->>W: Write changed fields, persist
  W->>P: SYNC
```

## Remote edit

```mermaid
sequenceDiagram
  participant P as Peer
  participant W as Worker (core)
  participant Br as Bridge
  participant E as Excalidraw
  P->>W: SYNC
  W->>W: Merge, persist
  W->>Br: Changed elements
  Br->>Br: Repair bindings, record versions (no echo)
  Br->>E: updateScene(captureUpdate: NEVER)
```

## Offline and reconnect

```mermaid
sequenceDiagram
  participant A as Peer A
  participant N as Node
  participant B as Peer B
  A--xN: Network lost
  A->>A: Keep editing, save locally
  B->>N: Edits sync as usual
  A->>N: Reconnect, AUTH
  A->>N: SYNC (A's changes)
  N->>A: SYNC (B's changes)
  N->>B: SYNC (A's changes)
```
