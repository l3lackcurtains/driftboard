use iroh::EndpointId;

/// The 32-byte capability that grants access to a board.
#[derive(Clone, PartialEq, Eq)]
pub struct BoardKey([u8; 32]);

impl std::fmt::Debug for BoardKey {
    // Never print the key bytes: Debug output ends up in logs, panic messages and
    // test failure output, any of which would leak the board's only secret.
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("BoardKey(..)")
    }
}

impl BoardKey {
    pub fn generate() -> std::io::Result<Self> {
        let mut bytes = [0; 32];
        getrandom::fill(&mut bytes).map_err(|e| std::io::Error::other(e.to_string()))?;
        Ok(Self(bytes))
    }

    pub fn from_bytes(bytes: [u8; 32]) -> Self {
        Self(bytes)
    }

    pub fn to_bytes(&self) -> [u8; 32] {
        self.0
    }

    /// Public identifier, safe to reveal.
    pub fn board_id(&self) -> [u8; 32] {
        blake3::derive_key("driftboard topic v1", &self.0)
    }

    /// Binds knowledge of the key to this role and this pair of peers.
    pub(crate) fn proof(&self, role: u8, dialer: EndpointId, acceptor: EndpointId) -> blake3::Hash {
        let mut hasher = blake3::Hasher::new_keyed(&self.0);
        hasher.update(&[role]);
        hasher.update(dialer.as_bytes());
        hasher.update(acceptor.as_bytes());
        hasher.finalize()
    }
}
