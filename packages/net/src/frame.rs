//! `u32` big-endian payload length, 1 byte type, payload.

use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt};

use crate::Error;

pub(crate) const AUTH: u8 = 0x01;
pub(crate) const SYNC: u8 = 0x02;
pub(crate) const MAX_FRAME: usize = 8 * 1024 * 1024;

pub(crate) async fn write<W: AsyncWrite + Unpin>(
    w: &mut W,
    kind: u8,
    payload: &[u8],
) -> Result<(), Error> {
    if payload.len() > MAX_FRAME {
        return Err(Error::Protocol("frame too large"));
    }
    w.write_all(&(payload.len() as u32).to_be_bytes()).await?;
    w.write_all(&[kind]).await?;
    w.write_all(payload).await?;
    w.flush().await?;
    Ok(())
}

/// Reads one frame of the expected type. The length is checked against `max`
/// before anything is allocated.
pub(crate) async fn read<R: AsyncRead + Unpin>(
    r: &mut R,
    kind: u8,
    max: usize,
) -> Result<Vec<u8>, Error> {
    let mut header = [0u8; 5];
    r.read_exact(&mut header).await?;
    let len = u32::from_be_bytes([header[0], header[1], header[2], header[3]]) as usize;
    if len > max {
        return Err(Error::Protocol("frame too large"));
    }
    if header[4] != kind {
        return Err(Error::Protocol("unexpected frame type"));
    }
    let mut payload = vec![0; len];
    r.read_exact(&mut payload).await?;
    Ok(payload)
}
