'use strict';

const { Router } = require('express');
const bcrypt = require('bcryptjs');
const { requireAuth } = require('../middleware/auth');
const { setFlash } = require('../middleware/flash');
const { passwordError } = require('../utils/validation');

function accountRoutes({ db }) {
  const router = Router();
  const getHash = db.prepare('SELECT password_hash FROM users WHERE id = ?');
  const updatePassword = db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?");

  router.get('/akun', requireAuth, (req, res) => {
    res.render('account', {
      title: 'Akun Saya',
      bodyClass: 'app-page',
      activeNav: 'account',
    });
  });

  router.post('/akun/password', requireAuth, (req, res) => {
    const current = String(req.body.current_password || '');
    const next = String(req.body.new_password || '');
    const confirm = String(req.body.confirm_password || '');
    const row = getHash.get(req.user.id);

    if (!bcrypt.compareSync(current, row.password_hash)) {
      setFlash(req, 'danger', 'Password saat ini tidak sesuai.');
      return res.redirect('/akun');
    }
    const error = passwordError(next);
    if (error) {
      setFlash(req, 'danger', error);
      return res.redirect('/akun');
    }
    if (next !== confirm) {
      setFlash(req, 'danger', 'Konfirmasi password baru tidak sama.');
      return res.redirect('/akun');
    }
    if (next === current) {
      setFlash(req, 'danger', 'Password baru harus berbeda dari password saat ini.');
      return res.redirect('/akun');
    }

    updatePassword.run(bcrypt.hashSync(next, 12), req.user.id);
    setFlash(req, 'success', 'Password berhasil diperbarui.');
    return res.redirect('/akun');
  });

  return router;
}

module.exports = accountRoutes;
