const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

function load(file, mocks = {}) {
  const source = fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  new Function('exports', 'require', 'module', js)(mod.exports, (id) => mocks[id] ?? require(id), mod);
  return mod.exports;
}

const employeeId = 'employee-1';
const phone = { id: 'phone-asset', name: 'Employee phone', kind: 'HARDWARE', assetTag: 'PHONE', category: { name: 'Mobile phone' } };
const monitor = { id: 'monitor-asset', name: 'Workshop monitor', kind: 'HARDWARE', assetTag: 'MON', category: { name: 'Monitor' } };
const direct = (id, asset, unitId, extra = {}) => ({ id, employeeId, assetId: asset.id, asset, assetUnitId: unitId, assetUnit: unitId ? { id: unitId, serialNumber: `SN-${unitId}`, unitCode: `TAG-${unitId}` } : null, status: 'ACTIVE', ...extra });
const assignments = [
  direct('a', phone, 'phone-1'),
  direct('b', phone, 'phone-2'),
  direct('duplicate', phone, 'phone-1'),
  direct('linked', monitor, 'desk-unit', { systemId: 'desk-1' }),
  direct('duplicate-linked', monitor, 'desk-unit'),
  direct('other-system', { ...monitor, name: 'Other desk monitor' }, 'other-unit', { systemId: 'desk-2' }),
  direct('old', { ...phone, name: 'Returned phone' }, 'old-phone', { status: 'RETURNED' }),
  direct('other', { ...phone, name: 'Other employee phone' }, 'other-phone', { employeeId: 'employee-2' }),
  direct('software', { id: 'app-asset', name: 'Direct app licence', kind: 'SOFTWARE', assetTag: 'APP' }, null),
  direct('legacy', { id: 'legacy-asset', name: 'Legacy equipment', kind: 'HARDWARE', assetTag: 'LEGACY', serialNumber: 'LEGACY-SERIAL' }, null),
];

const simpleComponents = {
  Panel: ({ title, description, children }) => React.createElement('section', {}, React.createElement('h2', {}, title), description, children),
  Nothing: ({ children }) => React.createElement('p', {}, children),
  Thumb: () => null,
};
const router = { Link: ({ to, children }) => React.createElement('a', { href: to }, children) };
function loadAssets(query, requests = []) {
  return load('simple/WorkstationEquipment.tsx', {
    'react-router-dom': router,
    '@tanstack/react-query': { useQueryClient: () => ({ invalidateQueries: async () => {} }) },
    '@/services/api/asset.api': { useGetActiveAssetAssignmentsByEmployeeQuery: (id, options) => { requests.push({ id, options }); return query; } },
    '@/components/ui/button': { Button: ({ children, 'aria-label': label }) => React.createElement('button', { 'aria-label': label }, children) },
    '@/components/systems/TransferSystemAssetModal': { TransferSystemAssetModal: () => null },
    './api': { useAct: () => ({ reset: () => {} }) },
    './kit': simpleComponents,
    './look': { sentence: (name) => name },
    './pc': { slotOf: (slot) => ({ label: slot }) },
  });
}

test('employee assets match Asset Manager direct custody and deduplicate by physical unit, not asset record', () => {
  const { directEmployeeAssets } = loadAssets({});
  assert.deepEqual(directEmployeeAssets(assignments, employeeId, ['desk-unit']).map((a) => a.id), ['a', 'b', 'software', 'legacy']);
});

test('direct employee assets display category, unit details and exact inventory/software links', () => {
  const requests = [];
  const { WorkstationEquipment } = loadAssets({ currentData: assignments }, requests);
  const html = renderToStaticMarkup(React.createElement(WorkstationEquipment, { parts: [], employeeId, linkedUnitIds: ['desk-unit'] }));
  assert.deepEqual(requests, [{ id: employeeId, options: { skip: false, refetchOnMountOrArgChange: true } }]);
  assert.match(html, /Workstation equipment \(4\)/);
  assert.match(html, /Mobile phone · Employee asset/);
  for (const text of ['/items/phone-asset?piece=phone-1', '/items/phone-asset?piece=phone-2', 'SN-phone-1', 'SN-phone-2', '/apps/app-asset', '/items/legacy-asset', 'LEGACY-SERIAL']) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /Workshop monitor|Other desk monitor|Returned phone|Other employee phone/);
});

test('unassigned workstations skip the employee request and stale employee data is never shown', () => {
  const requests = [];
  const { WorkstationEquipment } = loadAssets({ data: assignments, currentData: undefined, isFetching: true }, requests);
  const unassigned = renderToStaticMarkup(React.createElement(WorkstationEquipment, { parts: [], employeeId: null }));
  assert.match(unassigned, /No equipment yet/);
  assert.equal(requests[0].options.skip, true);
  const loading = renderToStaticMarkup(React.createElement(WorkstationEquipment, { parts: [], employeeId: 'employee-2' }));
  assert.match(loading, /Loading employee assets/);
  assert.doesNotMatch(loading, /Employee phone/);
});

test('workstation detail merges linked equipment and direct employee assets into one list with a combined count', () => {
  const { WorkstationEquipment } = loadAssets({ currentData: assignments });
  const pc = load('simple/pc.ts', { './api': { useAny: () => ({ data: [] }) } });
  const wrap = ({ children }) => React.createElement('div', {}, children);
  const system = { id: 'desk-1', name: 'Desk One', systemTag: 'WS-1', employeeId, employee: { id: employeeId, name: 'Employee One' }, assignments: [assignments.find((a) => a.id === 'linked')] };
  const { WorkstationPage } = load('simple/Pcs.tsx', {
    'react-router-dom': { ...router, useNavigate: () => () => {}, useParams: () => ({ id: system.id }) },
    '@/types/systems': { getWorkstationIdentity: () => ({ serialNumber: '', deviceId: '' }) },
    '@/components/systems/AssignSystemModal': { AssignSystemModal: () => null },
    '@/components/ui/badge': { Badge: wrap },
    '@/components/ui/button': { Button: wrap },
    './api': { useAny: () => ({ data: system }), useAct: () => ({}) },
    './CardArt': {},
    './WorkstationEquipment': { WorkstationEquipment },
    './kit': { ...simpleComponents, Page: wrap, Head: ({ title }) => React.createElement('h1', {}, title), Facts: () => null, LinkButton: router.Link },
    './look': { count: (n, label) => `${n} ${label}`, day: (value) => value },
    './pc': pc,
    './PcBuild': { Stage: wrap },
    './PcScene': { PcScene: () => null },
  });
  const html = renderToStaticMarkup(React.createElement(WorkstationPage));
  assert.match(html, /Workstation equipment \(5\)/);
  assert.doesNotMatch(html, /<h2>Employee assets/);
  assert.equal((html.match(/<ul\b/g) ?? []).length, 1);
  assert.match(html, /Monitor · Workstation/);
  assert.match(html, /Mobile phone · Employee asset/);
  assert.equal((html.match(/>Workshop monitor<\/span>/g) ?? []).length, 1);
  assert.match(html, /aria-label="Reassign Workshop monitor/);
  assert.match(html, /aria-label="Remove Workshop monitor/);
  assert.match(html, /aria-label="Reassign Employee phone[^\"]*phone-2/);
  assert.match(html, /aria-label="Remove Employee phone[^\"]*phone-1/);
  assert.ok(html.includes('/items/monitor-asset?piece=desk-unit'));
  assert.ok(html.includes('/items/phone-asset?piece=phone-1'));
  assert.doesNotMatch(html, /Other desk monitor|Returned phone|Other employee phone/);
});

test('builder keeps draft equipment removal separate and allows employee and persisted linked assets to be reassigned', () => {
  const { WorkstationEquipment } = loadAssets({ currentData: assignments });
  const part = { key: 'desk-unit', unitId: 'desk-unit', assetId: 'monitor-asset', assignmentId: 'linked', name: 'Workshop monitor', type: 'Monitor', slot: 'monitor' };
  const edited = [];
  const html = renderToStaticMarkup(React.createElement(WorkstationEquipment, {
    parts: [part], systemId: 'desk-1', employeeId, compact: true, renderPart: (p, transfer) => {
      edited.push(p.unitId);
      return React.createElement('li', { key: p.key }, p.name, transfer, React.createElement('button', {}, 'Remove workstation item'));
    },
  }));
  assert.deepEqual(edited, ['desk-unit']);
  assert.match(html, /Workstation equipment \(5\)/);
  assert.equal((html.match(/<ul\b/g) ?? []).length, 1);
  assert.equal((html.match(/Remove workstation item/g) ?? []).length, 1);
  assert.match(html, /aria-label="Reassign Workshop monitor/);
  assert.doesNotMatch(html, /aria-label="Remove Workshop monitor/);
  assert.match(html, /aria-label="Remove Employee phone/);
  assert.ok(html.includes('/items/phone-asset?piece=phone-1'));
});

test('row targets carry the exact assignment and unit, and never allow draft or written specification transfer', () => {
  const { employeeEquipmentTarget, linkedEquipmentTarget } = loadAssets({});
  assert.deepEqual(employeeEquipmentTarget(assignments[1]), { id: phone.id, assignmentId: 'b', assetUnitId: 'phone-2', name: 'Employee phone — SN-phone-2', kind: 'asset' });
  const part = { assetId: monitor.id, assignmentId: 'linked', unitId: 'desk-unit', name: monitor.name };
  assert.deepEqual(linkedEquipmentTarget(part, 'desk-1'), { id: monitor.id, assignmentId: 'linked', assetUnitId: 'desk-unit', name: monitor.name, kind: 'component' });
  assert.equal(linkedEquipmentTarget({ ...part, assignmentId: undefined }, 'desk-1'), null);
  assert.equal(linkedEquipmentTarget({ ...part, assetId: null }, 'desk-1'), null);
  assert.equal(linkedEquipmentTarget(part), null);
});
