'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../src/db');
const {
  normalizeFilters,
  listTransactions,
  allFilteredTransactions,
  updateFilteredCategory,
  sourceTotals,
} = require('../src/services/transactions');
const { exportTransactions } = require('../src/services/files');

const config = {
  databasePath: ':memory:',
  adminUsername: 'admin',
  adminPassword: 'test-password',
  adminName: 'Test Admin',
  masjidName: 'Masjid Uji',
};

function seedTransaction(db, values) {
  db.prepare(`INSERT INTO transactions
    (source, tx_date, tx_time, description, counterparty, amount, external_ref, dedupe_key, notes)
    VALUES (@source, @tx_date, @tx_time, @description, @counterparty, @amount, @external_ref, @dedupe_key, @notes)`)
    .run({
      source: 'cash',
      tx_time: null,
      counterparty: null,
      external_ref: null,
      notes: '',
      ...values,
    });
}

test('normalizeFilters maps the untagged option and note search', () => {
  const untagged = normalizeFilters({ kategori: '__untagged__' });
  assert.equal(untagged.untagged, true);
  assert.equal(untagged.categoryId, null);

  const category = normalizeFilters({ kategori: '12' });
  assert.equal(category.untagged, false);
  assert.equal(category.categoryId, 12);

  const legacy = normalizeFilters({ tanpa_kategori: '1' });
  assert.equal(legacy.untagged, true);

  assert.equal(normalizeFilters({ catatan: '  listrik  ' }).notes, 'listrik');
});

test('summary reports a running balance for each source', () => {
  const { db } = openDatabase(config);
  try {
    seedTransaction(db, { source: 'bsi', tx_date: '2026-11-01', description: 'Infaq transfer', amount: 750000, dedupe_key: 'bsi-1' });
    seedTransaction(db, { source: 'bsi', tx_date: '2026-11-02', description: 'Bayar listrik', amount: -250000, dedupe_key: 'bsi-2' });
    seedTransaction(db, { source: 'qris', tx_date: '2026-11-03', description: 'Infaq QRIS', amount: 120000, dedupe_key: 'qris-1' });
    seedTransaction(db, { source: 'cash', tx_date: '2026-11-04', description: 'Kotak amal', amount: 90000, dedupe_key: 'cash-1' });
    seedTransaction(db, { source: 'cash', tx_date: '2026-11-05', description: 'Beli sapu', amount: -40000, dedupe_key: 'cash-2' });

    const all = listTransactions(db, normalizeFilters({}));
    assert.equal(all.summary.net_bsi, 500000);
    assert.equal(all.summary.net_qris, 120000);
    assert.equal(all.summary.net_cash, 50000);
    assert.equal(all.summary.net_bsi + all.summary.net_qris + all.summary.net_cash, all.summary.net);

    const qrisOnly = listTransactions(db, normalizeFilters({ source: 'qris' }));
    assert.equal(qrisOnly.summary.net_qris, 120000);
    assert.equal(qrisOnly.summary.net_bsi, 0);
    assert.equal(qrisOnly.summary.net_cash, 0);
  } finally {
    db.close();
  }
});

test('source totals recalculate existing transactions grouped by source', () => {
  const { db } = openDatabase(config);
  try {
    seedTransaction(db, { source: 'bsi', tx_date: '2026-11-01', description: 'Infaq', amount: 500000, dedupe_key: 'bsi-total-1' });
    seedTransaction(db, { source: 'bsi', tx_date: '2026-11-02', description: 'Listrik', amount: -100000, dedupe_key: 'bsi-total-2' });
    seedTransaction(db, { source: 'qris', tx_date: '2026-11-03', description: 'QRIS', amount: 120000, dedupe_key: 'qris-total-1' });

    const totals = sourceTotals(db);
    const bySource = Object.fromEntries(totals.map((item) => [item.source, item]));
    assert.deepEqual(bySource.bsi, { source: 'bsi', count: 2, income: 500000, expense: 100000, net: 400000 });
    assert.deepEqual(bySource.qris, { source: 'qris', count: 1, income: 120000, expense: 0, net: 120000 });
    assert.deepEqual(bySource.cash, { source: 'cash', count: 0, income: 0, expense: 0, net: 0 });
  } finally {
    db.close();
  }
});

test('bulk category update only changes transactions matching the filter', () => {
  const { db } = openDatabase(config);
  try {
    seedTransaction(db, { source: 'bsi', tx_date: '2026-11-01', description: 'Infaq Jumat', amount: 500000, dedupe_key: 'bsi-1' });
    seedTransaction(db, { source: 'qris', tx_date: '2026-11-02', description: 'Infaq QRIS', amount: 120000, dedupe_key: 'qris-1' });
    seedTransaction(db, { source: 'cash', tx_date: '2026-11-03', description: 'Beli lampu', amount: -90000, dedupe_key: 'cash-1' });
    db.prepare("INSERT INTO categories (name) VALUES ('Pemasukan-Infaq')").run();
    const categoryId = db.prepare("SELECT id FROM categories WHERE name = 'Pemasukan-Infaq'").get().id;

    const count = updateFilteredCategory(db, normalizeFilters({ q: 'Infaq' }), categoryId);
    assert.equal(count, 2);
    const rows = db.prepare('SELECT description, category_id FROM transactions ORDER BY id').all();
    assert.equal(rows[0].category_id, categoryId);
    assert.equal(rows[1].category_id, categoryId);
    assert.equal(rows[2].category_id, null);
  } finally {
    db.close();
  }
});

test('note and category filters narrow the transaction list', () => {
  const { db } = openDatabase(config);
  try {
    seedTransaction(db, {
      tx_date: '2026-11-01',
      description: 'Infaq Jumat',
      amount: 500000,
      dedupe_key: 'cash-1',
      notes: 'Setoran kotak amal pekan pertama',
    });
    seedTransaction(db, {
      tx_date: '2026-11-02',
      description: 'Bayar listrik',
      amount: -250000,
      dedupe_key: 'cash-2',
      notes: 'Tagihan bulan Oktober',
    });

    const byNote = listTransactions(db, normalizeFilters({ catatan: 'kotak amal' }));
    assert.equal(byNote.summary.count, 1);
    assert.equal(byNote.rows[0].description, 'Infaq Jumat');

    const untagged = listTransactions(db, normalizeFilters({ kategori: '__untagged__' }));
    assert.equal(untagged.summary.count, 2);

    db.prepare("INSERT INTO categories (name) VALUES ('Pemasukan-Infaq')").run();
    const categoryId = db.prepare("SELECT id FROM categories WHERE name = 'Pemasukan-Infaq'").get().id;
    db.prepare('UPDATE transactions SET category_id = ? WHERE description = ?').run(categoryId, 'Infaq Jumat');

    const tagged = listTransactions(db, normalizeFilters({ kategori: String(categoryId) }));
    assert.equal(tagged.summary.count, 1);
    assert.equal(tagged.rows[0].notes, 'Setoran kotak amal pekan pertama');

    const all = allFilteredTransactions(db, normalizeFilters({ catatan: 'Tagihan' }));
    assert.equal(all.length, 1);
    assert.ok('notes' in all[0]);

    const exported = exportTransactions(all);
    assert.ok(exported.headers.includes('Catatan'));
    assert.equal(exported.body[0][6], 'Tagihan bulan Oktober');
  } finally {
    db.close();
  }
});
