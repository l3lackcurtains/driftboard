//! Bytes from a peer or a disk are untrusted: they may be rejected, never panic.
use driftboard_core::{Board, SyncState};
use proptest::prelude::*;

proptest! {
    #[test]
    fn loading_garbage_never_panics(bytes in proptest::collection::vec(any::<u8>(), 0..512)) {
        let _ = Board::load(&bytes);
    }

    #[test]
    fn garbage_sync_messages_are_rejected(bytes in proptest::collection::vec(any::<u8>(), 0..512)) {
        let mut board = Board::new().unwrap();
        let mut state = SyncState::new();
        let _ = board.receive_sync_message(&mut state, &bytes);
        // The board still works afterwards.
        board.upsert("a", serde_json::json!({"x": 1}).as_object().unwrap()).unwrap();
        prop_assert!(board.element("a").unwrap().is_some());
    }

    #[test]
    fn truncated_documents_never_panic(cut in 0usize..400) {
        let mut board = Board::new().unwrap();
        board.upsert("a", serde_json::json!({"x": 1, "text": "hi"}).as_object().unwrap()).unwrap();
        let bytes = board.save();
        let _ = Board::load(&bytes[..cut.min(bytes.len())]);
    }
}
