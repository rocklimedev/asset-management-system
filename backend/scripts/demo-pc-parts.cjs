// Dummy PC parts for trying the PC builder. For a local demo database only:
//   node scripts/demo-pc-parts.cjs
require('dotenv').config();
const { randomUUID } = require('node:crypto');
const mysql = require('mysql2/promise');

const PARTS = [
  ['Cabinet', 'Corsair 4000D Cabinet', 3, 'CAB'], ['Motherboard', 'ASUS Prime B760M Motherboard', 3, 'MBD'], ['PROCESSOR', 'Intel Core i7-14700', 2, 'CPU'], ['PROCESSOR', 'AMD Ryzen 7 7700', 2, 'CPR'],
  ['Cooler', 'Deepcool AK400 Cooler', 3, 'CLR'], ['RAM', 'Corsair 16 GB DDR5', 8, 'RAM'], ['Graphics card', 'NVIDIA RTX 4060 8 GB', 2, 'GPU'], ['SSD', 'Samsung 990 Pro 1 TB SSD', 4, 'SSD'],
  ['SSD', 'WD Blue 2 TB HDD', 3, 'HDD'], ['Power supply', 'Corsair 650W Power supply', 3, 'PSU'], ['Webcam', 'Logitech C270 Webcam', 2, 'WEB'], ['Headset', 'Jabra Evolve 20 Headset', 2, 'HDS'],
];

(async () => {
  if (!/demo|local|test|itos2/i.test(process.env.DB_NAME || '')) throw new Error(`This is for a demo database. DB_NAME is ${process.env.DB_NAME}.`);
  const db = await mysql.createConnection({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306), user: process.env.DB_USERNAME, password: process.env.DB_PASSWORD, database: process.env.DB_NAME });
  try {
    await db.beginTransaction();
    let added = 0;
    for (const [type, name, quantity, code] of PARTS) {
      const [[there]] = await db.query('SELECT id FROM assets WHERE name=?', [name]);
      if (there) continue;
      let [[category]] = await db.query("SELECT id FROM asset_categories WHERE LOWER(name)=LOWER(?) AND type='HARDWARE'", [type]);
      if (!category) {
        category = { id: randomUUID() };
        await db.query("INSERT INTO asset_categories (id, name, type, isActive, createdAt, updatedAt) VALUES (?,?,'HARDWARE',1,NOW(),NOW())", [category.id, type]);
      }
      const id = randomUUID();
      await db.query("INSERT INTO assets (id, assetTag, name, kind, status, category_id, quantity, quantityAssigned, createdAt, updatedAt) VALUES (?,?,?,'HARDWARE','AVAILABLE',?,?,0,NOW(),NOW())", [id, `DEMO-${code}`, name, category.id, quantity]);
      for (let n = 1; n <= quantity; n += 1)
        await db.query("INSERT INTO asset_units (id, asset_id, unit_code, serial_number, status, createdAt, updatedAt) VALUES (?,?,?,?,'AVAILABLE',NOW(),NOW())", [randomUUID(), id, `${code}-${String(n).padStart(3, '0')}`, `${code}${26000 + n * 137}`]);
      added += 1;
    }
    await db.commit();
    console.log(`Dummy PC parts added: ${added} items.`);
  } catch (e) { await db.rollback(); throw e; } finally { await db.end(); }
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
