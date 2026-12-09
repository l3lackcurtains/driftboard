//! The `driftboard/sync/1` protocol. See `docs/sync-protocol.md`.

mod frame;
mod key;
mod limit;
mod presence;
mod session;
mod shared;
mod ticket;

pub use iroh_gossip::{ALPN as GOSSIP_ALPN, net::Gossip};
pub use key::BoardKey;
pub use presence::{MAX_PRESENCE, PresenceReceiver, PresenceSender, join_presence};
pub use session::{Role, run_session};
pub use shared::{Link, SharedBoard};
pub use ticket::Ticket;

use std::{sync::Arc, time::Duration};

use iroh::{
    Endpoint, EndpointAddr, EndpointId,
    endpoint::{Connection, QuicTransportConfig},
    protocol::{AcceptError, ProtocolHandler},
};
use tokio::sync::Semaphore;

pub const ALPN: &[u8] = b"driftboard/sync/1";
/// A closed browser sends no goodbye, so silence is how we learn it left.
const IDLE_TIMEOUT: Duration = Duration::from_secs(12);
const KEEP_ALIVE: Duration = Duration::from_secs(4);

/// Relay servers to use: the n0 defaults, or only `relay` when given.
pub fn relay_mode(relay: Option<&str>) -> Result<iroh::RelayMode, Error> {
    match relay.filter(|r| !r.is_empty()) {
        None => Ok(iroh::RelayMode::Default),
        Some(url) => Ok(iroh::RelayMode::custom([url
            .parse::<iroh::RelayUrl>()
            .map_err(|_| Error::Ticket)?])),
    }
}

/// Transport settings every peer should bind its endpoint with.
pub fn transport_config() -> QuicTransportConfig {
    QuicTransportConfig::builder()
        .max_idle_timeout(IDLE_TIMEOUT.try_into().ok())
        .keep_alive_interval(KEEP_ALIVE)
        .build()
}

/// Concurrent incoming sessions per process.
const MAX_SESSIONS: usize = 64;
const OPEN_TIMEOUT: Duration = Duration::from_secs(10);

#[derive(Debug, thiserror::Error)]
pub enum Error {
    #[error("io: {0}")]
    Io(#[from] std::io::Error),
    #[error("board: {0}")]
    Board(#[from] driftboard_core::Error),
    #[error("protocol: {0}")]
    Protocol(&'static str),
    #[error("authentication failed")]
    Auth,
    #[error("connection: {0}")]
    Connection(String),
    #[error("invalid ticket")]
    Ticket,
}

/// Accepts incoming sync sessions for one board.
#[derive(Debug, Clone)]
pub struct SyncProtocol {
    board: SharedBoard,
    key: BoardKey,
    local_id: EndpointId,
    sessions: Arc<Semaphore>,
}

impl SyncProtocol {
    pub fn new(board: SharedBoard, key: BoardKey, local_id: EndpointId) -> Self {
        Self {
            board,
            key,
            local_id,
            sessions: Arc::new(Semaphore::new(MAX_SESSIONS)),
        }
    }
}

impl ProtocolHandler for SyncProtocol {
    async fn accept(&self, conn: Connection) -> Result<(), AcceptError> {
        let Ok(_permit) = self.sessions.try_acquire() else {
            conn.close(1u32.into(), b"busy");
            return Ok(());
        };
        let ids = (conn.remote_id(), self.local_id);
        // A caller that never opens a stream must not keep a session slot.
        let (send, recv) = n0_future::time::timeout(OPEN_TIMEOUT, conn.accept_bi())
            .await
            .map_err(AcceptError::from_err)??;
        let _link = self.board.attach(&conn);
        let result = run_session(
            recv,
            send,
            &self.board,
            &self.key,
            Role::Acceptor,
            ids,
            false,
        )
        .await;
        conn.close(0u32.into(), b"done");
        result.map_err(AcceptError::from_err)
    }
}

/// Dials a peer and keeps syncing until the connection drops, or, with
/// `until_synced`, until both sides hold the same history.
pub async fn connect(
    endpoint: &Endpoint,
    peer: EndpointAddr,
    board: &SharedBoard,
    key: &BoardKey,
    until_synced: bool,
) -> Result<(), Error> {
    let failed = |e: &dyn std::fmt::Display| Error::Connection(e.to_string());
    let conn = endpoint.connect(peer, ALPN).await.map_err(|e| failed(&e))?;
    let ids = (endpoint.id(), conn.remote_id());
    let (send, recv) = conn.open_bi().await.map_err(|e| failed(&e))?;
    let _link = board.attach(&conn);
    let result = run_session(recv, send, board, key, Role::Dialer, ids, until_synced).await;
    conn.close(0u32.into(), b"done");
    result
}
