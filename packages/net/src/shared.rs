use std::sync::{Arc, Mutex, MutexGuard};

use driftboard_core::Board;
use iroh::{EndpointId, endpoint::Connection};
use tokio::sync::watch;

/// How an authenticated peer is currently reached.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Link {
    pub peer: EndpointId,
    /// Through a relay, as opposed to directly.
    pub relayed: bool,
    pub rtt_ms: u64,
}

/// A board shared by sessions and persistence, with change notification.
#[derive(Clone)]
pub struct SharedBoard {
    board: Arc<Mutex<Board>>,
    version: Arc<watch::Sender<u64>>,
    peers: Arc<watch::Sender<usize>>,
    authenticated: Arc<Mutex<Vec<EndpointId>>>,
    connections: Arc<Mutex<Vec<Connection>>>,
}

impl std::fmt::Debug for SharedBoard {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("SharedBoard")
    }
}

impl SharedBoard {
    pub fn new(board: Board) -> Self {
        Self {
            board: Arc::new(Mutex::new(board)),
            version: Arc::new(watch::Sender::new(0)),
            peers: Arc::new(watch::Sender::new(0)),
            authenticated: Arc::default(),
            connections: Arc::default(),
        }
    }

    /// Direct access. Do not hold the guard across an await, and use
    /// [`Self::update`] for changes so subscribers hear about them.
    pub fn lock(&self) -> MutexGuard<'_, Board> {
        // A panic mid-write leaves an uncommitted transaction, which Automerge tolerates.
        self.board.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Mutates the board, then wakes every subscriber.
    pub fn update<T>(&self, f: impl FnOnce(&mut Board) -> T) -> T {
        let out = f(&mut self.lock());
        self.version.send_modify(|v| *v += 1);
        out
    }

    /// Number of authenticated sessions currently open.
    pub fn peers(&self) -> watch::Receiver<usize> {
        self.peers.subscribe()
    }

    pub(crate) fn join(&self, peer: EndpointId) -> PeerGuard {
        locked(&self.authenticated).push(peer);
        self.peers.send_modify(|n| *n += 1);
        PeerGuard(self.clone(), peer)
    }

    /// Remembers a connection so [`Self::links`] can describe it.
    pub(crate) fn attach(&self, connection: &Connection) -> LinkGuard {
        locked(&self.connections).push(connection.clone());
        LinkGuard(self.clone(), connection.stable_id())
    }

    /// The path in use to each authenticated peer.
    pub fn links(&self) -> Vec<Link> {
        let authenticated = locked(&self.authenticated).clone();
        locked(&self.connections)
            .iter()
            .filter(|c| authenticated.contains(&c.remote_id()))
            .filter_map(|c| {
                let paths = c.paths();
                let path = paths.iter().find(|p| p.is_selected())?;
                Some(Link {
                    peer: c.remote_id(),
                    relayed: path.is_relay(),
                    rtt_ms: path.rtt().as_millis() as u64,
                })
            })
            .collect()
    }

    pub fn subscribe(&self) -> watch::Receiver<u64> {
        self.version.subscribe()
    }
}

fn locked<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|e| e.into_inner())
}

/// Counts one session until dropped.
pub(crate) struct PeerGuard(SharedBoard, EndpointId);

impl Drop for PeerGuard {
    fn drop(&mut self) {
        let mut authenticated = locked(&self.0.authenticated);
        if let Some(at) = authenticated.iter().position(|id| *id == self.1) {
            authenticated.swap_remove(at);
        }
        self.0.peers.send_modify(|n| *n -= 1);
    }
}

/// Forgets a connection when dropped.
pub(crate) struct LinkGuard(SharedBoard, usize);

impl Drop for LinkGuard {
    fn drop(&mut self) {
        locked(&self.0.connections).retain(|c| c.stable_id() != self.1);
    }
}
