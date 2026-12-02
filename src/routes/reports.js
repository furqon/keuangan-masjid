'use strict';

const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { getReport, getCategoryReport, normalizeYear, normalizeMonth, flattenTree } = require('../services/reports');
const { allFilteredTransactions } = require('../services/transactions');
const { exportReportWorkbook } = require('../services/files');
const { contentDisposition } = require('../utils/http');

function reportRoutes({ db }) {
  const router = Router();

  router.get('/laporan', requireAuth, (req, res) => {
    const report = getReport(db, normalizeYear(db, req.query.tahun));
    const categoryReport = getCategoryReport(db, report.year, normalizeMonth(req.query.bulan));

    if (req.query.unduh === 'xlsx') {
      const transactions = allFilteredTransactions(db, { dateFrom: `${report.year}-01-01`, dateTo: `${report.year}-12-31` });
      const buffer = exportReportWorkbook(report, transactions, flattenTree(report.categoryTree));
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', contentDisposition(`laporan-keuangan-${report.year}.xlsx`));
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
