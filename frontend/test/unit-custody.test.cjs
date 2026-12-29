const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const source = fs.readFileSync(__dirname + '/../src/simple/UnitCustody.tsx', 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
const mod = { exports: {} };
const mocks = {
  'react-router-dom': { Link: ({ to, children, ...p }) => React.createElement('a', { href: to, ...p }, children) },
  '@/components/ui/badge': { Badge: ({ children }) => React.createElement('span', {}, children) },
  './kit': { Face: ({ name }) => React.createElement('span', {}, name[0]), StatusBadge: ({ status }) => React.createElement('span', {}, status) },
  './look': { day: value => value, sentence: value => value ?? '' },
};
new Function('exports', 'require', 'module', compiled)(mod.exports, id => mocks[id] ?? require(id), mod);
const { UnitCustodyCard, UnitCustodyStatus, UnitCustodyLabel, unitAssignmentName } = mod.exports;
function render(Component, unit) { return renderToStaticMarkup(React.createElement(Component, { unit })); }
const workstation = { id: 'pc-1', name: 'Design PC', systemTag: 'PC-01', type: 'Desktop PC', since: '2026-12-29', employee: { id: 'person-1', name: 'Alex' } };

test('a workstation-assigned unit shows the workstation and its employee with separate links', () => {
  const unit = { status: 'ASSIGNED', workstation, holder: null };
  const html = render(UnitCustodyCard, unit);
  for (const value of ['Design PC', 'PC-01', 'Desktop PC', 'Alex', 'Workstation assigned to', 'Linked since', '/asset-manager?view=computers&amp;system=pc-1', '/people/person-1']) assert.ok(html.includes(value), value);
  assert.match(render(UnitCustodyStatus, unit), /Assigned to workstation/);
  assert.match(render(UnitCustodyLabel, unit), /Workstation · PC-01/);
  assert.equal(unitAssignmentName(unit), 'Design PC (PC-01)');
});

test('a workstation with no assigned employee remains identifiable', () => {
  const unit = { status: 'ASSIGNED', workstation: { ...workstation, employee: null }, holder: null };
  const html = render(UnitCustodyCard, unit);
  assert.match(html, /No employee assigned/);
  assert.match(html, /Design PC/);
  assert.doesNotMatch(html, /\/people\//);
  assert.match(render(UnitCustodyStatus, unit), /Assigned to workstation/);
});

test('direct assignments and stock remain distinct from workstation assignments', () => {
  const direct = { status: 'ASSIGNED', workstation: null, holder: { id: 'direct-1', name: 'Jordan', since: '2026-12-29' } };
  assert.match(render(UnitCustodyCard, direct), /Directly assigned to/);
  assert.match(render(UnitCustodyCard, direct), /\/people\/direct-1/);
  assert.match(render(UnitCustodyStatus, direct), /Assigned to employee/);
  const stock = { status: 'AVAILABLE', holder: null, workstation: null };
  assert.equal(render(UnitCustodyCard, stock), '');
  assert.match(render(UnitCustodyStatus, stock), /AVAILABLE/);
  assert.match(render(UnitCustodyStatus, { ...stock, status: 'ASSIGNED' }), /Assigned/);
  assert.match(render(UnitCustodyLabel, { ...stock, status: 'ASSIGNED' }), /Assignment unavailable/);
});
