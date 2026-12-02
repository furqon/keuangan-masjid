'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { openDatabase } = require('../src/db');
const { importBuffer } = require('../src/services/importer');

const config = {
  databasePath: ':memory:',
  adminUsername: 'admin',
  adminPassword: 'test-password',
  adminName: 'Test Admin',
  masjidName: 'Masjid Uji',
};

const samples = [
  ['bsi', 'Mutasi_Rekening_7267320742.xls', 159],
  ['qris', 'Agustus-9360000200431079057-MASJID AL HUDA DM3.xlsx', 18],
  ['cash', 'Cash_202609.xlsx', 35],
];

const missingSamples = samples.filter(([, name]) => !fs.existsSync(path.join(__dirname, '..', 'docs', name)));

test('sample files import once and deduplicate on re-upload', {
  skip: missingSamples.length ? 'sample statements are not present in docs/' : false,
}, () => {
  const { db } = openDatabase(config);
  try {
    const user = db.prepare('SELECT id FROM users LIMIT 1').get();
    for (const [source, name, expected] of samples) {
      const buffer = fs.readFileSync(path.join(__dirname, '..', 'docs', name));
      const first = importBuffer(db, { source, buffer, filename: name, userId: user.id });
      assert.equal(first.inserted, expected, source + ' first import');
      assert.equal(first.duplicates, 0, source + ' first duplicates');

      const second = importBuffer(db, { source, buffer, filename: name, userId: user.id });
      assert.equal(second.inserted, 0, source + ' second import');
      assert.equal(second.duplicates, expected, source + ' second duplicates');
    }
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM transactions').get().count, 212);
  } finally {
    db.close();
  }
});