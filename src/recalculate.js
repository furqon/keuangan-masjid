'use strict';

/**
 * Recalculates per-source balances (BSI, QRIS, cash) from the transactions
 * already stored in the database, grouped by source.
 *
 * The balances shown on /transaksi are aggregated on every request, so this
 * script is read-only: it verifies the stored rows and prints the totals.
 *
 * npm run recalculate
 */

const config = require('./config');
const fs = require('node:fs');
const Database = require('better-sqlite3');
const { sourceTotals } = require('./services/transactions');
const { formatRupiah, formatPlainNumber } = require('./utils/money');

function run() {
  if (!fs.existsSync(config.databasePath)) {
    throw new Error(`Database tidak ditemukan: ${config.databasePath}`);
  }

  const db = new Database(config.databasePath, { readonly: true, fileMustExist: true });

  try {
    const totals = sourceTotals(db);
    console.log(`[recalc] database: ${config.databasePath}`);
    console.log('[recalc] saldo per sumber (diambil ulang dari tabel transactions):');

    for (const item of totals) {
      const label = { bsi: 'BSI', qris: 'QRIS', cash: 'Cash' }[item.source];
      console.log(
        `  ${label.padEnd(10)} ${formatPlainNumber(item.count).padStart(6)} transaksi`
        + ` | masuk ${formatRupiah(item.income).padStart(15)}`
        + ` | keluar ${formatRupiah(item.expense).padStart(15)}`
        + ` | saldo ${formatRupiah(item.net).padStart(15)}`
      );
    }

    const net = totals.reduce((sum, item) => sum + item.net, 0);
    console.log(`  ${'Total'.padEnd(10)} saldo ${formatRupiah(net)}`);
  } finally {
    db.close();
  }
}

run();
