require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Op } = require('sequelize');
const { AssetMergeService, custodyConflicts, mergedAttachments, mergedQuantities } = require('../dist/modules/assets/asset-merge.service');
const { AssetsController } = require('../dist/modules/assets/assets.controller');
const { AssetsModule } = require('../dist/modules/assets/assets.module');
const { Asset } = require('../dist/modules/assets/models/asset.model');
const { AssetUnit } = require('../dist/modules/assets/models/asset-unit.model');
const { AssetAssignment } = require('../dist/modules/assets/models/asset-assignment.model');
const { AssetHistory } = require('../dist/modules/assets/models/asset-history.model');
const { AssetTransfer } = require('../dist/modules/assets/models/asset-transfer.model');
const { InventoryHistory } = require('../dist/modules/assets/models/inventory-history.model');
const { System } = require('../dist/modules/assets/models/system.model');
const { Employee } = require('../dist/modules/organisation/models/employees.model');
const { SoftwareDetails } = require('../dist/modules/assets/models/software-details.model');
const { SoftwareLicense } = require('../dist/modules/assets/models/software-license.model');
const { SoftwareLicenseAssignment } = require('../dist/modules/assets/models/software-license-assignment.model');
const { SoftwareAssignment } = require('../dist/modules/assets/models/software-assignment.model');
const { PATH_METADATA, METHOD_METADATA, MODULE_METADATA } = require('@nestjs/common/constants');
const { RequestMethod } = require('@nestjs/common');

const actor = { id: 'actor', name: 'Admin' };
const sourceId = 'source';
const targetId = 'target';
const direct = (assetId, employeeId, assetUnitId) => ({ assetId, employeeId, assetUnitId, status: 'ACTIVE' });
const workstation = (assetId, systemId, assetUnitId) => ({ assetId, systemId, assetUnitId, status: 'ACTIVE' });
const names = new Map([['employee', 'Studio employee']]);
const conflict = (a, b, systems) => custodyConflicts(targetId, sourceId, [a, b], systems, names);

test('same employee is blocked across every direct/workstation custody combination', () => {
  const systems = [{ id: 'pc1', employeeId: 'employee' }, { id: 'pc2', employeeId: 'employee' }];
  assert.match(conflict(direct(targetId, 'employee'), direct(sourceId, 'employee'), systems)[0], /Studio employee/);
  assert.match(conflict(direct(targetId, 'employee'), workstation(sourceId, 'pc1'), systems)[0], /Studio employee/);
  assert.match(conflict(workstation(targetId, 'pc1'), direct(sourceId, 'employee'), systems)[0], /Studio employee/);
  assert.match(conflict(workstation(targetId, 'pc1'), workstation(sourceId, 'pc2'), systems)[0], /Studio employee/);
});

test('same unassigned workstation is blocked; different employees and unassigned workstations are allowed', () => {
  const systems = [{ id: 'pc1', systemTag: 'PC-001', employeeId: null }, { id: 'pc2', employeeId: null }, { id: 'pc3', employeeId: 'other' }];
  assert.match(conflict(workstation(targetId, 'pc1'), workstation(sourceId, 'pc1'), systems)[0], /PC-001/);
  assert.deepEqual(conflict(workstation(targetId, 'pc1'), workstation(sourceId, 'pc2'), systems), []);
  assert.deepEqual(conflict(direct(targetId, 'employee'), workstation(sourceId, 'pc3'), systems), []);
  assert.deepEqual(conflict(direct(targetId, 'employee'), direct(sourceId, 'other'), systems), []);
  assert.deepEqual(custodyConflicts(targetId, sourceId, [direct(sourceId,'employee'), direct(sourceId,'employee')], systems), []);
});

test('workstation custody derives from the current workstation employee, not an old direct assignee', () => {
  const a = { ...workstation(targetId, 'pc'), employeeId: 'employee' };
  assert.deepEqual(conflict(a, direct(sourceId, 'employee'), [{ id: 'pc', employeeId: 'other' }]), []);
  assert.match(conflict(a, direct(sourceId, 'other'), [{ id: 'pc', employeeId: 'other' }])[0], /other/);
});

const image = (id, key) => ({ id, key, url: `https://media.example/${key}`, name: id, mimeType: 'image/png', size: 100, purpose: 'image' });
const invoice = (id, key) => ({ ...image(id, key), purpose: 'invoice', mimeType: 'application/pdf' });

test('both asset galleries, duplicate references, document purpose and legacy cover images are preserved', () => {
  const target = { name: 'Target', attachments: [image('t','t.png'), invoice('bill','invoice.pdf')], imageKey: 'legacy-t.png', imageUrl: 'https://media.example/legacy-t.png' };
  const source = { name: 'Duplicate', attachments: [image('s','s.png'), image('t','t.png'), invoice('bill','bill2.pdf')], imageKey: 'legacy-s.png', imageUrl: 'https://media.example/legacy-s.png' };
  const result = mergedAttachments(target, source);
  assert.deepEqual(new Set(result.map(f => f.key)), new Set(['t.png','invoice.pdf','legacy-t.png','s.png','bill2.pdf','legacy-s.png']));
  assert.equal(result.length, 6);
  assert.equal(new Set(result.map(f => f.id)).size, 6);
  assert.equal(result.filter(f => f.purpose === 'invoice').length, 2);
  assert.equal(target.attachments.length, 2);
  assert.equal(source.attachments.length, 3);
});

test('combined stock preserves recorded quantity, assignment count and physical statuses', () => {
  const t = { quantity: 2, status: 'ASSIGNED' }, s = { quantity: 3, status: 'AVAILABLE' };
  assert.deepEqual(mergedQuantities(t, s, [{ id:'a',status:'ASSIGNED' }, { id:'b',status:'AVAILABLE' }, { id:'c',status:'REPAIR' }]), { quantity:5, quantityAssigned:1, status:'ASSIGNED' });
  assert.deepEqual(mergedQuantities({ quantity:1,status:'DISPOSED' }, { quantity:1,status:'DISPOSED' }, [{id:'a',status:'DISPOSED'}, {id:'b',status:'DISPOSED'}]), { quantity:2,quantityAssigned:0,status:'DISPOSED' });
});

function setup(t, { category = 'laptop', sourceKind = 'HARDWARE', active = [], unitRows, systems = [], softwareRows = [], legacyRows = [], failAt } = {}) {
  const writes = [];
  const tx = {LOCK:{UPDATE:'UPDATE'}};
  const make = (id, extras) => ({
    id, name: id, assetTag: id+'-tag', categoryId:'laptop', kind:sourceKind, quantity:1, quantityAssigned:0, status:'AVAILABLE', trackingMode:'INDIVIDUAL',
    attachments:[image(id,id+'.png')], imageUrl:'https://media.example/'+id+'.png', imageKey:id+'.png',
    ...extras,
    update: async (patch, options) => { assert.equal(options.transaction,tx); writes.push({ table:id, patch }); },
    destroy: async options => { assert.equal(options.transaction,tx); writes.push({ table:id, destroy:true }); },
  });
  const target = make(targetId, {});
  const source = make(sourceId, {categoryId:category, notes:'original source notes', serialNumber:'source serial'});
  const units = unitRows ?? [{id:'u1',assetId:targetId,status:active.some(a=>a.assetUnitId==='u1'&&a.status==='ACTIVE')?'ASSIGNED':'AVAILABLE',unitCode:'TAG-1',photos:[{url:'unitphoto'}]}, {id:'u2',assetId:sourceId,status:active.some(a=>a.assetUnitId==='u2'&&a.status==='ACTIVE')?'ASSIGNED':'AVAILABLE',unitCode:'TAG-2'}];
  t.mock.method(Asset,'findAll',async opts => { assert.equal(opts.lock,'UPDATE'); return [target, source]; });
  t.mock.method(AssetUnit,'findAll',async opts => { assert.equal(opts.lock,'UPDATE'); return units; });
  t.mock.method(AssetAssignment,'findAll',async opts => { assert.equal(opts.where.status,'ACTIVE'); assert.equal(opts.lock,'UPDATE'); return active.filter(a => a.status === 'ACTIVE'); });
  t.mock.method(System,'findAll',async opts => { assert.equal(opts.lock,'UPDATE'); return systems; });
  t.mock.method(Employee,'findAll',async opts => opts.where.id[Op.in].map(id => ({id,name:id === 'employee' ? 'Studio Employee' : id})));
  t.mock.method(SoftwareLicenseAssignment,'findAll',async () => softwareRows);
  t.mock.method(SoftwareAssignment,'findAll',async () => legacyRows);
  t.mock.method(SoftwareDetails,'findAll',async () => []);
  for (const [model, table] of [[AssetUnit,'units'],[AssetAssignment,'assignments'],[AssetHistory,'history'],[InventoryHistory,'inventory'],[AssetTransfer,'transfers'],[SoftwareLicense,'licenses'],[SoftwareLicenseAssignment,'modern'],[SoftwareAssignment,'legacy'],[SoftwareDetails,'details']]) {
    t.mock.method(model,'update',async (patch,options) => {
      assert.equal(options.transaction,tx);
      if (failAt===table) throw Error('simulated write failure');
      writes.push({ table, patch, where:options.where });
    });
  }
  t.mock.method(AssetHistory,'create',async (data, opts) => { assert.equal(opts.transaction,tx); writes.push({table:'asset-history-new',data}); });
  t.mock.method(InventoryHistory,'create',async (data, opts) => { assert.equal(opts.transaction,tx); writes.push({table:'inventory-new',data}); });
  const service = new AssetMergeService({
    transaction: async fn => {
      const before = writes.length;
      try { return await fn(tx); } catch (error) { writes.splice(before); throw error; }
    },
    query: async (sql, opts) => {
      assert.equal(opts.transaction,tx);
      if (sql.startsWith('SELECT')) return [{assetId:sourceId}];
      assert.match(sql,/UPDATE asset_receipts SET asset_id/);
      writes.push({table:'receipts',data:opts.replacements});
    },
  }, {log: async (data,t) => {assert.equal(t,tx); writes.push({table:'audit',data});}});
  return {service,writes,active,units};
}

test('successful transaction reparents all records, keeps unit IDs and merged files, audits before deleting only the source', async t => {
  const {service,writes} = setup(t, {
    active:[direct(targetId,'employee','u1'), workstation(sourceId,'pc','u2')],
    systems:[{id:'pc',employeeId:'other'}],
    unitRows:[{id:'u1',assetId:targetId,status:'ASSIGNED'},{id:'u2',assetId:sourceId,status:'ASSIGNED',photos:[{url:'unit-photo'}]}],
  });
  const p = await service.preview(targetId, sourceId);
  assert.equal(p.canMerge,true);
  assert.deepEqual(p.result,{quantity:2,quantityAssigned:2,status:'ASSIGNED',units:2,attachments:2,receipts:1});
  assert.equal(writes.length,0);
  const result=await service.merge(targetId,sourceId,actor);
  assert.equal(result.id,targetId);
  for(const table of ['units','assignments','history','inventory','transfers']) {
    const row=writes.find(w=>w.table===table);
    assert.deepEqual(row.patch,{assetId:targetId});
    assert.deepEqual(row.where,{assetId:sourceId});
  }
  assert.deepEqual(writes.find(w=>w.table==='receipts').data,{target:targetId,source:sourceId});
  assert.equal(writes.find(w=>w.table===targetId).patch.attachments.length,2);
  assert.equal(writes.find(w=>w.table===targetId).patch.quantityAssigned,2);
  assert.equal(writes.find(w=>w.table==='asset-history-new').data.action,'ASSET_MERGED');
  assert.equal(writes.find(w=>w.table==='inventory-new').data.quantityDelta,0);
  const audit = writes.find(w=>w.table==='audit').data;
  assert.equal(audit.metadata.sourceMetadata.notes,'original source notes');
  assert.deepEqual(audit.metadata.movedUnitIds,['u2']);
  assert.deepEqual(writes.at(-1),{table:sourceId,destroy:true});
});

test('different categories and merging a record with itself are rejected before writes', async t => {
  const {service,writes} = setup(t,{category:'monitor'});
  await assert.rejects(service.merge(targetId,sourceId,actor),/same category/);
  await assert.rejects(service.merge(targetId,targetId,actor),/different assets/);
  assert.equal(writes.length,0);
});

test('same employee conflict is visible in the preview and blocks the actual merge with no writes', async t => {
  const {service,writes}=setup(t,{active:[direct(targetId,'employee','u1'),workstation(sourceId,'pc','u2')],systems:[{id:'pc',employeeId:'employee'}]});
  const preview=await service.preview(targetId,sourceId);
  assert.equal(preview.canMerge,false);
  assert.match(preview.conflicts.join(' '),/Studio Employee/);
  await assert.rejects(service.merge(targetId,sourceId,actor),/Studio Employee/);
  assert.equal(writes.length,0);
});

test('commit rechecks custody even after a successful preview', async t => {
  const {service,writes,active,units}=setup(t,{active:[direct(targetId,'employee','u1')]});
  assert.equal((await service.preview(targetId,sourceId)).canMerge,true);
  active.push(direct(sourceId,'employee','u2'));
  units.find(u=>u.id==='u2').status='ASSIGNED';
  await assert.rejects(service.merge(targetId,sourceId,actor),/Studio Employee/);
  assert.equal(writes.length,0);
});

test('returned assignments do not cause a custody conflict', async t => {
  const {service}=setup(t,{active:[direct(targetId,'employee','u1'),{ ...direct(sourceId,'employee','u2'), status:'RETURNED' }]});
  assert.equal((await service.preview(targetId,sourceId)).canMerge,true);
});

test('an assigned unit with missing custody must be repaired before merge', async t => {
  const {service,writes}=setup(t,{unitRows:[{id:'u1',assetId:targetId,status:'ASSIGNED'}]});
  assert.equal((await service.preview(targetId,sourceId)).canMerge,false);
  await assert.rejects(service.merge(targetId,sourceId,actor),/no active custody record/);
  assert.equal(writes.length,0);
});

test('a unit marked available with active custody cannot silently become available stock', async t => {
  const {service,writes} = setup(t,{active:[direct(targetId,'employee','u1')],unitRows:[{id:'u1',assetId:targetId,status:'AVAILABLE'}]});
  await assert.rejects(service.merge(targetId,sourceId,actor),/not marked assigned/);
  assert.equal(writes.length,0);
});

test('software installations contribute to the exact same employee conflict checks', async t => {
  const {service,writes}=setup(t,{sourceKind:'SOFTWARE',softwareRows:[{assetId:targetId,systemId:'pc1'}],legacyRows:[{softwareAssetId:sourceId,systemId:'pc2'}],systems:[{id:'pc1',employeeId:'employee'},{id:'pc2',employeeId:'employee'}]});
  await assert.rejects(service.merge(targetId,sourceId,actor),/Studio Employee/);
  assert.equal(writes.length,0);
});

test('software merge reparents licence pools and both installation tables', async t => {
  const {service,writes}=setup(t,{sourceKind:'SOFTWARE'});
  const result=await service.merge(targetId,sourceId,actor);
  assert.equal(result.kind,'SOFTWARE');
  for(const table of ['licenses','modern']) assert.deepEqual(writes.find(w=>w.table===table).patch,{assetId:targetId});
  assert.deepEqual(writes.find(w=>w.table==='legacy').patch,{softwareAssetId:targetId});
});

test('failure while moving a related row rolls back the entire transaction and never deletes source', async t => {
  const {service,writes}=setup(t,{failAt:'history'});
  await assert.rejects(service.merge(targetId,sourceId,actor),/simulated write failure/);
  assert.equal(writes.length,0);
});

test('merge endpoints have write authorization and the module registers the service', () => {
  assert.equal(Reflect.getMetadata(PATH_METADATA,AssetsController.prototype.merge),':id/merge');
  assert.equal(Reflect.getMetadata(METHOD_METADATA,AssetsController.prototype.merge),RequestMethod.POST);
  assert.deepEqual(Reflect.getMetadata('permissions',AssetsController.prototype.merge),['assets:write']);
  assert.deepEqual(Reflect.getMetadata('permissions',AssetsController.prototype.mergePreview),['assets:write']);
  assert.ok(Reflect.getMetadata(MODULE_METADATA.PROVIDERS,AssetsModule).includes(AssetMergeService));
});
