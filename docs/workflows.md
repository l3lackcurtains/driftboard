# Workflows

Status: built.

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
  participant C as Canvas (Konva)
  participant D as Doc
  participant W as Worker (core)
  participant P as Peers
  C->>D: Changed fields of one shape
  D->>W: upsert with sequence number
  W->>W: Merge, save to IndexedDB
  W->>P: SYNC
```

## Remote edit

```mermaid
sequenceDiagram
  participant P as Peer
  participant W as Worker (core)
  participant D as Doc
  participant C as Canvas (Konva)
  P->>W: SYNC
  W->>W: Merge, save to IndexedDB
  W->>D: Snapshot with last local sequence number
  D->>D: Drop if older than local writes
  D->>C: Render
```

Undo reverts only this user's own latest change, as a new edit.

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
