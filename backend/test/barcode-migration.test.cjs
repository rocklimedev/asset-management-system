const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { randomBytes } = require('node:crypto');

const migration = readFileSync(join(__dirname, '../migrations/017_unit_barcodes.sql'), 'utf8');

test('barcode migration uses a MySQL 5.7-compatible ordered backfill', () => {
  assert.doesNotMatch(migration, /\bOVER\s*\(/i);
  assert.match(migration, /CREATE TEMPORARY TABLE migration_017_barcode_order/i);
  assert.match(migration, /ORDER BY a\.createdAt, a\.name, a\.id, CHAR_LENGTH\(x\.unit_code\), x\.unit_code, x\.id/i);
  assert.match(migration, /WHERE u\.barcode < 10000000/i);
  assert.match(migration, /GREATEST\(10000000, COALESCE\(MAX\(barcode\), 0\)/i);
  assert.match(migration, /ADD UNIQUE KEY uq_asset_units_barcode \(barcode\)/i);
});

// Opt in with a disposable MySQL server URL. The test creates and drops only
// its own randomly named schema, never the application's configured database.
test('barcode backfill is ordered, retry-safe and generates new unique numbers', {
  skip: !process.env.BARCODE_TEST_MYSQL_URL,
}, async () => {
  const mysql = require('mysql2/promise');
  const db = await mysql.createConnection({ uri: process.env.BARCODE_TEST_MYSQL_URL, multipleStatements: true });
  const schema = `barcode_test_${randomBytes(8).toString('hex')}`;
  let created = false;
  try {
    await db.query(`CREATE DATABASE \`${schema}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    created = true;
    await db.query(`USE \`${schema}\``);
    await db.query(`SET SESSION auto_increment_increment = 1;
      SET SESSION auto_increment_offset = 1;
      CREATE TABLE assets (id CHAR(36) PRIMARY KEY, name VARCHAR(255), createdAt DATETIME);
      CREATE TABLE asset_units (
        id CHAR(36) PRIMARY KEY, asset_id CHAR(36), unit_code VARCHAR(255),
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      );
      INSERT INTO assets VALUES ('a', 'Monitor', '2026-01-01'), ('b', 'Keyboard', '2026-02-01');
      INSERT INTO asset_units VALUES
        ('u3', 'b', 'K-1', '2026-03-01'),
        ('u2', 'a', 'M-10', '2026-03-01'),
        ('u1', 'a', 'M-2', '2026-03-01');`);

    const barcodes = async () => Object.fromEntries((await db.query(
      'SELECT id, barcode FROM asset_units ORDER BY id'))[0].map(row => [row.id, Number(row.barcode)]));

    await db.query(migration);
    const initial = { u1: 10000001, u2: 10000002, u3: 10000003 };
    assert.deepEqual(await barcodes(), initial);
    const [[timestamps]] = await db.query("SELECT COUNT(*) AS total FROM asset_units WHERE updatedAt = '2026-03-01'");
    assert.equal(Number(timestamps.total), 3);

    await db.query(migration);
    assert.deepEqual(await barcodes(), initial);

    // Simulate a partially completed migration with both low placeholders
    // and an already-issued high barcode, then check that retry preserves it.
    await db.query("INSERT INTO asset_units (id, asset_id, unit_code, barcode) VALUES ('pending', 'a', 'M-12', 7), ('issued', 'b', 'K-2', 10000020)");
    await db.query(migration);
    const recovered = await barcodes();
    assert.deepEqual(recovered, { ...initial, issued: 10000020, pending: 10000021 });

    await db.query(migration);
    assert.deepEqual(await barcodes(), recovered);
    await db.query("INSERT INTO asset_units (id, asset_id, unit_code) VALUES ('new', 'b', 'K-3')");
    assert.equal((await barcodes()).new, 10000022);
    await assert.rejects(db.query("INSERT INTO asset_units (id, asset_id, unit_code, barcode) VALUES ('duplicate', 'b', 'K-4', 10000022)"), { code: 'ER_DUP_ENTRY' });
  } finally {
    try {
      if (created) await db.query(`DROP DATABASE \`${schema}\``);
    } finally {
      await db.end();
    }
  }
});
