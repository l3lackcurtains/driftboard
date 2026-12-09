use std::{fmt, net::SocketAddr, str::FromStr};

use iroh::{EndpointAddr, EndpointId, RelayUrl};

use crate::{BoardKey, Error};

/// `<peer id>|<relay url>|<board key>[|<ip:port>,...]`. Contains the secret key.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Ticket {
    pub peer: EndpointId,
    pub relay: Option<RelayUrl>,
    pub key: BoardKey,
    pub direct: Vec<SocketAddr>,
}

impl Ticket {
    pub fn new(addr: &EndpointAddr, key: BoardKey) -> Self {
        Self {
            peer: addr.id,
            relay: addr.relay_urls().next().cloned(),
            key,
            direct: addr.ip_addrs().copied().collect(),
        }
    }

    pub fn addr(&self) -> EndpointAddr {
        let mut addr = EndpointAddr::new(self.peer);
        if let Some(relay) = &self.relay {
            addr = addr.with_relay_url(relay.clone());
        }
        for ip in &self.direct {
            addr = addr.with_ip_addr(*ip);
        }
        addr
    }
}

impl fmt::Display for Ticket {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let relay = self.relay.as_ref().map(ToString::to_string);
        write!(
            f,
            "{}|{}|{}",
            self.peer,
            relay.unwrap_or_default(),
            hex::encode(self.key.to_bytes())
        )?;
        for (i, ip) in self.direct.iter().enumerate() {
            write!(f, "{}{ip}", if i == 0 { '|' } else { ',' })?;
        }
        Ok(())
    }
}

impl FromStr for Ticket {
    type Err = Error;

    fn from_str(s: &str) -> Result<Self, Error> {
        let mut parts = s.trim().split('|');
        let mut next = || parts.next().ok_or(Error::Ticket);
        let peer = next()?.parse().map_err(|_| Error::Ticket)?;
        let relay = match next()? {
            "" => None,
            url => Some(url.parse().map_err(|_| Error::Ticket)?),
        };
        let mut key = [0; 32];
        hex::decode_to_slice(next()?, &mut key).map_err(|_| Error::Ticket)?;
        let direct = match parts.next() {
            Some(list) => list
                .split(',')
                .map(|a| a.parse().map_err(|_| Error::Ticket))
                .collect::<Result<_, _>>()?,
            None => Vec::new(),
        };
        if parts.next().is_some() {
            return Err(Error::Ticket);
        }
        Ok(Self {
            peer,
            relay,
            key: BoardKey::from_bytes(key),
            direct,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;

    proptest! {
        /// Tickets arrive from links, so any text must parse or fail cleanly.
        #[test]
        fn parsing_never_panics(text in ".{0,200}") {
            let _ = text.parse::<Ticket>();
        }

        #[test]
        fn pipes_and_hex_never_panic(text in "[0-9a-f|,.:/]{0,200}") {
            let _ = text.parse::<Ticket>();
        }
    }
}
