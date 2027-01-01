require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { AssetsService } = require('../dist/modules/assets/assets.service');
const { WorkstationPartsDto, ComputerPartsDto } = require('../dist/modules/simple/simple.dto');
const { validate } = require('class-validator');

function fixture() {
  const t = { LOCK: { UPDATE: 'UPDATE' } };
  const writes = [];
  const assignments = ['first', 'second'].map(id => ({
    id, assetId: 'asset', assetUnitId: `unit-${id}`, employeeId: `employee-${id}`, status: 'ACTIVE', systemId: null,
    update: async data => { Object.assign(assignments.find(a => a.id === id), data); writes.push(['returned', id]); },
  }));
  const units = assignments.map(a => ({ id: a.assetUnitId, status: 'ASSIGNED', update: async function (data) { Object.assign(this, data); writes.push(['unit', this.id, data.status]); } }));
  const asset = { id: 'asset', status: 'ASSIGNED', assignments };
  const service = Object.create(AssetsService.prototype);
  Object.assign(service, {
    findOne: async () => asset,
    sequelize: { transaction: async callback => callback(t) },
    employeeModel: { findByPk: async id => ({ id, name: id, status: 'ACTIVE' }) },
    assetModel: { findByPk: async () => asset },
    assetAssignmentModel: {
      findOne: async ({ where }) => assignments.find(a => Object.entries(where).every(([key, value]) => a[key] === value)) ?? null,
      count: async () => assignments.filter(a => a.status === 'ACTIVE').length,
      update: async (data, { where }) => { Object.assign(assignments.find(a => a.id === where.id), data); writes.push(['closed', where.id]); },
      create: async data => { writes.push(['assigned', data]); return { ...data, id: 'new' }; },
    },
    assetUnitModel: { findByPk: async id => units.find(unit => unit.id === id), count: async () => units.filter(u => u.status === 'ASSIGNED').length, findOne: async () => units[0] },
    assetTransferModel: { create: async data => ({ ...data, id: 'transfer' }) },
    assetHistoryModel: { create: async data => writes.push(['history', data]) },
    inventoryHistoryModel: { create: async () => {} },
    refreshAssetAssignmentState: async () => ({ quantity: 2, quantityAssigned: 1 }),
    audit: { log: async () => {} },
  });
  return { service, assignments, units, writes };
}
const actor = { id: 'admin', name: 'Admin' };

test('reassigning the second of two identical assets moves only the selected assignment and unit', async () => {
  const { service, assignments, units, writes } = fixture();
  await service.transfer('asset', { assignmentId: 'second', assetUnitId: 'unit-second', toEmployeeId: 'destination' }, actor);
  assert.equal(assignments[0].status, 'ACTIVE');
  assert.equal(assignments[1].status, 'RETURNED');
  assert.equal(writes.find(w => w[0] === 'assigned')[1].assetUnitId, 'unit-second');
  assert.equal(writes.find(w => w[0] === 'assigned')[1].employeeId, 'destination');
  assert.equal(writes.find(w => w[0] === 'history')[1].assetUnitId, 'unit-second');
  assert.equal(units[0].status, 'ASSIGNED');
  assert.equal(units[1].status, 'ASSIGNED');
});

test('removing the second unit returns only that unit and rejects a stale or mismatched selection', async () => {
  const { service, assignments, units, writes } = fixture();
  await assert.rejects(service.returnAsset('asset', actor, '', 'second', 'unit-first'), /Assignment changed/);
  await assert.rejects(service.transfer('asset', { assignmentId: 'missing', toEmployeeId: 'destination' }, actor), /Assignment changed/);
  assert.equal(writes.length, 0);
  await service.returnAsset('asset', actor, 'Removed', 'second', 'unit-second');
  assert.equal(assignments[0].status, 'ACTIVE');
  assert.equal(units[0].status, 'ASSIGNED');
  assert.equal(assignments[1].status, 'RETURNED');
  assert.equal(units[1].status, 'AVAILABLE');
  assert.equal(writes.find(w => w[0] === 'history')[1].assetUnitId, 'unit-second');
  await assert.rejects(service.returnAsset('asset', actor, '', 'second', 'unit-second'), /Assignment changed/);
});

test('a scoped legacy assignment never guesses a unit when multiple units are assigned', async () => {
  const { service, assignments, writes } = fixture();
  assignments[1].assetUnitId = null;
  await assert.rejects(service.transfer('asset', { assignmentId: 'second', toEmployeeId: 'destination' }, actor), /no unique asset unit/);
  await assert.rejects(service.returnAsset('asset', actor, '', 'second'), /no unique asset unit/);
  assert.equal(writes.length, 0);
});

test('a saved workstation can remove its final linked item without allowing an empty new PC', async () => {
  assert.equal((await validate(Object.assign(new WorkstationPartsDto(), { unitIds: [] }))).length, 0);
  assert.ok((await validate(Object.assign(new ComputerPartsDto(), { unitIds: [] }))).length > 0);
});
