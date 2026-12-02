'use strict';

const path = require('node:path');
const crypto = require('node:crypto');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const rootDir = path.join(__dirname, '..');

function bool(value, fallback = false) {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

function int(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';

let sessionSecret = process.env.SESSION_SECRET || '';
if (!sessionSecret) {
  sessionSecret = crypto.randomBytes(32).toString('hex');
  console.warn('[config] SESSION_SECRET belum diatur. Menggunakan secret acak sementara (semua sesi berakhir saat restart).');
}
if (isProduction && sessionSecret.length < 32) {
  throw new Error('SESSION_SECRET minimal 32 karakter pada mode production.');
}

const databasePath = path.resolve(rootDir, process.env.DATABASE_PATH || './data/keuangan.db');

module.exports = {
  rootDir,
  nodeEnv,
  isProduction,
  port: int(process.env.PORT, 3457),
  host: process.env.HOST || '127.0.0.1',
  trustProxy: bool(process.env.TRUST_PROXY, false),
  sessionSecret,
  sessionMaxAgeMs: int(process.env.SESSION_MAX_AGE_HOURS, 12) * 60 * 60 * 1000,
  databasePath,
  adminUsername: process.env.ADMIN_USERNAME || 'admin',
  adminPassword: process.env.ADMIN_PASSWORD || '',
  adminName: process.env.ADMIN_NAME || 'Administrator',
  masjidName: process.env.MASJID_NAME || 'Masjid Al Huda',
  uploadMaxBytes: int(process.env.UPLOAD_MAX_MB, 10) * 1024 * 1024,
  viewsDir: path.join(rootDir, 'views'),
  publicDir: path.join(rootDir, 'public'),
};
