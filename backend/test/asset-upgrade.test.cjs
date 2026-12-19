require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { AssetsService } = require('../dist/modules/assets/assets.service');
const { System } = require('../dist/modules/assets/models/system.model');

const actor = { id: 'admin', name: 'Admin' };
const request = { assignmentId: 'chosen', employeeId: 'employee' };

test('inventory issues one direct asset without linking a workstation', async () => {
  const { service, writes } = setup();
  service.assetAssignmentModel.findOne = async () => null;
  await service.assign('new', { employeeId: 'employee', preventDuplicateForEmployee: true }, actor);
  const issued = writes.find(w => w.status === 'ACTIVE');
  assert.equal(issued.employeeId, 'employee');
  assert.equal(issued.systemId, null);
  assert.equal(issued.assetUnitId, 'new-unit');
});

test('inventory checks both direct and peripheral holdings before any writes', async () => {
  const { service, writes } = setup();
  service.assetAssignmentModel.findOne = async ({ where, include }) => {
    assert.equal(where.assetId, 'new');
    assert.equal(where.status, 'ACTIVE');
    assert.equal(include[0].required, false);
    assert.deepEqual(where[require('sequelize').Op.or], [
      { employeeId: 'employee' }, { '$system.employee_id$': 'employee' },
    ]);
    return { id: 'existing' };
  };
  await assert.rejects(service.assign('new', {
    employeeId: 'employee', preventDuplicateForEmployee: true,
  }, actor), /already holds/);
  assert.deepEqual(writes, []);
});

function setup(systemId = null) {
  const tx = { LOCK: { UPDATE: 'UPDATE' } };
  const service = Object.create(AssetsService.prototype);
  const writes = [];
  const write = (values, options) => {
    assert.equal(options.transaction, tx);
    writes.push(values);
  };
  const unit = { id: 'old-unit', assetId: 'old', status: 'ASSIGNED', update: write };
  const source = {
    id: 'chosen', assetId: 'old', status: 'ACTIVE', assetUnit: unit, assetUnitId: unit.id,
    employeeId: systemId ? null : 'employee', systemId, update: write,
  };
  const replacement = { id: 'new-unit', assetId: 'new', status: 'AVAILABLE', update: write };
  Object.assign(service, {
    sequelize: { transaction: async callback => callback(tx) },
    employeeModel: { findByPk: async id => ({ id, name: 'Employee', status: 'ACTIVE' }) },
    assetModel: { findByPk: async id => ({ id, name: id, status: 'AVAILABLE' }) },
    assetUnitModel: { findOne: async () => replacement },
    assetAssignmentModel: {
      findOne: async ({ where, transaction, lock }) => {
        assert.equal(transaction, tx);
        if (where.assetUnitId) return null;
        assert.equal(lock, tx.LOCK.UPDATE);
        assert.equal(where.id, 'chosen');
        return Object.entries(where).every(([key, value]) => source[key] === value) ? source : null;
      },
      create: write,
    },
    refreshAssetAssignmentState: async (id, t) => {
      assert.equal(t, tx);
      return { quantity: 2, quantityAssigned: 1 };
    },
    inventoryHistoryModel: { create: write },
    assetHistoryModel: { create: write },
    audit: { log: async (event, t) => { assert.equal(t, tx); writes.push(event); } },
  });
  return { service, writes, source };
}

test('upgrade returns only the requested unit and assigns its replacement in one transaction', async () => {
  const { service, writes } = setup();
  await service.upgrade('new', request, actor);
  assert.equal(writes.find(w => w.action === 'ASSET_RETURNED').metadata.assetUnitId, 'old-unit');
  assert.ok(writes.some(w => w.status === 'AVAILABLE'));
  const next = writes.find(w => w.status === 'ACTIVE');
  assert.equal(next.employeeId, request.employeeId);
  assert.equal(next.assetUnitId, 'new-unit');
  assert.match(next.notes, /Upgrade/);
});

test('preserves workstation ownership and rejects a changed holder', async t => {
  const { service, writes } = setup('pc');
  const pc = { id: 'pc', employeeId: 'other' };
  t.mock.method(System, 'findByPk', async () => pc);
  const dto = { ...request, systemId: 'pc' };
  await assert.rejects(service.upgrade('new', dto, actor), /holder changed/);
  assert.equal(writes.length, 0);
  pc.employeeId = request.employeeId;
  await service.upgrade('new', dto, actor);
  const next = writes.find(w => w.status === 'ACTIVE');
  assert.equal(next.systemId, 'pc');
  assert.equal(next.employeeId, null);
});

test('no returns when stock runs out, assignment changes or unit cannot be identified', async () => {
  const { service, writes, source } = setup();
  await assert.rejects(service.upgrade('new', { ...request, employeeId: 'other' }, actor), /assignment changed/);
  source.assetUnit = source.assetUnitId = null;
  await assert.rejects(service.upgrade('new', request, actor), /original unit/);
  service.assetUnitModel.findOne = async () => null;
  await assert.rejects(service.upgrade('new', request, actor), /no physical unit/);
  assert.equal(writes.length, 0);
});
