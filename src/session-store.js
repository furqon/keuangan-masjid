'use strict';

const session = require('express-session');

/**
 * Session store backed by the app's SQLite database.
 * Keeps express-session usable without an extra external store.
 */
class SqliteSessionStore extends session.Store {
  constructor(db, { cleanupIntervalMs = 60 * 60 * 1000 } = {}) {
    super();
    this.db = db;
    this.getStmt = db.prepare('SELECT sess, expires_at FROM sessions WHERE sid = ?');
    this.upsertStmt = db.prepare(`INSERT INTO sessions (sid, sess, expires_at) VALUES (?, ?, ?)
      ON CONFLICT(sid) DO UPDATE SET sess = excluded.sess, expires_at = excluded.expires_at`);
    this.deleteStmt = db.prepare('DELETE FROM sessions WHERE sid = ?');
    this.touchStmt = db.prepare('UPDATE sessions SET expires_at = ? WHERE sid = ?');
    this.cleanupStmt = db.prepare('DELETE FROM sessions WHERE expires_at < ?');
    this.timer = null;

    this.cleanup();
    if (cleanupIntervalMs > 0) {
      this.timer = setInterval(() => this.cleanup(), cleanupIntervalMs);
      this.timer.unref();
    }
  }

  expiryOf(sess) {
    const expires = sess && sess.cookie && sess.cookie.expires;
    if (expires) return new Date(expires).getTime();
    const maxAge = sess && sess.cookie && sess.cookie.maxAge;
    return Date.now() + (Number.isFinite(maxAge) ? maxAge : 24 * 60 * 60 * 1000);
  }

  get(sid, callback) {
    try {
      const row = this.getStmt.get(sid);
      if (!row) return callback(null, null);
      if (row.expires_at < Date.now()) {
        this.deleteStmt.run(sid);
        return callback(null, null);
      }
      return callback(null, JSON.parse(row.sess));
    } catch (error) {
      return callback(error);
    }
  }

  set(sid, sess, callback) {
    try {
      this.upsertStmt.run(sid, JSON.stringify(sess), this.expiryOf(sess));
      return callback(null);
    } catch (error) {
      return callback(error);
    }
  }

  touch(sid, sess, callback) {
    try {
      this.touchStmt.run(this.expiryOf(sess), sid);
      return callback(null);
    } catch (error) {
      return callback(error);
    }
  }

  destroy(sid, callback) {
    try {
      this.deleteStmt.run(sid);
      return callback(null);
    } catch (error) {
      return callback(error);
    }
  }

  cleanup() {
    try {
      this.cleanupStmt.run(Date.now());
    } catch {
      // Database may be closing during shutdown.
    }
  }

  close() {
    if (this.timer) clearInterval(this.timer);
  }
}

module.exports = { SqliteSessionStore };
