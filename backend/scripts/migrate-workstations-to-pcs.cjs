// Preview the current root export: npm run migrate:workstations-to-pcs -- --dump
// Preview the configured database: npm run migrate:workstations-to-pcs
// Test only the configured connection: npm run migrate:workstations-to-pcs -- --check-connection
// Apply (after backup + pause writes): npm run migrate:workstations-to-pcs -- --apply --actor=ADMIN_EMAIL_OR_ID
const path = require('node:path');
const { randomUUID, createHash } = require('node:crypto');
const { FIELDS, stableId, readDump, planMigration } = require('./workstation-pc-plan.cjs');

function connectionOptions(env = process.env) {
  const required = ['DB_HOST', 'DB_USERNAME', 'DB_NAME'];
  const missing = required.filter(key => !env[key]?.trim());
  if (missing.length) throw new Error(`Database configuration is incomplete: ${missing.join(', ')}. Check backend/.env or the server container environment.`);
  const port = Number(env.DB_PORT || 3306), connectTimeout = Number(env.DB_CONNECT_TIMEOUT_MS || 15000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('DB_PORT must be a valid TCP port.');
  if (!Number.isInteger(connectTimeout) || connectTimeout < 1000 || connectTimeout > 120000) throw new Error('DB_CONNECT_TIMEOUT_MS must be between 1000 and 120000 milliseconds.');
  return { host: env.DB_HOST.trim(), port, user: env.DB_USERNAME, password: env.DB_PASSWORD, database: env.DB_NAME, connectTimeout, dateStrings: true, supportBigNumbers: true, bigNumberStrings: true };
}

function connectionAttempts(env = process.env) {
  const attempts = Number(env.DB_CONNECT_ATTEMPTS || 3);
  if (!Number.isInteger(attempts) || attempts < 1 || attempts > 6) throw new Error('DB_CONNECT_ATTEMPTS must be between 1 and 6.');
  return attempts;
}

const retryableConnectionErrors = new Set([
  'ETIMEDOUT', 'ESOCKETTIMEDOUT', 'ECONNRESET', 'ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH',
  'EAI_AGAIN', 'PROTOCOL_CONNECTION_LOST', 'PROTOCOL_SEQUENCE_TIMEOUT',
]);

function connectionFailure(error, options) {
  const target = `${options.host}:${options.port}`, code = error.code || 'UNKNOWN';
  const prefix = `MySQL connection failed (${code}) to ${target}. No migration changes were made.`;
  if (['ETIMEDOUT', 'EHOSTUNREACH', 'ENETUNREACH', 'ESOCKETTIMEDOUT', 'ECONNRESET', 'PROTOCOL_CONNECTION_LOST', 'PROTOCOL_SEQUENCE_TIMEOUT'].includes(code)) {
    return `${prefix}\nThe database did not complete a connection. Check the network, VPN, MySQL firewall/remote-access allowlist, or run the command on the backend server that can reach MySQL.\nWindows check: Test-NetConnection -ComputerName ${options.host} -Port ${options.port}\nOnce reachable, run this migration with --check-connection, then --dry-run before applying.`;
  }
  if (code === 'ECONNREFUSED') return `${prefix}\nThe host refused the TCP connection. Check the MySQL service, listener address, port, or an SSH tunnel if you use one.`;
  if (code === 'EACCES' || code === 'EPERM') return `${prefix}\nThe connection was blocked by this environment or an outbound network policy. Try from an authorized backend host.`;
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return `${prefix}\nThe database hostname could not be resolved. Check DB_HOST and DNS.`;
  if (code === 'ER_ACCESS_DENIED_ERROR' || code === 'ER_DBACCESS_DENIED_ERROR' || code === 'ER_HOST_NOT_PRIVILEGED') return `${prefix}\nMySQL is reachable but rejected authentication or access. Check the configured database account and permitted client host.`;
  if (code === 'ER_BAD_DB_ERROR') return `${prefix}\nThe configured database does not exist. Check DB_NAME.`;
  return `${prefix}\nCheck the MySQL configuration and server logs.`;
}

// Retry only the initial handshake and a read-only probe. Once a connection is
// returned to main(), schema checks, transactions and commits are NEVER retried.
// In particular, losing the connection during COMMIT must not trigger replay.
async function connectWithRetry(mysql, options, attempts, {
  wait = ms => new Promise(resolve => setTimeout(resolve, ms)),
  log = console.log,
} = {}) {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    log(`Connecting to MySQL at ${options.host}:${options.port} (attempt ${attempt}/${attempts}, ${options.connectTimeout / 1000}s timeout)...`);
    let connection;
    try {
      connection = await mysql.createConnection(options);
      await connection.query({ sql: 'SELECT 1', timeout: options.connectTimeout });
      log('MySQL connection established.');
      return connection;
    } catch (error) {
      if (connection) {
        // Destroy a failed preflight connection rather than reuse it.
        try { connection.destroy(); } catch { /* already closed */ }
      }
      if (!retryableConnectionErrors.has(error.code) || attempt === attempts) throw new Error(connectionFailure(error, options));
      const delay = Math.min(1000 * 2 ** (attempt - 1), 8000);
      log(`Transient connection error (${error.code}). Retrying in ${delay / 1000}s; no migration changes made.`);
      await wait(delay);
    }
  }
  throw new Error('No MySQL connection attempt was made.');
}

async function readLive(db, lock = false) {
  const snapshot = {};
  for (const [table, fields] of Object.entries(FIELDS)) {
    const cols = fields.split(' ').map(c => `\`${c}\``).join(', ');
    [snapshot[table]] = await db.query(`SELECT ${cols} FROM \`${table}\`${lock ? ' FOR UPDATE' : ''}`);
  }
  return snapshot;
}

function assertBarcodes(snapshot) {
  const codes = snapshot.asset_units.map(u => String(u.barcode ?? ''));
  if (codes.some(c => !/^\d+$/.test(c) || BigInt(c) < 10000000n) || new Set(codes).size !== codes.length) {
    throw new Error('Inventory barcodes are incomplete or duplicated. Run npm run migrate:barcodes first.');
  }
}

function report(plan, snapshot, label) {
  console.log(`\n${label}: ${snapshot.systems.length} systems, ${snapshot.asset_units.length} physical inventory units.`);
  console.table(plan.workstations.map(w => ({
    workstation: w.source.systemTag, PC: w.pc.tag, inventory: w.pc.reuse ? 'Reuse existing unit' : 'Create unit',
    newParts: w.parts.length, existingParts: w.moves.length,
  })));
  if (plan.laptops.length) console.table(plan.laptops.map(w => ({
    workstation: w.source.systemTag, laptop: w.asset.name, unitCode: w.unit.unit_code, barcode: w.unit.barcode,
    inventory: w.action === 'link' ? 'Link exact existing unit' : w.fillIdentifiers ? 'Verify and fill missing identifiers' : 'Already linked; verified',
  })));
  for (const w of plan.workstations) {
    if (w.parts.length) console.log(`  ${w.source.systemTag}: ${w.parts.map(p => `${p.name}`).join(' | ')}`);
    for (const warning of w.warnings) console.log(`  REVIEW ${w.source.systemTag}: ${warning}`);
  }
  for (const row of plan.skipped) console.log(`  SKIP ${row.tag}: ${row.reason}`);
  for (const row of plan.conflicts) console.log(`  CONFLICT ${row.tag}: ${row.reason}`);
  const newPc = plan.workstations.filter(w => !w.pc.reuse).length;
  const newParts = plan.workstations.reduce((n, w) => n + w.parts.length, 0);
  console.log(`\nPC records: ${plan.workstations.length}; new PC asset units: ${newPc}; new parts: ${newParts} units of ${plan.items} items; new categories: ${plan.categories.length}; conflicts: ${plan.conflicts.length}.`);
  console.log(`Laptop workstations: ${plan.laptops.length} (${plan.laptops.filter(w => w.action === 'retain').length} existing links verified; ${plan.laptops.filter(w => w.action === 'link').length} existing units to link; 0 duplicate laptop assets); existing built PC links verified: ${plan.linkedPcs.length}.`);
  console.log('Original workstations, employees, peripherals, software links, specs and attachments remain in place.');
  console.log('RAM and storage descriptions represent recorded totals, not confirmed physical module/drive counts. No unknown purchase dates, prices, serials or missing components are fabricated.');
}

async function insert(db, table, row) {
  const keys = Object.keys(row);
  await db.execute(`INSERT INTO \`${table}\` (${keys.map(k => `\`${k}\``).join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`, Object.values(row));
}
async function updateOne(db, sql, params, label) {
  const [result] = await db.execute(sql, params);
  if (result.affectedRows !== 1) throw new Error(`${label}: expected one matching row, found ${result.affectedRows}.`);
}

async function applyPlan(db, plan, snapshot, actor) {
  if (plan.conflicts.length) throw new Error('Resolve all conflicts before applying; no changes were made.');
  for (const c of plan.categories) await insert(db, 'asset_categories', { id: c.id, name: c.name, type: 'HARDWARE', isActive: 1 });
  const who = `${actor.name} (workstation PC migration)`;
  const expected = [];
  const originalAssets = new Map(snapshot.assets.map(a => [a.id, a]));
  const active = snapshot.asset_assignments.filter(a => a.status === 'ACTIVE');
  const logAsset = async (assetId, unitId, action, fromValue, toValue, notes) => insert(db, 'asset_history', {
    id: randomUUID(), asset_id: assetId, asset_unit_id: unitId, action, performedBy: who.slice(0, 255), fromValue, toValue, notes,
  });
  const logInventory = async (assetId, changeType, delta, quantity, assigned, reason) => insert(db, 'inventory_history', {
    id: randomUUID(), asset_id: assetId, changeType, quantityDelta: delta, quantity_after: quantity, quantity_assigned_after: assigned, performedBy: who.slice(0, 255), reason,
  });
  const assign = async (assetId, unitId, systemId, notes) => insert(db, 'asset_assignments', {
    id: randomUUID(), asset_id: assetId, asset_unit_id: unitId, employee_id: null, system_id: systemId, assigned_by: actor.id, status: 'ACTIVE', notes,
  });
  const verifyDesk = async s => {
    const [[desk]] = await db.query('SELECT employee_id, organisation_id, systemTag, category_id, pc_unit_id FROM systems WHERE id=?', [s.id]);
    if (!desk || desk.employee_id !== s.employee_id || desk.organisation_id !== s.organisation_id || desk.systemTag !== s.systemTag || desk.category_id !== s.category_id || desk.pc_unit_id !== null) throw new Error(`Original workstation ${s.systemTag} changed unexpectedly.`);
  };
  // Laptops are complete inventory computers. Do NOT create another systems
  // record with pc_unit_id or decompose the laptop's integrated components.
  for (const w of plan.laptops) {
    const { source: s, unit, asset } = w;
    const notes = `Verified existing laptop for workstation ${s.systemTag}; original inventory identity retained.`;
    if (w.action === 'link') {
      await updateOne(db, "UPDATE asset_units SET status='ASSIGNED', serial_number=CASE WHEN serial_number IS NULL OR TRIM(serial_number)='' THEN ? ELSE serial_number END, device_id=CASE WHEN device_id IS NULL OR TRIM(device_id)='' THEN ? ELSE device_id END WHERE id=? AND status='AVAILABLE'", [w.serial, w.deviceId, unit.id], 'Existing laptop unit');
      await assign(asset.id, unit.id, s.id, notes);
      const [[counts]] = await db.query("SELECT COUNT(*) AS total, SUM(status='ASSIGNED') AS assigned FROM asset_units WHERE asset_id=?", [asset.id]);
      await updateOne(db, 'UPDATE assets SET quantityAssigned=?, status=? WHERE id=?', [Number(counts.assigned), Number(counts.assigned) === Number(counts.total) ? 'ASSIGNED' : 'AVAILABLE', asset.id], 'Laptop parent count');
      await logAsset(asset.id, unit.id, 'WORKSTATION_LAPTOP_MIGRATION', null, s.systemTag, notes);
      await logInventory(asset.id, 'ASSIGNED', 0, Number(counts.total), Number(counts.assigned), notes);
    } else if (w.fillIdentifiers) {
      await updateOne(db, "UPDATE asset_units SET serial_number=CASE WHEN serial_number IS NULL OR TRIM(serial_number)='' THEN ? ELSE serial_number END, device_id=CASE WHEN device_id IS NULL OR TRIM(device_id)='' THEN ? ELSE device_id END WHERE id=? AND status='ASSIGNED'", [w.serial, w.deviceId, unit.id], 'Laptop hardware identifiers');
      await logAsset(asset.id, unit.id, 'WORKSTATION_LAPTOP_IDENTIFIERS', s.systemTag, unit.unit_code, notes);
    }
    await verifyDesk(s);
    expected.push({ unitId: unit.id, assetId: asset.id, systemId: s.id, assignmentId: w.assignment?.id, verifyCounts: true, laptop: true });
  }
  for (const w of plan.linkedPcs) {
    await verifyDesk(w.source);
    expected.push({ unitId: w.unit.id, assetId: w.asset.id, systemId: w.source.id, assignmentId: w.assignment.id, verifyCounts: true });
  }
  // Items this script made, now or in an earlier run. A matching part joins its item as one more unit.
  const made = new Map(snapshot.assets.map(a => [a.id, { quantity: Number(a.quantity), assigned: Number(a.quantityAssigned) }]));
  const newInventory = async (item, org, target, source, notes) => {
    const assetId = item.assetId || item.id;
    const count = made.get(assetId);
    if (!count) {
      await insert(db, 'assets', { id: assetId, name: item.name, kind: 'HARDWARE', organisation_id: org, category_id: item.categoryId, status: 'ASSIGNED', condition: 'GOOD', quantity: 1, quantityAssigned: 1, tracking_mode: item.assetId ? 'INDIVIDUAL' : 'QUANTITY' });
      made.set(assetId, { quantity: 1, assigned: 1 });
    } else {
      count.quantity += 1; count.assigned += 1;
      await updateOne(db, "UPDATE assets SET quantity=?, quantityAssigned=?, status=IF(?>=?,'ASSIGNED','AVAILABLE') WHERE id=?", [count.quantity, count.assigned, count.assigned, count.quantity, assetId], 'Item count');
    }
    const { quantity, assigned } = made.get(assetId);
    // No explicit barcode: the DB's validated AUTO_INCREMENT allocator owns it.
    await insert(db, 'asset_units', { id: item.unitId, asset_id: assetId, unit_code: item.code, serial_number: item.serial ?? null, device_id: item.deviceId ?? null, status: 'ASSIGNED', condition: 'GOOD', notes });
    await assign(assetId, item.unitId, target, notes);
    await logAsset(assetId, item.unitId, 'WORKSTATION_PC_MIGRATION', source.systemTag, item.code, notes);
    await logInventory(assetId, 'ADJUSTMENT', 1, quantity, assigned - 1, notes);
    await logInventory(assetId, 'ASSIGNED', 0, quantity, assigned, `Linked to ${target === source.id ? source.systemTag : 'the migrated PC'}.`);
    expected.push({ unitId: item.unitId, assetId, systemId: target, newInventory: true });
  };

  for (const w of plan.workstations) {
    const { source: s, pc } = w;
    const notes = `Made from the details of workstation ${s.systemTag}. Purchase date and price were not supplied; recorded hardware identifiers are retained.`;
    await insert(db, 'systems', { id: pc.id, systemTag: pc.tag, name: pc.name, notes, employee_id: null,
      organisation_id: s.organisation_id, category_id: pc.categoryId, deviceId: pc.deviceId, serialNumber: pc.serial, pc_unit_id: null });

    if (!pc.reuse) {
      await newInventory(pc, s.organisation_id, s.id, s, notes);
    } else {
      // Inventory identity, barcode, photos, documents and purchase data remain intact.
      await updateOne(db, `UPDATE asset_units SET unit_code=COALESCE(NULLIF(unit_code,''), ?), serial_number=COALESCE(NULLIF(serial_number,''), ?), device_id=COALESCE(NULLIF(device_id,''), ?), status='ASSIGNED' WHERE id=?`,
        [pc.code, pc.serial, pc.deviceId, pc.unitId], 'Existing PC unit');
      if (!pc.existingAssignment) {
        await assign(pc.assetId, pc.unitId, s.id, notes);
        const [[counts]] = await db.query(`SELECT COUNT(*) AS total, SUM(status='ASSIGNED') AS assigned FROM asset_units WHERE asset_id=?`, [pc.assetId]);
        const quantity = Math.max(Number(originalAssets.get(pc.assetId).quantity), Number(counts.total)), assigned = Number(counts.assigned);
        await updateOne(db, 'UPDATE assets SET quantity=?, quantityAssigned=?, status=? WHERE id=?', [quantity, assigned, assigned === Number(counts.total) ? 'ASSIGNED' : 'AVAILABLE', pc.assetId], 'Existing PC parent');
        await logInventory(pc.assetId, 'ASSIGNED', 0, quantity, assigned, notes);
      }
      await logAsset(pc.assetId, pc.unitId, 'WORKSTATION_PC_MIGRATION', s.systemTag, pc.tag, notes);
      expected.push({ unitId: pc.unitId, assetId: pc.assetId, systemId: s.id });
    }
    await updateOne(db, 'UPDATE systems SET pc_unit_id=? WHERE id=? AND pc_unit_id IS NULL', [pc.unitId, pc.id], 'PC inventory reference');
    await insert(db, 'system_specs', { id: stableId(s.id, 'pc-specs'), system_id: pc.id, ...pc.specs });

    const transferred = new Set();
    for (const { assignment: a, unit } of w.moves) {
      // Keep the old assignment/history as a closed row. Create a new active
      // PC assignment, without ever duplicating or returning the unit to stock.
      await updateOne(db, "UPDATE asset_assignments SET status='RETURNED', returnedAt=NOW() WHERE id=? AND status='ACTIVE' AND system_id=?", [a.id, s.id], 'Old component assignment');
      await assign(a.asset_id, unit.id, pc.id, `Moved from ${s.systemTag} to its PC; same physical component.`);
      await logAsset(a.asset_id, unit.id, 'WORKSTATION_PC_COMPONENT_TRANSFER', s.systemTag, pc.tag, 'Existing component moved into the new PC. Original custody history retained.');
      const parent = originalAssets.get(a.asset_id);
      await logInventory(a.asset_id, 'ASSIGNED', 0, Number(parent.quantity), Number(parent.quantityAssigned), `Transferred from ${s.systemTag} to ${pc.tag}; no stock change.`);
      transferred.add(a.id);
      expected.push({ unitId: unit.id, assetId: a.asset_id, systemId: pc.id });
    }
    for (const p of w.parts) {
      const detail = `From the details of workstation ${s.systemTag}: ${p.recorded}.${p.aggregate ? ' This is the recorded total; the number of sticks or drives was not recorded.' : ''}`;
      await newInventory(p, s.organisation_id, pc.id, s, detail);
    }

    // Verify original desk and untouched assignments before committing.
    await verifyDesk(s);
    const [retained] = await db.query("SELECT id FROM asset_assignments WHERE system_id=? AND status='ACTIVE'", [s.id]);
    const retainedIds = new Set(retained.map(a => a.id));
    for (const a of active.filter(a => a.system_id === s.id && !transferred.has(a.id))) {
      if (!retainedIds.has(a.id)) throw new Error(`Original assignment lost on ${s.systemTag}.`);
    }
    const [[linked]] = await db.query('SELECT pc_unit_id, employee_id FROM systems WHERE id=?', [pc.id]);
    if (linked?.pc_unit_id !== pc.unitId || linked.employee_id !== null) throw new Error(`PC record ${pc.tag} does not reference its unit.`);
  }
  for (const row of expected) {
    const [matches] = await db.query(`SELECT x.id AS assignmentId, x.system_id, x.asset_id, x.employee_id, u.status, u.barcode, a.quantity, a.quantityAssigned,
        (SELECT COUNT(*) FROM asset_units n WHERE n.asset_id=a.id) AS units, (SELECT COUNT(*) FROM asset_units n WHERE n.asset_id=a.id AND n.status='ASSIGNED') AS inUse
      FROM asset_assignments x JOIN asset_units u ON u.id=x.asset_unit_id AND u.asset_id=x.asset_id JOIN assets a ON a.id=u.asset_id
      WHERE x.asset_unit_id=? AND x.status='ACTIVE'`, [row.unitId]);
    const m = matches[0];
    if (matches.length !== 1 || m.system_id !== row.systemId || m.asset_id !== row.assetId || m.employee_id !== null || m.status !== 'ASSIGNED' || BigInt(m.barcode) < 10000000n) throw new Error(`Custody/barcode verification failed for unit ${row.unitId}.`);
    if (row.assignmentId && m.assignmentId !== row.assignmentId) throw new Error(`Original computer assignment changed for unit ${row.unitId}.`);
    if ((row.newInventory || row.verifyCounts) && (Number(m.quantity) !== Number(m.units) || Number(m.quantityAssigned) !== Number(m.inUse))) throw new Error(`Inventory count verification failed for unit ${row.unitId}.`);
    if (row.laptop) {
      const [[pc]] = await db.query('SELECT COUNT(*) AS n FROM systems WHERE pc_unit_id=?', [row.unitId]);
      if (Number(pc.n)) throw new Error(`Laptop unit ${row.unitId} must not be duplicated as a built PC.`);
    }
  }
  return expected.length;
}

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes('--apply'), dump = args.includes('--dump'), check = args.includes('--check-connection'), actorArg = args.find(a => a.startsWith('--actor='))?.slice(8);
  if (args.some(a => !['--apply', '--dump', '--dry-run', '--check-connection'].includes(a) && !a.startsWith('--actor='))) throw new Error('Use --dump, --check-connection, --dry-run, or --apply --actor=ADMIN_EMAIL_OR_ID.');
  if (check && (apply || dump || args.includes('--dry-run'))) throw new Error('--check-connection is a standalone read-only connection test.');
  if (apply && (dump || args.includes('--dry-run'))) throw new Error('--apply is only for the live configured database, without preview flags.');
  if (apply && !actorArg) throw new Error('Provide --actor=ADMIN_EMAIL_OR_ID to attribute the migration to an active administrator.');
  if (dump) {
    const s = readDump(path.join(__dirname, '../../db.sql'));
    assertBarcodes(s);
    const plan = planMigration(s); report(plan, s, 'READ-ONLY ROOT DB.SQL PREVIEW');
    if (plan.conflicts.length) process.exitCode = 1;
    return;
  }
  require('dotenv').config({ path: path.join(__dirname, '../.env') });
  const mysql = require('mysql2/promise');
  const options = connectionOptions();
  const db = await connectWithRetry(mysql, options, connectionAttempts());
  let locked = false, transaction = false;
  const lock = `ws-pc-${createHash('sha256').update(process.env.DB_NAME || '').digest('hex').slice(0, 32)}`;
  try {
    if (check) {
      console.log('MySQL connection and database access verified. No migration changes made.');
      return;
    }
    const [[schema]] = await db.query(`SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema=DATABASE() AND ((table_name='systems' AND column_name='pc_unit_id') OR (table_name='asset_units' AND column_name='barcode'))`);
    if (Number(schema.n) !== 2) throw new Error('Run npm run migrate:pcs and npm run migrate:barcodes before this data migration.');
    if (apply) {
      const [[got]] = await db.query('SELECT GET_LOCK(?, 0) AS acquired', [lock]);
      if (Number(got.acquired) !== 1) throw new Error('Another workstation migration is running.');
      locked = true;
      await db.beginTransaction(); transaction = true;
    }
    const snapshot = await readLive(db, apply); assertBarcodes(snapshot);
    const plan = planMigration(snapshot); report(plan, snapshot, apply ? 'LIVE APPLY PLAN' : 'LIVE READ-ONLY PREVIEW');
    if (plan.conflicts.length) throw new Error('Resolve the reported conflicts before migrating.');
    if (!apply) { console.log('No changes made. Use --apply --actor=ADMIN_EMAIL_OR_ID to execute.'); return; }
    const [actors] = await db.query(`SELECT u.id, u.name FROM users u JOIN roles r ON r.id=u.role_id WHERE (u.id=? OR u.email=?) AND u.status='ACTIVE' AND LOWER(r.name) IN ('admin','super_admin','developer')`, [actorArg, actorArg]);
    if (actors.length !== 1) throw new Error('The migration actor must be a single active admin, super_admin or developer.');
    const count = await applyPlan(db, plan, snapshot, actors[0]);
    await db.commit(); transaction = false;
    console.log(`Committed ${plan.workstations.length} PC records; verified ${plan.laptops.length} laptop workstations and ${count} physical unit assignments. Existing desks preserved.`);
  } catch (error) {
    if (transaction) await db.rollback();
    throw error;
  } finally {
    try { if (locked) await db.query('SELECT RELEASE_LOCK(?)', [lock]); } finally { await db.end(); }
  }
}

if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { readLive, assertBarcodes, applyPlan, connectionOptions, connectionFailure, connectionAttempts, connectWithRetry };
