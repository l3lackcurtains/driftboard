use std::time::Duration;

use n0_future::time::Instant;

/// Token bucket: `rate` units per second, up to `burst` stored. Spending past
/// empty is allowed and returns how long the caller should wait, which slows a
/// fast sender through transport flow control instead of dropping a good peer.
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

    /// Spends `cost` and returns how long to wait before reading more.
    pub(crate) fn charge(&mut self, cost: f64, now: Instant) -> Duration {
        let elapsed = now.saturating_duration_since(self.at).as_secs_f64();
        self.at = now;
        self.tokens = (self.tokens + elapsed * self.rate).min(self.burst) - cost;
        if self.tokens >= 0.0 {
            Duration::ZERO
        } else {
            Duration::from_secs_f64(-self.tokens / self.rate)
        }
    }
}

/// Sustained bytes per second a peer may send.
pub(crate) const RATE: f64 = 8.0 * 1024.0 * 1024.0;
/// Larger than a maximum frame plus its charge, so one big first sync passes at once.
pub(crate) const BURST: f64 = 65.0 * 1024.0 * 1024.0;
/// Charged per message, so many tiny messages cannot dodge the limit.
pub(crate) const BASE_COST: f64 = 4096.0;
/// A sender this far over budget is abusive, not just fast: the session ends.
pub(crate) const MAX_WAIT: Duration = Duration::from_secs(30);

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_full_frame_fits_the_burst() {
        let t0 = Instant::now();
        let mut limiter = Limiter::new(RATE, BURST, t0);
        let max_frame = 64.0 * 1024.0 * 1024.0;
        assert_eq!(limiter.charge(BASE_COST + max_frame, t0), Duration::ZERO);
    }

    #[test]
    fn overspending_waits_and_time_refills() {
        let t0 = Instant::now();
        let mut limiter = Limiter::new(100.0, 1000.0, t0);
        assert_eq!(limiter.charge(1000.0, t0), Duration::ZERO);
        assert_eq!(limiter.charge(50.0, t0), Duration::from_millis(500));
        // After the wait the debt is paid.
        assert_eq!(
            limiter.charge(0.0, t0 + Duration::from_millis(500)),
            Duration::ZERO
        );
        // Never stores more than the burst, however long it was idle.
        let wait = limiter.charge(2000.0, t0 + Duration::from_secs(3600));
        assert_eq!(wait, Duration::from_secs(10));
    }

    #[test]
    fn tiny_messages_are_not_free() {
        let t0 = Instant::now();
        let mut limiter = Limiter::new(RATE, BURST, t0);
        let free = (0..100_000)
            .take_while(|_| limiter.charge(BASE_COST, t0).is_zero())
            .count();
        assert!(free < 20_000, "{free}");
    }

    #[test]
    fn a_flood_gets_a_long_wait() {
        let t0 = Instant::now();
        let mut limiter = Limiter::new(RATE, BURST, t0);
        assert!(limiter.charge(2.0 * 1024.0 * 1024.0 * 1024.0, t0) > MAX_WAIT);
    }
}
