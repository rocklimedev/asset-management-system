const { test } = require('node:test');
const assert = require('node:assert/strict');
const JSZip = require('jszip');
const { equipmentSignoff } = require('../dist/modules/organisation/equipment-signoff');

test('sign-off includes employee, direct units, systems and their components', async () => {
  const file = await equipmentSignoff({
    name: 'A & B',
    organisation: { name: 'Example Ltd' },
    assignments: [{
      asset: { name: 'Phone', category: { name: 'Mobile devices' } },
      assetUnit: { unitCode: 'PH-01', serialNumber: 'SN-22' },
    }],
    systems: [{
      name: 'Desktop', systemTag: 'PC-123',
      specs: {
        processor: 'Core i7', ram: '16 GB', localStorage: '512 GB SSD',
        graphicsCard: '  ', operatingSystem: 'Windows 11', cloudStoragePassword: 'secret',
      },
      computerParts: 'Fan & heatsink',
      accessories: 'Mouse\r\nKeyboard',
      assignments: [{ asset: {
        name: 'Monitor <27>', category: { name: 'Displays' }, serialNumber: 'SN-14',
      } }],
    }],
  });
  const zip = await JSZip.loadAsync(file);
  const document = await zip.file('word/document.xml').async('string');
  assert.match(document, /Desktop \(PC-123\)<\/w:t><w:br\/><w:t>Processor: Core i7/);
  assert.doesNotMatch(document, /secret|Graphics card:|undefined|null/);
  const xml = document.replace(/<w:br\/>/g, '\n').replace(/<[^>]+>/g, '');
  assert.doesNotMatch(xml, /PH-01/);
  for (const text of ['A &amp; B', 'Example Ltd', 'Phone (Mobile devices, SN-22)', 'Desktop (PC-123)',
    'RAM: 16 GB', 'Storage: 512 GB SSD', 'Operating system: Windows 11',
    'Additional parts: Fan &amp; heatsink', 'Accessories: Mouse\nKeyboard',
    'Monitor &lt;27&gt; (Displays, SN-14)', 'Employee Signature', 'Authorized Signature']) {
    assert.ok(xml.includes(text), text);
  }
  assert.equal(xml.match(/EQUIPMENT SIGN-OFF/g).length, 1);
  assert.doesNotMatch(xml, /{{/);
});

test('no receipt is generated without assigned equipment', async () => {
  assert.equal(await equipmentSignoff({ assignments: [], systems: [] }), null);
});

test('sign-off joins each asset category once in MySQL', async (t) => {
  const { Sequelize, Model } = require('sequelize-typescript');
  const { EmployeesService } = require('../dist/modules/organisation/employees.service');
  const { Employee } = require('../dist/modules/organisation/models/employees.model');
  const models = require('node:fs').readdirSync(__dirname + '/../dist/modules', { recursive: true })
    .filter(file => file.endsWith('.model.js'))
    .flatMap(file => Object.values(require('../dist/modules/' + file)))
    .filter(value => value?.prototype instanceof Model);
  const db = new Sequelize({ dialect: 'mysql', models, logging: false });
  t.after(() => db.close());
  let sql;
  db.query = async statement => {
    sql = statement;
    return null;
  };
  await assert.rejects(new EmployeesService(Employee).signoff('test'), /Employee not found/);
  for (const prefix of ['', 'systems->']) {
    const alias = ' AS `' + prefix + 'assignments->asset->category`';
    assert.equal(sql.split(alias).length - 1, 1, alias);
  }
});

