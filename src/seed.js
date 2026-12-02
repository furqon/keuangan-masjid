'use strict';

/**
 * Seeds a local demo database from the sample statements in docs/.
 * Safe to re-run: imports are de-duplicated and categories are upserted.
 *
 *   npm run seed
 *   npm run seed -- --reset   (deletes local transactions/uploads first)
 */

const fs = require('node:fs');
const path = require('node:path');
const config = require('./config');
const { openDatabase } = require('./db');
const { importBuffer } = require('./services/importer');
const { SOURCES } = require('./services/importers');

const SAMPLES = [
  { source: 'bsi', file: 'Mutasi_Rekening_7267320742.xls' },
  { source: 'qris', file: 'Agustus-9360000200431079057-MASJID AL HUDA DM3.xlsx' },
  { source: 'cash', file: 'Cash_202609.xlsx' },
];

const CATEGORIES = [
  'Pemasukan-Infaq-Jumat',
  'Pemasukan-Infaq-Harian',
  'Pemasukan-Donasi',
  'Pemasukan-QRIS',
  'Pengeluaran-Operasional-Listrik',
  'Pengeluaran-Operasional-Kebersihan',
  'Pengeluaran-Operasional-Internet',
  'Pengeluaran-Kegiatan-Pengajian',
  'Pengeluaran-Kegiatan-Santunan',
  'Pengeluaran-Pemeliharaan',
];

function categoryId(db, name) {
  const row = db.prepare('SELECT id FROM categories WHERE name = ?').get(name);
  return row ? row.id : null;
}

function run() {
  const { db, seededAdmin } = openDatabase(config);
  if (seededAdmin) {
    console.log(`[seed] akun admin dibuat: ${seededAdmin.username} / ${seededAdmin.password}`);
  }

  if (process.argv.includes('--reset')) {
    db.exec('DELETE FROM transactions; DELETE FROM uploads;');
    console.log('[seed] transaksi dan riwayat upload lama dihapus.');
  }

  for (const name of CATEGORIES) {
    db.prepare('INSERT OR IGNORE INTO categories (name) VALUES (?)').run(name);
  }

  const admin = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").get();
  const userId = admin ? admin.id : null;

  for (const sample of SAMPLES) {
    const filePath = path.join(config.rootDir, 'docs', sample.file);
    if (!fs.existsSync(filePath)) {
      console.warn(`[seed] file contoh tidak ditemukan, dilewati: ${sample.file}`);
      continue;
    }
    const result = importBuffer(db, {
      source: sample.source,
      buffer: fs.readFileSync(filePath),
      filename: sample.file,
      userId,
    });
    console.log(`[seed] ${SOURCES[sample.source].label}: ${result.inserted} baru, ${result.skipped} dilewati`);
  }

  const assign = (source, category, extra = '') => {
    const id = categoryId(db, category);
    if (!id) return 0;
    const result = db.prepare(`UPDATE transactions SET category_id = ?
      WHERE source = ? AND category_id IS NULL ${extra}`).run(id, source);
    return result.changes;
  };

  let tagged = 0;
  tagged += assign('qris', 'Pemasukan-QRIS');
  tagged += assign('cash', 'Pemasukan-Infaq-Harian', 'AND amount > 0');
  tagged += assign('cash', 'Pengeluaran-Kegiatan-Pengajian', 'AND amount < 0');
  tagged += assign('bsi', 'Pemasukan-Donasi', 'AND amount > 0');
  tagged += assign('bsi', 'Pengeluaran-Pemeliharaan', "AND amount < 0 AND (description LIKE '%QRIS%' OR description LIKE '%Tarik Tunai%' OR description LIKE '%LinkAja%' OR description LIKE '%QRIS%')");
  tagged += assign('bsi', 'Pengeluaran-Kegiatan-Santunan', "AND amount < 0 AND (description LIKE '%TAAWUNWAKAF%' OR description LIKE '%kids%' OR description LIKE '%PUSPASARI%')");
  tagged += assign('bsi', 'Pengeluaran-Operasional-Internet', "AND amount < 0 AND (description LIKE '%FLIP%' OR description LIKE '%TOKOPEDIA%')");
  tagged += assign('bsi', 'Pengeluaran-Kegiatan-Pengajian', "AND amount < 0 AND description LIKE '%Khotib%'");

  const leftover = db.prepare('SELECT COUNT(*) AS count FROM transactions WHERE category_id IS NULL').get().count;
  const total = db.prepare('SELECT COUNT(*) AS count FROM transactions').get().count;
  console.log(`[seed] ${tagged} transaksi diberi kategori otomatis; ${leftover} dari ${total} tanpa kategori.`);
  console.log('[seed] selesai. Jalankan "npm start" lalu buka http://localhost:' + config.port);
  db.close();
}

run();