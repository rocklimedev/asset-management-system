// Gives every unit its own barcode number.
//   node scripts/migrate-barcodes.cjs
require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');

(async () => {
  const db = await mysql.createConnection({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306), user: process.env.DB_USERNAME, password: process.env.DB_PASSWORD, database: process.env.DB_NAME, multipleStatements: true });
  try {
    await db.query(fs.readFileSync(path.join(__dirname, '../migrations/017_unit_barcodes.sql'), 'utf8'));
    const [[result]] = await db.query(`SELECT COUNT(*) AS total,
      COUNT(*) - COUNT(DISTINCT barcode) AS invalid,
      COUNT(CASE WHEN barcode < 10000000 THEN 1 END) AS unfinished
      FROM asset_units`);
    if (Number(result.invalid) || Number(result.unfinished)) {
      throw new Error(`Barcode verification failed: ${result.invalid} missing/duplicate, ${result.unfinished} unfinished.`);
    }
    console.log(`Every unit has its barcode number (${result.total} units verified).`);
  } finally { await db.end(); }
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
