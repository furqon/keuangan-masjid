'use strict';

const MONTHS_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const MONTHS_ID_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function pad(value) {
  return String(value).padStart(2, '0');
}

function isValidYmd(year, month, day) {
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** ISO date (YYYY-MM-DD) for a Date object, without timezone drift. */
function dateToYmd(date) {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** Convert an Excel serial date to ISO date. */
function excelSerialToYmd(serial) {
  const ms = Math.round(serial * 86400 * 1000);
  const date = new Date(Date.UTC(1899, 11, 30) + ms);
  return isValidYmd(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()) ? dateToYmd(date) : null;
}

/**
 * Parse the date/time formats found in Indonesian bank exports and templates.
 * Returns { date: 'YYYY-MM-DD', time: 'HH:MM' | null } or null.
 */
function parseDateTime(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return {
      date: dateToYmd(value),
      time: value.getUTCHours() || value.getUTCMinutes() ? `${pad(value.getUTCHours())}:${pad(value.getUTCMinutes())}` : null,
    };
  }
  if (typeof value === 'number' && value > 20000 && value < 80000) {
    const date = excelSerialToYmd(value);
    return date ? { date, time: null } : null;
  }

  const text = String(value).trim();
  if (!text) return null;

  let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2})[:.](\d{1,2})(?:[:.](\d{1,2}))?)?/);
  if (match) {
    const [, year, month, day, hour, minute] = match;
    if (!isValidYmd(+year, +month, +day)) return null;
    return {
      date: `${year}-${pad(+month)}-${pad(+day)}`,
      time: hour !== undefined ? `${pad(+hour)}:${pad(+minute)}` : null,
    };
  }

  match = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:[ ,T]+(\d{1,2})[:.](\d{1,2})(?:[:.](\d{1,2}))?)?/);
  if (match) {
    const [, day, month, year, hour, minute] = match;
    if (!isValidYmd(+year, +month, +day)) return null;
    return {
      date: `${year}-${pad(+month)}-${pad(+day)}`,
      time: hour !== undefined ? `${pad(+hour)}:${pad(+minute)}` : null,
    };
  }

  return null;
}

/** Parse a month cell like "2026-09" into the first day of that month. */
function parseMonth(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${dateToYmd(value).slice(0, 7)}-01`;
  }
  const text = String(value).trim();
  let match = text.match(/^(\d{4})[-/](\d{1,2})$/);
  if (match) {
    const year = +match[1];
    const month = +match[2];
    if (!isValidYmd(year, month, 1)) return null;
    return `${year}-${pad(month)}-01`;
  }
  const parsed = parseDateTime(value);
  return parsed ? `${parsed.date.slice(0, 7)}-01` : null;
}

function monthKey(dateOrString) {
  const text = String(dateOrString);
  return text.slice(0, 7);
}

function monthName(monthNumber, short = false) {
  const index = Number(monthNumber) - 1;
  return (short ? MONTHS_ID_SHORT : MONTHS_ID)[index] || '';
}

function formatDate(value, { short = false } = {}) {
  if (!value) return '';
  const parsed = parseDateTime(value);
  if (!parsed) return String(value);
  const [year, month, day] = parsed.date.split('-').map(Number);
  return `${day} ${monthName(month, short)} ${year}`;
}

function formatDateTime(value) {
  const parsed = parseDateTime(value);
  if (!parsed) return value ? String(value) : '';
  const date = formatDate(parsed.date);
  return parsed.time ? `${date} · ${parsed.time}` : date;
}

function todayIso() {
  const now = new Date();
  return dateToYmd(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

module.exports = {
  MONTHS_ID,
  MONTHS_ID_SHORT,
  parseDateTime,
  parseMonth,
  monthKey,
  monthName,
  formatDate,
  formatDateTime,
  todayIso,
  excelSerialToYmd,
  dateToYmd,
  isValidYmd,
};
