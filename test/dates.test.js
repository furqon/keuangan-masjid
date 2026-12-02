'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseDateTime, parseMonth, formatDate, excelSerialToYmd } = require('../src/utils/dates');

test('parseDateTime accepts ISO, Indonesian and bank timestamps', () => {
  assert.deepEqual(parseDateTime('2026-11-30'), { date: '2026-11-30', time: null });
  assert.deepEqual(parseDateTime('2026-11-30 14:07'), { date: '2026-11-30', time: '14:07' });
  assert.deepEqual(parseDateTime('30/11/2026 14:07:12'), { date: '2026-11-30', time: '14:07' });
  assert.deepEqual(parseDateTime('30-11-2026'), { date: '2026-11-30', time: null });
  assert.equal(parseDateTime('31/02/2026'), null);
});

test('parseMonth normalizes month cells to the first day', () => {
  assert.equal(parseMonth('2026-09'), '2026-09-01');
  assert.equal(parseMonth('2026/9'), '2026-09-01');
  assert.equal(parseMonth('2026-13'), null);
});

test('formatDate is stable and independent of server timezone', () => {
  assert.equal(formatDate('2026-11-30'), '30 November 2026');
  assert.equal(formatDate('2026-08-01', { short: true }), '1 Agu 2026');
});

test('excelSerialToYmd converts spreadsheet serial dates', () => {
  assert.equal(excelSerialToYmd(46327), '2026-11-01');
  assert.equal(excelSerialToYmd(46349), '2026-11-23');
});
