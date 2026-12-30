const { test } = require('node:test');
const assert = require('node:assert/strict');
const { planMigration, stableId, discreteGraphics, partName, readDump } = require('../scripts/workstation-pc-plan.cjs');
const { assertBarcodes, applyPlan, connectionOptions, connectionFailure, connectionAttempts, connectWithRetry } = require('../scripts/migrate-workstations-to-pcs.cjs');
const { existsSync } = require('node:fs');
const { join } = require('node:path');

function fixture() {
  const category = (id, name) => ({ id, name, type: 'HARDWARE', isActive: 1, organisation_id: null });
  const desk = (id, systemTag, category_id) => ({ id, systemTag, category_id, employee_id: 'employee', organisation_id: 'org', pc_unit_id: null });
  return {
    systems: [desk('desk', 'ORG-PC01', 'desktop'), desk('lap', 'ORG-LAP01', 'laptop')],
    system_specs: [{ system_id: 'desk', processor: 'AMD Ryzen 9 7900', ram: '32GB Speed 4800MT/s', local_storage: '1TB', graphics_card: 'NVIDIA GeForce RTX 5060 Ti (8GB) AMD Radeon (TM) Graphics (486MB)', operating_system: 'Windows 11' }],
    asset_categories: [category('desktop', 'Desktop PC'), category('laptop', 'Laptop'), category('monitor', 'Monitor'), category('cpu', 'PROCESSOR')],
    assets: [{ id: 'screen', name: 'Monitor', kind: 'HARDWARE', category_id: 'monitor' }, { id: 'laptop-asset', name: 'Laptop', kind: 'HARDWARE', category_id: 'laptop' }],
    asset_units: [{ id: 'screen-unit', asset_id: 'screen', status: 'ASSIGNED', barcode: '10000001' }, { id: 'laptop-unit', asset_id: 'laptop-asset', status: 'ASSIGNED', barcode: '10000002' }],
    asset_assignments: [{ id: 'screen-assignment', asset_id: 'screen', asset_unit_id: 'screen-unit', system_id: 'desk', status: 'ACTIVE' }, { id: 'laptop-assignment', asset_id: 'laptop-asset', asset_unit_id: 'laptop-unit', system_id: 'lap', status: 'ACTIVE' }],
  };
}

test('legacy desktop gets its own PC; laptop, monitor and desk owner remain in place', () => {
  const snapshot = fixture(), before = JSON.stringify(snapshot), plan = planMigration(snapshot);
  assert.equal(JSON.stringify(snapshot), before);
  assert.equal(plan.conflicts.length, 0);
  assert.equal(plan.workstations.length, 1);
  const [w] = plan.workstations;
  assert.equal(w.source.employee_id, 'employee');
  assert.equal(w.pc.tag, 'ORG-PC01-CPU');
  assert.equal(w.pc.id, stableId('desk', 'pc-system'));
  assert.equal(w.pc.specs.operating_system, 'Windows 11');
  assert.equal(w.parts.length, 4);
  assert.deepEqual(w.parts.filter(p => p.aggregate).map(p => p.slot), ['ram', 'storage']);
  assert.equal(w.parts.find(p => p.slot === 'gpu').name, 'NVIDIA GeForce RTX 5060 Ti 8 GB');
  assert.equal(w.parts.find(p => p.slot === 'gpu').recorded, 'NVIDIA GeForce RTX 5060 Ti (8GB)');
  assert.equal(w.pc.name, 'ORG-PC01');
  assert.equal(w.moves.length, 0);
  assert.equal(plan.laptops[0].source.systemTag, 'ORG-LAP01');
  assert.equal(plan.laptops[0].unit.id, 'laptop-unit');
  assert.equal(plan.laptops[0].action, 'retain');
  assert.equal(plan.laptops[0].assignment.id, 'laptop-assignment');
  assert.deepEqual(plan.categories.map(c => c.name), ['RAM', 'Storage', 'Graphics card']);
});

test('recorded text becomes a clean item name', () => {
  assert.equal(partName('processor', 'Intel(R)  Core(TM)  i5-10400 CPU @ 2.90GHz (2.90) GHz)'), 'Intel Core i5-10400');
  assert.equal(partName('processor', 'Intel \uFFFD Core\uFFFD i7-6700 CPU @ 3.40GHz 3.40 GHz'), 'Intel Core i7-6700');
  assert.equal(partName('processor', 'AMD Ryzen 5 5600X 6-Core Processor (3.70GHz)'), 'AMD Ryzen 5 5600X');
  assert.equal(partName('ram', '32GB Speed 4800 MT/s'), '32 GB RAM 4800 MT/s');
  assert.equal(partName('ram', '16GB'), '16 GB RAM');
  assert.equal(partName('storage', '1.98TB'), '1.98 TB storage');
  assert.equal(partName('gpu', '8GB AMD Radeon RX 6600'), 'AMD Radeon RX 6600 8 GB');
  assert.equal(partName('gpu', 'NVIDIA GeForce RTR 4060 (8GB)'), 'NVIDIA GeForce RTX 4060 8 GB');
});

test('the same part in one company is one item with two units; another company keeps its own', () => {
  const snapshot = fixture(), spec = snapshot.system_specs[0];
  snapshot.systems.push({ ...snapshot.systems[0], id: 'desk2', systemTag: 'ORG-PC02' }, { ...snapshot.systems[0], id: 'desk3', systemTag: 'OTHER-PC01', organisation_id: 'other' });
  snapshot.system_specs.push({ ...spec, system_id: 'desk2' }, { ...spec, system_id: 'desk3' });
  const plan = planMigration(snapshot), ram = plan.workstations.map(w => w.parts.find(p => p.slot === 'ram'));
  assert.equal(plan.conflicts.length, 0);
  assert.equal(ram[0].id, ram[1].id);
  assert.notEqual(ram[0].id, ram[2].id);
  assert.equal(new Set(ram.map(p => p.unitId)).size, 3);
  assert.equal(plan.items, 8);
});

test('Apple silicon and integrated graphics do not invent removable inventory parts', () => {
  const snapshot = fixture();
  snapshot.system_specs[0].processor = 'Apple M4';
  const [w] = planMigration(snapshot).workstations;
  assert.equal(w.parts.length, 0);
  assert.equal(w.pc.specs.processor, 'Apple M4');
  assert.equal(discreteGraphics('128MB Intel(R) UHD Graphics 620'), null);
  assert.equal(discreteGraphics('AMD Radeon (TM) Graphics (486MB)'), null);
  assert.equal(discreteGraphics('8GB AMD Radeon RX 6600'), '8GB AMD Radeon RX 6600');
});

test('existing physical component is moved rather than duplicated', () => {
  const snapshot = fixture();
  snapshot.assets.push({ id: 'processor', name: 'AMD Ryzen 9 7900', kind: 'HARDWARE', category_id: 'cpu' });
  snapshot.asset_units.push({ id: 'processor-unit', asset_id: 'processor', status: 'ASSIGNED', barcode: '10000003' });
  snapshot.asset_assignments.push({ id: 'processor-assignment', asset_id: 'processor', asset_unit_id: 'processor-unit', system_id: 'desk', status: 'ACTIVE' });
  const [w] = planMigration(snapshot).workstations;
  assert.equal(w.moves[0].unit.id, 'processor-unit');
  assert.equal(w.parts.some(p => p.slot === 'processor'), false);
  snapshot.asset_assignments.push({ id: 'conflicting', asset_id: 'processor', asset_unit_id: 'processor-unit', employee_id: 'other', status: 'ACTIVE' });
  assert.equal(planMigration(snapshot).conflicts.length, 1);
});

test('existing desktop inventory identity is reused; ambiguous or occupied stock is blocked', () => {
  const snapshot = fixture();
  snapshot.systems[0].serialNumber = 'PC-SERIAL';
  snapshot.assets.push({ id: 'existing', name: 'Existing PC', kind: 'HARDWARE', category_id: 'desktop', organisation_id: 'org' });
  snapshot.asset_units.push({ id: 'existing-unit', asset_id: 'existing', serial_number: 'PC-SERIAL', status: 'AVAILABLE', barcode: '10000003', unit_code: 'EXISTING-PC' });
  const [w] = planMigration(snapshot).workstations;
  assert.equal(w.pc.unitId, 'existing-unit');
  assert.equal(w.pc.assetId, 'existing');
  assert.equal(w.pc.code, 'EXISTING-PC');
  snapshot.asset_units.at(-1).status = 'ASSIGNED';
  snapshot.asset_assignments.push({ id: 'occupied', asset_id: 'existing', asset_unit_id: 'existing-unit', system_id: 'lap', status: 'ACTIVE' });
  const conflicts = planMigration(snapshot).conflicts;
  assert.ok(conflicts.some(c => c.tag === 'ORG-PC01'));
  assert.ok(conflicts.some(c => c.tag === 'ORG-LAP01'));
});

test('rerun after PC was migrated or moved does not create another PC', () => {
  const snapshot = fixture(), [w] = planMigration(snapshot).workstations;
  snapshot.assets.push({ id: w.pc.assetId, kind: 'HARDWARE', category_id: 'desktop' });
  snapshot.asset_units.push({ id: w.pc.unitId, asset_id: w.pc.assetId, status: 'AVAILABLE', barcode: '10000003' });
  snapshot.systems.push({ id: w.pc.id, systemTag: w.pc.tag, pc_unit_id: w.pc.unitId, category_id: 'desktop', employee_id: null });
  const again = planMigration(snapshot);
  assert.equal(again.workstations.length, 0);
  assert.equal(again.conflicts.length, 0);
  assert.match(again.skipped.find(s => s.tag === 'ORG-PC01').reason, /Already migrated/);
});

test('a linked laptop remains an inventory unit, not a new PC or new laptop asset', async () => {
  const snapshot = fixture();
  snapshot.systems = snapshot.systems.filter(s => s.id === 'lap');
  const [desk] = snapshot.systems;
  const plan = planMigration(snapshot);
  assert.equal(plan.workstations.length, 0);
  assert.equal(plan.laptops.length, 1);
  assert.equal(plan.laptops[0].fillIdentifiers, false);
  const db = {
    execute: async () => { assert.fail('A healthy existing laptop must not cause any write.'); },
    query: async (sql) => {
      if (sql.includes('FROM systems WHERE id=')) return [[desk]];
      if (sql.includes('FROM asset_assignments x JOIN asset_units')) return [[{ assignmentId: 'laptop-assignment', system_id: 'lap', asset_id: 'laptop-asset', employee_id: null, status: 'ASSIGNED', barcode: '10000002', quantity: 1, quantityAssigned: 1, units: 1, inUse: 1 }]];
      if (sql.includes('FROM systems WHERE pc_unit_id=')) return [[{ n: 0 }]];
      assert.fail(`Unexpected verification query: ${sql}`);
    },
  };
  assert.equal(await applyPlan(db, plan, snapshot, { id: 'admin', name: 'Admin' }), 1);
});

test('laptop without assignment can reuse exact free inventory identity, never guess from specs', () => {
  const s = fixture(), laptop = s.systems.find(w => w.id === 'lap'), unit = s.asset_units.find(u => u.id === 'laptop-unit');
  s.asset_assignments = s.asset_assignments.filter(a => a.system_id !== 'lap');
  unit.status = 'AVAILABLE'; unit.device_id = 'DEVICE-001';
  s.system_specs.push({ system_id: 'lap', processor: 'Intel Core i5', ram: '16GB' });
  assert.match(planMigration(s).conflicts.find(c => c.tag === 'ORG-LAP01').reason, /no verified inventory link/);
  laptop.deviceId = unit.device_id;
  const p = planMigration(s);
  assert.equal(p.conflicts.length, 0);
  assert.equal(p.laptops[0].action, 'link');
  assert.equal(p.laptops[0].unit.id, unit.id);
  assert.equal(p.workstations.length, 1);
  unit.status = 'ASSIGNED';
  s.asset_assignments.push({ id: 'other', asset_id: unit.asset_id, asset_unit_id: unit.id, employee_id: 'other-person', status: 'ACTIVE' });
  assert.match(planMigration(s).conflicts.find(c => c.tag === 'ORG-LAP01').reason, /assigned elsewhere/);
});

test('restoring an exact laptop link assigns the same inventory barcode without inserts into assets or systems', async () => {
  const s = fixture();
  s.systems = s.systems.filter(w => w.id === 'lap');
  s.asset_assignments = [];
  const [desk] = s.systems, unit = s.asset_units.find(u => u.id === 'laptop-unit');
  desk.deviceId = unit.device_id = 'LAPTOP-ID'; unit.status = 'AVAILABLE';
  const p = planMigration(s), writes = [];
  const db = {
    execute: async (sql, values) => { writes.push({ sql, values }); return [{ affectedRows: 1 }]; },
    query: async (sql) => {
      if (sql.includes('SELECT COUNT(*) AS total')) return [[{ total: 1, assigned: 1 }]];
      if (sql.includes('FROM systems WHERE id=')) return [[desk]];
      if (sql.includes('FROM asset_assignments x JOIN asset_units')) return [[{ system_id: 'lap', asset_id: 'laptop-asset', employee_id: null, status: 'ASSIGNED', barcode: '10000002', quantity: 1, quantityAssigned: 1, units: 1, inUse: 1 }]];
      if (sql.includes('FROM systems WHERE pc_unit_id=')) return [[{ n: 0 }]];
      assert.fail(`Unexpected verification query: ${sql}`);
    },
  };
  assert.equal(p.conflicts.length, 0);
  assert.equal(await applyPlan(db, p, s, { id: 'admin', name: 'Admin' }), 1);
  assert.ok(writes.some(w => /INSERT INTO `asset_assignments`/.test(w.sql) && w.values.includes('laptop-unit') && w.values.includes('lap')));
  assert.ok(writes.every(w => !/INSERT INTO `(assets|asset_units|systems)`/.test(w.sql)));
});

test('a workstation cannot be assigned both a laptop and a PC, or a duplicate laptop assignment', () => {
  const s = fixture();
  s.assets.push({ id: 'desktop-asset', kind: 'HARDWARE', category_id: 'desktop' });
  s.asset_units.push({ id: 'desktop-unit', asset_id: 'desktop-asset', status: 'ASSIGNED', barcode: '10000003' });
  const extra = { id: 'duplicate-computer', asset_id: 'desktop-asset', asset_unit_id: 'desktop-unit', system_id: 'lap', status: 'ACTIVE' };
  s.asset_assignments.push(extra);
  assert.match(planMigration(s).conflicts.find(c => c.tag === 'ORG-LAP01').reason, /More than one PC\/laptop/);
  s.asset_assignments.pop();
  s.asset_assignments.push({ ...s.asset_assignments.find(a => a.id === 'laptop-assignment'), id: 'duplicate', system_id: 'somewhere-else' });
  assert.match(planMigration(s).conflicts.find(c => c.tag === 'ORG-LAP01').reason, /single, valid physical unit/);
});

test('laptop identifiers can fill a missing field but cannot disagree with the existing unit', () => {
  const s = fixture(), laptop = s.systems.find(w => w.id === 'lap'), unit = s.asset_units.find(u => u.id === 'laptop-unit');
  laptop.serialNumber = 'CONFIRMED-SERIAL';
  assert.equal(planMigration(s).laptops[0].fillIdentifiers, true);
  unit.serial_number = 'DIFFERENT-SERIAL';
  assert.match(planMigration(s).conflicts.find(c => c.tag === 'ORG-LAP01').reason, /different hardware identifiers/);
});

test('an incorrectly created laptop PC record is explicitly rejected', () => {
  const s = fixture();
  s.systems.push({ id: 'invalid-wrapper', systemTag: 'ORG-LAP01-CPU', category_id: 'laptop', pc_unit_id: 'laptop-unit' });
  assert.ok(planMigration(s).conflicts.some(c => /must reference a desktop PC inventory unit/.test(c.reason)));
});

test('barcode preflight rejects low and duplicate barcodes', () => {
  const snapshot = fixture();
  assert.doesNotThrow(() => assertBarcodes(snapshot));
  snapshot.asset_units[1].barcode = '10000001';
  assert.throws(() => assertBarcodes(snapshot), /migrate:barcodes/);
  snapshot.asset_units[1].barcode = '9';
  assert.throws(() => assertBarcodes(snapshot), /migrate:barcodes/);
});

test('connection diagnostics distinguish timeout from authentication and never print credentials', () => {
  const options = connectionOptions({ DB_HOST: 'db.example.test', DB_PORT: '3307', DB_NAME: 'private_db', DB_USERNAME: 'private_user', DB_PASSWORD: 'private_password' });
  assert.equal(options.port, 3307);
  assert.equal(options.connectTimeout, 15000);
  const timeout = connectionFailure({ code: 'ETIMEDOUT', message: 'private_password' }, options);
  assert.match(timeout, /db\.example\.test:3307/);
  assert.match(timeout, /No migration changes were made/);
  assert.match(timeout, /Test-NetConnection/);
  assert.doesNotMatch(timeout, /private_db|private_user|private_password/);
  assert.match(connectionFailure({ code: 'ER_ACCESS_DENIED_ERROR' }, options), /rejected authentication/);
  assert.match(connectionFailure({ code: 'EACCES' }, options), /blocked by this environment/);
  assert.throws(() => connectionOptions({}), /DB_HOST/);
  assert.throws(() => connectionOptions({ DB_HOST: 'localhost', DB_USERNAME: 'u', DB_NAME: 'd', DB_PORT: 'bad' }), /DB_PORT/);
  assert.equal(connectionAttempts({}), 3);
  assert.equal(connectionAttempts({ DB_CONNECT_ATTEMPTS: '5' }), 5);
  assert.throws(() => connectionAttempts({ DB_CONNECT_ATTEMPTS: '0' }), /between 1 and 6/);
});

test('a timeout during the initial connection or read-only probe is retried with bounded backoff', async () => {
  const options = connectionOptions({ DB_HOST: 'localhost', DB_USERNAME: 'u', DB_NAME: 'd' });
  const delays = [], output = [];
  let connects = 0, destroyed = 0, probes = 0;
  const ready = { query: async ({ sql }) => { assert.equal(sql, 'SELECT 1'); probes++; } };
  const mysql = { createConnection: async () => {
    connects++;
    if (connects === 1) throw Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' });
    if (connects === 2) return { query: async () => { throw Object.assign(new Error('lost'), { code: 'PROTOCOL_CONNECTION_LOST' }); }, destroy: () => { destroyed++; } };
    return ready;
  } };
  const result = await connectWithRetry(mysql, options, 3, { wait: async ms => { delays.push(ms); }, log: msg => { output.push(msg); } });
  assert.equal(result, ready);
  assert.equal(connects, 3);
  assert.equal(destroyed, 1);
  assert.equal(probes, 1);
  assert.deepEqual(delays, [1000, 2000]);
  assert.ok(output.some(line => line.includes('no migration changes made')));
});

test('connection retries stop at the configured limit and never retry authentication errors', async () => {
  const options = connectionOptions({ DB_HOST: 'localhost', DB_USERNAME: 'u', DB_NAME: 'd' });
  let connects = 0;
  const run = code => connectWithRetry({ createConnection: async () => { connects++; throw Object.assign(new Error('connection error'), { code }); } }, options, 3, { wait: async () => {}, log: () => {} });
  await assert.rejects(run('ER_ACCESS_DENIED_ERROR'), /rejected authentication/);
  assert.equal(connects, 1);
  connects = 0;
  await assert.rejects(run('ETIMEDOUT'), /No migration changes were made/);
  assert.equal(connects, 3);
});

test('root export is parsed without executing SQL, and planned records are unique', { skip: !existsSync(join(__dirname, '../../db.sql')) }, () => {
  const s = readDump(join(__dirname, '../../db.sql'));
  const p = planMigration(s);
  const ids = p.workstations.flatMap(w => [w.pc.id, ...(!w.pc.reuse ? [w.pc.assetId, w.pc.unitId] : []), ...w.parts.map(x => x.unitId)]);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(p.workstations.every(w => w.source.pc_unit_id === null));
  assert.ok(p.workstations.every(w => w.source.id !== w.pc.id));
  assert.ok(p.laptops.every(w => w.unit.asset_id === w.asset.id && w.unit.barcode));
  assert.equal(new Set(p.laptops.map(w => w.unit.id)).size, p.laptops.length);
});

test('completed desktop migration and laptop links both verify on a second planning pass', () => {
  const s = fixture(), p = planMigration(s), w = p.workstations[0];
  s.assets.push({ id: w.pc.assetId, kind: 'HARDWARE', category_id: w.pc.categoryId, organisation_id: w.source.organisation_id, quantity: 1, quantityAssigned: 1 });
  s.asset_units.push({ id: w.pc.unitId, asset_id: w.pc.assetId, unit_code: w.pc.code, status: 'ASSIGNED', barcode: '10000003' });
  s.systems.push({ id: w.pc.id, systemTag: w.pc.tag, category_id: w.pc.categoryId, organisation_id: w.source.organisation_id, pc_unit_id: w.pc.unitId, employee_id: null });
  s.asset_assignments.push({ id: 'new-pc-assignment', asset_id: w.pc.assetId, asset_unit_id: w.pc.unitId, system_id: w.source.id, employee_id: null, status: 'ACTIVE' });
  const again = planMigration(s);
  assert.equal(again.conflicts.length, 0);
  assert.equal(again.workstations.length, 0);
  assert.equal(again.linkedPcs.length, 1);
  assert.equal(again.laptops.length, 1);
  assert.equal(again.laptops[0].action, 'retain');
});
