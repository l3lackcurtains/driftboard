# Sync protocol

Status: built.

## Identity

| Value | Derivation |
|---|---|
| Board key | 32 random bytes, created with the board |
| Board id / gossip topic | BLAKE3 `derive_key("driftboard topic v1", board_key)` |
| Peer id | iroh Ed25519 public key |

Share link: `https://<host>/#<peer id>|<relay url>|<board key>` (URL-encoded). The fragment is never sent to the
web server.

Native ticket: `<peer id>|<relay url>|<board key>[|<ip:port>,...]`. The direct addresses let peers
on one network connect when no relay or address lookup is reachable. Browser links omit them.

## Channels

| Channel | Carries | Persisted |
|---|---|---|
| ALPN `driftboard/sync/1`, one long-lived bidirectional stream per peer | Automerge sync messages | Yes |
| `iroh-gossip` topic | Cursors, names, selections | No |

## Framing

`u32` big-endian length, 1 byte type, payload. Frames over 64 MiB close the connection before any
allocation, and unauthenticated frames over 64 bytes are refused. A board whose first sync message
exceeds 64 MiB cannot currently be synced.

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

## Presence

Topic: the board id. Each message is `24-byte nonce || XChaCha20-Poly1305(sender id || data)` under
`derive_key("driftboard presence v1", board_key)`. Data is at most 1 KiB; in the browser it is
`{"x","y","name","down","selected"}`, sent at most every 50 ms while the pointer moves and every 3 s while it rests.
Receivers drop a cursor after 8 s of silence.

Joiners bootstrap from the host. The sender id inside a message is only as trustworthy as the set of
people holding the board key.

## Liveness

Keep-alives every 4 s; a connection silent for 12 s is closed, so a peer that vanishes without a
goodbye stops being counted.
