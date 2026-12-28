// Adds handover and return forms, IT requests, and the Employee role.
//   node scripts/migrate-requests.cjs         schema, permission and role
//   node scripts/migrate-requests.cjs --demo  also a dummy employee login and dummy requests
require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const mysql = require('mysql2/promise');

(async () => {
  const db = await mysql.createConnection({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306), user: process.env.DB_USERNAME, password: process.env.DB_PASSWORD, database: process.env.DB_NAME });
  try {
    const sql = fs.readFileSync(path.join(__dirname, '../migrations/014_forms_and_requests.sql'), 'utf8').replace(/^--.*$/gm, '');
    for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await db.query(s);
    let [[role]] = await db.query(`SELECT id FROM roles WHERE LOWER(TRIM(name))='employee'`);
    if (!role) {
      role = { id: randomUUID() };
      await db.query(`INSERT INTO roles (id, name, description) VALUES (?, 'employee', 'Sees their own equipment and raises requests')`, [role.id]);
    }
    console.log('Forms, requests and the Employee role are ready.');

    if (process.argv.includes('--demo')) {
      const [[person]] = await db.query(`SELECT id, name FROM employees WHERE name='Arjun Nair' AND deletedAt IS NULL`);
      const [[admin]] = await db.query(`SELECT passwordHash FROM users WHERE email='admin@itos.local'`);
      const [[used]] = await db.query(`SELECT id FROM users WHERE email='employee@itos.local' OR employee_id=?`, [person?.id ?? '']);
      if (person && admin && !used) {
        const user = randomUUID();
        await db.query(`INSERT INTO users (id, name, email, passwordHash, role_id, status, employee_id, createdAt, updatedAt) VALUES (?,?,'employee@itos.local',?,?,'ACTIVE',?,NOW(),NOW())`, [user, person.name, admin.passwordHash, role.id, person.id]);
        const [[unit]] = await db.query(`SELECT asset_unit_id AS id FROM asset_assignments WHERE employee_id=? AND status='ACTIVE' AND asset_unit_id IS NOT NULL ORDER BY assignedAt LIMIT 1`, [person.id]);
        for (const [kind, title, details, u] of [
          ['PROBLEM', 'Battery drains in an hour', 'It was fine until last week. Now it needs the charger all day.', unit?.id ?? null],
          ['EQUIPMENT', 'Need a second monitor', 'For drawing reviews at my desk.', null],
        ]) await db.query(`INSERT INTO it_requests (id, kind, title, details, asset_unit_id, raised_by, raised_by_name, employee_id) VALUES (?,?,?,?,?,?,?,?)`, [randomUUID(), kind, title, details, u, user, person.name, person.id]);
        console.log('Dummy employee login and requests added.');
      }
    }
  } catch (e) { console.error('Migration failed:', e.message); process.exitCode = 1; }
  finally { await db.end(); }
})();
