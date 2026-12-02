'use strict';

const { Router } = require('express');
const { requireAuth, requireEditor } = require('../middleware/auth');
const { setFlash } = require('../middleware/flash');
const { normalizeFilters, listTransactions, allFilteredTransactions, categoryOptions, categoryById, PAGE_SIZE } = require('../services/transactions');
const { exportTransactionsWorkbook, exportTransactionsCsv } = require('../services/files');
const { contentDisposition, backTo } = require('../utils/http');
const { intOrNull } = require('../utils/validation');

function searchQuery(filters, extra = {}) {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.notes) params.set('catatan', filters.notes);
  if (filters.source) params.set('source', filters.source);
  if (filters.untagged) params.set('kategori', '__untagged__');
  else if (filters.categoryId) params.set('kategori', filters.categoryId);
  if (filters.dateFrom) params.set('dari', filters.dateFrom);
  if (filters.dateTo) params.set('sampai', filters.dateTo);
  if (filters.amountMin !== null) params.set('nominal_min', filters.amountMin);
  if (filters.amountMax !== null) params.set('nominal_max', filters.amountMax);
  for (const [key, value] of Object.entries(extra)) {
    if (value) params.set(key, value);
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

function transactionRoutes({ db }) {
  const router = Router();

  router.get('/transaksi', requireAuth, (req, res) => {
    const filters = normalizeFilters(req.query);
    const page = Math.max(intOrNull(req.query.halaman) || 1, 1);
    const offset = (page - 1) * PAGE_SIZE;

    let { rows, summary } = listTransactions(db, filters, { limit: PAGE_SIZE, offset });
    const totalPages = Math.max(Math.ceil(summary.count / PAGE_SIZE), 1);
    const currentPage = Math.min(page, totalPages);

    if (currentPage !== page) {
      ({ rows } = listTransactions(db, filters, { limit: PAGE_SIZE, offset: (currentPage - 1) * PAGE_SIZE }));
    }

    if (req.query.unduh === 'xlsx' || req.query.unduh === 'csv') {
      const all = allFilteredTransactions(db, filters);
      if (req.query.unduh === 'csv') {
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', contentDisposition('transaksi.csv'));
        return res.send(exportTransactionsCsv(all));
      }
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', contentDisposition('transaksi.xlsx'));
      return res.send(exportTransactionsWorkbook(all));
    }

    return res.render('transactions/index', {
      title: 'Transaksi',
      bodyClass: 'app-page',
      activeNav: 'transactions',
      filters,
      rows,
      summary,
      page: currentPage,
      totalPages,
      categories: categoryOptions(db),
      searchQuery: (extra) => searchQuery(filters, extra),
    });
  });

  router.post('/transaksi/:id/catatan', requireEditor, (req, res) => {
    const id = intOrNull(req.params.id);
    const notes = String(req.body.notes || '').trim().slice(0, 500);
    const tx = id ? db.prepare('SELECT id FROM transactions WHERE id = ?').get(id) : null;

    if (!tx) {
      setFlash(req, 'danger', 'Transaksi tidak ditemukan.');
      return res.redirect(backTo(req, '/transaksi'));
    }

    db.prepare('UPDATE transactions SET notes = ? WHERE id = ?').run(notes, id);
    setFlash(req, 'success', notes ? 'Catatan transaksi disimpan.' : 'Catatan transaksi dihapus.');
    return res.redirect(backTo(req, '/transaksi'));
  });

  router.post('/transaksi/:id/kategori', requireEditor, (req, res) => {
    const id = intOrNull(req.params.id);
    const categoryId = req.body.category_id ? intOrNull(req.body.category_id) : null;
    const tx = id ? db.prepare('SELECT id FROM transactions WHERE id = ?').get(id) : null;

    if (!tx) {
      setFlash(req, 'danger', 'Transaksi tidak ditemukan.');
      return res.redirect(backTo(req, '/transaksi'));
    }
    if (categoryId !== null && !categoryById(db, categoryId)) {
      setFlash(req, 'danger', 'Kategori tidak ditemukan.');
      return res.redirect(backTo(req, '/transaksi'));
    }

    db.prepare('UPDATE transactions SET category_id = ? WHERE id = ?').run(categoryId, id);
    setFlash(req, 'success', 'Kategori transaksi diperbarui.');
    return res.redirect(backTo(req, '/transaksi'));
  });

  return router;
}

module.exports = transactionRoutes;