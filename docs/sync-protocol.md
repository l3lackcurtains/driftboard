# Sync protocol

Status: the sync stream, handshake and tickets are built (`crates/net`). Gossip presence and the
browser share link are designed, not built.

## Identity

| Value | Derivation |
|---|---|
| Board key | 32 random bytes, created with the board |
| Board id / gossip topic | BLAKE3 `derive_key("driftboard topic v1", board_key)` |
| Peer id | iroh Ed25519 public key |

Share link: `https://<host>/#<peer id>|<relay url>|<board key>`. The fragment is never sent to the
web server.

Native ticket: `<peer id>|<relay url>|<board key>[|<ip:port>,...]`. The direct addresses let peers
on one network connect when no relay or address lookup is reachable. Browser links omit them.

## Channels

| Channel | Carries | Persisted |
|---|---|---|
| ALPN `driftboard/sync/1`, one long-lived bidirectional stream per peer | Automerge sync messages | Yes |
| `iroh-gossip` topic | Cursors, selections, in-progress drags, peer discovery | No |

## Framing

`u32` big-endian length, 1 byte type, payload. Frames over 8 MiB close the connection before any
allocation, and unauthenticated frames over 64 bytes are refused. A board whose first sync message
exceeds 8 MiB cannot currently be synced.

A node accepts 64 concurrent sessions. A caller has 10 seconds to open its stream and 10 more to
authenticate.

| Type | Payload |
|---|---|
| `0x01 AUTH` | Board id, keyed BLAKE3 proof |
| `0x02 SYNC` | Automerge sync message |

## Handshake

Each side sends `AUTH` with the board id and
`blake3_keyed(board_key, role || dialer_id || acceptor_id)`. The dialer goes first. Peer ids
are already authenticated by QUIC/TLS, so a proof cannot be replayed from another connection pair.
No `SYNC` frame is processed before the proof verifies.

```mermaid
stateDiagram-v2
  [*] --> Connecting
  Connecting --> Authenticating
  Authenticating --> Syncing: proof valid
  Authenticating --> Closed: proof invalid
  Syncing --> Idle: nothing to send
  Idle --> Syncing: local or remote change
  Syncing --> Closed: connection lost
  Idle --> Closed: connection lost
  Closed --> Connecting: retry with backoff
```
