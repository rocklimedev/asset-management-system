// Adds receiving records and per-piece photos.
//   node scripts/migrate-simple.cjs                  schema only
//   node scripts/migrate-simple.cjs --repair-units   also creates missing pieces for items
//                                                    stored only as a number (needed for the dummy data)
//   node scripts/migrate-simple.cjs --demo-receipts  also adds a few dummy receiving records
require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const mysql = require('mysql2/promise');

(async () => {
  const db = await mysql.createConnection({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306), user: process.env.DB_USERNAME, password: process.env.DB_PASSWORD, database: process.env.DB_NAME });
  try {
    const sql = fs.readFileSync(path.join(__dirname, '../migrations/013_receiving_and_photos.sql'), 'utf8').replace(/^--.*$/gm, '');
    for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await db.query(s);
    const [col] = await db.query(`SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='asset_units' AND column_name='photos'`);
    if (!col.length) await db.query('ALTER TABLE asset_units ADD COLUMN photos JSON NULL');
    console.log('Receiving records and piece photos ready.');

    if (process.argv.includes('--repair-units')) {
      await db.beginTransaction();
      const [assets] = await db.query(`SELECT a.id, a.assetTag, a.quantity, a.\`condition\`, a.location_id, a.createdAt,
        (SELECT COUNT(*) FROM asset_units u WHERE u.asset_id=a.id) AS units FROM assets a WHERE a.kind='HARDWARE' HAVING units=0`);
      let made = 0;
      for (const a of assets) {
        const [open] = await db.query(`SELECT id FROM asset_assignments WHERE asset_id=? AND status='ACTIVE' AND asset_unit_id IS NULL ORDER BY assignedAt`, [a.id]);
        const count = Math.max(a.quantity || 1, open.length);
        for (let i = 0; i < count; i++) {
          const id = randomUUID();
          const base = a.assetTag || `ITM-${a.id.slice(0, 6).toUpperCase()}`;
          await db.query(`INSERT INTO asset_units (id, asset_id, unit_code, status, \`condition\`, location_id, createdAt) VALUES (?,?,?,?,?,?,?)`,
            [id, a.id, `${base}-${String(i + 1).padStart(3, '0')}`, open[i] ? 'ASSIGNED' : 'AVAILABLE', a.condition, a.location_id, a.createdAt]);
          if (open[i]) await db.query('UPDATE asset_assignments SET asset_unit_id=? WHERE id=?', [id, open[i].id]);
          made++;
        }
        await db.query('UPDATE assets SET quantityAssigned=? WHERE id=?', [open.length, a.id]);
      }
      await db.commit();
      console.log(`Pieces created: ${made} for ${assets.length} items.`);
    }

    if (process.argv.includes('--demo-receipts')) {
      const [[{ n }]] = await db.query('SELECT COUNT(*) AS n FROM asset_receipts');
      const [by] = await db.query(`SELECT id, name FROM employees WHERE name IN ('Karan Mehta','Deepak Yadav') ORDER BY name DESC`);
      if (!n && by.length) {
        for (const [i, tag] of ['LAP-XPS15', 'DSK-WS', 'TAB-IPADA'].entries()) {
          const [[a]] = await db.query('SELECT id, quantity, purchaseDate FROM assets WHERE assetTag=?', [tag]);
          if (!a) continue;
          const p = by[i % by.length];
          const on = new Date(new Date(a.purchaseDate).getTime() + 2 * 86400000);
          await db.query(`INSERT INTO asset_receipts (id, asset_id, quantity, received_by_id, received_by_name, received_on) VALUES (?,?,?,?,?,?)`, [randomUUID(), a.id, a.quantity, p.id, p.name, on]);
          await db.query(`INSERT INTO asset_history (id, asset_id, action, performedBy, toValue, notes, createdAt) VALUES (?,?,'RECEIVED','Admin (Demo)',?,?,?)`, [randomUUID(), a.id, p.name, `${a.quantity} pieces`, on]);
        }
        console.log('Dummy receiving records added.');
      }
    }
  } catch (e) { await db.rollback().catch(() => {}); console.error('Migration failed:', e.message); process.exitCode = 1; }
  finally { await db.end(); }
})();
