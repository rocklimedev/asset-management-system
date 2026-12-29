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
const { WorkstationForm } = load('components/systems/WorkstationForm.tsx', {
  '../attachments/RecordAttachments': {
    AttachmentFields: () => React.createElement('div', {}, 'Attachment upload'),
    RecordAttachments: ({ id }) => React.createElement('div', {}, `Existing attachments: ${id}`),
    usePendingAttachments: () => ({ files: [], setFiles() {}, save() {} }),
  },
  './ComputerCategorySelect': { ComputerCategorySelect: ({ value }) => React.createElement('input', { readOnly: true, value, 'aria-label': 'Computer category' }) },
  './LaptopAssetPicker': { LaptopAssetPicker: ({ system }) => React.createElement('div', {}, system ? 'Linked laptop picker (edit)' : 'Linked laptop picker (create)') },
  '../../services/api/employees.api': { useGetEmployeesQuery: () => ({ currentData: [{ id: 'person-1', name: 'Employee One', employeeCode: 'E1', status: 'ACTIVE' }] }) },
  '../../services/api/asset.api': {
    useCreateSystemMutation: mutation, useAssignAssetMutation: mutation,
    useAssignSystemMutation: mutation, useUpdateSystemMutation: mutation,
    useUpsertSystemSpecsMutation: mutation,
  },
  '../../types/systems': load('types/systems.ts'),
  '../../components/ui/button': { Button: ({ variant, ...props }) => React.createElement('button', props) },
  '../../components/ui/input': { Input: props => React.createElement('input', props) },
  '../../components/ui/label': { Label: props => React.createElement('label', props) },
  '../../components/ui/textarea': { Textarea: props => React.createElement('textarea', props) },
  '../../components/ui/toast': { toast: { add() {} } },
  '../layout/PageHeader': { PageHeader: ({ title }) => React.createElement('h1', {}, title) },
});

const system = { id: 'system-1', name: 'Studio PC', systemTag: 'COMP-001', categoryId: 'desktop', organisationId: 'company', employeeId: 'person-1', employee: { name: 'Employee One' }, computerParts: 'Internal SSD', accessories: 'Keyboard' };
const initialSpecs = { processor: 'Intel i7', ram: '32 GB', cloudStorageEmail: 'office@example.com', cloudStoragePassword: 'secret stored server side' };

const linkedLaptopSystem = {
  ...system, categoryId: 'laptop', category: { id: 'laptop', name: 'Laptop' },
  deviceId: 'Old workstation ID', serialNumber: 'Old workstation serial',
  assignments: [
    { status: 'ACTIVE', assetUnitId: 'monitor-unit', asset: { categoryId: 'monitor' }, assetUnit: { deviceId: 'MONITOR-ID', serialNumber: 'MONITOR-SN' } },
    { status: 'RETURNED', assetUnitId: 'old-laptop', asset: { categoryId: 'laptop' }, assetUnit: { deviceId: 'OLD-ID', serialNumber: 'OLD-SN' } },
    { status: 'ACTIVE', assetUnitId: 'laptop-unit', asset: { categoryId: 'laptop' }, assetUnit: { deviceId: 'LAPTOP-ID', serialNumber: 'LAPTOP-SN' } },
  ],
};

test('laptop workstation shows and searches the active physical laptop identifiers instead of duplicated or peripheral values', () => {
  const { getWorkstationIdentity, workstationIdentitySearch } = load('types/systems.ts');
  assert.deepEqual(getWorkstationIdentity(linkedLaptopSystem), { deviceId: 'LAPTOP-ID', serialNumber: 'LAPTOP-SN', linkedLaptopCount: 1 });
  assert.equal(workstationIdentitySearch(linkedLaptopSystem), 'LAPTOP-ID LAPTOP-SN');
  assert.deepEqual(getWorkstationIdentity({ ...linkedLaptopSystem, deviceId: null, serialNumber: null }), { deviceId: 'LAPTOP-ID', serialNumber: 'LAPTOP-SN', linkedLaptopCount: 1 });
  const assignments = linkedLaptopSystem.assignments.map(a => a.assetUnitId === 'laptop-unit' ? { ...a, assetUnit: { deviceId: 'NEW-ID', serialNumber: null } } : a);
  assert.deepEqual(getWorkstationIdentity({ ...linkedLaptopSystem, assignments }), { deviceId: 'NEW-ID', serialNumber: '', linkedLaptopCount: 1 });
  assert.deepEqual(getWorkstationIdentity({ ...linkedLaptopSystem, assignments: assignments.slice(0, 2) }), { deviceId: 'Old workstation ID', serialNumber: 'Old workstation serial', linkedLaptopCount: 0 });
  assert.deepEqual(getWorkstationIdentity({ ...linkedLaptopSystem, category: { name: 'Desktop PC' } }), { deviceId: 'Old workstation ID', serialNumber: 'Old workstation serial', linkedLaptopCount: 0 });
});

test('linked laptop identifiers are displayed in edit form but cannot be edited independently', () => {
  const html = renderToStaticMarkup(React.createElement(WorkstationForm, { system: linkedLaptopSystem, organisations: [], onClose() {}, onSaved() {} }));
  for (const [id, value] of [['workstation-device-id', 'LAPTOP-ID'], ['workstation-serial-number', 'LAPTOP-SN']]) {
    const input = html.match(new RegExp(`<input[^>]*id="${id}"[^>]*>`))[0];
    assert.ok(input.includes(`value="${value}"`));
    assert.match(input, /readonly/i);
  }
  assert.doesNotMatch(html, /Old workstation ID|Old workstation serial/);
  const desktop = renderToStaticMarkup(React.createElement(WorkstationForm, { system: { ...system, deviceId: 'PC-ID' }, organisations: [], onClose() {}, onSaved() {} }));
  const input = desktop.match(/<input[^>]*id="workstation-device-id"[^>]*>/)[0];
  assert.match(input, /value="PC-ID"/);
  assert.doesNotMatch(input, /readonly/i);
});

test('new workstation is a standalone page with one form, generated tag, all sections and one uploader', () => {
  const html = renderToStaticMarkup(React.createElement(WorkstationForm, { organisations: [{ id: 'company', name: 'Company' }], onClose() {}, onSaved() {} }));
  assert.match(html, /<h1>Create workstation<\/h1>/);
  assert.doesNotMatch(html, /role="dialog"/);
  assert.match(html, /value="COMP-[A-Z0-9]+"/);
  for (const label of ['Workstation details', 'Hardware specifications', 'Operating system &amp; network', 'Cloud storage', 'Specification notes', 'Computer parts', 'Accessories', 'Assignment', 'Attachments', 'Employee One', 'Company', 'Linked laptop picker (create)']) assert.ok(html.includes(label), label);
  assert.equal(html.match(/Attachment upload/g).length, 1);
  assert.equal(html.match(/type="submit"/g).length, 1);
});

test('editing uses the same page with saved identity, specs, current employee and attachments', () => {
  const html = renderToStaticMarkup(React.createElement(WorkstationForm, { system, initialSpecs, organisations: [{ id: 'company', name: 'Company' }], onClose() {}, onSaved() {} }));
  assert.match(html, /<h1>Edit workstation<\/h1>/);
  assert.doesNotMatch(html, /role="dialog"/);
  for (const value of ['Studio PC', 'COMP-001', 'Intel i7', '32 GB', 'office@example.com']) assert.ok(html.includes(`value="${value}"`), value);
  for (const label of ['Internal SSD', 'Keyboard', 'Keep Employee One', 'Existing attachments: system-1', 'Linked laptop picker (edit)', 'Save changes']) assert.ok(html.includes(label), label);
  assert.doesNotMatch(html, /secret stored server side/);
  assert.equal(html.match(/Attachment upload/g).length, 1);
});

test('workstation create and edit routes have correct Inventory breadcrumb and search shortcut', () => {
  const { sectionOf, crumbsFor, PAGES } = load('components/layout/nav-config.ts');
  assert.equal(sectionOf('/asset-manager/new').to, '/inventory');
  const prefix = [{ label: 'Inventory', to: '/inventory' }, { label: 'Asset manager', to: '/asset-manager' }];
  assert.deepEqual(crumbsFor('/asset-manager/new'), [...prefix, { label: 'Create workstation' }]);
  assert.deepEqual(crumbsFor('/asset-manager/system-1/edit'), [...prefix, { label: 'Edit workstation' }]);
  assert.ok(PAGES.some(page => page.to === '/asset-manager/new' && page.label === 'Create workstation'));
});

test('page loads existing records and specs, handles missing specs, and returns to selected workstation', () => {
  let id = 'system-1';
  let state = null;
  let record = { currentData: system };
  let specs = { currentData: initialSpecs, isSuccess: true };
  let props;
  const navigations = [];
  const WorkstationEditor = load('pages/WorkstationEditor.tsx', {
    'react-router-dom': { useLocation: () => ({ state }), useNavigate: () => (...args) => navigations.push(args), useParams: () => ({ systemId: id }) },
    '@/components/systems/WorkstationForm': { WorkstationForm: p => { props = p; return React.createElement('div', {}, 'Editor'); } },
    '@/services/api/employees.api': { useGetOrganisationsQuery: () => ({ data: [{ id: 'company', name: 'Company' }] }) },
    '@/services/api/asset.api': {
      useGetSystemQuery: (queryId, options) => { assert.equal(queryId, id ?? ''); assert.equal(options.skip, !id); return record; },
      useGetSystemSpecsQuery: (queryId, options) => { assert.equal(queryId, id ?? ''); assert.equal(options.skip, !id); return specs; },
    },
    '@/simple/kit': { Page: ({ children }) => React.createElement('main', {}, children), Head: ({ title }) => React.createElement('h1', {}, title), Problem: ({ children }) => React.createElement('p', {}, children) },
    '@/components/ui/button': { Button: ({ children }) => React.createElement('button', {}, children) },
  }).default;
  const render = () => renderToStaticMarkup(React.createElement(WorkstationEditor));
  assert.match(render(), /Editor/);
  assert.equal(props.system, system);
  assert.equal(props.initialSpecs, initialSpecs);
  props.onSaved('system-1');
  props.onClose();
  assert.deepEqual(navigations, Array(2).fill(['/asset-manager?view=computers&system=system-1', { replace: true }]));
  specs = { currentData: null, isSuccess: true };
  assert.match(render(), /Editor/);
  assert.equal(props.initialSpecs, null);
  specs = { isError: true };
  assert.match(render(), /Could not load the workstation or its specifications/);
  assert.doesNotMatch(render(), /Editor/);
  record = {};
  specs = {};
  assert.match(render(), /Loading workstation/);
  id = undefined;
  state = { returnTo: '/asset-manager?system=old' };
  assert.match(render(), /Editor/);
  assert.equal(props.system, undefined);
  props.onClose();
  props.onSaved('new-system');
  assert.deepEqual(navigations.slice(2), [['/asset-manager?system=old', { replace: true }], ['/asset-manager?view=computers&system=new-system', { replace: true }]]);
});

test('workstation sidebar uses one numeric sequence per company across device types and assignments', () => {
  const tags = ['SPRP-PC04', 'SPCM-LAP10', 'SPRL-PC03', 'SPRP-PC02', 'SPCM-LAP02',
    'SPCM -LAP01', 'SPRL-PC2', 'SPRP-PC01', 'SPRP-PC03', 'SPCM-LAP03',
    'SPRP-LAP05', 'SPRL-MAC01', 'SPCM-PC04', 'SPRP-LAP12'];
  const systems = Object.freeze(tags.map((systemTag, index) => ({
    id: String(index),
    systemTag,
    name: `Workstation ${index}`,
    employeeId: index === 0 || index === 3 ? null : 'person-1',
  })));
  const empty = () => null;
  const AssetManager = load('pages/AssetManager.tsx', {
    'react-router-dom': { useNavigate: () => empty, useSearchParams: () => [new URLSearchParams(), empty] },
    '../services/api/employees.api': { useGetOrganisationsQuery: () => ({ data: [] }) },
    '../services/api/asset.api': { useGetSystemsQuery: () => ({ data: systems }), useDeleteSystemMutation: mutation },
    '../components/systems/SystemDetailDrawer': { SystemDetailDrawer: empty },
    '../components/systems/AssignSystemModal': { AssignSystemModal: empty },
    '../components/asset-manager/AssetHistoryModal': { AssetHistoryModal: empty },
    '../components/quick/QuickAddAsset': { QuickAddAsset: empty },
    '../components/asset-manager/AssetPool': { AssetPool: empty },
    '../components/ui/EmptyState': { SkeletonCard: empty, EmptyState: empty },
    '../components/ui/input': { Input: props => React.createElement('input', props) },
    '../components/ui/button': { Button: ({ variant, ...props }) => React.createElement('button', props) },
    '../components/ui/confirm-dialog': { useConfirm: () => empty },
    '../components/ui/toast': { toast: { add() {} } },
    '@/components/layout/PageHeader': { PageHeader: empty },
    '../types/systems': load('types/systems.ts'),
  }).default;
  const html = renderToStaticMarkup(React.createElement(AssetManager));
  const ordered = [...html.matchAll(/<span class="block truncate text-sm font-medium text-foreground">([^<]+)<\/span>/g)].map(match => match[1]);
  assert.deepEqual(ordered, [
    'SPCM -LAP01', 'SPCM-LAP02', 'SPCM-LAP03', 'SPCM-PC04', 'SPCM-LAP10',
    'SPRL-MAC01', 'SPRL-PC2', 'SPRL-PC03',
    'SPRP-PC01', 'SPRP-PC02', 'SPRP-PC03', 'SPRP-PC04', 'SPRP-LAP05', 'SPRP-LAP12',
  ]);
  assert.deepEqual(systems.map(system => system.systemTag), tags);
});
