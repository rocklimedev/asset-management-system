const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

function load(file, mocks = {}) {
  const source = fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const mod = { exports: {} };
  new Function('exports', 'require', 'module', js)(mod.exports, id => mocks[id] ?? require(id), mod);
  return mod.exports;
}

const mutation = () => [() => { throw Error('No mutations during rendering'); }, { isLoading: false }];
const { AssetForm, CreateAssetModal, assetEditPayload, unitEditPayload } = load('components/asset-manager/CreateAssetModal.tsx', {
  '@/simple/look': { sentence: s => s },
  '../attachments/RecordAttachments': {
    AttachmentFields: () => React.createElement('div', {}, 'Attachment upload'),
    RecordAttachments: ({ id }) => React.createElement('div', {}, `Existing attachments: ${id}`),
    usePendingAttachments: () => ({ files: [], setFiles() {}, save() {} }),
  },
  '@/components/ui/overlay-root': { OverlayRoot: ({ children, label }) => React.createElement('div', { role: 'dialog', 'aria-label': label }, children) },
  '../../services/api/asset.api': {
    useCreateAssetMutation: mutation, useUpdateAssetMutation: mutation, useUpdateAssetUnitMutation: mutation,
    useCreateAssetCategoryMutation: mutation,
    useGetAssetUnitsByAssetQuery: () => ({}),
    useGetAssetCategoriesQuery: () => ({ data: [{ id: 'hardware', name: 'Laptop', type: 'HARDWARE' }] }),
  },
  '../ui/toast': { toast: { add() {} } },
  '../ui/input': { Input: props => React.createElement('input', props) },
  '../ui/button': { Button: ({ variant, children, ...props }) => React.createElement('button', props, children) },
});

test('full asset creation renders a real page with sections and a single attachment uploader', () => {
  const html = renderToStaticMarkup(React.createElement(AssetForm, {
    presentation: 'page', open: true, onClose() {},
    locations: [{ id: 'office', name: 'Main office' }],
    organisations: [{ id: 'company', name: 'Example Company' }],
  }));
  assert.match(html, /<h1[^>]*>Create asset<\/h1>/);
  assert.doesNotMatch(html, /role="dialog"/);
  for (const label of ['Asset details', 'Tracking &amp; condition', 'Purchase &amp; warranty', 'Unit records', 'Asset summary', 'Main office', 'Example Company', 'Purchase price']) assert.ok(html.includes(label), label);
  assert.equal(html.match(/Attachment upload/g).length, 1);
  assert.equal(html.match(/type="submit"/g).length, 1);
  assert.match(html, /<option value="__add_category__">\+ Add category<\/option>/);
});

test('contextual creation for assignment can still use the dialog', () => {
  const html = renderToStaticMarkup(React.createElement(CreateAssetModal, { open: true, onClose() {} }));
  assert.match(html, /role="dialog" aria-label="Asset form"/);
  assert.doesNotMatch(html, /<h1/);
  assert.doesNotMatch(html, /Asset summary/);
  assert.equal(html.match(/Attachment upload/g).length, 1);
});

test('edit renders the same full-page sections with the current asset values and files', () => {
  const asset = { id: 'asset-1', name: 'Studio laptop', assetTag: 'AST-42', kind: 'HARDWARE', categoryId: 'hardware', trackingMode: 'INDIVIDUAL', status: 'ASSIGNED', condition: 'GOOD', quantity: 1, manufacturer: 'Lenovo', model: 'ThinkPad', purchasePrice: 42000, reorderLevel: 2, warrantyExpiry: '2027-06-01T00:00:00.000Z' };
  const html = renderToStaticMarkup(React.createElement(AssetForm, { asset, presentation: 'page', open: true, onClose() {} }));
  assert.match(html, /<h1[^>]*>Edit asset<\/h1>/);
  assert.doesNotMatch(html, /role="dialog"/);
  for (const label of ['Asset details', 'Tracking &amp; condition', 'Purchase &amp; warranty', 'Unit records', 'Asset summary', 'Existing attachments: asset-1', 'Low stock alert at']) assert.ok(html.includes(label), label);
  for (const value of ['Studio laptop', 'AST-42', 'Lenovo', 'ThinkPad', '42000', '2027-06-01']) assert.ok(html.includes(`value="${value}"`), value);
  assert.equal(html.match(/Attachment upload/g).length, 1);
  assert.ok(html.includes('Loading existing units'));
});

test('asset edit updates only changed metadata rather than stock or custody fields', () => {
  const before = { name: 'Laptop', assetTag: 'AST-42', kind: 'HARDWARE', categoryId: 'hardware', trackingMode: 'INDIVIDUAL', quantity: 1, status: 'ASSIGNED', condition: 'GOOD', purchasePrice: '42000', reorderLevel: '2', organisationId: 'company', locationId: 'office', notes: 'Old note' };
  assert.deepEqual(assetEditPayload('asset-1', before, before), { id: 'asset-1' });
  assert.deepEqual(assetEditPayload('asset-1', { ...before, name: ' Edited laptop ', purchasePrice: '', reorderLevel: '0', notes: '', assetTag: '', organisationId: '', locationId: '', quantity: 99, status: 'AVAILABLE', trackingMode: 'QUANTITY' }, before), { id: 'asset-1', name: 'Edited laptop', purchasePrice: null, reorderLevel: 0, notes: null, assetTag: null, organisationId: null, locationId: null });
});

test('unit edit patches the existing unit ID and leaves custody and saved credentials alone', () => {
  const before = { id: 'unit-1', unitCode: 'UNIT-1', serialNumber: 'SERIAL', deviceId: 'PC1', condition: 'GOOD', locationId: 'office', notes: 'Note', status: 'ASSIGNED', pcPassword: '', cellularIdentities: [{ imei: '123456789012345' }] };
  assert.equal(unitEditPayload(before, before), null);
  assert.equal(unitEditPayload({ ...before, status: 'AVAILABLE' }, before), null);
  assert.deepEqual(unitEditPayload({ ...before, serialNumber: '', notes: 'New note', pcPassword: '' }, before), { id: 'unit-1', serialNumber: null, notes: 'New note' });
  assert.equal(unitEditPayload({ ...before, id: undefined }, before), null);
});

test('creation page belongs to Inventory and gets a useful breadcrumb and search link', () => {
  const { sectionOf, crumbsFor, PAGES } = load('components/layout/nav-config.ts');
  assert.equal(sectionOf('/inventory/new').to, '/inventory');
  assert.deepEqual(crumbsFor('/inventory/new'), [{ label: 'Inventory', to: '/inventory' }, { label: 'Create asset' }]);
  assert.deepEqual(crumbsFor('/inventory/asset-1/edit'), [{ label: 'Inventory', to: '/inventory' }, { label: 'Edit asset' }]);
  assert.ok(PAGES.some(page => page.to === '/inventory/new' && page.label === 'Create asset'));
});

test('all nine Inventory destinations are visible as direct navigation tabs', () => {
  const { sectionOf } = load('components/layout/nav-config.ts');
  const tabs = sectionOf('/inventory').tabs;
  assert.deepEqual(tabs.map(tab => tab.label), ['All items', 'PCs', 'Workstations', 'Software', 'Repairs', 'Barcodes', 'Stock levels', 'Asset manager', 'Categories']);
  assert.ok(tabs.every(tab => !tab.more));
});
