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
