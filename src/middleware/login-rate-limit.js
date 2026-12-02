'use strict';

const WINDOW_MS = 10 * 60 * 1000;
const MAX_FAILURES = 8;

/** Small in-memory brute-force guard for the login form. */
class LoginRateLimiter {
  constructor({ windowMs = WINDOW_MS, maxFailures = MAX_FAILURES } = {}) {
    this.windowMs = windowMs;
    this.maxFailures = maxFailures;
    this.entries = new Map();
    const timer = setInterval(() => this.cleanup(), this.windowMs);
    timer.unref();
  }

  key(req) {
    const username = String((req.body && req.body.username) || '').trim().toLowerCase();
    return `${req.ip || 'unknown'}|${username}`;
  }

  isBlocked(key) {
    const entry = this.entries.get(key);
    if (!entry) return false;
    if (Date.now() - entry.first > this.windowMs) {
      this.entries.delete(key);
      return false;
    }
    return entry.count >= this.maxFailures;
  }

  fail(key) {
    const now = Date.now();
    const entry = this.entries.get(key);
    if (!entry || now - entry.first > this.windowMs) {
      this.entries.set(key, { count: 1, first: now });
    } else {
      entry.count += 1;
    }
  }

  reset(key) {
    this.entries.delete(key);
  }

  cleanup() {
    const now = Date.now();
    for (const [key, entry] of this.entries) {
      if (now - entry.first > this.windowMs) this.entries.delete(key);
    }
  }
}

module.exports = { LoginRateLimiter };
