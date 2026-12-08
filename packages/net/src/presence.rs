//! Ephemeral peer state (cursors) over `iroh-gossip`, encrypted with a key
//! derived from the board key. Never written to the document.

use chacha20poly1305::{
    XChaCha20Poly1305, XNonce,
    aead::{Aead, KeyInit},
};
use iroh::{Endpoint, EndpointAddr, EndpointId, address_lookup::memory::MemoryLookup};
use iroh_gossip::{
    api::{Event, GossipReceiver, GossipSender},
    net::Gossip,
    proto::TopicId,
};
use n0_future::StreamExt;

use crate::{BoardKey, Error};

const NONCE_LEN: usize = 24;
/// Largest application payload.
pub const MAX_PRESENCE: usize = 1024;

#[derive(Clone)]
struct Seal(XChaCha20Poly1305);

impl Seal {
    fn new(key: &BoardKey) -> Self {
        let key = blake3::derive_key("driftboard presence v1", &key.to_bytes());
        Self(XChaCha20Poly1305::new(&key.into()))
    }

    /// `nonce || ciphertext(origin || data)`.
    fn seal(&self, origin: EndpointId, data: &[u8]) -> Result<Vec<u8>, Error> {
        let mut nonce = [0; NONCE_LEN];
        getrandom::fill(&mut nonce).map_err(|_| Error::Protocol("no randomness"))?;
        let plain = [origin.as_bytes().as_slice(), data].concat();
        let sealed = self
            .0
            .encrypt(&XNonce::from(nonce), plain.as_slice())
            .map_err(|_| Error::Protocol("encryption failed"))?;
        Ok([nonce.as_slice(), &sealed].concat())
    }

    /// `None` for anything not sealed with this board's key.
    fn open(&self, message: &[u8]) -> Option<(EndpointId, Vec<u8>)> {
        let (nonce, sealed) = message.split_first_chunk::<NONCE_LEN>()?;
        let plain = self.0.decrypt(&XNonce::from(*nonce), sealed).ok()?;
        let (origin, data) = plain.split_first_chunk::<32>()?;
        Some((EndpointId::from_bytes(origin).ok()?, data.to_vec()))
    }
}

#[derive(Clone)]
pub struct PresenceSender {
    sender: GossipSender,
    seal: Seal,
    origin: EndpointId,
    host: Option<EndpointId>,
}

impl PresenceSender {
    pub async fn send(&self, data: &[u8]) -> Result<(), Error> {
        if data.len() > MAX_PRESENCE {
            return Err(Error::Protocol("presence too large"));
        }
        let message = self.seal.seal(self.origin, data)?;
        self.sender
            .broadcast(message.into())
            .await
            .map_err(|e| Error::Connection(e.to_string()))
    }

    /// Reconnects to the host's swarm after a dropped connection.
    pub async fn rejoin(&self) {
        if let Some(host) = self.host {
            let _ = self.sender.join_peers(vec![host]).await;
        }
    }
}

pub struct PresenceReceiver {
    receiver: GossipReceiver,
    seal: Seal,
}

impl PresenceReceiver {
    /// The next message from a holder of the board key, or `None` when the
    /// subscription ends. The sender id is only as trustworthy as that group.
    pub async fn next(&mut self) -> Option<(EndpointId, Vec<u8>)> {
        while let Some(event) = self.receiver.next().await {
            if let Ok(Event::Received(message)) = event
                && let Some(opened) = self.seal.open(&message.content)
            {
                return Some(opened);
            }
        }
        None
    }
}

/// Subscribes to the board's topic. `host` is `None` for the host itself.
pub async fn join_presence(
    gossip: &Gossip,
    endpoint: &Endpoint,
    key: &BoardKey,
    host: Option<EndpointAddr>,
) -> Result<(PresenceSender, PresenceReceiver), Error> {
    let failed = |e: &dyn std::fmt::Display| Error::Connection(e.to_string());
    let host_id = host.as_ref().map(|h| h.id);
    if let Some(addr) = host {
        // Gossip dials by id, so tell the endpoint where the host is.
        let lookup = MemoryLookup::new();
        lookup.add_endpoint_info(addr);
        endpoint
            .address_lookup()
            .map_err(|e| failed(&e))?
            .add(lookup);
    }
    let (sender, receiver) = gossip
        .subscribe(
            TopicId::from_bytes(key.board_id()),
            host_id.into_iter().collect(),
        )
        .await
        .map_err(|e| failed(&e))?
        .split();
    let seal = Seal::new(key);
    Ok((
        PresenceSender {
            sender,
            seal: seal.clone(),
            origin: endpoint.id(),
            host: host_id,
        },
        PresenceReceiver { receiver, seal },
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    use iroh::SecretKey;

    #[test]
    fn only_the_board_key_opens_a_message() {
        let (a, b) = (BoardKey::generate().unwrap(), BoardKey::generate().unwrap());
        let origin = SecretKey::generate().public();
        let sealed = Seal::new(&a).seal(origin, b"cursor").unwrap();
        assert_eq!(
            Seal::new(&a).open(&sealed),
            Some((origin, b"cursor".to_vec()))
        );
        assert_eq!(Seal::new(&b).open(&sealed), None);
        let mut tampered = sealed.clone();
        *tampered.last_mut().unwrap() ^= 1;
        assert_eq!(Seal::new(&a).open(&tampered), None);
        assert_eq!(Seal::new(&a).open(b"short"), None);
    }
}
