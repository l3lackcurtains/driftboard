//! Browser bindings. Intended to run inside a Web Worker.

use driftboard_core::{Board, Element};
use driftboard_net::{SharedBoard, Ticket, connect};
use iroh::{Endpoint, endpoint::presets};
use tokio::sync::watch;
use wasm_bindgen::prelude::*;

fn js(e: impl std::fmt::Display) -> JsError {
    JsError::new(&e.to_string())
}

#[wasm_bindgen]
pub struct Peer {
    endpoint: Endpoint,
    ticket: Ticket,
    board: SharedBoard,
}

#[wasm_bindgen]
impl Peer {
    /// `saved` is the output of an earlier [`Peer::save`] for the same board.
    pub async fn open(ticket: String, saved: Option<Vec<u8>>) -> Result<Peer, JsError> {
        let ticket: Ticket = ticket.parse().map_err(js)?;
        let board = match saved {
            Some(bytes) => Board::load(&bytes),
            None => Board::new(),
        }
        .map_err(js)?;
        let endpoint = Endpoint::bind(presets::N0).await.map_err(js)?;
        Ok(Peer {
            endpoint,
            ticket,
            board: SharedBoard::new(board),
        })
    }

    /// Syncs with the ticket's peer until the connection drops. The caller retries.
    pub fn sync(&self) -> js_sys::Promise {
        let (endpoint, board) = (self.endpoint.clone(), self.board.clone());
        let (addr, key) = (self.ticket.addr(), self.ticket.key.clone());
        wasm_bindgen_futures::future_to_promise(async move {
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
