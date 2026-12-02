'use strict';

const { Router } = require('express');
const { requireAuth, requireEditor } = require('../middleware/auth');
const { setFlash } = require('../middleware/flash');
const { normalizeFilters, listTransactions, updateFilteredCategory, allFilteredTransactions, categoryOptions, categoryById, PAGE_SIZE } = require('../services/transactions');
const { exportTransactionsWorkbook, exportTransactionsCsv } = require('../services/files');
const { contentDisposition, backTo } = require('../utils/http');
const { intOrNull } = require('../utils/validation');
const { formatDate } = require('../utils/dates');
const { formatRupiah, formatPlainNumber } = require('../utils/money');
const { SOURCES } = require('../services/importers');

function isInlineRequest(req) {
  return req.get('x-requested-with') === 'XMLHttpRequest' ||
    String(req.get('accept') || '').includes('application/json');
}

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

function buildFilterChips(filters, categories) {
  const chips = [];
  const href = (overrides) => '/transaksi' + searchQuery({ ...filters, ...overrides });

  if (filters.dateFrom || filters.dateTo) {
    const from = filters.dateFrom ? formatDate(filters.dateFrom, { short: true }) : null;
    const to = filters.dateTo ? formatDate(filters.dateTo, { short: true }) : null;
    let label;
    if (from && to) label = `${from} – ${to}`;
    else if (from) label = `Sejak ${from}`;
    else label = `Sampai ${to}`;
    chips.push({ key: 'tanggal', label, href: href({ dateFrom: '', dateTo: '' }) });
  }

  if (filters.source) {
    chips.push({
      key: 'sumber',
      label: SOURCES[filters.source] ? SOURCES[filters.source].short : filters.source,
      href: href({ source: '' }),
    });
  }

  if (filters.untagged) {
    chips.push({
      key: 'kategori',
      label: 'Tanpa kategori',
      tone: 'danger',
      href: href({ untagged: false, categoryId: null }),
    });
  } else if (filters.categoryId) {
    const category = categories.find((item) => item.id === filters.categoryId);
    if (category) {
      chips.push({ key: 'kategori', label: category.name, href: href({ categoryId: null }) });
    }
  }

  if (filters.amountMin !== null || filters.amountMax !== null) {
    let label;
    if (filters.amountMin !== null && filters.amountMax !== null) {
      label = `${formatRupiah(filters.amountMin)} – ${formatRupiah(filters.amountMax)}`;
    } else if (filters.amountMin !== null) {
      label = `≥ ${formatRupiah(filters.amountMin)}`;
    } else {
      label = `≤ ${formatRupiah(filters.amountMax)}`;
    }
    chips.push({ key: 'nominal', label, href: href({ amountMin: null, amountMax: null }) });
  }

  if (filters.notes) {
    const text = filters.notes.length > 28 ? filters.notes.slice(0, 28) + '…' : filters.notes;
    chips.push({ key: 'catatan', label: `Catatan: ${text}`, href: href({ notes: '' }) });
  }

  return chips;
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

    const categories = categoryOptions(db);
    const filterChips = buildFilterChips(filters, categories);

    return res.render('transactions/index', {
      title: 'Transaksi',
      bodyClass: 'app-page',
      activeNav: 'transactions',
      filters,
      rows,
      summary,
      page: currentPage,
      totalPages,
      categories,
      filterChips,
      activeFilterCount: filterChips.length,
      searchQuery: (extra) => searchQuery(filters, extra),
    });
  });

  router.post('/transaksi/kategori-massal', requireEditor, (req, res) => {
    const input = req.body || {};
    const filters = normalizeFilters(input);
    const categoryId = input.category_id ? intOrNull(input.category_id) : null;
    const category = categoryId !== null ? categoryById(db, categoryId) : null;

    if (!category) {
      setFlash(req, 'danger', 'Pilih kategori terlebih dahulu.');
      return res.redirect(backTo(req, '/transaksi'));
    }

    const count = updateFilteredCategory(db, filters, categoryId);
    if (count === 0) {
      setFlash(req, 'info', 'Tidak ada transaksi yang cocok dengan filter.');
      return res.redirect(backTo(req, '/transaksi'));
    }

    const message = `Kategori "${category.name}" diterapkan ke ${formatPlainNumber(count)} transaksi.`;
    setFlash(req, 'success', message);
    return res.redirect(backTo(req, '/transaksi'));
  });

  router.post('/transaksi/:id/catatan', requireEditor, (req, res) => {
    const id = intOrNull(req.params.id);
    const notes = String(req.body.notes || '').trim().slice(0, 500);
    const tx = id ? db.prepare('SELECT id FROM transactions WHERE id = ?').get(id) : null;

  if (!tx) {
    const message = 'Transaksi tidak ditemukan.';
    if (isInlineRequest(req)) return res.status(404).json({ ok: false, message });
    setFlash(req, 'danger', message);
    return res.redirect(backTo(req, '/transaksi'));
  }

  db.prepare('UPDATE transactions SET notes = ? WHERE id = ?').run(notes, id);
  const message = notes ? 'Catatan transaksi disimpan.' : 'Catatan transaksi dihapus.';
  if (isInlineRequest(req)) return res.json({ ok: true, message, notes });
  setFlash(req, 'success', message);
  return res.redirect(backTo(req, '/transaksi'));
  });

  router.post('/transaksi/:id/kategori', requireEditor, (req, res) => {
    const id = intOrNull(req.params.id);
    const categoryId = req.body.category_id ? intOrNull(req.body.category_id) : null;
    const tx = id ? db.prepare('SELECT id FROM transactions WHERE id = ?').get(id) : null;

  if (!tx) {
    const message = 'Transaksi tidak ditemukan.';
    if (isInlineRequest(req)) return res.status(404).json({ ok: false, message });
    setFlash(req, 'danger', message);
    return res.redirect(backTo(req, '/transaksi'));
  }
  const category = categoryId !== null ? categoryById(db, categoryId) : null;
  if (categoryId !== null && !category) {
    const message = 'Kategori tidak ditemukan.';
    if (isInlineRequest(req)) return res.status(422).json({ ok: false, message });
    setFlash(req, 'danger', message);
    return res.redirect(backTo(req, '/transaksi'));
  }

  db.prepare('UPDATE transactions SET category_id = ? WHERE id = ?').run(categoryId, id);
  const message = 'Kategori transaksi diperbarui.';
  if (isInlineRequest(req)) {
    return res.json({ ok: true, message, categoryId, categoryName: category ? category.name : '' });
  }
  setFlash(req, 'success', message);
  return res.redirect(backTo(req, '/transaksi'));
  });

  return router;
}

module.exports = transactionRoutes;