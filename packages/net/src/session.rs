use std::{sync::Mutex, time::Duration};

use driftboard_core::SyncState;
use iroh::EndpointId;
use tokio::io::{AsyncRead, AsyncWrite};

use crate::{
    BoardKey, Error, SharedBoard, frame,
    limit::{BASE_COST, BURST, Limiter, MAX_WAIT, RATE},
};

const AUTH_TIMEOUT: Duration = Duration::from_secs(10);
const AUTH_LEN: usize = 64;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Role {
    Dialer,
    Acceptor,
}

impl Role {
    fn tag(self) -> u8 {
        match self {
            Role::Dialer => b'D',
            Role::Acceptor => b'A',
        }
    }

    fn other(self) -> Role {
        match self {
            Role::Dialer => Role::Acceptor,
            Role::Acceptor => Role::Dialer,
        }
    }
}

/// Authenticates, then syncs over an ordered byte stream. `ids` is
/// `(dialer, acceptor)` as authenticated by the transport.
pub async fn run_session<R, W>(
    mut recv: R,
    mut send: W,
    board: &SharedBoard,
    key: &BoardKey,
    role: Role,
    ids: (EndpointId, EndpointId),
    until_synced: bool,
) -> Result<(), Error>
where
    R: AsyncRead + Unpin,
    W: AsyncWrite + Unpin,
{
    n0_future::time::timeout(
        AUTH_TIMEOUT,
        authenticate(&mut recv, &mut send, key, role, ids),
    )
    .await
    .map_err(|_| Error::Auth)??;

    let _peer = board.join(match role {
        Role::Dialer => ids.1,
        Role::Acceptor => ids.0,
    });
    let state = Mutex::new(SyncState::new());
    let lock = || state.lock().unwrap_or_else(|e| e.into_inner());
    let mut changes = board.subscribe();

    let writer = async {
        loop {
            // Mark seen before generating so a concurrent change is not missed.
            changes.borrow_and_update();
            let message = board.lock().generate_sync_message(&mut lock());
            match message {
                Some(message) => frame::write(&mut send, frame::SYNC, &message).await?,
                None => {
                    if changes.changed().await.is_err() {
                        return Ok::<(), Error>(());
                    }
                }
            }
        }
    };

    let reader = async {
        let mut limiter = Limiter::new(RATE, BURST, n0_future::time::Instant::now());
        loop {
            let message = frame::read(&mut recv, frame::SYNC, frame::MAX_FRAME).await?;
            let cost = BASE_COST + message.len() as f64;
            let wait = limiter.charge(cost, n0_future::time::Instant::now());
            if wait > MAX_WAIT {
                return Err(Error::Protocol("rate limit exceeded"));
            }
            if !wait.is_zero() {
                n0_future::time::sleep(wait).await;
            }
            let synced = board.update(|b| {
                let mut state = lock();
                b.receive_sync_message(&mut state, &message)?;
                Ok::<_, Error>(b.is_synced(&state))
            })?;
            if until_synced && synced {
                return Ok::<(), Error>(());
            }
        }
    };

    tokio::select! {
        r = writer => r,
        r = reader => r,
    }
}

/// The dialer proves itself first, so an unauthorised caller learns nothing.
async fn authenticate<R, W>(
    recv: &mut R,
    send: &mut W,
    key: &BoardKey,
    role: Role,
    (dialer, acceptor): (EndpointId, EndpointId),
) -> Result<(), Error>
where
    R: AsyncRead + Unpin,
    W: AsyncWrite + Unpin,
{
    let mut ours = key.board_id().to_vec();
    ours.extend_from_slice(key.proof(role.tag(), dialer, acceptor).as_bytes());
    if role == Role::Dialer {
        frame::write(send, frame::AUTH, &ours).await?;
    }

    let theirs = frame::read(recv, frame::AUTH, AUTH_LEN).await?;
    let Some((board_id, proof)) = theirs.split_first_chunk::<32>() else {
        return Err(Error::Auth);
    };
    let Ok(proof) = <[u8; 32]>::try_from(proof) else {
        return Err(Error::Auth);
    };
    // `blake3::Hash` equality is constant time.
    let expected = key.proof(role.other().tag(), dialer, acceptor);
    if *board_id != key.board_id() || expected != blake3::Hash::from(proof) {
        return Err(Error::Auth);
    }

    if role == Role::Acceptor {
        frame::write(send, frame::AUTH, &ours).await?;
    }
    Ok(())
}
