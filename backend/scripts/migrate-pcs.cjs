// Lets a PC be an inventory item with its own barcode and image.
//   node scripts/migrate-pcs.cjs
require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');

(async () => {
  const db = await mysql.createConnection({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306), user: process.env.DB_USERNAME, password: process.env.DB_PASSWORD, database: process.env.DB_NAME, multipleStatements: true });
  try { await db.query(fs.readFileSync(path.join(__dirname, '../migrations/016_pc_units.sql'), 'utf8')); console.log('PCs are ready.'); } finally { await db.end(); }
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
