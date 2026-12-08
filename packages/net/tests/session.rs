use std::time::Duration;

use driftboard_core::{Board, Element};
use driftboard_net::{BoardKey, Role, SharedBoard, Ticket, run_session};
use iroh::{EndpointAddr, EndpointId, SecretKey};
use serde_json::json;
use tokio::{io::AsyncWriteExt, time::timeout};

fn el(x: i64) -> Element {
    json!({ "x": x }).as_object().unwrap().clone()
}

fn board(id: &str) -> SharedBoard {
    let mut b = Board::new().unwrap();
    b.upsert(id, &el(1)).unwrap();
    SharedBoard::new(b)
}

fn ids() -> (EndpointId, EndpointId) {
    (
        SecretKey::generate().public(),
        SecretKey::generate().public(),
    )
}

fn run<F: Future>(f: F) -> F::Output {
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap()
        .block_on(async { timeout(Duration::from_secs(20), f).await.expect("hung") })
}

#[test]
fn sessions_converge_and_carry_later_edits() {
    run(async {
        let (a, b) = (board("a"), board("b"));
        let key = BoardKey::generate().unwrap();
        let ids = ids();
        let (near, far) = tokio::io::duplex(1024);
        let (ar, aw) = tokio::io::split(near);
        let (br, bw) = tokio::io::split(far);

        let dial = run_session(ar, aw, &a, &key, Role::Dialer, ids, false);
        let accept = run_session(br, bw, &b, &key, Role::Acceptor, ids, false);
        let check = async {
            let mut seen = b.subscribe();
            while b.lock().element("a").unwrap().is_none() {
                seen.changed().await.unwrap();
            }
            a.update(|x| x.upsert("late", &el(2))).unwrap();
            while b.lock().element("late").unwrap().is_none() {
                seen.changed().await.unwrap();
            }
        };
        tokio::select! {
            r = dial => panic!("dialer ended: {r:?}"),
            r = accept => panic!("acceptor ended: {r:?}"),
            () = check => {}
        }
    });
}

#[test]
fn wrong_key_gets_no_data() {
    run(async {
        let (a, b) = (board("a"), board("b"));
        let (key_a, key_b) = (BoardKey::generate().unwrap(), BoardKey::generate().unwrap());
        let ids = ids();
        let (near, far) = tokio::io::duplex(1024);
        let (ar, aw) = tokio::io::split(near);
        let (br, bw) = tokio::io::split(far);

        // Each future owns its stream halves, so a failure closes the pipe.
        let accept = async { run_session(br, bw, &b, &key_b, Role::Acceptor, ids, false).await };
        let dial = async { run_session(ar, aw, &a, &key_a, Role::Dialer, ids, false).await };
        let (dialed, accepted) = tokio::join!(dial, accept);
        assert!(dialed.is_err() && accepted.is_err());
        assert!(a.lock().element("b").unwrap().is_none());
        assert!(b.lock().element("a").unwrap().is_none());
    });
}

#[test]
fn oversized_frame_is_refused() {
    run(async {
        let b = board("b");
        let key = BoardKey::generate().unwrap();
        let (mut near, far) = tokio::io::duplex(1024);
        let (br, bw) = tokio::io::split(far);
        near.write_all(&[0xff, 0xff, 0xff, 0xff, 0x01])
            .await
            .unwrap();
        let result = run_session(br, bw, &b, &key, Role::Acceptor, ids(), false).await;
        assert_eq!(result.unwrap_err().to_string(), "protocol: frame too large");
    });
}

#[test]
fn ticket_round_trips() {
    let addr = EndpointAddr::new(SecretKey::generate().public())
        .with_relay_url("https://relay.example./".parse().unwrap())
        .with_ip_addr("127.0.0.1:5000".parse().unwrap())
        .with_ip_addr("[::1]:5001".parse().unwrap());
    let ticket = Ticket::new(&addr, BoardKey::generate().unwrap());
    assert_eq!(ticket.to_string().parse::<Ticket>().unwrap(), ticket);
    assert!("junk".parse::<Ticket>().is_err());
}

/// Two joiners edit through a host while sessions stay open. Any stall in the
/// live sync loop shows up as a timeout.
#[test]
fn live_edits_from_every_side_reach_everyone() {
    run(async {
        let key = BoardKey::generate().unwrap();
        let empty = || SharedBoard::new(Board::new().unwrap());
        let (host, a, b) = (empty(), empty(), empty());
        let link = |client: SharedBoard, host: SharedBoard, key: BoardKey| async move {
            let ids = ids();
            let (near, far) = tokio::io::duplex(64);
            let (ar, aw) = tokio::io::split(near);
            let (br, bw) = tokio::io::split(far);
            tokio::join!(
                run_session(ar, aw, &client, &key, Role::Dialer, ids, false),
                run_session(br, bw, &host, &key, Role::Acceptor, ids, false),
            )
        };

        let peers = [&host, &a, &b];
        let edits = async {
            for i in 0..150 {
                let id = format!("e{i}");
                peers[i % 3]
                    .update(|x| x.upsert(&id, &el(i as i64)))
                    .unwrap();
                // Vary how much the sessions run between edits.
                for _ in 0..(i % 7) {
                    tokio::task::yield_now().await;
                }
                if i % 25 == 24 {
                    // Quiet period: everyone must catch up without a further edit.
                    while peers
                        .iter()
                        .any(|p| p.lock().elements().unwrap().len() != i + 1)
                    {
                        tokio::time::sleep(Duration::from_millis(5)).await;
                    }
                }
            }
        };

        tokio::select! {
            r = link(a.clone(), host.clone(), key.clone()) => panic!("session a ended: {r:?}"),
            r = link(b.clone(), host.clone(), key.clone()) => panic!("session b ended: {r:?}"),
            () = edits => {}
        }
        assert_eq!(a.lock().elements().unwrap(), b.lock().elements().unwrap());
    });
}
