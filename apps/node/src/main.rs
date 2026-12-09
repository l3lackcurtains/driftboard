use std::{path::PathBuf, time::Duration};

use anyhow::{Context, Result};
use clap::{Parser, Subcommand};
use driftboard_core::{ChangeHash, Element};
use driftboard_net::transport_config;
use driftboard_net::{
    ALPN, BoardKey, GOSSIP_ALPN, Gossip, SharedBoard, SyncProtocol, Ticket, connect, join_presence,
    relay_mode,
};
use iroh::{Endpoint, endpoint::presets, protocol::Router};
use tokio::sync::watch::Receiver;

mod store;
use store::Store;

#[derive(Parser)]
#[command(version, about = "driftboard peer")]
struct Cli {
    /// Directory holding this peer's keys and board.
    #[arg(long, env = "DRIFTBOARD_DATA", default_value = "driftboard-data")]
    data: PathBuf,
    /// Use only this relay server instead of the public ones.
    #[arg(long, env = "DRIFTBOARD_RELAY")]
    relay: Option<String>,
    #[command(subcommand)]
    command: Command,
}

#[derive(Subcommand)]
enum Command {
    /// Host the board and print its ticket. Creates the board if needed.
    Serve,
    /// Sync with the peer in a ticket.
    Join {
        ticket: Ticket,
        /// Exit once both sides match instead of staying connected.
        #[arg(long)]
        once: bool,
    },
    /// Create or update an element while offline.
    Put { id: String, json: String },
    /// Print all elements.
    Show,
}

#[tokio::main]
async fn main() -> Result<()> {
    let cli = Cli::parse();
    let store = Store::open(&cli.data)?;
    let board = SharedBoard::new(store.load_board()?);

    match cli.command {
        Command::Put { id, json } => {
            let element: Element = serde_json::from_str(&json).context("expected a JSON object")?;
            board.update(|b| b.upsert(&id, &element))?;
            let bytes = board.lock().save();
            store.save_board(&bytes)?;
        }
        Command::Show => {
            for (id, element) in board.lock().elements()? {
                println!("{id} {}", serde_json::Value::Object(element));
            }
        }
        Command::Serve => run(store, board, None, false, cli.relay).await?,
        Command::Join { ticket, once } => run(store, board, Some(ticket), once, cli.relay).await?,
    }
    Ok(())
}

async fn run(
    store: Store,
    board: SharedBoard,
    join: Option<Ticket>,
    once: bool,
    relay: Option<String>,
) -> Result<()> {
    let key = store.board_key(join.as_ref().map(|t| &t.key))?;
    let endpoint = Endpoint::builder(presets::N0)
        .secret_key(store.node_key()?)
        .transport_config(transport_config())
        .relay_mode(relay_mode(relay.as_deref())?)
        .bind()
        .await?;
    // Taken before accepting peers, so no early change goes unsaved.
    let changes = board.subscribe();
    let saved = board.lock().heads();
    let protocol = SyncProtocol::new(board.clone(), key.clone(), endpoint.id());
    let gossip = Gossip::builder().spawn(endpoint.clone());
    let router = Router::builder(endpoint.clone())
        .accept(ALPN, protocol)
        .accept(GOSSIP_ALPN, gossip.clone())
        .spawn();
    // A hosting node takes part so that it forwards cursors between peers.
    let _presence = if join.is_none() {
        let (sender, mut receiver) = join_presence(&gossip, &endpoint, &key, None).await?;
        tokio::spawn(async move { while receiver.next().await.is_some() {} });
        Some(sender)
    } else {
        None
    };

    // Direct addresses still work if no relay is reachable.
    if tokio::time::timeout(Duration::from_secs(10), endpoint.online())
        .await
        .is_err()
    {
        eprintln!("warning: no relay reachable, using direct addresses only");
    }

    let result = tokio::select! {
        r = network(&endpoint, &board, &key, join.as_ref(), once) => r,
        r = persist(&store, &board, changes, saved) => r,
        r = tokio::signal::ctrl_c() => r.map_err(Into::into),
    };
    router.shutdown().await?;
    let bytes = board.lock().save();
    store.save_board(&bytes)?;
    result
}

async fn network(
    endpoint: &Endpoint,
    board: &SharedBoard,
    key: &BoardKey,
    join: Option<&Ticket>,
    once: bool,
) -> Result<()> {
    let Some(ticket) = join else {
        let print = || {
            println!(
                "ticket (secret): {}",
                Ticket::new(&endpoint.addr(), key.clone())
            );
        };
        print();
        // Browsers can only dial through a relay, which may connect late.
        if endpoint.addr().relay_urls().next().is_none() {
            endpoint.online().await;
            println!("relay connected; browsers need this ticket:");
            print();
        }
        return std::future::pending().await;
    };

    if once {
        let sync = connect(endpoint, ticket.addr(), board, key, true);
        tokio::time::timeout(Duration::from_secs(60), sync)
            .await
            .context("sync timed out")??;
        println!("synced");
        return Ok(());
    }

    let mut delay = Duration::from_secs(1);
    loop {
        let started = std::time::Instant::now();
        if let Err(e) = connect(endpoint, ticket.addr(), board, key, false).await {
            eprintln!("disconnected: {e}");
        }
        if started.elapsed() > Duration::from_secs(60) {
            delay = Duration::from_secs(1);
        }
        tokio::time::sleep(delay).await;
        delay = (delay * 2).min(Duration::from_secs(30));
    }
}

/// Saves the board whenever its history moves.
async fn persist(
    store: &Store,
    board: &SharedBoard,
    mut changes: Receiver<u64>,
    mut saved: Vec<ChangeHash>,
) -> Result<()> {
    loop {
        changes.changed().await?;
        // Coalesce bursts of edits into one write.
        tokio::time::sleep(Duration::from_millis(200)).await;
        changes.borrow_and_update();
        let bytes = {
            let mut b = board.lock();
            let heads = b.heads();
            (heads != saved).then(|| {
                saved = heads;
                b.save()
            })
        };
        if let Some(bytes) = bytes {
            store.save_board(&bytes)?;
        }
    }
}
