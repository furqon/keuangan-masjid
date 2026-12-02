'use strict';

const { Router } = require('express');
const bcrypt = require('bcryptjs');
const { requireAdmin } = require('../middleware/auth');
const { setFlash } = require('../middleware/flash');
const { usernameError, nameError, passwordError, roleError, cleanText, intOrNull } = require('../utils/validation');

function userRoutes({ db }) {
  const router = Router();

  const list = db.prepare(`
    SELECT u.id, u.username, u.name, u.role, u.must_change_password, u.created_at,
           (SELECT COUNT(*) FROM uploads up WHERE up.uploaded_by = u.id) AS upload_count
    FROM users u ORDER BY CASE u.role WHEN 'admin' THEN 0 WHEN 'editor' THEN 1 ELSE 2 END, u.name COLLATE NOCASE
  `);
  const byId = db.prepare('SELECT id, username, name, role FROM users WHERE id = ?');
  const adminCount = () => db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'").get();

  router.get('/pengguna', requireAdmin, (req, res) => {
    return res.render('users/index', {
      title: 'Pengguna',
      bodyClass: 'app-page',
      activeNav: 'users',
      users: list.all(),
    });
  });

  router.post('/pengguna', requireAdmin, (req, res) => {
    const username = cleanText(req.body.username).toLowerCase();
    const name = cleanText(req.body.name);
    const password = String(req.body.password || '');
    const role = String(req.body.role || 'user');

    const error = usernameError(username) || nameError(name) || passwordError(password) || roleError(role);
    if (error) {
      setFlash(req, 'danger', error);
      return res.redirect('/pengguna');
    }
    if (db.prepare('SELECT id FROM users WHERE username = ?').get(username)) {
      setFlash(req, 'danger', 'Username sudah digunakan.');
      return res.redirect('/pengguna');
    }

    db.prepare('INSERT INTO users (username, name, password_hash, role, must_change_password) VALUES (?, ?, ?, ?, 1)')
      .run(username, name, bcrypt.hashSync(password, 12), role);
    setFlash(req, 'success', `Pengguna "${name}" berhasil ditambahkan.`);
    return res.redirect('/pengguna');
  });

  router.post('/pengguna/:id/ubah', requireAdmin, (req, res) => {
    const id = intOrNull(req.params.id);
    const user = id ? byId.get(id) : null;
    if (!user) {
      setFlash(req, 'danger', 'Pengguna tidak ditemukan.');
      return res.redirect('/pengguna');
    }

    const name = cleanText(req.body.name);
    const role = String(req.body.role || user.role);
    const error = nameError(name) || roleError(role);
    if (error) {
      setFlash(req, 'danger', error);
      return res.redirect('/pengguna');
    }
    if (user.role === 'admin' && role !== 'admin' && adminCount().count <= 1) {
      setFlash(req, 'danger', 'Tidak dapat menurunkan peran administrator terakhir.');
      return res.redirect('/pengguna');
    }

    db.prepare("UPDATE users SET name = ?, role = ?, updated_at = datetime('now') WHERE id = ?").run(name, role, id);
    setFlash(req, 'success', `Pengguna "${name}" diperbarui.`);
    return res.redirect('/pengguna');
  });

  router.post('/pengguna/:id/password', requireAdmin, (req, res) => {
    const id = intOrNull(req.params.id);
    const user = id ? byId.get(id) : null;
    if (!user) {
      setFlash(req, 'danger', 'Pengguna tidak ditemukan.');
      return res.redirect('/pengguna');
    }
    const password = String(req.body.password || '');
    const error = passwordError(password);
    if (error) {
      setFlash(req, 'danger', error);
      return res.redirect('/pengguna');
    }
    db.prepare("UPDATE users SET password_hash = ?, must_change_password = 1, updated_at = datetime('now') WHERE id = ?")
    .run(bcrypt.hashSync(password, 12), id);
    setFlash(req, 'success', `Password "${user.name}" berhasil direset. Pengguna wajib mengganti password saat masuk.`);
    return res.redirect('/pengguna');
  });

  router.post('/pengguna/:id/hapus', requireAdmin, (req, res) => {
    const id = intOrNull(req.params.id);
    const user = id ? byId.get(id) : null;
    if (!user) {
      setFlash(req, 'danger', 'Pengguna tidak ditemukan.');
      return res.redirect('/pengguna');
    }
    if (id === req.user.id) {
      setFlash(req, 'danger', 'Anda tidak dapat menghapus akun yang sedang digunakan.');
      return res.redirect('/pengguna');
    }
    if (user.role === 'admin' && adminCount().count <= 1) {
      setFlash(req, 'danger', 'Tidak dapat menghapus administrator terakhir.');
      return res.redirect('/pengguna');
    }

    db.prepare('DELETE FROM users WHERE id = ?').run(id);
    setFlash(req, 'success', `Pengguna "${user.name}" dihapus.`);
    return res.redirect('/pengguna');
  });

  return router;
}

module.exports = userRoutes;
