'use strict';

function safeRedirect(value, fallback = '/') {
  if (typeof value !== 'string' || !value) return fallback;
  if (value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\')) return value;
  try {
    const url = new URL(value);
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      return `${url.pathname}${url.search}${url.hash}`;
    }
  } catch {
    return fallback;
  }
  return fallback;
}

function backTo(req, fallback = '/') {
  return safeRedirect(req.body && req.body._back, safeRedirect(req.get('referer'), fallback));
}

function contentDisposition(filename) {
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

module.exports = { safeRedirect, backTo, contentDisposition };
