'use strict';

const { MONTHS_ID } = require('../utils/dates');

function currentYear() {
  return new Date().getFullYear();
}

function availableYears(db) {
  const rows = db.prepare("SELECT DISTINCT substr(tx_date, 1, 4) AS year FROM transactions WHERE tx_date <> '' ORDER BY year DESC").all();
  const years = rows.map((row) => Number(row.year)).filter((year) => Number.isFinite(year));
  if (!years.length) years.push(currentYear());
  return years;
}

function normalizeYear(db, input) {
  const year = Number.parseInt(input, 10);
  if (Number.isFinite(year) && year >= 1990 && year <= 2200) return year;
  return availableYears(db)[0];
}

function normalizeMonth(input) {
  const month = Number.parseInt(input, 10);
  return Number.isFinite(month) && month >= 1 && month <= 12 ? month : null;
}

// Amounts roll up into implicit parent paths (e.g. "Pemasukan" for
// "Pemasukan-Infaq-Jumat"), so children are summed into every ancestor once.
function buildTree(rows) {
  const root = { children: new Map() };

  function ensurePath(path) {
    const segments = path.split('-');
    let parent = root;
    const chain = [];
    const walked = [];
    for (const segment of segments) {
      walked.push(segment);
      const key = walked.join('-');
      if (!parent.children.has(key)) {
        parent.children.set(key, {
          key,
          label: segment,
          income: 0,
          expense: 0,
          net: 0,
          children: new Map(),
        });
      }
      parent = parent.children.get(key);
      chain.push(parent);
    }
    return chain;
  }

  for (const row of rows) {
    for (const node of ensurePath(row.name)) {
      node.income += row.income;
      node.expense += row.expense;
      node.net += row.income - row.expense;
    }
  }

  function toArray(children) {
    return [...children.values()]
      .sort((a, b) => a.label.localeCompare(b.label, 'id'))
      .map((node) => ({
        key: node.key,
        label: node.label,
        income: node.income,
        expense: node.expense,
        net: node.net,
        children: toArray(node.children),
      }));
  }

  return toArray(root.children);
}

function getCategoryReport(db, year, month = null) {
  const yearText = String(year);
  const monthText = month ? String(month).padStart(2, '0') : null;
  const monthSql = monthText ? 'AND substr(t.tx_date, 6, 2) = ?' : '';
  const params = monthText ? [yearText, monthText] : [yearText];

  const categoryRows = db.prepare(`
    SELECT c.name,
  COALESCE(SUM(CASE WHEN t.amount > 0 THEN t.amount ELSE 0 END), 0) AS income,
  COALESCE(SUM(CASE WHEN t.amount < 0 THEN -t.amount ELSE 0 END), 0) AS expense
  FROM transactions t JOIN categories c ON c.id = t.category_id
    WHERE substr(t.tx_date, 1, 4) = ? ${monthSql}
  GROUP BY c.name
  `).all(...params);

  const untagged = db.prepare(`
    SELECT COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0) AS income,
  COALESCE(SUM(CASE WHEN amount < 0 THEN -amount ELSE 0 END), 0) AS expense,
  COUNT(*) AS count
  FROM transactions
    WHERE substr(tx_date, 1, 4) = ? ${monthText ? 'AND substr(tx_date, 6, 2) = ?' : ''}
  AND category_id IS NULL
  `).get(...params);

  return {
    month: monthText ? Number(monthText) : null,
    categoryTree: buildTree(categoryRows),
    untagged,
  };
}

function getReport(db, year) {
  const yearText = String(year);
  const summary = db.prepare(`
    SELECT COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0) AS income,
  COALESCE(SUM(CASE WHEN amount < 0 THEN -amount ELSE 0 END), 0) AS expense,
  COALESCE(SUM(amount), 0) AS net,
  COUNT(*) AS count
  FROM transactions WHERE substr(tx_date, 1, 4) = ?
  `).get(yearText);

  const monthRows = db.prepare(`
    SELECT substr(tx_date, 6, 2) AS month,
  COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0) AS income,
  COALESCE(SUM(CASE WHEN amount < 0 THEN -amount ELSE 0 END), 0) AS expense,
  COALESCE(SUM(amount), 0) AS net,
  COUNT(*) AS count
  FROM transactions WHERE substr(tx_date, 1, 4) = ?
  GROUP BY month ORDER BY month
  `).all(yearText);
  const byMonth = new Map(monthRows.map((row) => [Number(row.month), row]));

  // The category tree only shows categories that actually moved money this year;
  // empty categories are already listed on the category management page.
  const { categoryTree, untagged } = getCategoryReport(db, year);

  const monthlyCategoryRows = db.prepare(`
    SELECT substr(t.tx_date, 6, 2) AS month, c.name,
  COALESCE(SUM(CASE WHEN t.amount > 0 THEN t.amount ELSE 0 END), 0) AS income,
  COALESCE(SUM(CASE WHEN t.amount < 0 THEN -t.amount ELSE 0 END), 0) AS expense
  FROM transactions t JOIN categories c ON c.id = t.category_id
    WHERE substr(t.tx_date, 1, 4) = ?
  GROUP BY month, c.name
  `).all(yearText);

  const monthlyUntagged = db.prepare(`
    SELECT substr(tx_date, 6, 2) AS month,
  COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0) AS income,
  COALESCE(SUM(CASE WHEN amount < 0 THEN -amount ELSE 0 END), 0) AS expense,
  COUNT(*) AS count
  FROM transactions WHERE substr(tx_date, 1, 4) = ? AND category_id IS NULL
  GROUP BY month
  `).all(yearText);
  const untaggedByMonth = new Map(monthlyUntagged.map((row) => [Number(row.month), row]));

  const categoriesByMonth = new Map();
  for (const row of monthlyCategoryRows) {
    const month = Number(row.month);
    if (!categoriesByMonth.has(month)) categoriesByMonth.set(month, []);
    categoriesByMonth.get(month).push(row);
  }

  let cumulative = 0;
  const months = MONTHS_ID.map((label, index) => {
    const month = index + 1;
    const row = byMonth.get(month) || { income: 0, expense: 0, net: 0, count: 0 };
    cumulative += row.net;
    return {
      number: month,
      label,
      income: row.income,
      expense: row.expense,
      net: row.net,
      count: row.count,
      cumulative,
      tree: buildTree(categoriesByMonth.get(month) || []),
      untagged: untaggedByMonth.get(month) || null,
    };
  });

  return { year, summary, months, categoryTree, untagged, availableYears: availableYears(db) };
}

function flattenTree(nodes, depth = 0, result = []) {
  for (const node of nodes) {
    result.push({
      key: node.key,
      label: node.label,
      depth,
      income: node.income,
      expense: node.expense,
      net: node.net,
    });
    flattenTree(node.children, depth + 1, result);
  }
  return result;
}

module.exports = { getReport, getCategoryReport, availableYears, normalizeYear, normalizeMonth, buildTree, flattenTree };
