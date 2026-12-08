use std::sync::{Arc, Mutex, MutexGuard};

use driftboard_core::Board;
use tokio::sync::watch;

/// A board shared by sessions and persistence, with change notification.
#[derive(Clone)]
pub struct SharedBoard {
    board: Arc<Mutex<Board>>,
    version: Arc<watch::Sender<u64>>,
    peers: Arc<watch::Sender<usize>>,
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

    pub(crate) fn join(&self) -> PeerGuard {
        self.peers.send_modify(|n| *n += 1);
        PeerGuard(self.peers.clone())
    }

    pub fn subscribe(&self) -> watch::Receiver<u64> {
        self.version.subscribe()
    }
}

/// Counts one session until dropped.
pub(crate) struct PeerGuard(Arc<watch::Sender<usize>>);

impl Drop for PeerGuard {
    fn drop(&mut self) {
        self.0.send_modify(|n| *n -= 1);
    }
}
