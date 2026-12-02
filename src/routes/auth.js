'use strict';

const express = require('express');
const bcrypt = require('bcryptjs');
const { Router } = require('express');
const { rotateCsrfToken } = require('../middleware/csrf');
const { safeRedirect } = require('../utils/http');

function authRoutes({ db, loginLimiter }) {
  const router = Router();
  const findUser = db.prepare('SELECT id, username, name, role, password_hash, must_change_password FROM users WHERE username = ?');

  router.get('/login', (req, res) => {
    if (req.user) return res.redirect('/laporan');
    return res.render('login', {
      title: 'Masuk',
      bodyClass: 'auth-page',
      error: null,
      username: '',
    });
  });

  router.post('/login', (req, res) => {
    const username = String(req.body.username || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const key = loginLimiter.key(req);

    if (loginLimiter.isBlocked(key)) {
      return res.status(429).render('login', {
        title: 'Masuk',
        bodyClass: 'auth-page',
        error: 'Terlalu banyak percobaan masuk. Coba lagi dalam 10 menit.',
        username,
      });
    }

    if (!username || !password) {
      return res.status(400).render('login', {
        title: 'Masuk',
        bodyClass: 'auth-page',
        error: 'Username dan password wajib diisi.',
        username,
      });
    }

    const user = findUser.get(username);
    const valid = user ? bcrypt.compareSync(password, user.password_hash) : false;
    if (!valid) {
      loginLimiter.fail(key);
      return res.status(401).render('login', {
        title: 'Masuk',
        bodyClass: 'auth-page',
        error: 'Username atau password salah.',
        username,
      });
    }

    loginLimiter.reset(key);
    const returnTo = safeRedirect(req.session.returnTo, '/laporan');

    return req.session.regenerate((regenerateError) => {
      if (regenerateError) throw regenerateError;
      req.session.userId = user.id;
      rotateCsrfToken(req);
      return req.session.save((saveError) => {
        if (saveError) throw saveError;
        return res.redirect(user.must_change_password ? '/akun/password' : returnTo);
      });
    });
  });

  router.post('/logout', (req, res, next) => {
    if (!req.session) return res.redirect('/login');
    return req.session.destroy((error) => {
      if (error) return next(error);
      res.clearCookie('masjid.sid');
      return res.redirect('/login');
    });
  });

  return router;
}

module.exports = authRoutes;