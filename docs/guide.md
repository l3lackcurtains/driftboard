# How driftboard works

A walk through the whole app, from a pen stroke on one screen to the same stroke on another.
Read this first; the other documents hold the details.

## 1. The idea

A whiteboard with no application server. Every participant keeps a full copy of the board, edits it
directly, and exchanges changes with the others. Conflicts are resolved by the data structure itself
(a CRDT), so nobody has to be "right".

```
   Usual web app                         driftboard

   +--------+     +--------+             +--------+            +--------+
   | user A |---->| SERVER |             | peer A |<==========>| peer B |
   +--------+     |  owns  |             |  full  |  changes,  |  full  |
   +--------+     |  data  |             |  copy  |  both ways |  copy  |
   | user B |---->|        |             +--------+            +--------+
   +--------+     +--------+
   offline = stuck                       offline = keep drawing, merge later
```

## 2. The pieces

```
 BROWSER TAB
 +--------------------------------------------------------------------------+
 |  MAIN THREAD (React)                 WEB WORKER                          |
 |                                                                          |
 |  +--------------+   elements   +-----------+      +-------------------+  |
 |  |  Excalidraw  |------------->|           |      |  WebAssembly      |  |
 |  |  editor      |<-------------|  bridge   |<====>|  (Rust)           |  |
 |  +--------------+              |           |      |                   |  |
 |  | top bar      |              +-----------+      |  wasm  bindings   |  |
 |  | My boards    |               postMessage       |  net   protocol   |  |
 |  | Network      |                                 |  core  document   |  |
 |  +------+-------+                                 +---------+---------+  |
 |         |                                                   |            |
 |         v                IndexedDB (Dexie)                  v            |
 |   [ board list, library ] <------------------>  [ document, peer key ]   |
 +-------------------------------------------------------------|------------+
                                                               |
                                                  QUIC over WebSocket
                                                               |
                                                        +------v------+
                                                        |  iroh relay |
                                                        +------^------+
                                                               |
                                              other tabs, or a native `node`
```

| Folder | Language | What it does |
|---|---|---|
| `packages/core` | Rust | The board as an Automerge document. No I/O |
| `packages/net` | Rust | Sync protocol, handshake, cursors, share tickets |
| `packages/wasm` | Rust | Makes `net` and `core` callable from the browser |
| `apps/node` | Rust | Command-line peer that can stay online |
| `apps/web` | TypeScript | Excalidraw, storage and the UI |

`core` and `net` are compiled twice, natively and to WebAssembly, so browser and server peers cannot
disagree about the rules.

```
                 +------> apps/node   (native binary)
 core ---> net --+
                 +------> wasm ------> apps/web   (browser)
```

## 3. What a board is

One Automerge document holding a map of elements. Each element field is stored separately, so two
people can change different fields of the same shape and both changes survive.

```
 document
 +-- elements
      +-- "V1StG..."
      |     type: "rectangle"
      |     x: 120          <- Alice moves it
      |     y: 80
      |     strokeColor: .. <- Bob recolours it        both are kept
      |     isDeleted: false
      +-- "k3n9P..."
            type: "freedraw"
            points: [..]    <- one indivisible value, never interleaved
```

Deleting sets `isDeleted: true`; entries are never removed. See [data model](data-model.md).

## 4. Creating and joining a board

```
  ALICE (creator = host)                                BOB
  ----------------------                                ---
  open the app
  make board key (32 random bytes)
  make peer key, connect to a relay
  build link:
     http://app/#<alice id>|<relay>|<board key>
          |
          +------------- send it any way you like ------------> open the link
                                                               dial <alice id>
                              +---------+                      via <relay>
        <---------------------|  relay  |<--------------------------+
                              +---------+
        <------------------- AUTH (proof of board key) -------------
        -------------------- AUTH (proof of board key) ------------>
        <=================== SYNC until both match ===============>
        <=================== SYNC on every change ================>
```

The part after `#` never reaches the web server. Whoever holds the link can edit.

The proof is a keyed BLAKE3 hash over both peers' ids. The key itself is never sent, and a captured
proof is useless on another connection. See [sync protocol](sync-protocol.md).

## 5. From pen stroke to the other screen

```
 YOUR TAB                                                      OTHER TAB

 1 draw                                                        8 line appears
   |                                                             ^
   v                                                             |
 2 Excalidraw reports all elements                             7 bridge updates only
   |                                                             |  changed elements
   v                                                             |
 3 bridge, every 60 ms: which FIELDS changed?                  6 worker sends a snapshot
   |                                                             ^
   v                                                             |
 4 worker writes them into the Automerge document              5 their document merges it
   |                                                             ^
   +---- save to IndexedDB (at most every 500 ms)                |
   +---- sync message ---------------> relay --------------------+
```

Three details keep this from fighting itself:

- **No echo overwrite.** The bridge remembers what the document holds. Your own change coming back
  matches it and is ignored, so a stroke in progress is not replaced. This needs decimals and object
  keys to compare exactly.
- **No stale snapshot.** Each batch of writes is numbered. A snapshot older than your latest write
  is dropped.
- **Undo stays yours.** Remote changes are applied outside your undo history.

## 6. Offline and merging

```
                      Alice                              Bob
 connected      [ box ]                            [ box ]
                      \________ link lost ________/
 offline        move box right                     colour box red
                add circle                         add text
                      \________ reconnect ________/
 merged         [ red box, moved ] circle text     [ red box, moved ] circle text
```

| Concurrent edits | Result |
|---|---|
| Different fields of one shape | Both kept |
| Same field | One value wins, the same for everyone |
| Same text | Merged character by character |
| Delete and edit | Stays deleted |

A service worker caches the whole app, so it also opens with no network.

## 7. Who talks to whom

Sync is a **star**: everyone connects to the host, and the host passes changes on.

```
            Bob                                     Bob      x      Carol
             \                                        \             /
              \                                        x           x
        Carol--ALICE (host)         host leaves -->      (no host)
              /                                     everyone keeps editing,
             /                                      nobody sees the others
           Dan                                      until Alice returns
```

Removing this single point is the main item on the [roadmap](roadmap.md). Today there are two ways
around it:

- run `apps/node` and create the board there, so the host is always on;
- if the creator is gone for good, **Host a copy** starts a new board from your saved copy.

Browsers cannot open UDP sockets, so they always go through a relay. Native peers can connect
directly.

```
 browser <--> relay <--> browser          always relayed (still encrypted end to end)
 browser <--> relay <--> node
 node    <---------------> node           direct, when hole punching succeeds
```

## 8. Two channels

```
 +-----------------------------+------------------------------------------+
 | SYNC stream                 | PRESENCE (iroh-gossip)                   |
 | the drawing                 | cursor, name, selection                  |
 | reliable, ordered           | best effort                              |
 | saved forever               | never saved                              |
 | one stream per connection   | encrypted with a key made from board key |
 +-----------------------------+------------------------------------------+
```

A closed browser sends no goodbye. Peers send keep-alives every 4 s and drop a connection after
12 s of silence, so the connected count lags by about 15 s.

## 9. Where things are stored

```
 IndexedDB "driftboard"  (per browser, per web address)
 +-- boards   document + this browser's peer key for that board   (written by the worker)
 +-- info     link, name, preview, date          -> "My boards"   (written by the page)
 +-- library  shapes added from Excalidraw libraries

 node --data <dir>
 +-- board.am, keys, lock file
```

Clearing browser data erases the boards in that browser, including your right to host them. Only
one tab per board uses the stored key; further tabs of the same board join as ordinary peers.

## 10. What the top bar tells you

| Status | Meaning |
|---|---|
| Connecting to relay… | The link is not usable yet |
| Only you | Hosting, nobody else connected |
| *n* connected | Syncing |
| Connecting… | Joined, still reaching the host |
| Creator unreachable | Host offline or gone; you see your saved copy |

Click the status for the network panel: each peer, relayed or direct, and round-trip time.

## 11. Reading the code

Suggested order:

1. `packages/core/src/board.rs`: the document and merging
2. `packages/net/src/session.rs`: handshake and sync loop
3. `packages/net/src/presence.rs`: cursors
4. `packages/wasm/src/lib.rs`: what the browser can call
5. `apps/web/src/worker.ts`: the browser peer
6. `apps/web/src/bridge.ts`: editor to document and back
7. `apps/web/src/App.tsx`: the UI

Tests that explain behaviour: `packages/core/tests/convergence.rs`,
`packages/net/tests/session.rs`, `apps/node/tests/two_processes.rs`,
`apps/web/src/bridge.test.ts`.

## 12. Current limits

- Images up to 8 MiB (encrypted) need a reachable Blossom server; without one they stay local and the
  status button says how many are not uploaded. Servers can delete blobs.
- One host per board; no view-only links; no way to revoke a link.
- History grows with every change.
- A first sync larger than 64 MiB fails.
- A node stores the board unencrypted.
- Not audited. See [security](security.md).
