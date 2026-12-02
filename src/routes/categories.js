'use strict';

const { Router } = require('express');
const { requireEditor } = require('../middleware/auth');
const { setFlash } = require('../middleware/flash');
const { categoryError, normalizeCategory, intOrNull } = require('../utils/validation');

function categoryRoutes({ db }) {
  const router = Router();

  const list = db.prepare(`
    SELECT c.id, c.name, c.created_at,
           (SELECT COUNT(*) FROM transactions t WHERE t.category_id = c.id) AS usage_count
    FROM categories c
    ORDER BY c.name COLLATE NOCASE ASC
  `);
  const byId = db.prepare('SELECT id, name FROM categories WHERE id = ?');
  const byName = db.prepare('SELECT id FROM categories WHERE name = ? COLLATE NOCASE');
  const insert = db.prepare("INSERT INTO categories (name) VALUES (?)");

  router.get('/kategori', requireEditor, (req, res) => {
    const stored = list.all();
    const rows = [];
    const seen = new Set();

    // Render one indented row per category, inserting lightweight group rows for
    // parent paths that only exist implicitly in the category names.
    for (const category of stored) {
      const parts = category.name.split('-');
      for (let index = 1; index < parts.length; index += 1) {
        const prefix = parts.slice(0, index).join('-');
        if (seen.has(prefix)) continue;
        seen.add(prefix);
        rows.push({
          type: 'group',
          name: prefix,
          label: parts[index - 1],
          depth: index - 1,
          indentClass: `indent-${Math.min(index - 1, 5)}`,
          usage_count: stored
            .filter((item) => item.name === prefix || item.name.startsWith(`${prefix}-`))
            .reduce((total, item) => total + item.usage_count, 0),
        });
      }
      seen.add(category.name);
      rows.push({
        type: 'category',
        ...category,
        depth: parts.length - 1,
        label: parts[parts.length - 1],
        indentClass: `indent-${Math.min(parts.length - 1, 5)}`,
      });
    }

    return res.render('categories/index', {
      title: 'Kategori',
      bodyClass: 'app-page',
      activeNav: 'categories',
      categories: rows,
      categoryCount: stored.length,
      totalTransactions: db.prepare('SELECT COUNT(*) AS count FROM transactions').get().count,
      untagged: db.prepare('SELECT COUNT(*) AS count FROM transactions WHERE category_id IS NULL').get().count,
    });
  });

  router.post('/kategori', requireEditor, (req, res) => {
    const error = categoryError(req.body.name);
    const name = normalizeCategory(req.body.name || '');
    if (error) {
      setFlash(req, 'danger', error);
      return res.redirect('/kategori');
    }
    if (byName.get(name)) {
      setFlash(req, 'danger', `Kategori "${name}" sudah ada.`);
      return res.redirect('/kategori');
    }
    insert.run(name);
    setFlash(req, 'success', `Kategori "${name}" ditambahkan.`);
    return res.redirect('/kategori');
  });

  router.post('/kategori/:id/ubah', requireEditor, (req, res) => {
    const id = intOrNull(req.params.id);
    const category = id ? byId.get(id) : null;
    if (!category) {
      setFlash(req, 'danger', 'Kategori tidak ditemukan.');
      return res.redirect('/kategori');
    }

    const error = categoryError(req.body.name);
    const newName = normalizeCategory(req.body.name || '');
    if (error) {
      setFlash(req, 'danger', error);
      return res.redirect('/kategori');
    }
    if (newName === category.name) {
      setFlash(req, 'info', 'Tidak ada perubahan pada kategori.');
      return res.redirect('/kategori');
    }
    if (newName.startsWith(`${category.name}-`) || category.name.startsWith(`${newName}-`)) {
      setFlash(req, 'danger', 'Kategori tidak dapat dipindahkan ke dalam atau ke atas dari dirinya sendiri.');
      return res.redirect('/kategori');
    }
    const conflict = byName.get(newName);
    if (conflict && !isInSubtree(db, conflict.id, category.name)) {
      setFlash(req, 'danger', `Kategori "${newName}" sudah ada.`);
      return res.redirect('/kategori');
    }

    const descendants = db.prepare(`
      SELECT id, name FROM categories
      WHERE name = ? COLLATE NOCASE OR substr(name, 1, length(?) + 1) = ? || '-'
    `).all(category.name, category.name, category.name);
    const update = db.prepare("UPDATE categories SET name = ?, updated_at = datetime('now') WHERE id = ?");

    try {
      db.transaction(() => {
        for (const item of descendants) {
          const nextName = newName + item.name.slice(category.name.length);
          update.run(nextName, item.id);
        }
      })();
    } catch (err) {
      if (String(err.code || '').includes('SQLITE_CONSTRAINT')) {
        setFlash(req, 'danger', 'Perubahan kategori berbenturan dengan kategori lain.');
        return res.redirect('/kategori');
      }
      throw err;
    }

    setFlash(req, 'success', `Kategori diperbarui untuk ${descendants.length} tingkat kategori.`);
    return res.redirect('/kategori');
  });

  router.post('/kategori/:id/hapus', requireEditor, (req, res) => {
    const id = intOrNull(req.params.id);
    const category = id ? byId.get(id) : null;
    if (!category) {
      setFlash(req, 'danger', 'Kategori tidak ditemukan.');
      return res.redirect('/kategori');
    }

    const ids = db.prepare(`
      SELECT id FROM categories
      WHERE name = ? COLLATE NOCASE OR substr(name, 1, length(?) + 1) = ? || '-'
    `).all(category.name, category.name, category.name).map((row) => row.id);

    const placeholders = ids.map(() => '?').join(',');
    let untaggedCount = 0;
    db.transaction(() => {
      untaggedCount = db.prepare(`UPDATE transactions SET category_id = NULL WHERE category_id IN (${placeholders})`).run(...ids).changes;
      db.prepare(`DELETE FROM categories WHERE id IN (${placeholders})`).run(...ids);
    })();

    setFlash(req, 'success', `Kategori "${category.name}" dan ${ids.length - 1} subkategori dihapus. ${untaggedCount} transaksi menjadi tanpa kategori.`);
    return res.redirect('/kategori');
  });

  return router;
}

function isInSubtree(db, id, rootName) {
  const row = db.prepare('SELECT name FROM categories WHERE id = ?').get(id);
  if (!row) return false;
  return row.name === rootName || row.name.startsWith(`${rootName}-`);
}

module.exports = categoryRoutes;