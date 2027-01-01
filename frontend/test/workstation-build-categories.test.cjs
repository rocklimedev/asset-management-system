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

const pc = load('simple/pc.ts', { './api': { useAny: () => ({ data: [] }) } });
const unit = (id, type, typeId, status = 'AVAILABLE', name = `${type} ${id}`) => ({ id, assetId: `asset-${id}`, name, type, typeId, status, serial: `SERIAL-${id}`, code: null });
const stock = [
  unit('printer', 'Printer', 'printer-cat'),
  unit('router', 'Router', 'router-cat'),
  unit('processor', 'PROCESSOR', 'cpu-cat'),
  unit('laptop', 'Laptop', 'laptop-cat'),
  unit('desktop', 'Desktop PC', 'pc-cat'),
  unit('custom', 'Custom equipment', 'custom-cat'),
  unit('bag', 'Laptop Bag', 'bag-cat'),
  unit('other', 'Monitor', 'monitor-cat', 'ASSIGNED'),
  unit('mine', 'Monitor', 'monitor-cat', 'ASSIGNED'),
  unit('repair', 'Printer', 'printer-cat', 'REPAIR'),
  unit('duplicate', 'Printer', 'other-printer-cat'),
];
const existing = [{ unitId: 'mine', slot: 'monitor' }];
const categories = stock.filter((x) => x.id !== 'mine' && x.id !== 'repair').map((x) => ({ id: x.typeId, name: x.type })).concat({ id: 'empty-cat', name: 'Scanner' });

test('workstation stock includes all hardware, not only recognizable drawing slots, and excludes unavailable units', () => {
  const result = pc.buildStock(stock, existing, true);
  assert.deepEqual(result.map(({ unit, slot }) => [unit.id, slot]), [
    ['printer', 'extra'], ['router', 'extra'], ['processor', 'extra'], ['laptop', 'laptop'], ['desktop', 'pc'], ['custom', 'extra'], ['bag', 'extra'], ['mine', 'monitor'], ['duplicate', 'extra'],
  ]);
  assert.deepEqual(pc.buildStock(stock, existing, false).map(({ unit, slot }) => [unit.id, slot]), [['processor', 'cpu']]);
});

test('category list includes empty and newly added categories; filtering uses exact IDs and works with search', () => {
  const options = pc.workstationCategories(categories.filter((c) => c.id !== 'custom-cat'), stock);
  assert.ok(options.some((c) => c.id === 'empty-cat'));
  assert.ok(options.some((c) => c.id === 'custom-cat'));
  const free = pc.buildStock(stock, existing, true);
  const printer = options.find((c) => c.id === 'printer-cat');
  assert.deepEqual(pc.buildGroups(free, existing, { search: '', category: printer }).map((g) => g.asset.id), ['printer']);
  assert.deepEqual(pc.buildGroups(free, existing, { search: 'SERIAL-printer', category: printer }).map((g) => g.asset.id), ['printer']);
  assert.equal(pc.buildGroups(free, existing, { search: 'router', category: printer }).length, 0);
  assert.equal(pc.buildGroups(free, existing, { search: '' }).length, free.length);
  assert.equal(pc.buildGroups(free, existing, { search: '', slot: 'monitor' })[0].left.length, 0);
  assert.ok(pc.matchesBuildCategory(unit('legacy', 'Printer', undefined), printer));
});

test('additional hardware stays additional equipment when a workstation is reopened', () => {
  const parts = pc.partsOf({ assignments: [
    { id: 'a', assetUnitId: 'printer', status: 'ACTIVE', assetId: 'a1', asset: { name: 'Office printer', category: { name: 'Printer' } } },
    { id: 'b', assetUnitId: 'cpu', status: 'ACTIVE', assetId: 'a2', asset: { name: 'Intel processor', category: { name: 'PROCESSOR' } } },
    { id: 'c', assetUnitId: 'pc', status: 'ACTIVE', assetId: 'a3', asset: { name: 'Design PC', category: { name: 'Desktop PC' } } },
  ] });
  assert.deepEqual(parts.map((p) => [p.unitId, p.slot]), [['pc', 'pc'], ['printer', 'extra'], ['cpu', 'extra']]);
});

test('workstation edit build defaults to all categories and renders stock from previously hidden categories', () => {
  const passthrough = ({ children }) => React.createElement('div', {}, children);
  const { WorkstationBuild } = load('simple/PcBuild.tsx', {
    'react-router-dom': { useParams: () => ({ id: 'workstation-id' }), useSearchParams: () => [new URLSearchParams()], Link: passthrough },
    '@/lib/utils': { cn: (...args) => args.filter(Boolean).join(' ') },
    '@/components/ui/button': { Button: passthrough },
    './api': {
      usePieces: () => ({ data: stock }), useMeta: () => ({ data: { types: categories, people: [], companies: [] } }),
      useAny: () => ({ data: { id: 'workstation-id', name: 'Desk', systemTag: 'WS-1', employeeId: 'employee-1', employee: { id: 'employee-1', name: 'Employee One' }, assignments: [] } }),
      useAct: () => ({}),
    },
    './kit': {
      Page: passthrough, Panel: passthrough, Thumb: () => null, Problem: passthrough, Nothing: passthrough,
      Head: ({ title }) => React.createElement('h1', {}, title), LinkButton: passthrough, Find: () => null,
      Pick: ({ label, value, empty, options }) => React.createElement('select', { 'aria-label': label, value, readOnly: true }, React.createElement('option', { value: '' }, empty), ...options.map((o) => React.createElement('option', { key: o.id, value: o.id }, o.name))),
    },
    './look': { count: (n, label) => `${n} ${label}`, sentence: (name) => name },
    './pc': pc,
    './PcScene': { PcScene: () => null },
    './WorkstationEquipment': { WorkstationEquipment: ({ employeeId }) => React.createElement('div', {}, `Workstation equipment for ${employeeId}`) },
  });
  const html = renderToStaticMarkup(React.createElement(WorkstationBuild));
  assert.match(html, /<option value="" selected="">All categories<\/option>/);
  for (const text of ['Scanner', 'Router router', 'Printer printer', 'PROCESSOR processor', 'Custom equipment custom', 'Laptop laptop', 'Desktop PC desktop']) assert.ok(html.includes(text), text);
  assert.ok(!html.includes('Monitor other'));
  assert.match(html, /Workstation equipment for employee-1/);
});
