use automerge::{
    ActorId, AutoCommit, ChangeHash, ObjId, ObjType, ROOT, ReadDoc, Value as AmValue,
    sync::{self, SyncDoc},
    transaction::{CommitOptions, Transactable},
};
use serde_json::{Map, Value};

use crate::value::{from_scalar, to_scalar};

/// One Excalidraw element as a JSON object.
pub type Element = Map<String, Value>;

const ELEMENTS: &str = "elements";
/// String fields stored as Automerge `Text`, so concurrent typing merges.
const TEXT_FIELDS: [&str; 2] = ["text", "originalText"];

#[derive(Debug, thiserror::Error)]
pub enum Error {
    #[error("automerge: {0}")]
    Automerge(#[from] automerge::AutomergeError),
    #[error("invalid sync message: {0}")]
    SyncMessage(String),
    #[error("document is not a board")]
    NotABoard,
}

pub struct Board {
    doc: AutoCommit,
}

impl Board {
    /// An empty board. Every replica starts from the same genesis change, so
    /// boards created independently share one `elements` map instead of
    /// conflicting over two.
    pub fn new() -> Result<Self, Error> {
        let mut doc = AutoCommit::new();
        doc.set_actor(ActorId::from([0u8; 16]));
        doc.put_object(ROOT, ELEMENTS, ObjType::Map)?;
        doc.commit_with(CommitOptions::default().with_time(0));
        doc.set_actor(ActorId::random());
        Ok(Self { doc })
    }

    pub fn load(bytes: &[u8]) -> Result<Self, Error> {
        let board = Self {
            doc: AutoCommit::load(bytes)?,
        };
        board.elements_id()?;
        Ok(board)
    }

    pub fn save(&mut self) -> Vec<u8> {
        self.doc.save()
    }

    /// A second replica of this board with its own actor id.
    pub fn fork(&mut self) -> Self {
        Self {
            doc: self.doc.fork(),
        }
    }

    pub fn heads(&mut self) -> Vec<ChangeHash> {
        self.doc.get_heads()
    }

    /// Writes only the fields that differ from the document. Fields missing
    /// from `element` are left alone. Deletion is `isDeleted: true`.
    pub fn upsert(&mut self, id: &str, element: &Element) -> Result<(), Error> {
        let elements = self.elements_id()?;
        let target = match self.doc.get(&elements, id)? {
            Some((AmValue::Object(ObjType::Map), obj)) => obj,
            _ => self.doc.put_object(&elements, id, ObjType::Map)?,
        };
        for (field, value) in element {
            match value {
                Value::String(s) if TEXT_FIELDS.contains(&field.as_str()) => {
                    self.write_text(&target, field, s)?
                }
                _ => self.write_scalar(&target, field, value)?,
            }
        }
        self.doc.commit();
        Ok(())
    }

    pub fn element(&self, id: &str) -> Result<Option<Element>, Error> {
        let elements = self.elements_id()?;
        let Some((AmValue::Object(ObjType::Map), obj)) = self.doc.get(&elements, id)? else {
            return Ok(None);
        };
        let mut out = Element::new();
        for field in self.doc.keys(&obj) {
            let value = match self.doc.get(&obj, field.as_str())? {
                Some((AmValue::Object(ObjType::Text), text)) => {
                    Some(Value::String(self.doc.text(&text)?))
                }
                Some((AmValue::Scalar(s), _)) => from_scalar(&s),
                _ => None,
            };
            if let Some(value) = value {
                out.insert(field, value);
            }
        }
        Ok(Some(out))
    }

    /// All elements, including soft-deleted ones, ordered by id.
    pub fn elements(&self) -> Result<Vec<(String, Element)>, Error> {
        let elements = self.elements_id()?;
        let mut out = Vec::new();
        for id in self.doc.keys(&elements) {
            if let Some(element) = self.element(&id)? {
                out.push((id, element));
            }
        }
        Ok(out)
    }

    /// Next message for the peer tracked by `state`, or `None` when in sync.
    pub fn generate_sync_message(&mut self, state: &mut sync::State) -> Option<Vec<u8>> {
        self.doc
            .sync()
            .generate_sync_message(state)
            .map(sync::Message::encode)
    }

    pub fn receive_sync_message(
        &mut self,
        state: &mut sync::State,
        bytes: &[u8],
    ) -> Result<(), Error> {
        let message =
            sync::Message::decode(bytes).map_err(|e| Error::SyncMessage(e.to_string()))?;
        self.doc.sync().receive_sync_message(state, message)?;
        Ok(())
    }

    /// True once the peer tracked by `state` has reported exactly our history.
    pub fn is_synced(&mut self, state: &sync::State) -> bool {
        let mut ours = self.heads();
        ours.sort();
        state.their_heads.as_ref().is_some_and(|theirs| {
            let mut theirs = theirs.clone();
            theirs.sort();
            theirs == ours
        })
    }

    fn elements_id(&self) -> Result<ObjId, Error> {
        match self.doc.get(ROOT, ELEMENTS)? {
            Some((AmValue::Object(ObjType::Map), id)) => Ok(id),
            _ => Err(Error::NotABoard),
        }
    }

    fn write_text(&mut self, obj: &ObjId, field: &str, new: &str) -> Result<(), Error> {
        let text = match self.doc.get(obj, field)? {
            Some((AmValue::Object(ObjType::Text), id)) => id,
            _ => self.doc.put_object(obj, field, ObjType::Text)?,
        };
        if self.doc.text(&text)? != new {
            self.doc.update_text(&text, new)?;
        }
        Ok(())
    }

    fn write_scalar(&mut self, obj: &ObjId, field: &str, value: &Value) -> Result<(), Error> {
        let new = to_scalar(value);
        let unchanged = matches!(
            self.doc.get(obj, field)?,
            Some((AmValue::Scalar(old), _)) if *old == new
        );
        if !unchanged {
            self.doc.put(obj, field, new)?;
        }
        Ok(())
    }
}
