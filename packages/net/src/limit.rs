use n0_future::time::Instant;

/// Token bucket: `rate` units per second, up to `burst` stored.
pub(crate) struct Limiter {
    rate: f64,
    burst: f64,
    tokens: f64,
    at: Instant,
}

impl Limiter {
    pub(crate) fn new(rate: f64, burst: f64, now: Instant) -> Self {
        Self {
            rate,
            burst,
            tokens: burst,
            at: now,
        }
    }

    /// Spends `cost`. False when the bucket is empty, which ends the session.
    pub(crate) fn take(&mut self, cost: f64, now: Instant) -> bool {
        let elapsed = now.saturating_duration_since(self.at).as_secs_f64();
        self.at = now;
        self.tokens = (self.tokens + elapsed * self.rate).min(self.burst);
        if cost > self.tokens {
            return false;
        }
        self.tokens -= cost;
        true
    }
}

/// Sustained bytes per second a peer may send.
pub(crate) const RATE: f64 = 8.0 * 1024.0 * 1024.0;
/// Enough for one maximum frame, so a large first sync is not refused.
pub(crate) const BURST: f64 = 64.0 * 1024.0 * 1024.0;
/// Charged per message, so many tiny messages cannot dodge the limit.
pub(crate) const BASE_COST: f64 = 4096.0;

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use super::*;

    #[test]
    fn refills_over_time_and_refuses_bursts() {
        let t0 = Instant::now();
        let mut limiter = Limiter::new(100.0, 1000.0, t0);
        assert!(limiter.take(1000.0, t0));
        assert!(!limiter.take(1.0, t0));
        assert!(limiter.take(50.0, t0 + Duration::from_millis(500)));
        assert!(!limiter.take(51.0, t0 + Duration::from_millis(500)));
        // Never stores more than the burst.
        assert!(!limiter.take(1001.0, t0 + Duration::from_secs(3600)));
    }

    #[test]
    fn tiny_messages_are_not_free() {
        let t0 = Instant::now();
        let mut limiter = Limiter::new(RATE, BURST, t0);
        let allowed = (0..100_000)
            .take_while(|_| limiter.take(BASE_COST, t0))
            .count();
        assert!(allowed < 20_000, "{allowed}");
    }
}
