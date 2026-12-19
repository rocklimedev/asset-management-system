// Optional integration rehearsal. Uses an isolated, temporary MySQL instance only.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { snapshot } = require('./network-location-review.cjs');
const { validateNetwork } = require('../dist/modules/network/network.validation');
const { OFFICE_NETWORK_ID } = require('../dist/modules/network/network.ids');

const map = snapshot(fs.readFileSync(process.argv[2], 'utf8'));
validateNetwork(map);
const migration = fs.readFileSync(path.join(__dirname,'../migrations/013_network_locations.sql'), 'utf8');
const docker = (args, input) => execFileSync('docker', args, {
  input, encoding: 'utf8', stdio: ['pipe','pipe','pipe'], timeout: 60000,
}).trim();
const id = docker(['run','--rm','-d','--pull=never','--network=none','--tmpfs','/var/lib/mysql',
  '-e','MYSQL_ALLOW_EMPTY_PASSWORD=yes','-e','MYSQL_DATABASE=rehearsal','mysql:8.0']);
assert.match(id, /^[0-9a-f]{64}$/);
try {
  function run(sql) {
    return docker(['exec','-i',id,'mysql','-uroot','--default-character-set=utf8mb4',
      '--raw','--batch','--skip-column-names','rehearsal'],sql);
  }
  for (let i=0; i<60; i++) {
    if (docker(['logs',id]).includes('MySQL init process done')) {
      try { run('SELECT 1;'); break; } catch {}
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,1000);
  }
  const uuid = 'CHAR(36) CHARACTER SET ascii COLLATE ascii_bin';
  // Only load validated JSON and UUIDs. Never execute the source dump.
  run(`CREATE TABLE network_maps(id ${uuid} PRIMARY KEY, document JSON, revision INT UNSIGNED, updatedAt DATETIME);
    CREATE TABLE network_devices(map_id ${uuid}, id ${uuid}, rack_id ${uuid});
    CREATE TABLE network_racks(map_id ${uuid}, id ${uuid});
    INSERT INTO network_maps VALUES ('${OFFICE_NETWORK_ID}',CONVERT(UNHEX('${Buffer.from(JSON.stringify(map)).toString('hex')}') USING utf8mb4),5,NOW());
    INSERT INTO network_devices VALUES ${map.devices.map(v => "('" + OFFICE_NETWORK_ID + "','" + v.id + "'," + (v.rackId ? "'" + v.rackId + "'" : 'NULL') + ")").join(',')};
    INSERT INTO network_racks VALUES ${map.racks.map(v => "('" + OFFICE_NETWORK_ID + "','" + v.id + "')").join(',')};`);
  console.log(run(migration));
  const read = () => JSON.parse(run('SELECT document FROM network_maps;'));
  const migrated = read();
  validateNetwork(migrated);
  const {locations,...rest} = migrated;
  assert.deepEqual(rest, map);
  assert.equal(locations.placements.length,23);
  assert.ok(locations.placements.every(p=>p.review === true));
  assert.equal(run('SELECT COUNT(*) FROM network_space_paths;'),'19');
  assert.equal(run('SELECT COUNT(*) FROM network_entity_locations;'),'58');
  assert.deepEqual(JSON.parse(run('SELECT document FROM network_location_backups;')),map);
  run("UPDATE network_maps SET document=JSON_SET(document,'$.locations.spaces[0].name','edited'),revision=revision+1;");
  const edited=read();
  console.log(run(migration));
  assert.deepEqual(read(),edited);
  assert.equal(run('SELECT revision FROM network_maps;'),'7');
  console.log('Network preserved, valid directory, backup and rerun checks passed.');
} catch (e) {
  console.error(e.stderr || e.message.slice(0,200));
  process.exitCode=1;
} finally {
  docker(['stop','-t','5',id]);
}
