'use strict';

const idNumber = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });

/**
 * Parse an amount coming from a bank/spreadsheet export into whole rupiah.
 * Supports "31,999.00-", " 100,000 ", "(1.250)", "Rp 1.000.000", numbers, etc.
 */
function parseRupiah(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value) : null;

  let text = String(value).trim();
  if (!text) return null;
  // Very common non-numeric spreadsheet placeholders.
  if (/^(-|–|—|n\/a)$/i.test(text)) return null;

  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1);
  }
  if (/-\s*$/.test(text)) {
    negative = true;
    text = text.replace(/-\s*$/, '');
  }
  if (/^-\s*/.test(text)) {
    negative = true;
    text = text.replace(/^-\s*/, '');
  }

  text = text.replace(/rp|idr/gi, '').replace(/[\s\u00a0]/g, '');
  if (!text) return null;

  const lastComma = text.lastIndexOf(',');
  const lastDot = text.lastIndexOf('.');

  if (lastComma >= 0 && lastDot >= 0) {
    if (lastComma > lastDot) {
      text = text.replace(/\./g, '').replace(/,/g, '.');
    } else {
      text = text.replace(/,/g, '');
    }
  } else if (lastComma >= 0) {
    const decimals = text.length - lastComma - 1;
    const commas = (text.match(/,/g) || []).length;
    if (decimals === 3 && commas >= 1) text = text.replace(/,/g, '');
    else text = text.replace(/,/g, '.');
  } else if (lastDot >= 0) {
    const decimals = text.length - lastDot - 1;
    const dots = (text.match(/\./g) || []).length;
    if (decimals === 3 && dots >= 1) text = text.replace(/\./g, '');
  }

  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const number = Number.parseFloat(text);
  if (!Number.isFinite(number)) return null;
  const rounded = Math.round(number);
  return negative ? -rounded : rounded;
}

function formatRupiah(amount, { sign = false } = {}) {
  const value = Number(amount) || 0;
  const negative = value < 0;
  const body = idNumber.format(Math.abs(value));
  const prefix = sign || negative ? (negative ? '−' : '+') : '';
  return `${prefix}Rp ${body}`;
}

function formatPlainNumber(amount) {
  return idNumber.format(Number(amount) || 0);
}

module.exports = { parseRupiah, formatRupiah, formatPlainNumber };
