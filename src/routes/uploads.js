'use strict';

const path = require('node:path');
const { Router } = require('express');
const multer = require('multer');
const { requireEditor, requireAdmin } = require('../middleware/auth');
const { verifyCsrfToken } = require('../middleware/csrf');
const { setFlash } = require('../middleware/flash');
const { intOrNull } = require('../utils/validation');
const { SOURCES } = require('../services/importers');
const { importBuffer } = require('../services/importer');
const { sourceCounts } = require('../services/transactions');
const { buildTemplate } = require('../services/files');
const { contentDisposition } = require('../utils/http');

function createUploader(maxBytes) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1, fields: 20 },
    fileFilter(req, file, callback) {
      const extension = path.extname(file.originalname || '').toLowerCase();
      if (!['.xls', '.xlsx', '.html', '.htm'].includes(extension)) {
        return callback(new Error('Format file harus .xls atau .xlsx.'));
      }
      return callback(null, true);
    },
  }).single('file');
}

function sanitizeFilename(name) {
  return String(name || 'upload').replace(/[\r\n"\\/]/g, '_').slice(0, 180);
}

function isKnownSource(value) {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(SOURCES, value);
}

function uploadRoutes({ db, config }) {
  const router = Router();
  const upload = createUploader(config.uploadMaxBytes);
  const recentUploads = db.prepare(`
    SELECT u.id, u.source, u.filename, u.total_rows, u.inserted_rows, u.skipped_rows, u.created_at,
           us.name AS user_name
    FROM uploads u LEFT JOIN users us ON us.id = u.uploaded_by
    ORDER BY u.id DESC LIMIT 25
  `);
  const deleteUpload = db.prepare('DELETE FROM uploads WHERE id = ?');
  const transactionsOfUpload = db.prepare('SELECT COUNT(*) AS count FROM transactions WHERE upload_id = ?');

  router.get('/upload', requireEditor, (req, res) => {
    const activeTab = isKnownSource(req.query.tab) ? req.query.tab : 'bsi';
    return res.render('uploads/index', {
      title: 'Upload Data',
      bodyClass: 'app-page',
      activeNav: 'upload',
      activeTab,
      counts: sourceCounts(db),
      recentUploads: recentUploads.all(),
    });
  });

  function receive(source) {
    return (req, res) => {
      upload(req, res, (uploadError) => {
        if (uploadError) {
          const message = uploadError.code === 'LIMIT_FILE_SIZE'
            ? `Ukuran file maksimal ${Math.round(config.uploadMaxBytes / (1024 * 1024))} MB.`
            : uploadError.message || 'Upload gagal.';
          setFlash(req, 'danger', message);
          return res.redirect(`/upload?tab=${source}`);
        }
        if (!verifyCsrfToken(req, res)) return;
        if (!req.file) {
          setFlash(req, 'danger', 'Pilih file terlebih dahulu.');
          return res.redirect(`/upload?tab=${source}`);
        }

        const filename = sanitizeFilename(req.file.originalname);
        try {
          const result = importBuffer(db, {
            source,
            buffer: req.file.buffer,
            filename,
            userId: req.user.id,
          });
          const parts = [`${result.inserted} transaksi baru ditambahkan`];
          if (result.duplicates > 0) parts.push(`${result.duplicates} duplikat dilewati`);
          if (result.errors && result.errors.length) parts.push(`${result.errors.length} baris perlu diperiksa`);
          setFlash(req, 'success', `Import ${SOURCES[source].label}: ${parts.join(', ')}.`);
          return res.redirect(`/upload?tab=${source}`);
        } catch (parseError) {
          setFlash(req, 'danger', parseError.message || 'File tidak dapat dibaca.');
          return res.redirect(`/upload?tab=${source}`);
        }
      });
    };
  }

  router.post('/upload/bsi', requireEditor, receive('bsi'));
  router.post('/upload/qris', requireEditor, receive('qris'));
  router.post('/upload/cash', requireEditor, receive('cash'));

  // Undo a wrong upload: only the transactions created by that upload are removed.
  router.post('/upload/:id/hapus', requireAdmin, (req, res) => {
    const id = intOrNull(req.params.id);
    const upload = id ? db.prepare('SELECT id, filename, source FROM uploads WHERE id = ?').get(id) : null;
    if (!upload) {
      setFlash(req, 'danger', 'Riwayat unggahan tidak ditemukan.');
      return res.redirect('/upload');
    }
    const { count } = transactionsOfUpload.get(id);
    db.transaction(() => {
      db.prepare('DELETE FROM transactions WHERE upload_id = ?').run(id);
      deleteUpload.run(id);
    })();
    setFlash(req, 'success', `Unggahan "${upload.filename}" dibatalkan, ${count} transaksi dihapus.`);
    return res.redirect(`/upload?tab=${upload.source}`);
  });

  router.get('/upload/template/:source', requireEditor, (req, res) => {
    const { source } = req.params;
    if (!isKnownSource(source)) {
      return res.status(404).render('error', {
        bodyClass: 'error-page',
        title: 'Template tidak ditemukan',
        status: 404,
        message: 'Template yang diminta tidak tersedia.',
      });
    }
    const template = buildTemplate(source);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', contentDisposition(template.filename));
    return res.send(template.buffer);
  });

  return router;
}

module.exports = uploadRoutes;