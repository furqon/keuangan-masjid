'use strict';

const { parseUpload } = require('./importers');

function saveImport(db, { source, filename, userId, parsed }) {
  const insertUpload = db.prepare(`INSERT INTO uploads (source, filename, uploaded_by, total_rows, inserted_rows, skipped_rows, errors)
    VALUES (?, ?, ?, ?, 0, 0, NULL)`);
  const insertTransaction = db.prepare(`INSERT OR IGNORE INTO transactions
    (source, upload_id, tx_date, tx_time, description, counterparty, amount, balance, external_ref, dedupe_key)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const updateUpload = db.prepare('UPDATE uploads SET inserted_rows = ?, skipped_rows = ?, errors = ? WHERE id = ?');

  const uploadId = insertUpload.run(source, filename, userId, parsed.totalRows || parsed.rows.length).lastInsertRowid;
  let inserted = 0;

  const run = db.transaction(() => {
    for (const tx of parsed.rows) {
      const result = insertTransaction.run(
        source,
        uploadId,
        tx.txDate,
        tx.txTime,
        tx.description,
        tx.counterparty,
        tx.amount,
        tx.balance,
        tx.externalRef,
        tx.dedupeKey.slice(0, 220)
      );
      if (result.changes > 0) inserted += 1;
    }
  });
  run();

  const skippedRows = Math.max((parsed.totalRows || parsed.rows.length) - inserted, 0);
  const errors = parsed.errors && parsed.errors.length ? JSON.stringify(parsed.errors.slice(0, 20)) : null;
  updateUpload.run(inserted, skippedRows, errors, uploadId);

  return { uploadId: Number(uploadId), inserted, skipped: skippedRows, duplicates: Math.max(skippedRows - (parsed.skipped || 0), 0) };
}

function importBuffer(db, { source, buffer, filename, userId }) {
  const parsed = parseUpload(source, buffer);
  return { ...saveImport(db, { source, filename, userId, parsed }), errors: parsed.errors };
}

module.exports = { importBuffer, parseUpload, saveImport };
