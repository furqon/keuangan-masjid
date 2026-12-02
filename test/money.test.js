'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseRupiah, formatRupiah, formatPlainNumber } = require('../src/utils/money');

test('parseRupiah handles Indonesian bank and spreadsheet formats', () => {
  assert.equal(parseRupiah('31,999.00-'), -31999);
  assert.equal(parseRupiah('Rp 1.250.000'), 1250000);
  assert.equal(parseRupiah('(1.250)'), -1250);
  assert.equal(parseRupiah('2.500.000,50'), 2500001);
  assert.equal(parseRupiah('-75000'), -75000);
  assert.equal(parseRupiah(''), null);
  assert.equal(parseRupiah('n/a'), null);
  assert.equal(parseRupiah('not money'), null);
});

test('formatRupiah uses a real minus sign and Indonesian grouping', () => {
  assert.equal(formatRupiah(1234567), 'Rp 1.234.567');
  assert.equal(formatRupiah(-50000), '−Rp 50.000');
  assert.equal(formatRupiah(50000, { sign: true }), '+Rp 50.000');
  assert.equal(formatRupiah(-50000, { sign: true }), '−Rp 50.000');
  assert.equal(formatPlainNumber(212), '212');
});
