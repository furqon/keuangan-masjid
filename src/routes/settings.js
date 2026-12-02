'use strict';

const { Router } = require('express');
const { requireAdmin } = require('../middleware/auth');
const { setFlash } = require('../middleware/flash');
const { getSetting, setSetting } = require('../db');
const { cleanText } = require('../utils/validation');

function settingsRoutes({ db, config }) {
  const router = Router();

  router.get('/pengaturan', requireAdmin, (req, res) => {
    return res.render('settings/index', {
      title: 'Pengaturan',
      bodyClass: 'app-page',
      activeNav: 'settings',
      masjidNameValue: getSetting(db, 'masjid_name', config.masjidName),
      stats: {
        transactions: db.prepare('SELECT COUNT(*) AS count FROM transactions').get().count,
        categories: db.prepare('SELECT COUNT(*) AS count FROM categories').get().count,
        users: db.prepare('SELECT COUNT(*) AS count FROM users').get().count,
        uploads: db.prepare('SELECT COUNT(*) AS count FROM uploads').get().count,
      },
      databasePath: config.databasePath,
    });
  });

  router.post('/pengaturan', requireAdmin, (req, res) => {
    const name = cleanText(req.body.masjid_name);
    if (name.length < 2 || name.length > 100) {
      setFlash(req, 'danger', 'Nama masjid harus 2-100 karakter.');
      return res.redirect('/pengaturan');
    }
    setSetting(db, 'masjid_name', name);
    setFlash(req, 'success', 'Pengaturan lembaga disimpan.');
    return res.redirect('/pengaturan');
  });

  return router;
}

module.exports = settingsRoutes;
