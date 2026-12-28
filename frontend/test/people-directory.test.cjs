const { test } = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../src/lib/people-directory.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const mod = { exports: {} };
new Function('exports', 'require', 'module', compiled)(mod.exports, require, mod);
const { buildPeopleDirectory, matchesPerson } = mod.exports;

test('explicit linked users appear once and optional employee-only and login-only identities remain', () => {
  const employees = [{ id: 'e1', name: 'Employee A', employeeCode: 'EMP-1', email: 'office@example.com', status: 'ACTIVE' }, { id: 'e2', name: 'Employee B', email: 'shared@example.com', status: 'EXITED' }];
  const users = [{ id: 'u1', name: 'Account A', employeeId: 'e1', email: 'login@example.com', status: 'DISABLED', role: { name: 'Admin' } }, { id: 'u2', name: 'User B', email: 'shared@example.com', employeeId: null, status: 'ACTIVE' }];
  const rows = buildPeopleDirectory(employees, users);
  assert.equal(rows.length, 3);
  assert.equal(rows.find((r) => r.employee?.id === 'e1').user.id, 'u1');
  assert.equal(rows.find((r) => r.employee?.id === 'e2').user, null);
  assert.equal(rows.find((r) => r.user?.id === 'u2').employee, null);
  assert.deepEqual(rows.filter((r) => matchesPerson(r, 'linked', '', '', '')).map((r) => r.user.id), ['u1']);
  assert.deepEqual(rows.filter((r) => matchesPerson(r, 'employee-only', '', 'EXITED', '')).map((r) => r.employee.id), ['e2']);
  assert.deepEqual(rows.filter((r) => matchesPerson(r, 'with-login', 'admin', '', '')).map((r) => r.user.id), ['u1']);
  assert.deepEqual(rows.filter((r) => matchesPerson(r, 'all', 'login@example.com', '', '')).map((r) => r.employee.id), ['e1']);
});

test('a login with an unavailable employee is retained, and deleting a login leaves the employee', () => {
  const user = { id: 'u', name: 'Account', employeeId: 'deleted-employee' };
  assert.equal(buildPeopleDirectory([], [user])[0].user.id, 'u');
  const employee = { id: 'e', name: 'Employee' };
  assert.deepEqual(buildPeopleDirectory([employee], []), [{ key: 'employee:e', name: 'Employee', employee, user: null }]);
});
