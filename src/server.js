'use strict';

const config = require('./config');
const { openDatabase } = require('./db');
const { createApp } = require('./app');

const { db, seededAdmin } = openDatabase(config);

if (seededAdmin) {
  if (seededAdmin.generated) {
    console.warn('[init] Akun admin dibuat.');
    console.warn(`[init] Username: ${seededAdmin.username}`);
    console.warn(`[init] Password sementara: ${seededAdmin.password}`);
    console.warn('[init] Segera ganti password setelah masuk.');
  } else {
    console.log(`[init] Akun admin dibuat: ${seededAdmin.username}`);
  }
}

const app = createApp({ db, config });

const server = app.listen(config.port, config.host, () => {
  const host = config.host === '0.0.0.0' ? 'localhost' : config.host;
  console.log(`Keuangan Masjid berjalan di http://${host}:${config.port}`);
  console.log(`Database: ${config.databasePath}`);
});

function shutdown(signal) {
  console.log(`\n[${signal}] menutup server...`);
  server.close(() => {
    try {
      if (app.locals.store) app.locals.store.close();
      db.close();
    } finally {
      process.exit(0);
    }
  });
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
