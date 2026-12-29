const { test } = require('node:test');
const assert = require('node:assert/strict');
const { SimpleService } = require('../dist/modules/simple/simple.service');

test('person detail groups active workstation equipment separately from direct custody', async () => {
  const direct = { assignmentId: 'direct', name: 'Phone', assetId: 'phone', unitId: 'phone-unit' };
  const monitor = { assignmentId: 'monitor', name: 'Monitor', assetId: 'display', unitId: 'monitor-unit' };
  const keyboard = { assignmentId: 'keyboard', name: 'Keyboard', assetId: 'keyboard', unitId: null };
  const computers = [{ id: 'desktop', name: 'Design PC' }, { id: 'laptop', name: 'Laptop' }, { id: 'empty', name: 'Spare workstation' }];
  const db = {
    async query(sql, { replacements }) {
      assert.equal(replacements.id, 'person');
      if (sql.includes('FROM employees e')) return [{ id: 'person', name: 'Employee' }];
      if (sql.includes('FROM asset_assignments x')) {
        assert.match(sql, /x\.employee_id=:id AND x\.system_id IS NULL AND x\.status='ACTIVE'/);
        return [direct];
      }
      if (sql.includes('FROM software_license_assignments')) return [{ id: 'app' }];
      if (sql.includes('FROM systems s LEFT JOIN')) {
        assert.match(sql, /WHERE s\.employee_id=:id/);
        return computers;
      }
      if (sql.includes('FROM systems s JOIN asset_assignments')) {
        assert.match(sql, /x\.system_id=s\.id AND x\.status='ACTIVE'/);
        assert.match(sql, /WHERE s\.employee_id=:id/);
        assert.match(sql, /LEFT JOIN asset_units/);
        return [{ systemId: 'desktop', ...monitor }, { systemId: 'laptop', ...keyboard }];
      }
      if (sql.includes('FROM custody_forms')) return [];
      assert.fail(`Unexpected query: ${sql}`);
    },
  };
  const service = new SimpleService(db, {}, {}, {}, {}, {});
  const result = await service.person('person');
  assert.deepEqual(result.items, [direct]);
  assert.deepEqual(result.computers, [
    { ...computers[0], equipment: [monitor] },
    { ...computers[1], equipment: [keyboard] },
    { ...computers[2], equipment: [] },
  ]);
  assert.deepEqual(result.apps, [{ id: 'app' }]);
});

const actor = { id: 'admin', name: 'IT Admin' };
function formService(items, computers) {
  const service = new SimpleService({
    async query(sql, { replacements }) {
      assert.match(sql, /FROM users u JOIN employees e/);
      assert.equal(replacements.id, actor.id);
      return [{ designation: 'IT Manager' }];
    },
  }, {}, {}, {}, {}, {});
  service.person = async (id) => ({ id, name: 'Employee', code: 'EMP-001', company: 'Example', items, computers });
  return service;
}
const piece = (unitId, name, type, extra = {}) => ({ assignmentId: `assignment-${unitId}`, unitId, name, type, serial: `SN-${unitId}`, code: `CODE-${unitId}`, ...extra });

test('current handover includes direct assets, workstations, specs and active linked equipment without duplicate physical units', async () => {
  const phone = piece('phone', 'Phone', 'Mobile');
  const laptop = piece('laptop', 'ThinkPad T14', 'Laptop');
  const monitor1 = piece('monitor-1', 'Dell monitor', 'Monitor');
  const monitor2 = piece('monitor-2', 'Dell monitor', 'Monitor');
  const keyboard = piece(null, 'Keyboard', 'Keyboard', { assignmentId: 'legacy-keyboard', serial: null, code: null });
  const service = formService([phone, { ...laptop, assignmentId: 'old-direct' }], [
    { name: 'Design laptop', type: 'Laptop', systemTag: 'LAP-01', processor: 'Core i7', ram: '16 GB', storage: '512 GB SSD', graphicsCard: '  ', accessories: 'Charger', cloudStoragePassword: 'secret', equipment: [laptop, monitor1, monitor2] },
    { name: 'Design PC', type: 'Desktop PC', systemTag: 'PC-02', computerParts: 'Extra fan', equipment: [keyboard] },
  ]);
  const form = await service.currentForm('person', actor);
  assert.equal(form.kind, 'HANDOVER');
  assert.equal(form.number, null);
  assert.equal(form.byTitle, 'IT Manager');
  assert.deepEqual(form.items.map(i => i.name), ['ThinkPad T14', 'Dell monitor', 'Dell monitor', 'Design PC', 'Keyboard', 'Phone']);
  assert.deepEqual(form.items.map(i => i.systemTag), ['LAP-01', 'LAP-01', 'LAP-01', 'PC-02', 'PC-02', undefined]);
  assert.equal(form.items[0].unitId, 'laptop');
  assert.equal(form.items[0].serial, 'SN-laptop');
  assert.equal(form.items[0].code, 'CODE-laptop');
  assert.deepEqual(form.items[0].details, ['Workstation name: Design laptop', 'Processor: Core i7', 'RAM: 16 GB', 'Storage: 512 GB SSD', 'Recorded accessories: Charger']);
  assert.deepEqual(form.items[3].details, ['Recorded parts: Extra fan']);
  assert.equal(form.items[4].unitId, null);
  assert.doesNotMatch(JSON.stringify(form), /secret/);
});

test('current handover supports a workstation-only employee, including a linked desktop as one item', async () => {
  const desktop = piece('desktop', 'Custom PC', 'Desktop PC');
  const form = await formService([], [
    { name: 'Design PC', type: 'Desktop PC', systemTag: 'PC-01', equipment: [desktop] },
    { name: 'Unlinked PC', type: 'Desktop PC', systemTag: 'PC-02', equipment: [] },
  ]).currentForm('person', actor);
  assert.deepEqual(form.items.map(i => [i.name, i.systemTag, i.unitId]), [
    ['Custom PC', 'PC-01', 'desktop'], ['Unlinked PC', 'PC-02', null],
  ]);
});

test('current handover preserves direct-only and empty forms', async () => {
  const direct = piece('phone', 'Phone', 'Mobile');
  const form = await formService([direct], []).currentForm('person', actor);
  assert.deepEqual(form.items, [{ name: 'Phone', type: 'Mobile', serial: 'SN-phone', code: 'CODE-phone', unitId: 'phone' }]);
  assert.deepEqual((await formService([], []).currentForm('person', actor)).items, []);
});

test('handover preserves workstation device ID and serial without repeating the same linked serial', async () => {
  const laptop = piece('laptop', 'Laptop', 'Laptop');
  const form = await formService([], [
    { name: 'Laptop', type: 'Laptop', systemTag: 'LAP-01', deviceId: 'DEVICE-1', serialNumber: laptop.serial, equipment: [laptop] },
    { name: 'Desktop', type: 'Desktop PC', systemTag: 'PC-01', deviceId: 'DEVICE-2', serialNumber: 'SN-002', equipment: [] },
  ]).currentForm('person', actor);
  assert.equal(form.items[0].serial, laptop.serial);
  assert.deepEqual(form.items[0].details, ['Device ID: DEVICE-1']);
  assert.equal(form.items[1].serial, 'SN-002');
  assert.ok(form.items[1].details.includes('Device ID: DEVICE-2'));
});
