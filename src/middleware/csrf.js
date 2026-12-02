'use strict';

const crypto = require('node:crypto');

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function newToken() {
  return crypto.randomBytes(32).toString('hex');
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function tokenFromRequest(req) {
  return req.body && typeof req.body._csrf === 'string'
    ? req.body._csrf
    : req.get('x-csrf-token') || '';
}

function csrfTokenMatches(req) {
  return safeEqual(tokenFromRequest(req), req.session && req.session.csrfToken);
}

function csrfFailure(req, res) {
  return res.status(403).render('error', {
    bodyClass: 'error-page',
    title: 'Permintaan kedaluwarsa',
    status: 403,
    message: 'Token keamanan tidak valid. Muat ulang halaman lalu coba lagi.',
  });
}

/**
 * Generate one CSRF token per session and validate classic form posts.
 * Multipart uploads validate the token inside their route, after multer parses the body.
 */
function csrfProtection(req, res, next) {
  if (!req.session.csrfToken) req.session.csrfToken = newToken();
  res.locals.csrfToken = req.session.csrfToken;

  if (!MUTATING.has(req.method)) return next();
  if (req.is('multipart/form-data')) return next();

  if (!csrfTokenMatches(req)) return csrfFailure(req, res);
  return next();
}

/**
 * Assert a parsed multipart upload carries the session token.
 * Express 5 treats a returned Response as "request handled", so the caller
 * checks the boolean result instead of continuing a middleware chain.
 */
function verifyCsrfToken(req, res) {
  if (csrfTokenMatches(req)) return true;
  csrfFailure(req, res);
  return false;
}

function rotateCsrfToken(req) {
  req.session.csrfToken = newToken();
  return req.session.csrfToken;
}

module.exports = { csrfProtection, verifyCsrfToken, rotateCsrfToken, newToken };