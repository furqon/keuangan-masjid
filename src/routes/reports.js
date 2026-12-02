'use strict';

const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { getReport, getCategoryReport, normalizeYear, normalizeMonth, flattenTree } = require('../services/reports');
const { allFilteredTransactions } = require('../services/transactions');
const { exportReportWorkbook } = require('../services/files');
const { contentDisposition } = require('../utils/http');
const { dateToYmd } = require('../utils/dates');

function reportRoutes({ db }) {
  const router = Router();

  router.get('/laporan', requireAuth, (req, res) => {
    const report = getReport(db, normalizeYear(db, req.query.tahun));
    const selectedMonth = normalizeMonth(req.query.bulan);
    const categoryReport = getCategoryReport(db, report.year, selectedMonth);

    if (req.query.unduh === 'xlsx') {
      let buffer;
      let filename;

      if (selectedMonth) {
        const month = report.months[selectedMonth - 1];
        const paddedMonth = String(selectedMonth).padStart(2, '0');
        const dateFrom = `${report.year}-${paddedMonth}-01`;
        const dateTo = dateToYmd(new Date(Date.UTC(report.year, selectedMonth, 0)));
        const transactions = allFilteredTransactions(db, { dateFrom, dateTo });
        const scopedReport = {
          year: report.year,
          summary: {
            income: month.income,
            expense: month.expense,
            net: month.net,
            count: month.count,
          },
          months: [month],
          categoryTree: month.tree,
          untagged: month.untagged || { income: 0, expense: 0, count: 0 },
        };
        buffer = exportReportWorkbook(scopedReport, transactions, flattenTree(month.tree), {
          monthly: true,
          periodLabel: `${month.label} ${report.year}`,
        });
        filename = `laporan-keuangan-${report.year}-${paddedMonth}.xlsx`;
      } else {
        const transactions = allFilteredTransactions(db, { dateFrom: `${report.year}-01-01`, dateTo: `${report.year}-12-31` });
        buffer = exportReportWorkbook(report, transactions, flattenTree(report.categoryTree));
        filename = `laporan-keuangan-${report.year}.xlsx`;
      }

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', contentDisposition(filename));
      return res.send(buffer);
    }

    return res.render('reports/index', {
      title: `Laporan ${report.year}`,
      bodyClass: 'app-page',
      activeNav: 'report',
      report,
      categoryReport,
    });
  });

  return router;
}

module.exports = reportRoutes;
