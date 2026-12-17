const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const source = fs.readFileSync(require.resolve('../src/components/users/permissions-matrix.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const loaded = { exports: {} };
new Function('exports', 'require', 'module', compiled)(loaded.exports, require, loaded);
const { toggleGrant } = loaded.exports;
const permissions = [
  { id: 'read', key: 'credentials.read' },
  { id: 'manage', key: 'credentials.manage' },
  { id: 'reveal', key: 'credentials.reveal' },
  { id: 'other', key: 'roles.manage' },
];

test('granting credential manage or reveal also grants read without changing other permissions', () => {
  for (const permission of permissions.slice(1, 3)) {
    const original = ['other'];
    assert.deepEqual(new Set(toggleGrant(original, permission, true, permissions)), new Set(['other', permission.id, 'read']));
    assert.deepEqual(original, ['other']);
  }
});

test('revoking credential read removes dependent grants and retains unrelated permissions', () => {
  assert.deepEqual(toggleGrant(['read', 'manage', 'reveal', 'other'], permissions[0], false, permissions), ['other']);
  assert.deepEqual(toggleGrant(['read', 'manage', 'other'], permissions[1], false, permissions), ['read', 'other']);
});

test('repeated grant toggles do not duplicate IDs or remove unseen grants', () => {
  assert.deepEqual(toggleGrant(['other', 'unseen'], permissions[3], true, permissions), ['other', 'unseen']);
  assert.deepEqual(toggleGrant(['other', 'unseen'], permissions[3], false, permissions), ['unseen']);
});

const { moduleOptions } = loaded.exports;

test('presets replace only the chosen module and accumulate lower levels', () => {
  const group = ['read', 'edit', 'create', 'delete'].map(id => ({ id, key: 'items:' + id }));
  const options = moduleOptions(group, ['other', 'read', 'edit'], []);
  assert.equal(options.find(option => option.matches).label, 'View & Edit');
  for (const [index, option] of options.entries()) {
    assert.deepEqual(option.ids, ['other', ...group.slice(0, index).map(p => p.id)]);
  }
});

test('credential management stays custom without reveal and never maps to edit or create', () => {
  const options = moduleOptions(permissions.slice(0, 3), ['read', 'manage'], []);
  assert.equal(options.some(option => option.matches), false);
  assert.deepEqual(options.map(option => option.disabled), [false, false, true, true, false]);
  assert.deepEqual(options[1].ids, ['read']);
  assert.deepEqual(options[4].ids, ['read', 'manage', 'reveal']);
});

test('locked grants cannot be revoked through presets', () => {
  const options = moduleOptions([permissions[3]], ['other'], ['other']);
  assert.deepEqual(options.filter(option => !option.disabled).map(option => option.label), ['Full access']);
});
