'use strict';

const XLSX = require('xlsx');
const { SOURCES } = require('./importers');
const { formatDate } = require('../utils/dates');

function workbookToBuffer(workbook) {
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
}

function worksheetFromRows(rows, widths = []) {
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  if (widths.length) sheet['!cols'] = widths.map((wch) => ({ wch }));
  return sheet;
}

const TEMPLATES = {
  bsi: {
    filename: 'template-mutasi-bsi.xlsx',
    headers: ['Waktu Transaksi', 'No. Referensi', 'Nama Pengirim', 'Bank Pengirim', 'Nama Penerima', 'Bank Penerima', 'Deskripsi', 'Debet', 'Kredit', 'Saldo Riil', 'Kode'],
    rows: [
      ['01-11-2026 05.51', 'FT0000000001', 'Nama Donatur', 'Bank Syariah Indonesia', '', '', 'Infaq pembangunan', 31999, '', 8232627, '213'],
      ['01-11-2026 08.03', '', '', '', 'Nama Penerima', 'Bank Syariah Indonesia', 'Pembelian perlengkapan', '', 500000, 8732627, '213'],
    ],
    widths: [22, 20, 22, 22, 22, 22, 48, 16, 16, 16, 8],
  },
  qris: {
    filename: 'template-qris-brimo.xlsx',
    headers: ['No', 'Waktu', 'Terminal ID / Store ID', 'Nominal', 'Tipe', 'No Kartu / CPAN', 'Jenis Transaksi', 'Status Transaksi', 'Nomor Referensi'],
    rows: [
      [1, '2026-08-28 12:01:03', '43107905', 100000, 'QRIS', '93600014*******6457', 'QRIS Off Us - BCA', 'Sales Success', '000198646300'],
      [2, '2026-08-28 11:42:41', '43107905', 50000, 'QRIS', '93600008*******9249', 'QRIS Off Us - Mandiri', 'Sales Success', '608289816376'],
    ],
    widths: [6, 22, 22, 14, 10, 24, 26, 18, 22],
  },
  cash: {
    filename: 'template-kas-tunai.xlsx',
    headers: ['Bulan', 'No', 'Nama', 'Blok', 'Pemasukan', 'Pengeluaran'],
    rows: [
      ['2026-09', 1, 'Nama Donatur', 'AA 1', 100000, ''],
      ['2026-09', 2, 'Kotak Amal Jumat', '', '', 50000],
    ],
    widths: [12, 6, 28, 12, 16, 16],
  },
};

function buildTemplate(source) {
  const template = TEMPLATES[source];
  if (!template) throw new Error('Template tidak tersedia.');
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheetFromRows([template.headers, ...template.rows], template.widths), 'Template');
  return { buffer: workbookToBuffer(workbook), filename: template.filename };
}

function exportTransactions(rows) {
  const headers = ['Tanggal', 'Jam', 'Sumber', 'Deskripsi', 'Pihak / Keterangan', 'Referensi', 'Catatan', 'Kategori', 'Pemasukan', 'Pengeluaran'];
  const body = rows.map((row) => [
    formatDate(row.tx_date),
    row.tx_time || '',
    SOURCES[row.source] ? SOURCES[row.source].short : row.source,
    row.description,
    row.counterparty || '',
    row.external_ref || '',
    row.notes || '',
    row.category_name || '',
    row.amount > 0 ? row.amount : '',
    row.amount < 0 ? Math.abs(row.amount) : '',
  ]);
  return { headers, body };
}

function exportTransactionsWorkbook(rows) {
  const { headers, body } = exportTransactions(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheetFromRows([headers, ...body], [14, 8, 10, 48, 28, 22, 36, 28, 16, 16]), 'Transaksi');
  return workbookToBuffer(workbook);
}

function exportTransactionsCsv(rows) {
  const { headers, body } = exportTransactions(rows);
  const escape = (value) => {
    const text = String(value ?? '');
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return '\uFEFF' + [headers, ...body].map((row) => row.map(escape).join(',')).join('\r\n');
}

function exportReportWorkbook(report, transactions, flatTree, options = {}) {
  const monthly = options.monthly === true;
  const periodLabel = options.periodLabel || '';
  const workbook = XLSX.utils.book_new();

  const summaryRows = [
    ['Laporan Keuangan Masjid', '', '', ''],
    ['Tahun', report.year, '', ''],
    ...(monthly ? [['Periode', periodLabel, '', '']] : []),
    [],
    monthly
      ? ['Bulan', 'Pemasukan', 'Pengeluaran', 'Selisih']
      : ['Bulan', 'Pemasukan', 'Pengeluaran', 'Selisih', 'Saldo Kumulatif'],
    ...report.months.map((month) => (monthly
      ? [month.label, month.income, month.expense, month.net]
      : [month.label, month.income, month.expense, month.net, month.cumulative])),
    [],
    ['Total', report.summary.income, report.summary.expense, report.summary.net, ...(monthly ? [] : [''])],
  ];
  XLSX.utils.book_append_sheet(workbook, worksheetFromRows(summaryRows, monthly ? [18, 16, 16, 16] : [18, 16, 16, 16, 18]), 'Ringkasan Bulanan');

  const categoryRows = [
    ...(monthly ? [['Rekap Kategori', '', '', ''], ['Bulan', periodLabel, '', ''], []] : []),
    ['Kategori', 'Pemasukan', 'Pengeluaran', 'Selisih'],
    ...flatTree.map((node) => [`${' '.repeat(node.depth)}${node.label}`, node.income, node.expense, node.net]),
  ];
  if (report.untagged && report.untagged.count > 0) {
    categoryRows.push(['(Tanpa kategori)', report.untagged.income, report.untagged.expense, report.untagged.income - report.untagged.expense]);
  }
  XLSX.utils.book_append_sheet(workbook, worksheetFromRows(categoryRows, [44, 16, 16, 16]), 'Rekap Kategori');

  const { headers, body } = exportTransactions(transactions);
  XLSX.utils.book_append_sheet(workbook, worksheetFromRows([headers, ...body], [14, 8, 10, 48, 28, 22, 36, 28, 16, 16]), 'Transaksi');

  return workbookToBuffer(workbook);
}

module.exports = {
  buildTemplate,
  exportTransactions,
  exportTransactionsWorkbook,
  exportTransactionsCsv,
  exportReportWorkbook,
  TEMPLATES,
};
