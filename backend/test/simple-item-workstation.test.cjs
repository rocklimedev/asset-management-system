const { test } = require('node:test');
const assert = require('node:assert/strict');
const { SimpleService } = require('../dist/modules/simple/simple.service');

test('item detail identifies each active workstation assignment independently of asset category and employee', async () => {
  const since = '2026-12-29T09:00:00Z';
  const base = { status: 'ASSIGNED', notes: null, photos: null, place: null, since, processor: null, ram: null };
  const units = [
    { ...base, id: 'monitor-1', code: 'MON-01', serial: 'SN-01', workstationId: 'pc-1', workstationName: 'Design PC', systemTag: 'PC-01', workstationType: 'Desktop PC', workstationEmployeeId: 'person-1', workstationEmployeeName: 'Sagar' },
    { ...base, id: 'monitor-2', code: 'MON-02', workstationId: 'pc-2', workstationName: 'Spare PC', systemTag: 'PC-02', workstationType: 'Desktop PC' },
    { ...base, id: 'monitor-3', code: 'MON-03', holderId: 'person-2', holderName: 'Alex', holderCompany: 'Studio' },
    { ...base, id: 'monitor-4', code: 'MON-04', status: 'AVAILABLE', since: null },
  ];
  const db = { async query(sql, { replacements }) {
    if (sql.includes('FROM assets a JOIN asset_categories')) return [{ id: 'asset', name: 'Monitor', type: 'Monitor', category_id: 'monitor-cat', purchasePrice: null }];
    if (sql.includes('FROM asset_units u')) {
      assert.equal(replacements.cat, 'monitor-cat');
      assert.match(sql, /x\.asset_unit_id=u\.id AND x\.status='ACTIVE'/);
      assert.match(sql, /LEFT JOIN systems s ON s\.id=x\.system_id\s+LEFT JOIN asset_categories/);
      assert.match(sql, /LEFT JOIN employees se ON se\.id=s\.employee_id/);
      assert.match(sql, /e\.id=x\.employee_id AND x\.system_id IS NULL/);
      assert.match(sql, /LEFT JOIN system_specs sp ON sp\.system_id=s\.id AND s\.category_id=:cat/);
      return units;
    }
    if (sql.includes('FROM asset_history') || sql.includes('FROM asset_receipts')) return [];
    assert.fail(`Unexpected query: ${sql}`);
  } };
  const service = new SimpleService(db, {}, {}, {}, {}, {});
  const result = await service.item('asset');
  assert.deepEqual(result.units[0].workstation, { id: 'pc-1', name: 'Design PC', systemTag: 'PC-01', type: 'Desktop PC', pc: false, since, employee: { id: 'person-1', name: 'Sagar' } });
  assert.equal(result.units[0].holder, null);
  assert.equal(result.units[0].processor, null);
  assert.deepEqual(result.units[1].workstation, { id: 'pc-2', name: 'Spare PC', systemTag: 'PC-02', type: 'Desktop PC', pc: false, since, employee: null });
  assert.deepEqual(result.units[2].holder, { id: 'person-2', name: 'Alex', company: 'Studio', since });
  assert.equal(result.units[2].workstation, null);
  assert.equal(result.units[3].holder, null);
  assert.equal(result.units[3].workstation, null);
});

test('barcode pieces include the owning PC ID only for the PC inventory unit', async () => {
  const pieces = [
    { id: 'pc-unit', assetId: 'pc-asset', barcode: 10000001, typeId: 'pc-cat', pcId: 'pc-id' },
    { id: 'monitor-unit', assetId: 'monitor-asset', barcode: 10000002, typeId: 'monitor-cat', inside: 'Design PC', pcId: null },
  ];
  const db = { async query(sql) {
    // Ownership of the inventory unit, not a workstation assignment or category.
    assert.match(sql, /\(SELECT p\.id FROM systems p WHERE p\.pc_unit_id=u\.id\) AS pcId/);
    assert.match(sql, /c\.id AS typeId/);
    assert.match(sql, /LEFT JOIN systems s ON s\.id=x\.system_id/);
    return pieces;
  } };
  const service = new SimpleService(db, {}, {}, {}, {}, {}, {});
  assert.deepEqual(await service.pieces(), pieces);
});
