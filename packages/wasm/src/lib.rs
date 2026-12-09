//! Browser bindings. Intended to run inside a Web Worker.

use driftboard_core::{Board, Element};
use driftboard_net::{ALPN, BoardKey, SharedBoard, SyncProtocol, Ticket, connect, relay_mode};
use driftboard_net::{
    GOSSIP_ALPN, Gossip, PresenceReceiver, PresenceSender, join_presence, transport_config,
};
use iroh::{Endpoint, EndpointAddr, SecretKey, endpoint::presets, protocol::Router};
use tokio::sync::watch;
use wasm_bindgen::prelude::*;

fn js(e: impl std::fmt::Display) -> JsError {
    JsError::new(&e.to_string())
}

#[wasm_bindgen]
pub struct Peer {
    router: Router,
    /// The peer to dial. `None` when this peer hosts the board.
    remote: Option<EndpointAddr>,
    key: BoardKey,
    board: SharedBoard,
    presence: PresenceSender,
    incoming: Option<PresenceReceiver>,
}

#[wasm_bindgen]
impl Peer {
    /// Without a `ticket`, creates a new board hosted here. A ticket naming our
    /// own `secret` resumes hosting. `saved` is output of an earlier [`Peer::save`].
    /// `relay` replaces the default relay servers with one self-hosted server.
    pub async fn open(
        ticket: Option<String>,
        secret: Vec<u8>,
        saved: Option<Vec<u8>>,
        relay: Option<String>,
    ) -> Result<Peer, JsError> {
        let secret: [u8; 32] = secret
            .try_into()
            .map_err(|_| js("secret must be 32 bytes"))?;
        let ticket: Option<Ticket> = ticket.map(|t| t.parse()).transpose().map_err(js)?;
        let board = match saved {
            Some(bytes) => Board::load(&bytes),
            None => Board::new(),
        }
        .map_err(js)?;
        let board = SharedBoard::new(board);
        let endpoint = Endpoint::builder(presets::N0)
            .secret_key(SecretKey::from_bytes(&secret))
            .transport_config(transport_config())
            .relay_mode(relay_mode(relay.as_deref()).map_err(js)?)
            .bind()
            .await
            .map_err(js)?;
        let key = match &ticket {
            Some(t) => t.key.clone(),
            None => BoardKey::generate().map_err(js)?,
        };
        let remote = ticket.filter(|t| t.peer != endpoint.id()).map(|t| t.addr());
        let protocol = SyncProtocol::new(board.clone(), key.clone(), endpoint.id());
        let gossip = Gossip::builder().spawn(endpoint.clone());
        let router = Router::builder(endpoint)
            .accept(ALPN, protocol)
            .accept(GOSSIP_ALPN, gossip.clone())
            .spawn();
        let (presence, incoming) = join_presence(&gossip, router.endpoint(), &key, remote.clone())
            .await
            .map_err(js)?;
        Ok(Peer {
            router,
            remote,
            key,
            board,
            presence,
            incoming: Some(incoming),
        })
    }

    pub fn is_host(&self) -> bool {
        self.remote.is_none()
    }

    /// The ticket to share: the host's address and the board key.
    pub fn ticket(&self) -> String {
        let addr = match &self.remote {
            Some(addr) => addr.clone(),
            None => self.router.endpoint().addr(),
        };
        let mut ticket = Ticket::new(&addr, self.key.clone());
        // IP addresses are useless to browsers and should not be in links.
        ticket.direct.clear();
        ticket.to_string()
    }

    /// This peer's public id.
    pub fn id(&self) -> String {
        self.router.endpoint().id().to_string()
    }

    /// Open sync connections as a JSON array.
    pub fn links(&self) -> String {
        let links: Vec<_> = self
            .board
            .links()
            .into_iter()
            .map(|l| {
                serde_json::json!({
                    "peer": l.peer.to_string(),
                    "relayed": l.relayed,
                    "rtt": l.rtt_ms,
                })
            })
            .collect();
        serde_json::Value::from(links).to_string()
    }

    /// Resolves once a relay is connected. Until then [`Peer::ticket`] has no
    /// relay address, and browsers cannot dial it.
    pub fn online(&self) -> js_sys::Promise {
        let endpoint = self.router.endpoint().clone();
        wasm_bindgen_futures::future_to_promise(async move {
            endpoint.online().await;
            Ok(JsValue::UNDEFINED)
        })
    }

    /// Broadcasts short-lived state, such as a cursor, to the other peers.
    pub fn send_presence(&self, data: String) -> js_sys::Promise {
        let presence = self.presence.clone();
        wasm_bindgen_futures::future_to_promise(async move {
            presence
                .send(data.as_bytes())
                .await
                .map_err(|e| JsValue::from(js(e)))?;
            Ok(JsValue::UNDEFINED)
        })
    }

    /// Incoming presence. Available once.
    pub fn presence(&mut self) -> Option<Presence> {
        self.incoming.take().map(Presence)
    }

    /// Open sync sessions.
    pub fn peers(&self) -> Counter {
        Counter(self.board.peers())
    }

    /// Syncs with the host until the connection drops. The caller retries.
    /// Not for hosts, which only accept.
    pub fn sync(&self) -> js_sys::Promise {
        let (endpoint, board) = (self.router.endpoint().clone(), self.board.clone());
        let (remote, key) = (self.remote.clone(), self.key.clone());
        let presence = self.presence.clone();
        wasm_bindgen_futures::future_to_promise(async move {
            let addr = remote.ok_or_else(|| JsValue::from(js("hosts do not dial")))?;
            presence.rejoin().await;
            connect(&endpoint, addr, &board, &key, false)
                .await
                .map_err(|e| JsValue::from(js(e)))?;
            Ok(JsValue::UNDEFINED)
        })
    }

    /// Writes the changed fields of one element, given as a JSON object.
    pub fn upsert(&self, id: &str, json: &str) -> Result<(), JsError> {
        let element: Element = serde_json::from_str(json).map_err(js)?;
        self.board.update(|b| b.upsert(id, &element)).map_err(js)
    }

    /// All elements as a JSON object keyed by id.
    pub fn elements(&self) -> Result<String, JsError> {
        let elements: serde_json::Map<String, serde_json::Value> = self
            .board
            .lock()
            .elements()
            .map_err(js)?
            .into_iter()
            .map(|(id, element)| (id, element.into()))
            .collect();
        serde_json::to_string(&elements).map_err(js)
    }

    pub fn save(&self) -> Vec<u8> {
        self.board.lock().save()
    }

    /// A stream of change notifications, local and remote.
    pub fn changes(&self) -> Changes {
        Changes(self.board.subscribe())
    }
}

#[wasm_bindgen]
pub struct Changes(watch::Receiver<u64>);

#[wasm_bindgen]
impl Changes {
    /// Resolves after the next change; false once the peer is gone.
    pub async fn next(&mut self) -> bool {
        self.0.changed().await.is_ok()
    }
}

#[wasm_bindgen]
pub struct Counter(watch::Receiver<usize>);

#[wasm_bindgen]
impl Counter {
    /// Resolves with the count after it changes; `undefined` once the peer is gone.
    pub async fn next(&mut self) -> Option<usize> {
        self.0.changed().await.ok()?;
        Some(*self.0.borrow_and_update())
    }
}

#[wasm_bindgen]
pub struct Presence(PresenceReceiver);

#[wasm_bindgen]
impl Presence {
    /// The next message as `[peer id, data]` JSON.
    pub async fn next(&mut self) -> Option<String> {
        let (origin, data) = self.0.next().await?;
        let data = String::from_utf8_lossy(&data).into_owned();
        serde_json::to_string(&(origin.to_string(), data)).ok()
    }
}
