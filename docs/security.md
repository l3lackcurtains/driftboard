# Security

Status: transport, handshake and frame limits are built. Gossip encryption and rate limits are not.
Nothing here has been audited.

| Party | Can see | Cannot see |
|---|---|---|
| Web host | Static asset requests | Board key, content |
| Relay | Peer ids, IP addresses, timing, volume | Content |
| Anyone with the link | Everything on the board, and can edit | |
| Always-on node | **Board content in plaintext** | |

- Transport: QUIC with TLS 1.3, peers authenticated by public key.
- Access: the board key in the link is the only capability. There is no revocation; make a new
  board to remove someone.
- Gossip payloads will be encrypted with XChaCha20-Poly1305 under a key derived from the board key.
- The node needs plaintext because Automerge sync compares document history. Only run a node you
  trust. A node that stores opaque encrypted changes is possible future work.
- Limits: capped frame size, authentication before sync, per-peer rate limits (planned).
- Local copies in IndexedDB and on the node's disk are not encrypted at rest.
