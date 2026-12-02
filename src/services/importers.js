'use strict';

const crypto = require('node:crypto');
const XLSX = require('xlsx');
const { parseRupiah } = require('../utils/money');
const { parseDateTime, parseMonth } = require('../utils/dates');
const { parseHtmlTable, looksLikeHtml } = require('../utils/html-table');

const SOURCES = {
  bsi: {
    key: 'bsi',
    label: 'Rekening BSI',
    short: 'BSI',
    description: 'Mutasi rekening BSI. Mendukung file .xls (HTML) hasil unduhan BSI dan .xlsx.',
    extensions: ['.xls', '.xlsx'],
    parserName: 'BSI',
  },
  qris: {
    key: 'qris',
    label: 'QRIS BRImo',
    short: 'QRIS',
    description: 'Laporan transaksi QRIS merchant BRImo (.xlsx).',
    extensions: ['.xlsx', '.xls'],
    parserName: 'QRIS',
  },
  cash: {
    key: 'cash',
    label: 'Kas Tunai',
    short: 'Kas',
    description: 'Buku kas bulanan infaq tunai (.xlsx).',
    extensions: ['.xlsx', '.xls'],
    parserName: 'Kas',
  },
};

const COLUMNS = {
  bsi: {
    time: ['waktu transaksi', 'tanggal transaksi', 'waktu', 'tanggal'],
    ref: ['no referensi', 'nomor referensi', 'no reff', 'referensi'],
    desc: ['deskripsi', 'keterangan', 'uraian', 'berita'],
    debit: ['debet', 'debit'],
    credit: ['kredit'],
    balance: ['saldo riil', 'saldo'],
    sender: ['nama pengirim', 'pengirim'],
    receiver: ['nama penerima', 'penerima'],
  },
  qris: {
    time: ['waktu transaksi', 'waktu', 'tanggal transaksi', 'tanggal'],
    amount: ['nominal', 'jumlah', 'amount'],
    ref: ['nomor referensi', 'no referensi', 'referensi', 'no reff'],
    type: ['jenis transaksi', 'tipe transaksi', 'jenis'],
    status: ['status transaksi', 'status'],
    card: ['no kartu cpan', 'no kartu', 'kartu', 'cpan'],
  },
  cash: {
    month: ['bulan', 'periode'],
    number: ['no', 'nomor'],
    name: ['nama', 'nama donatur', 'donatur'],
    block: ['blok', 'alamat', 'kampung'],
    income: ['pemasukan', 'masuk', 'pendapatan'],
    expense: ['pengeluaran', 'keluar', 'belanja'],
  },
};

const REQUIRED = {
  bsi: [['time'], ['desc'], ['debit', 'credit']],
  qris: [['time'], ['amount']],
  cash: [['month'], ['name'], ['income', 'expense']],
};

function cleanText(value) {
  return String(value ?? '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

function isBlankRow(row) {
  return !row || row.every((cell) => cleanText(cell) === '');
}

function normalizeHeader(value) {
  return cleanText(value)
    .toLowerCase()
    .replace(/[.:]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function findColumn(map, aliases) {
  for (const alias of aliases) {
    const exact = map.find((column) => column.key === alias);
    if (exact) return exact.index;
  }
  for (const alias of aliases) {
    const partial = map.find((column) => column.key.startsWith(alias) || column.key.includes(alias));
    if (partial) return partial.index;
  }
  return -1;
}

function detectHeader(rows, source) {
  const groups = REQUIRED[source];
  const limit = Math.min(rows.length, 30);
  for (let index = 0; index < limit; index += 1) {
    const row = rows[index];
    if (isBlankRow(row)) continue;
    const map = row.map((cell, columnIndex) => ({ key: normalizeHeader(cell), index: columnIndex }))
      .filter((column) => column.key);
    const columns = {};
    for (const [field, aliases] of Object.entries(COLUMNS[source])) {
      columns[field] = findColumn(map, aliases);
    }
    const complete = groups.every((group) => group.some((field) => columns[field] >= 0));
    if (complete) return { headerIndex: index, columns };
  }
  return null;
}

function getCell(row, index) {
  return index >= 0 && index < row.length ? row[index] : '';
}

function readRows(buffer) {
  if (looksLikeHtml(buffer)) {
    return parseHtmlTable(buffer.toString('utf8'));
  }
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: false });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error('Workbook tidak memiliki sheet.');
  const sheet = workbook.Sheets[sheetName];
  return XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    raw: false,
    defval: '',
    blankrows: true,
    dateNF: 'yyyy-mm-dd hh:mm:ss',
  });
}

function rowHash(parts) {
  return crypto.createHash('sha1').update(parts.map((part) => String(part ?? '')).join('\u0001')).digest('hex');
}

function fallbackDescription(source, fields) {
  if (source === 'bsi') return fields.counterparty || fields.externalRef || 'Transaksi BSI';
  if (source === 'qris') return 'Transaksi QRIS';
  return 'Kas tunai';
}

function parseBsiRow(row, columns) {
  const parsedTime = parseDateTime(getCell(row, columns.time));
  if (!parsedTime) return { error: 'Tanggal/waktu transaksi tidak valid.' };

  const debit = parseRupiah(getCell(row, columns.debit));
  const credit = parseRupiah(getCell(row, columns.credit));
  if ((debit === null || debit === 0) && (credit === null || credit === 0)) {
    return { error: 'Nominal debet/kredit kosong.' };
  }
  const amount = credit ? Math.abs(credit) : -Math.abs(debit);
  const description = cleanText(getCell(row, columns.desc));
  const externalRef = cleanText(getCell(row, columns.ref)) || null;
  const sender = cleanText(getCell(row, columns.sender)) || null;
  const receiver = cleanText(getCell(row, columns.receiver)) || null;
  const counterparty = amount < 0 ? receiver : sender;
  const balance = parseRupiah(getCell(row, columns.balance));

  return {
    tx: {
      txDate: parsedTime.date,
      txTime: parsedTime.time,
      description: description || fallbackDescription('bsi', { counterparty, externalRef }),
      counterparty,
      amount,
      balance: balance === null ? null : balance,
      externalRef,
      dedupeKey: [externalRef || 'noref', parsedTime.date, parsedTime.time || '', Math.abs(amount)].join('|'),
    },
  };
}

function parseQrisRow(row, columns) {
  const parsedTime = parseDateTime(getCell(row, columns.time));
  if (!parsedTime) return { error: 'Waktu transaksi tidak valid.' };

  const amount = parseRupiah(getCell(row, columns.amount));
  if (amount === null || amount === 0) return { error: 'Nominal transaksi kosong.' };

  const status = cleanText(getCell(row, columns.status));
  if (status && !/success|berhasil|sukses/i.test(status)) {
    return { skip: `Status "${status}" bukan transaksi berhasil.` };
  }

  const ref = cleanText(getCell(row, columns.ref)) || null;
  const type = cleanText(getCell(row, columns.type));
  const card = cleanText(getCell(row, columns.card));
  const dedupeKey = ref
    ? ['ref', ref].join('|')
    : ['row', parsedTime.date, parsedTime.time || '', amount, type].join('|');

  return {
    tx: {
      txDate: parsedTime.date,
      txTime: parsedTime.time,
      description: type || 'Transaksi QRIS',
      counterparty: card || null,
      amount: Math.abs(amount),
      balance: null,
      externalRef: ref,
      dedupeKey,
    },
  };
}

function parseCashRow(row, columns) {
  const txDate = parseMonth(getCell(row, columns.month));
  if (!txDate) return { error: 'Kolom Bulan harus berformat YYYY-MM.' };

  const income = parseRupiah(getCell(row, columns.income));
  const expense = parseRupiah(getCell(row, columns.expense));
  if ((income === null || income === 0) && (expense === null || expense === 0)) {
    return { error: 'Pemasukan dan pengeluaran kosong.' };
  }
  if (income && expense) return { error: 'Baris memiliki pemasukan dan pengeluaran sekaligus.' };

  const name = cleanText(getCell(row, columns.name)) || 'Tanpa nama';
  const block = cleanText(getCell(row, columns.block));
  const number = cleanText(getCell(row, columns.number));
  const amount = income ? Math.abs(income) : -Math.abs(expense);
  const dedupeKey = ['cash', txDate, number, name, block, Math.abs(amount), income ? 'in' : 'out'].join('|');

  return {
    tx: {
      txDate,
      txTime: null,
      description: name,
      counterparty: block ? `Blok ${block}` : null,
      amount,
      balance: null,
      externalRef: null,
      dedupeKey,
    },
  };
}

const ROW_PARSERS = { bsi: parseBsiRow, qris: parseQrisRow, cash: parseCashRow };

/**
 * Parse an uploaded spreadsheet for the selected source.
 * @returns {{ rows: object[], totalRows: number, skipped: number, errors: {row:number,message:string}[] }}
 */
function parseUpload(source, buffer) {
  const sourceConfig = SOURCES[source];
  if (!sourceConfig) throw new Error('Sumber upload tidak dikenal.');

  const rows = readRows(buffer);
  if (!rows.length) throw new Error('File kosong atau format tidak dikenali.');

  const header = detectHeader(rows, source);
  if (!header) {
    throw new Error(`Header ${sourceConfig.parserName} tidak ditemukan. Gunakan file asli atau template yang disediakan.`);
  }

  const parser = ROW_PARSERS[source];
  const parsedRows = [];
  const errors = [];
  let totalRows = 0;
  let skipped = 0;

  for (let index = header.headerIndex + 1; index < rows.length; index += 1) {
    const row = rows[index];
    if (isBlankRow(row)) continue;

    const firstCell = cleanText(row[0]);
    if (/^(total|jumlah|saldo awal|saldo akhir|dicetak|halaman|rekap)/i.test(firstCell)) continue;

    totalRows += 1;
    const result = parser(row, header.columns);
    if (result.skip) {
      skipped += 1;
      if (errors.length < 20) errors.push({ row: index + 1, message: result.skip });
      continue;
    }
    if (result.error) {
      skipped += 1;
      if (errors.length < 20) errors.push({ row: index + 1, message: result.error });
      continue;
    }
    parsedRows.push(result.tx);
  }

  return {
    rows: parsedRows,
    totalRows,
    skipped,
    errors,
    headerRow: header.headerIndex + 1,
  };
}

module.exports = { SOURCES, parseUpload, readRows, detectHeader, normalizeHeader };
