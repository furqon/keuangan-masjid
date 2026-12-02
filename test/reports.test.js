'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../src/db');
const XLSX = require('xlsx');
const {
  buildTree,
  flattenTree,
  getCategoryReport,
  getReport,
  normalizeMonth,
} = require('../src/services/reports');
const { allFilteredTransactions, normalizeFilters } = require('../src/services/transactions');
const { exportReportWorkbook } = require('../src/services/files');

const config = {
  databasePath: ':memory:',
  adminUsername: 'admin',
  adminPassword: 'test-password',
  adminName: 'Test Admin',
  masjidName: 'Masjid Uji',
};

function seedTransaction(db, values) {
  db.prepare(`INSERT INTO transactions
    (source, tx_date, tx_time, description, counterparty, amount, external_ref, dedupe_key, notes, category_id)
    VALUES (@source, @tx_date, @tx_time, @description, @counterparty, @amount, @external_ref, @dedupe_key, @notes, @category_id)`)
    .run({
      source: 'cash',
      tx_time: null,
      counterparty: null,
      external_ref: null,
      notes: '',
      category_id: null,
      ...values,
    });
}

test('category tree rolls child amounts up into implicit parents', () => {
  const tree = buildTree([
    { name: 'Pemasukan-Infaq-Jumat', income: 100000, expense: 0 },
    { name: 'Pemasukan-QRIS', income: 25000, expense: 0 },
    { name: 'Pengeluaran-Operasional-Listrik', income: 0, expense: 40000 },
  ]);

  const income = tree.find((node) => node.key === 'Pemasukan');
  assert.equal(income.income, 125000);
  assert.equal(income.children.length, 2);

  const infaq = income.children.find((node) => node.key === 'Pemasukan-Infaq');
  assert.equal(infaq.income, 100000);
  assert.equal(infaq.children[0].label, 'Jumat');

  const flat = flattenTree(tree);
  assert.equal(flat.find((node) => node.key === 'Pengeluaran').expense, 40000);
  assert.equal(flat.find((node) => node.key === 'Pengeluaran-Operasional-Listrik').depth, 2);
});

test('normalizeMonth accepts 1-12 and treats the rest as all months', () => {
  assert.equal(normalizeMonth('1'), 1);
  assert.equal(normalizeMonth('12'), 12);
  assert.equal(normalizeMonth(7), 7);
  assert.equal(normalizeMonth('13'), null);
  assert.equal(normalizeMonth('0'), null);
  assert.equal(normalizeMonth(''), null);
  assert.equal(normalizeMonth(undefined), null);
});

test('category report can be narrowed to a single month', () => {
  const { db } = openDatabase(config);
  try {
    const incomeId = db.prepare("INSERT INTO categories (name) VALUES ('Pemasukan-Infaq')").run().lastInsertRowid;
    const expenseId = db.prepare("INSERT INTO categories (name) VALUES ('Pengeluaran-Listrik')").run().lastInsertRowid;

    seedTransaction(db, { tx_date: '2026-01-05', description: 'Infaq Januari', amount: 100000, dedupe_key: 'cash-jan', category_id: incomeId });
    seedTransaction(db, { tx_date: '2026-02-05', description: 'Infaq Februari', amount: 250000, dedupe_key: 'cash-feb', category_id: incomeId });
    seedTransaction(db, { tx_date: '2026-02-10', description: 'Listrik Februari', amount: -40000, dedupe_key: 'cash-listrik', category_id: expenseId });
    seedTransaction(db, { tx_date: '2026-02-11', description: 'Biaya tanpa kategori', amount: -5000, dedupe_key: 'cash-untagged' });

    const annual = getCategoryReport(db, 2026);
    assert.equal(annual.month, null);
    assert.equal(annual.categoryTree.find((node) => node.key === 'Pemasukan').income, 350000);
    assert.equal(annual.untagged.count, 1);
    assert.equal(annual.untagged.expense, 5000);

    const february = getCategoryReport(db, 2026, 2);
    assert.equal(february.month, 2);
    assert.equal(february.categoryTree.find((node) => node.key === 'Pemasukan').income, 250000);
    assert.equal(february.categoryTree.find((node) => node.key === 'Pengeluaran').expense, 40000);
    assert.equal(february.untagged.count, 1);

    const january = getCategoryReport(db, 2026, 1);
    assert.equal(january.categoryTree.find((node) => node.key === 'Pemasukan').income, 100000);
    assert.equal(january.categoryTree.some((node) => node.key === 'Pengeluaran'), false);
    assert.equal(january.untagged.count, 0);
  } finally {
    db.close();
  }
});

function readSheet(buffer, name) {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  return XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1, blankrows: false });
}

test('monthly workbook export only carries the selected month', () => {
  const { db } = openDatabase(config);
  try {
    const incomeId = db.prepare("INSERT INTO categories (name) VALUES ('Pemasukan-Infaq')").run().lastInsertRowid;
    seedTransaction(db, { tx_date: '2026-01-05', description: 'Infaq Januari', amount: 100000, dedupe_key: 'cash-jan', category_id: incomeId });
    seedTransaction(db, { tx_date: '2026-02-05', description: 'Infaq Februari', amount: 250000, dedupe_key: 'cash-feb', category_id: incomeId });
    seedTransaction(db, { tx_date: '2026-02-11', description: 'Biaya tanpa kategori', amount: -5000, dedupe_key: 'cash-untagged' });

    const report = getReport(db, 2026);
    const february = report.months[1];
    const scoped = {
      year: 2026,
      summary: { income: february.income, expense: february.expense, net: february.net, count: february.count },
      months: [february],
      categoryTree: february.tree,
      untagged: february.untagged,
    };
    const transactions = allFilteredTransactions(db, normalizeFilters({ dari: '2026-02-01', sampai: '2026-02-28' }));
    const buffer = exportReportWorkbook(scoped, transactions, flattenTree(february.tree), {
      monthly: true,
      periodLabel: 'Februari 2026',
    });

    const summary = readSheet(buffer, 'Ringkasan Bulanan');
    assert.deepEqual(summary[2], ['Periode', 'Februari 2026', '', '']);
    assert.deepEqual(summary[4], ['Februari', 250000, 5000, 245000]);
    assert.equal(summary.some((row) => row[0] === 'Januari'), false);

    const category = readSheet(buffer, 'Rekap Kategori');
    assert.deepEqual(category[1], ['Bulan', 'Februari 2026', '', '']);
    assert.equal(category.some((row) => String(row[0]).trim() === '(Tanpa kategori)'), true);

    const rows = readSheet(buffer, 'Transaksi');
    assert.equal(rows.length, 3, 'header plus the two February transactions');
  } finally {
    db.close();
  }
});
