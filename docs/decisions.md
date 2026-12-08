# Decisions

| # | Decision | Why | Cost | Rejected |
|---|---|---|---|---|
| 1 | Automerge | Rust-native core, full history, built-in sync protocol | Larger documents and bundle | Yjs, Loro |
| 2 | iroh | Dial by public key, hole punching, relay fallback, runs in browser | Browser is relay-only | libp2p, Hyperswarm, y-webrtc |
| 3 | Shared Rust core | One implementation of merge and protocol | WASM build needs clang | TypeScript core |
| 4 | Solid 2 + Konva | Document schema designed for the CRDT; small UI bundle | Drawing tools are ours to build | Excalidraw (needs React), tldraw (production licence key) |
| 5 | Sync on streams, presence on gossip | Ordered reliable history; disposable cursors | Two channels | Everything over gossip |
| 6 | Nested values as one register | `points`, size and position must stay consistent | No per-point merge | Nested CRDT lists |
