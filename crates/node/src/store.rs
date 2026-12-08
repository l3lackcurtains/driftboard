//! Data directory: `board.key`, `node.key`, `board.am`, `lock`. Not encrypted at rest.

use std::{
    fs::{self, File, OpenOptions},
    io::{ErrorKind, Write},
    path::{Path, PathBuf},
};

use anyhow::{Context, Result, anyhow, bail};
use driftboard_core::Board;
use driftboard_net::BoardKey;
use iroh::SecretKey;

pub struct Store {
    dir: PathBuf,
    /// Held for the life of the process so two processes never overwrite each other.
    _lock: File,
}

impl Store {
    pub fn open(dir: &Path) -> Result<Self> {
        fs::create_dir_all(dir).with_context(|| format!("create {}", dir.display()))?;
        let lock = OpenOptions::new()
            .create(true)
            .truncate(false)
            .write(true)
            .open(dir.join("lock"))?;
        if lock.try_lock().is_err() {
            bail!("{} is in use by another process", dir.display());
        }
        Ok(Self {
            dir: dir.to_owned(),
            _lock: lock,
        })
    }

    /// The stored board key. With `expected`, stores it or checks it matches.
    pub fn board_key(&self, expected: Option<&BoardKey>) -> Result<BoardKey> {
        match (self.read_key("board.key")?, expected) {
            (Some(stored), Some(e)) if stored != e.to_bytes() => {
                bail!("data directory belongs to a different board")
            }
            (Some(stored), _) => Ok(BoardKey::from_bytes(stored)),
            (None, expected) => {
                let key = match expected {
                    Some(key) => key.clone(),
                    None => BoardKey::generate()?,
                };
                self.write("board.key", hex::encode(key.to_bytes()).as_bytes())?;
                Ok(key)
            }
        }
    }

    pub fn node_key(&self) -> Result<SecretKey> {
        if let Some(bytes) = self.read_key("node.key")? {
            return Ok(SecretKey::from_bytes(&bytes));
        }
        let key = SecretKey::generate();
        self.write("node.key", hex::encode(key.to_bytes()).as_bytes())?;
        Ok(key)
    }

    pub fn load_board(&self) -> Result<Board> {
        match fs::read(self.dir.join("board.am")) {
            Ok(bytes) => Ok(Board::load(&bytes)?),
            Err(e) if e.kind() == ErrorKind::NotFound => Ok(Board::new()?),
            Err(e) => Err(e.into()),
        }
    }

    pub fn save_board(&self, bytes: &[u8]) -> Result<()> {
        self.write("board.am", bytes)
    }

    fn read_key(&self, name: &str) -> Result<Option<[u8; 32]>> {
        match fs::read_to_string(self.dir.join(name)) {
            Ok(text) => {
                let mut key = [0; 32];
                hex::decode_to_slice(text.trim(), &mut key)
                    .map_err(|_| anyhow!("{name} is corrupt"))?;
                Ok(Some(key))
            }
            Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
            Err(e) => Err(e.into()),
        }
    }

    /// Atomic: a crash leaves the old file or the new one. Owner-only on Unix.
    fn write(&self, name: &str, bytes: &[u8]) -> Result<()> {
        let tmp = self.dir.join(format!("{name}.tmp"));
        let mut options = OpenOptions::new();
        options.create(true).truncate(true).write(true);
        #[cfg(unix)]
        std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
        let mut file = options.open(&tmp)?;
        file.write_all(bytes)?;
        file.sync_all()?;
        drop(file);
        fs::rename(tmp, self.dir.join(name))?;
        Ok(())
    }
}
