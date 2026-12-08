//! Board document model and sync. No I/O, so it builds for native and wasm32.

mod board;
mod value;

pub use automerge::{ChangeHash, sync::State as SyncState};
pub use board::{Board, Element, Error};
