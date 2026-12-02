'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../src/db');
const {
  normalizeFilters,
  listTransactions,
  allFilteredTransactions,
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
