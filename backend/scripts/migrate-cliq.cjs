require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
async function main() {
  const db = await mysql.createConnection({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USERNAME, password: process.env.DB_PASSWORD, database: process.env.DB_NAME });
  let locked = false;
  try {
    const [[lock]] = await db.query("SELECT GET_LOCK('itam:migration:cliq',0) AS acquired");
    if (Number(lock.acquired) !== 1) throw new Error('Migration already running');
    locked = true;
    const [columns] = await db.query("SHOW COLUMNS FROM systems");
    for (const name of ['deviceId', 'serialNumber']) {
      if (!columns.some(c => c.Field === name)) await db.query('ALTER TABLE systems ADD COLUMN ' + name + ' VARCHAR(255) NULL');
    }
    const sql = fs.readFileSync(path.join(__dirname, '../migrations/015_cliq_notifications.sql'), 'utf8');
    for (const statement of sql.split(';').map(s => s.trim()).filter(Boolean)) await db.query(statement);
    console.log('Cliq notifications and workstation identifiers migration complete.');
  } finally {
    if (locked) await db.query("SELECT RELEASE_LOCK('itam:migration:cliq')");
    await db.end();
  }
}
main().catch(() => { console.error('Cliq migration failed; verify database permissions and schema.'); process.exitCode = 1; });
