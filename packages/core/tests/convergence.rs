use driftboard_core::{Board, Element, SyncState};
use proptest::prelude::*;
use serde_json::{Value, json};

fn el(value: Value) -> Element {
    value.as_object().unwrap().clone()
}

/// Exchange sync messages until both sides are quiet.
fn sync(a: &mut Board, b: &mut Board) {
    let (mut sa, mut sb) = (SyncState::new(), SyncState::new());
    for _ in 0..100 {
        let to_b = a.generate_sync_message(&mut sa);
        if let Some(m) = &to_b {
            b.receive_sync_message(&mut sb, m).unwrap();
        }
        let to_a = b.generate_sync_message(&mut sb);
        if let Some(m) = &to_a {
            a.receive_sync_message(&mut sa, m).unwrap();
        }
        if to_a.is_none() && to_b.is_none() {
            return;
        }
    }
    panic!("sync did not settle");
}

#[test]
fn concurrent_edits_to_different_fields_are_both_kept() {
    let mut a = Board::new().unwrap();
    a.upsert("r", &el(json!({"x": 10, "color": "red"})))
        .unwrap();
    let mut b = a.fork();
    a.upsert("r", &el(json!({"x": 500}))).unwrap();
    b.upsert("r", &el(json!({"color": "blue"}))).unwrap();
    sync(&mut a, &mut b);
    assert_eq!(
        a.element("r").unwrap(),
        Some(el(json!({"x": 500, "color": "blue"})))
    );
    assert_eq!(a.elements().unwrap(), b.elements().unwrap());
}

#[test]
fn independently_created_boards_keep_each_others_elements() {
    let mut a = Board::new().unwrap();
    let mut b = Board::new().unwrap();
    a.upsert("a", &el(json!({"x": 1}))).unwrap();
    b.upsert("b", &el(json!({"x": 2}))).unwrap();
    sync(&mut a, &mut b);
    assert_eq!(a.elements().unwrap().len(), 2);
    assert_eq!(a.elements().unwrap(), b.elements().unwrap());
}

#[test]
fn concurrent_typing_merges() {
    let mut a = Board::new().unwrap();
    a.upsert("t", &el(json!({"text": "hello world"}))).unwrap();
    let mut b = a.fork();
    a.upsert("t", &el(json!({"text": "Oh hello world"})))
        .unwrap();
    b.upsert("t", &el(json!({"text": "hello world!"}))).unwrap();
    sync(&mut a, &mut b);
    assert_eq!(a.element("t").unwrap().unwrap()["text"], "Oh hello world!");
}

#[test]
fn save_load_round_trips_every_value_kind() {
    let element = el(json!({
        "n": null, "b": true, "i": -3, "f": 1.5, "s": "x", "text": "hi",
        "points": [[0, 0], [1.5, 2]], "roundness": {"type": 3}
    }));
    let mut a = Board::new().unwrap();
    a.upsert("e", &element).unwrap();
    let b = Board::load(&a.save()).unwrap();
    assert_eq!(b.element("e").unwrap(), Some(element));
}

#[test]
fn rewriting_same_values_creates_no_change() {
    let element = el(json!({"x": 1, "text": "hi", "points": [[0, 0]]}));
    let mut a = Board::new().unwrap();
    a.upsert("e", &element).unwrap();
    let heads = a.heads();
    a.upsert("e", &element).unwrap();
    assert_eq!(a.heads(), heads);
}

#[test]
fn garbage_is_rejected() {
    let mut a = Board::new().unwrap();
    assert!(
        a.receive_sync_message(&mut SyncState::new(), b"nope")
            .is_err()
    );
    assert!(Board::load(b"nope").is_err());
}

#[derive(Debug, Clone)]
struct Op {
    replica: usize,
    id: u8,
    field: &'static str,
    value: u8,
}

fn op() -> impl Strategy<Value = Op> {
    (
        0..3usize,
        0..4u8,
        prop::sample::select(vec!["x", "y", "text"]),
        any::<u8>(),
    )
        .prop_map(|(replica, id, field, value)| Op {
            replica,
            id,
            field,
            value,
        })
}

proptest! {
    /// Random edits on three replicas, random partial syncs, then a full sync.
    #[test]
    fn replicas_converge(steps in prop::collection::vec((op(), any::<bool>()), 1..40)) {
        let mut base = Board::new().unwrap();
        let mut r = [base.fork(), base.fork(), base.fork()];
        for (op, gossip) in steps {
            let value = if op.field == "text" {
                json!(format!("v{}", op.value))
            } else {
                json!(op.value)
            };
            r[op.replica].upsert(&format!("e{}", op.id), &el(json!({ op.field: value }))).unwrap();
            if gossip {
                let [a, b, c] = &mut r;
                match op.replica { 0 => sync(a, b), 1 => sync(b, c), _ => sync(c, a) }
            }
        }
        let [a, b, c] = &mut r;
        sync(a, b);
        sync(b, c);
        sync(c, a);
        sync(a, b);
        prop_assert_eq!(a.heads(), b.heads());
        prop_assert_eq!(b.heads(), c.heads());
        prop_assert_eq!(a.elements().unwrap(), b.elements().unwrap());
        prop_assert_eq!(b.elements().unwrap(), c.elements().unwrap());
    }
}

/// The editor compares what comes back with what it wrote, so decimals must
/// survive exactly, including inside arrays.
#[test]
fn decimals_come_back_exactly() {
    let points: Vec<[f64; 2]> = (1..2000)
        .map(|i| {
            [
                (300.0 + f64::from(i) * 8.3) - 300.0,
                (f64::from(i) / 6.0).sin() * 120.0,
            ]
        })
        .collect();
    let element = serde_json::json!({ "points": points });
    let mut board = driftboard_core::Board::new().unwrap();
    board.upsert("a", element.as_object().unwrap()).unwrap();
    let read = board.element("a").unwrap().unwrap();
    let back: Vec<[f64; 2]> = serde_json::from_value(read["points"].clone()).unwrap();
    let changed = points.iter().zip(&back).filter(|(a, b)| a != b).count();
    assert_eq!(changed, 0, "{changed} of {} points altered", points.len());
}
