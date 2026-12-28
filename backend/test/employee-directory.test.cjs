const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EmployeesService } = require('../dist/modules/organisation/employees.service');

test('employee directory includes all employment statuses without fetching login accounts or custody details', async () => {
  const records = [{ id: 'active', status: 'ACTIVE' }, { id: 'exited', status: 'EXITED' }];
  const service = new EmployeesService({ findAll: async (options) => {
    assert.equal(options.where, undefined);
    assert.equal(options.limit, undefined);
    assert.equal(options.paranoid, undefined);
    assert.deepEqual(options.include.map((include) => include.as), ['organisation']);
    assert.ok(options.attributes.includes('id'));
    assert.ok(!options.attributes.includes('user'));
    return records;
  } }, {}, {});
  assert.deepEqual(await service.directory(), records);
});
