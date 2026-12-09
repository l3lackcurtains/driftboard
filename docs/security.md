# Security

Status: transport, handshake, frame limits, per-session rate limits and gossip encryption are built.
Nothing here has been audited.

| Party | Can see | Cannot see |
|---|---|---|
| Web host | Static asset requests | Board key, content |
| Relay | Peer ids, IP addresses, timing, volume | Content |
| Anyone with the link | Everything on the board, and can edit | |
| Always-on node | **Board content in plaintext** | |

- Transport: QUIC with TLS 1.3, peers authenticated by public key.
- Access: the board key in the link is the only capability. There is no revocation; make a new
  board to remove someone (Network panel → "Fork this board…"). This seeds a fresh board with a
  new key from the current content; the old link still works for anyone who already holds it.
- Gossip payloads are encrypted with XChaCha20-Poly1305 under a key derived from the board key.
- The node needs plaintext because Automerge sync compares document history. Only run a node you
  trust. A node that stores opaque encrypted changes is possible future work.
- Limits: capped frame size (64 MiB), authentication before sync, 64 concurrent sessions, and a
  per-session budget of 8 MiB/s sustained (64 MiB burst, 4 KiB charged per message) after which
  the session is closed. The browser drops presence faster than ~30 per second from one peer and
  tracks at most 200 peers.
- Untrusted input (frames, tickets, documents, sync messages, remote elements) is covered by
  property and fuzz-style tests that require rejection rather than a panic.
- Not limited yet: how large a document may grow through legitimate-looking edits by someone
  holding the board link.
- Local copies in IndexedDB and on the node's disk are not encrypted at rest. The browser's peer
  secret key is stored in IndexedDB too.
- The share link stays in the address bar and browser history.
