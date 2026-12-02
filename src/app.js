'use strict';

const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const expressLayouts = require('express-ejs-layouts');

const { getSetting } = require('./db');
const { SqliteSessionStore } = require('./session-store');
const { loadUser, requireAuth, requirePasswordChanged } = require('./middleware/auth');
const { csrfProtection } = require('./middleware/csrf');
const { exposeFlash } = require('./middleware/flash');
const { LoginRateLimiter } = require('./middleware/login-rate-limit');
const { formatRupiah, formatPlainNumber } = require('./utils/money');
const { formatDate, formatDateTime, MONTHS_ID } = require('./utils/dates');
const { SOURCES } = require('./services/importers');
const { ROLE_LABELS } = require('./middleware/auth');

const authRoutes = require('./routes/auth');
const accountRoutes = require('./routes/account');
const reportRoutes = require('./routes/reports');
const transactionRoutes = require('./routes/transactions');
const uploadRoutes = require('./routes/uploads');
const categoryRoutes = require('./routes/categories');
const userRoutes = require('./routes/users');
const settingsRoutes = require('./routes/settings');

function assetVersion(rootDir) {
  return ['public/css/app.css', 'public/js/app.js']
    .map((asset) => {
      try {
        return Math.floor(fs.statSync(path.join(rootDir, asset)).mtimeMs).toString(36);
      } catch {
        return '0';
      }
    })
    .join('.');
}

function createApp({ db, config }) {
  const app = express();
  const sessionStore = new SqliteSessionStore(db);
  const isHttps = config.isProduction;

  if (config.trustProxy) app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.set('view engine', 'ejs');
  app.set('views', config.viewsDir);
  app.use(expressLayouts);
  app.set('layout', 'layouts/base');
  app.set('layout extractScripts', false);
  app.set('layout extractStyles', false);

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        fontSrc: ["'self'"],
        connectSrc: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        objectSrc: ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'same-origin' },
    hsts: isHttps ? { maxAge: 15552000, includeSubDomains: true } : false,
  }));

  app.use(express.static(config.publicDir, {
    maxAge: config.isProduction ? '7d' : 0,
    index: false,
    fallthrough: true,
  }));

  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(express.json({ limit: '50kb' }));

  app.use(session({
    name: 'masjid.sid',
    secret: config.sessionSecret,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps,
      maxAge: config.sessionMaxAgeMs,
    },
  }));

  app.use(loadUser(db));
  app.use(exposeFlash);

  app.use((req, res, next) => {
    res.locals.masjidName = getSetting(db, 'masjid_name', config.masjidName);
    res.locals.currentPath = req.path;
    res.locals.currentQuery = req.query;
    res.locals.currentYear = new Date().getFullYear();
    res.locals.currentUrl = req.originalUrl || req.path;
    res.locals.initials = (value) => String(value || '')
      .trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase();
    res.locals.rp = (value, options) => formatRupiah(value, options);
    res.locals.num = formatPlainNumber;
    res.locals.fmtDate = formatDate;
    res.locals.fmtDateTime = formatDateTime;
    res.locals.monthNames = MONTHS_ID;
    res.locals.sources = SOURCES;
    res.locals.roleLabels = ROLE_LABELS;
    next();
  });

  app.use(csrfProtection);
  app.use(requirePasswordChanged);

  const loginLimiter = new LoginRateLimiter();

  app.use(authRoutes({ db, config, loginLimiter }));
  app.use(accountRoutes({ db }));
  app.use(reportRoutes({ db }));
  app.use(transactionRoutes({ db }));
  app.use(uploadRoutes({ db, config }));
  app.use(categoryRoutes({ db }));
  app.use(userRoutes({ db }));
  app.use(settingsRoutes({ db, config }));

  app.get('/healthz', (req, res) => res.type('text/plain').send('ok'));

  app.get('/', requireAuth, (req, res) => res.redirect('/laporan'));

  app.use((req, res) => {
    res.status(404).render('error', {
      bodyClass: 'error-page',
      title: 'Halaman tidak ditemukan',
      status: 404,
      message: 'Halaman yang Anda cari tidak tersedia atau sudah dipindahkan.',
    });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((error, req, res, next) => {
    console.error('[error]', req.method, req.originalUrl, error);
    if (res.headersSent) return next(error);
    const status = error.status || 500;
    res.status(status).render('error', {
      bodyClass: 'error-page',
      title: status === 413 ? 'File terlalu besar' : 'Terjadi kesalahan',
      status,
      message: status === 413
        ? 'File yang diunggah melebihi batas ukuran yang diizinkan.'
        : 'Permintaan tidak dapat diproses. Silakan coba lagi atau hubungi administrator.',
    });
  });

  app.locals.assetVersion = assetVersion(config.rootDir);
  app.locals.appName = 'Keuangan Masjid';
  app.locals.store = sessionStore;
  return app;
}

module.exports = { createApp };