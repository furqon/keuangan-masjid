'use strict';

const { isValidYmd } = require('./dates');

const ROLES = ['admin', 'editor', 'user'];

function cleanText(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function usernameError(value) {
  const username = cleanText(value).toLowerCase();
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    return 'Username 3-32 karakter, hanya huruf kecil, angka, titik, garis bawah, atau strip.';
  }
  return null;
}

function nameError(value) {
  const name = cleanText(value);
  if (name.length < 2 || name.length > 80) return 'Nama harus 2-80 karakter.';
  return null;
}

function passwordError(value) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 72) {
    return 'Password harus 8-72 karakter.';
  }
  return null;
}

function roleError(value) {
  return ROLES.includes(value) ? null : 'Peran tidak valid.';
}

function categoryError(value) {
  const name = cleanText(value);
  if (!name) return 'Nama kategori wajib diisi.';
  if (name.length > 160) return 'Nama kategori maksimal 160 karakter.';

  const segments = name.split('-').map((segment) => segment.trim());
  if (segments.length > 5) return 'Maksimal 5 tingkat kategori.';
  if (segments.some((segment) => !segment)) return 'Setiap tingkat kategori harus memiliki nama.';
  if (new Set(segments.map((s) => s.toLowerCase())).size !== segments.length) {
    return 'Nama tingkat dalam satu kategori tidak boleh sama.';
  }
  for (const segment of segments) {
    if (segment.length > 40) return 'Setiap tingkat maksimal 40 karakter.';
    if (!/^[\p{L}\p{N}][\p{L}\p{N} &/.,()]*$/u.test(segment)) {
      return `Tingkat "${segment}" mengandung karakter yang tidak diizinkan.`;
    }
  }
  return null;
}

function normalizeCategory(value) {
  return cleanText(value).split('-').map((segment) => segment.trim()).join('-');
}

function dateError(value) {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !isValidYmd(...value.split('-').map(Number))) {
    return 'Format tanggal harus YYYY-MM-DD.';
  }
  return null;
}

function intOrNull(value) {
  const number = Number.parseInt(value, 10);
  return Number.isFinite(number) ? number : null;
}

module.exports = {
  ROLES,
  cleanText,
  usernameError,
  nameError,
  passwordError,
  roleError,
  categoryError,
  normalizeCategory,
  dateError,
  intOrNull,
};
