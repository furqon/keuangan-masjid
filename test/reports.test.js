'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildTree, flattenTree } = require('../src/services/reports');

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
