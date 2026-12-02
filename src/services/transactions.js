'use strict';

const { isValidYmd } = require('../utils/dates');

const PAGE_SIZE = 50;

function toPositiveInt(value) {
  const number = Number.parseInt(value, 10);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function normalizeFilters(query = {}) {
  const dateFrom = /^\d{4}-\d{2}-\d{2}$/.test(String(query.dari || '')) &&
    isValidYmd(...String(query.dari).split('-').map(Number))
    ? String(query.dari) : '';
  const dateTo = /^\d{4}-\d{2}-\d{2}$/.test(String(query.sampai || '')) &&
    isValidYmd(...String(query.sampai).split('-').map(Number))
    ? String(query.sampai) : '';
  const amountMin = parseNonNegative(query.nominal_min);
  const amountMax = parseNonNegative(query.nominal_max);
  const categoryRaw = String(query.kategori || '').trim();
  const untagged = query.tanpa_kategori === '1' || query.tanpa_kategori === 'on' || categoryRaw === '__untagged__';

  return {
    q: String(query.q || '').trim().slice(0, 120),
    notes: String(query.catatan || '').trim().slice(0, 120),
    untagged,
    source: ['bsi', 'qris', 'cash'].includes(query.source) ? query.source : '',
    categoryId: untagged ? null : toPositiveInt(categoryRaw),
    dateFrom,
    dateTo,
    amountMin: amountMin !== null && amountMax !== null && amountMin > amountMax ? amountMax : amountMin,
    amountMax: amountMin !== null && amountMax !== null && amountMin > amountMax ? amountMin : amountMax,
  };
}

function parseNonNegative(value) {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const number = Number.parseInt(String(value).replace(/[^\d]/g, ''), 10);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function buildWhere(filters) {
  const clauses = [];
  const params = [];
  if (filters.q) {
    clauses.push('(t.description LIKE ? OR t.counterparty LIKE ? OR t.external_ref LIKE ? OR t.notes LIKE ? OR c.name LIKE ?)');
    const like = `%${filters.q}%`;
    params.push(like, like, like, like, like);
  }
  if (filters.notes) {
    clauses.push('t.notes LIKE ?');
    params.push(`%${filters.notes}%`);
  }
  if (filters.source) {
    clauses.push('t.source = ?');
    params.push(filters.source);
  }
  if (filters.untagged) {
    clauses.push('t.category_id IS NULL');
  }
  if (filters.categoryId) {
    clauses.push(`t.category_id IN (
      SELECT c2.id FROM categories c2
      WHERE c2.id = ? OR substr(c2.name, 1, length((SELECT name FROM categories WHERE id = ?)) + 1)
        = (SELECT name FROM categories WHERE id = ?) || '-'
    )`);
    params.push(filters.categoryId, filters.categoryId, filters.categoryId);
  }
  if (filters.dateFrom) {
    clauses.push('t.tx_date >= ?');
    params.push(filters.dateFrom);
  }
  if (filters.dateTo) {
    clauses.push('t.tx_date <= ?');
    params.push(filters.dateTo);
  }
  if (filters.amountMin !== null) {
    clauses.push('abs(t.amount) >= ?');
    params.push(filters.amountMin);
  }
  if (filters.amountMax !== null) {
    clauses.push('abs(t.amount) <= ?');
    params.push(filters.amountMax);
  }
  return { sql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

function listTransactions(db, filters, { limit = PAGE_SIZE, offset = 0 } = {}) {
  const where = buildWhere(filters);
  const rows = db.prepare(`
    SELECT t.id, t.source, t.tx_date, t.tx_time, t.description, t.counterparty, t.amount,
           t.balance, t.external_ref, t.notes, t.category_id, c.name AS category_name
    FROM transactions t
    LEFT JOIN categories c ON c.id = t.category_id
    ${where.sql}
    ORDER BY t.tx_date DESC, COALESCE(t.tx_time, '') DESC, t.id DESC
    LIMIT ? OFFSET ?
  `).all(...where.params, limit, offset);

  const summary = db.prepare(`
    SELECT COUNT(*) AS count,
           COALESCE(SUM(CASE WHEN t.amount > 0 THEN t.amount ELSE 0 END), 0) AS income,
           COALESCE(SUM(CASE WHEN t.amount < 0 THEN -t.amount ELSE 0 END), 0) AS expense,
           COALESCE(SUM(t.amount), 0) AS net,
           COALESCE(SUM(CASE WHEN t.source = 'bsi' THEN t.amount ELSE 0 END), 0) AS net_bsi,
           COALESCE(SUM(CASE WHEN t.source = 'qris' THEN t.amount ELSE 0 END), 0) AS net_qris,
           COALESCE(SUM(CASE WHEN t.source = 'cash' THEN t.amount ELSE 0 END), 0) AS net_cash
    FROM transactions t
    LEFT JOIN categories c ON c.id = t.category_id
    ${where.sql}
  `).get(...where.params);

  return { rows, summary };
}

function allFilteredTransactions(db, filters) {
  const where = buildWhere(filters);
  return db.prepare(`
    SELECT t.source, t.tx_date, t.tx_time, t.description, t.counterparty, t.external_ref,
           t.notes, t.amount, t.category_id, c.name AS category_name
    FROM transactions t
    LEFT JOIN categories c ON c.id = t.category_id
    ${where.sql}
    ORDER BY t.tx_date ASC, COALESCE(t.tx_time, '') ASC, t.id ASC
  `).all(...where.params);
}

function categoryOptions(db) {
  return db.prepare('SELECT id, name FROM categories ORDER BY name COLLATE NOCASE ASC').all();
}

function categoryById(db, id) {
  return db.prepare('SELECT id, name FROM categories WHERE id = ?').get(id) || null;
}

function updateFilteredCategory(db, filters, categoryId) {
  const where = buildWhere(filters);
  const result = db.prepare(`
    UPDATE transactions
    SET category_id = ?
    WHERE id IN (
      SELECT t.id FROM transactions t
      LEFT JOIN categories c ON c.id = t.category_id
      ${where.sql}
    )
  `).run(categoryId, ...where.params);
  return result.changes;
}

function sourceTotals(db) {
  const rows = db.prepare(`
    SELECT source,
      COUNT(*) AS count,
      COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0) AS income,
      COALESCE(SUM(CASE WHEN amount < 0 THEN -amount ELSE 0 END), 0) AS expense,
      COALESCE(SUM(amount), 0) AS net
    FROM transactions
    GROUP BY source
  `).all();
  const bySource = new Map(rows.map((row) => [row.source, row]));
  return ['bsi', 'qris', 'cash'].map((source) => bySource.get(source) || {
    source,
    count: 0,
    income: 0,
    expense: 0,
    net: 0,
  });
}

function sourceCounts(db) {
  const rows = db.prepare('SELECT source, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total FROM transactions GROUP BY source').all();
  const result = { bsi: { count: 0, total: 0 }, qris: { count: 0, total: 0 }, cash: { count: 0, total: 0 } };
  for (const row of rows) result[row.source] = { count: row.count, total: row.total };
  return result;
}

module.exports = {
  PAGE_SIZE,
  normalizeFilters,
  listTransactions,
  allFilteredTransactions,
  categoryOptions,
  categoryById,
  sourceCounts,
  sourceTotals,
  buildWhere,
  updateFilteredCategory,
};
