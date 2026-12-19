/* Read-only preflight for the supplied SP network workbook and MySQL export.
 * Never execute the dump. Unknown formats must fail instead of producing a partial plan.
 */
const Excel = require('exceljs');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');

const normalize = value => value.trim().replace(/\s+/g, ' ').toUpperCase();

function snapshot(sql) {
  const tables = {};
  for (const block of sql.split('INSERT INTO ').slice(1)) {
    const name = /^.network_(\w+).\s*\(/.exec(block)?.[1];
    if (!name) continue;
    assert(!tables[name], 'Expected one INSERT per table');
    const rows = block.split(/\r?\n/).filter(line => line.trim().startsWith("('"));
    tables[name] = rows.map(line => {
      const start = line.indexOf("'{");
      const end = line.lastIndexOf("}'");
      assert(start >= 0 && end > start, 'Expected one JSON payload per row');
      return JSON.parse(line.slice(start + 1, end + 1).replaceAll("\\'", "'"));
    });
  }
  assert.equal(tables.maps?.length, 1, 'Expected a single map');
  const map = tables.maps[0];
  assert.equal(map.version, 2);
  for (const key of ['areas', 'devices', 'racks', 'ports', 'connections']) {
    const byId = new Map(tables[key].map(row => [row.id, row]));
    assert.equal(byId.size, tables[key].length);
    assert.equal(byId.size, map[key].length);
    for (const row of map[key]) {
      if (!require('node:util').isDeepStrictEqual(row, byId.get(row.id)))
        throw Error('Map and table payloads differ in ' + key);
      byId.delete(row.id);
    }
  }
  return map;
}

function review(workbook, map) {
  const sheet = workbook.getWorksheet('ALL AREA');
  const office = workbook.worksheets.find(s => s.name.trim() === 'OFFICE');
  assert(sheet && office, 'Expected ALL AREA and OFFICE sheets');
  assert.deepEqual(['D2','E2','F2'].map(cell => normalize(sheet.getCell(cell).text)), ['ADDRESS','AREA','SPACE']);
  const rows = [];
  let spare = 0;
  sheet.eachRow((row, number) => {
    if (typeof row.getCell(1).value !== 'number') return;
    const [code, description, address, area, space] = [2,3,4,5,6].map(i => row.getCell(i).text.trim());
    if (!code && !description && !address && !area && !space) { spare++; return; }
    rows.push({ number, code, description, address, area, space });
  });
  assert(rows.length, 'No numbered records');
  const paths = new Set();
  const candidates = new Set();
  for (const row of rows) {
    const path = [row.address, row.area, row.space].map(normalize);
    const code = normalize(row.code);
    const matches = map.devices.filter(d => code && normalize(d.code || '') === code);
    row.reasons = [];
    if (path.every(Boolean)) paths.add(JSON.stringify(path));
    else row.reasons.push('Incomplete location');
    if (rows.filter(r => normalize(r.code) === code).length > 1) row.reasons.push('Repeated workbook code');
    if (matches.length !== 1) row.reasons.push(matches.length ? 'Multiple devices' : 'No exact device code');
    row.deviceIds = matches.map(d => d.id);
    if (!row.reasons.length) candidates.add(matches[0].id);
  }
  const seats = [];
  office.eachRow((row, number) => {
    const code = normalize(row.getCell(2).text);
    if (/^T\d+$/.test(code)) seats.push({ number, code, label: row.getCell(3).text.trim() });
  });
  const summary = {
    topology: Object.fromEntries(['areas','racks','devices','ports','connections'].map(k => [k,map[k].length])),
    numberedRecords: rows.length, spare, missingAddress: rows.filter(r => !r.address).length,
    completePaths: paths.size, candidateDevices: candidates.size,
    reviewRows: rows.filter(r => r.reasons.length).map(r => r.number),
    seats: seats.length, off: seats.filter(r => normalize(r.label) === 'OFF').length,
  };
  return { summary, rows, seats, racks: map.racks.map(({id,name}) => ({id,name})),
    devicesForReview: map.devices.filter(d => !candidates.has(d.id)).map(({id,code,name}) => ({id,code,name})) };
}

async function main() {
  const [xlsx, dump, flag] = process.argv.slice(2);
  assert(xlsx && dump, 'Pass the workbook and pasted SQL file paths');
  const workbook = new Excel.Workbook();
  await workbook.xlsx.readFile(xlsx);
  const sql = fs.readFileSync(dump,'utf8');
  const result = review(workbook, snapshot(sql));
  result.summary.snapshotHash = createHash('sha256').update(sql).digest('hex');
  console.log(JSON.stringify(flag === '--details' ? result : result.summary, null, 2));
}
if (require.main === module) main().catch(e => { console.error(e.message); process.exitCode = 1; });
module.exports = { review, snapshot };

