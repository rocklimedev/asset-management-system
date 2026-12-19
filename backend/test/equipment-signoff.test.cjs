const { test } = require('node:test');
const assert = require('node:assert/strict');
const JSZip = require('jszip');
const { equipmentSignoff } = require('../dist/modules/organisation/equipment-signoff');

test('sign-off includes employee, direct units, systems and their components', async () => {
  const file = await equipmentSignoff({
    name: 'A & B',
    organisation: { name: 'Example Ltd' },
    assignments: [{ asset: { name: 'Phone' }, assetUnit: { unitCode: 'PH-01' } }],
    systems: [{
      name: 'Desktop', systemTag: 'PC-123',
      assignments: [{ asset: { name: 'Monitor <27>', serialNumber: 'SN-14' } }],
    }],
  });
  const zip = await JSZip.loadAsync(file);
  const xml = (await zip.file('word/document.xml').async('string')).replace(/<[^>]+>/g, '');
  for (const text of ['A &amp; B', 'Example Ltd', 'Phone (PH-01)', 'Desktop (PC-123)',
    'Monitor &lt;27&gt; (SN-14)', 'Employee Signature', 'Authorized Signature']) {
    assert.ok(xml.includes(text), text);
  }
  assert.equal(xml.match(/EQUIPMENT SIGN-OFF/g).length, 1);
  assert.doesNotMatch(xml, /{{/);
});

test('no receipt is generated without assigned equipment', async () => {
  assert.equal(await equipmentSignoff({ assignments: [], systems: [] }), null);
});

