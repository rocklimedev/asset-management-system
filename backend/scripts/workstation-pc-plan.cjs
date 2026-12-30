// Pure migration planner. It accepts the live schema or the root db.sql export.
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');

const FIELDS = {
  systems: 'id systemTag name notes employee_id organisation_id createdAt category_id computerParts accessories deviceId serialNumber pc_unit_id',
  system_specs: 'system_id processor ram local_storage graphics_card motherboard power_supply operating_system os_version',
  asset_categories: 'id name type organisation_id isActive',
  assets: 'id assetTag name kind organisation_id category_id serialNumber status quantity quantityAssigned',
  asset_units: 'id asset_id unit_code serial_number device_id status barcode',
  asset_assignments: 'id asset_id asset_unit_id employee_id system_id status assignedAt',
};
const SPEC_FIELDS = FIELDS.system_specs.split(' ').slice(1);
const norm = value => String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
const clean = value => String(value ?? '').trim() || null;
const byId = rows => new Map(rows.map(row => [row.id, row]));
const stableId = (source, purpose) => {
  const hex = createHash('sha256').update(`workstation-to-pc-v1:${source}:${purpose}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};

// The export uses extended INSERTs with quoted SQL strings. Never execute the
// dump: only parse these six tables, including MySQL escapes and NULLs.
function readDump(filename) {
  const sql = readFileSync(filename, 'utf8');
  const snapshot = {};
  for (const [table, fields] of Object.entries(FIELDS)) {
    const wanted = fields.split(' '), rows = [];
    const inserts = sql.matchAll(new RegExp('^INSERT INTO `'+table+'` \\(([^\\n]+)\\) VALUES\\s*\\n([\\s\\S]*?);[ \\t\\r]*$', 'gm'));
    for (const match of inserts) {
      const columns = [...match[1].matchAll(/`([^`]+)`/g)].map(m => m[1]);
      if (wanted.some(c => !columns.includes(c))) throw new Error(`Dump schema is missing columns in ${table}.`);
      const body = match[2], token = /\s+|'(?:\\.|''|[^'\\])*'|NULL|[-+]?\d+(?:\.\d+)?|[(),]/gsy;
      let row = null, pos = 0;
      while (pos < body.length) {
        token.lastIndex = pos;
        const m = token.exec(body);
        if (!m) throw new Error(`Unsupported SQL value in ${table} at offset ${pos}.`);
        pos = token.lastIndex;
        const v = m[0];
        if (!v.trim() || v === ',') continue;
        if (v === '(') row = [];
        else if (v === ')') {
          if (!row || row.length !== columns.length) throw new Error(`Invalid insert row in ${table}.`);
          rows.push(Object.fromEntries(wanted.map(c => [c, row[columns.indexOf(c)]])));
          row = null;
        } else {
          if (!row) throw new Error(`Invalid insert value in ${table}.`);
          row.push(v === 'NULL' ? null : v.startsWith("'") ? v.slice(1, -1).replace(/''|\\(.)/gs, (whole, escaped) => whole === "''" ? "'" : ({ n: '\n', r: '\r', t: '\t', '0': '\0', Z: '\x1a', b: '\b' }[escaped] ?? escaped)) : v);
        }
      }
      if (row) throw new Error(`Incomplete insert in ${table}.`);
    }
    if (!sql.includes(`CREATE TABLE IF NOT EXISTS \`${table}\``) && !sql.includes(`CREATE TABLE \`${table}\``)) throw new Error(`Dump is missing table ${table}.`);
    snapshot[table] = rows;
  }
  return snapshot;
}

const COMPONENTS = [
  ['processor', 'processor', 'PROCESSOR'], ['ram', 'ram', 'RAM'],
  ['storage', 'local_storage', 'Storage'], ['gpu', 'graphics_card', 'Graphics card'],
  ['board', 'motherboard', 'Motherboard'], ['psu', 'power_supply', 'Power supply'],
];
const categorySlot = name => {
  const n = norm(name);
  if (/^(processor|cpu)$/.test(n)) return 'processor';
  if (/^(ram|memory|memory module|dimm)$/.test(n)) return 'ram';
  if (/^(storage|ssd|hdd|hard drive|hard disk|nvme)$/.test(n)) return 'storage';
  if (/^(graphics card|gpu|graphics)$/.test(n)) return 'gpu';
  if (/^(motherboard|mainboard)$/.test(n)) return 'board';
  if (/^(power supply|psu|smps)$/.test(n)) return 'psu';
  if (/^(cabinet|chassis|pc case|computer case)$/.test(n)) return 'case';
  if (/^(cooler|cpu cooler|fan|cooling)$/.test(n)) return 'cooler';
  return null;
};
const meaningful = value => { const s = clean(value); return s && !/^(none|n\/?a|unknown|not available|integrated|onboard|-|0)$/i.test(s) ? s : null; };
function discreteGraphics(value) {
  const s = meaningful(value);
  if (!s) return null;
  // Retain the dedicated card but not the iGPU reported on the same line.
  const dedicated = s.split(/\s+(?=(?:AMD\s+)?Radeon\s+\(TM\)\s+Graphics\b|Intel(?:\(R\))?\s+(?:UHD|HD|Iris|Xe)\b)/i)[0].trim();
  return /\b(?:NVIDIA|GeForce|GTX|RTX|RTR|Quadro|Radeon\s+(?:RX|Pro)|Intel\s+Arc)\b/i.test(dedicated) ? dedicated : null;
}

// Names fit for a list. The recorded text stays on the PC's specification sheet
// and in the unit's notes, so nothing that was typed is lost.
const tidy = value => String(value).replace(/\uFFFD|®|™/g, ' ').replace(/\((?:R|TM|M|C)\)/gi, ' ').replace(/\s+/g, ' ').trim();
const space = value => value.replace(/(\d)\s*(GB|TB|MB)\b/gi, (_, n, u) => `${n} ${u.toUpperCase()}`);
const NAMERS = {
  processor: v => tidy(v).replace(/\s*@.*$/, '').replace(/\s*\(?\s*\d+(?:\.\d+)?\s*\)?\s*GHz\b.*$/i, '').replace(/\b\d+-Core\b|\bProcessor\b|\bCPU\b/gi, ' ').replace(/[\s(]+$/, '').replace(/\s+/g, ' ').trim(),
  ram: v => {
    const size = /(\d+(?:\.\d+)?)\s*(GB|TB)/i.exec(v), speed = /(\d{3,5})\s*(MT\/s|MHz)/i.exec(v), kind = /\b(LP)?DDR\d\w*/i.exec(v);
    return size ? [`${size[1]} ${size[2].toUpperCase()}`, kind?.[0].toUpperCase(), 'RAM', speed && `${speed[1]} ${/mhz/i.test(speed[2]) ? 'MHz' : 'MT/s'}`].filter(Boolean).join(' ') : tidy(v);
  },
  storage: v => {
    const text = space(tidy(v));
    return /^\d+(?:\.\d+)? (?:GB|TB)$/.test(text) ? `${text} storage` : text;
  },
  gpu: v => {
    const text = tidy(v).replace(/\bRTR(?=\s*\d{4})/g, 'RTX'), size = /\(?\s*(\d+)\s*GB\s*\)?/i.exec(text);
    const model = size ? text.replace(size[0], ' ').replace(/\s+/g, ' ').trim() : text;
    return size ? `${model} ${size[1]} GB` : model;
  },
};
const partName = (slot, value) => ((NAMERS[slot] ?? tidy)(value) || tidy(value)).slice(0, 255);
/** Records that look mistyped. They are reported, never corrected silently. */
function doubts(sp) {
  const out = [], cpu = tidy(sp.processor ?? '');
  if (/\bi7-9400/i.test(cpu)) out.push(`Processor "${cpu}": Intel made an i5-9400F, not an i7-9400F. Check it.`);
  if (/\bRTR\b/.test(sp.graphics_card ?? '')) out.push('Graphics card says "RTR"; the item is named RTX.');
  return out;
}

function planMigration(snapshot) {
  const systems = byId(snapshot.systems), assets = byId(snapshot.assets), units = byId(snapshot.asset_units), cats = byId(snapshot.asset_categories);
  const specs = new Map(snapshot.system_specs.map(x => [x.system_id, x]));
  const active = snapshot.asset_assignments.filter(x => x.status === 'ACTIVE');
  const activeFor = id => active.filter(x => x.asset_unit_id === id);
  const catName = asset => cats.get(asset?.category_id)?.name;
  const computerKind = asset => asset?.kind === 'HARDWARE' && ['desktop pc', 'laptop'].includes(norm(catName(asset))) ? norm(catName(asset)) : null;
  const unitKind = unit => computerKind(assets.get(unit?.asset_id));
  const isDesktop = unit => norm(catName(assets.get(unit?.asset_id))) === 'desktop pc' && assets.get(unit?.asset_id)?.kind === 'HARDWARE';
  const existingPcs = new Map(snapshot.systems.filter(s => s.pc_unit_id).map(s => [s.pc_unit_id, s]));
  const result = { workstations: [], laptops: [], linkedPcs: [], skipped: [], conflicts: [], categories: [] };
  const reservedTags = new Set(snapshot.systems.map(s => norm(s.systemTag)));
  const reservedCodes = new Set(snapshot.asset_units.filter(u => u.unit_code).map(u => norm(u.unit_code)));
  const reservedUnits = new Set();
  const reservedSerials = new Set(), reservedDevices = new Set();
  const createdCategories = new Map();
  const getCategory = (name, org) => {
    const candidates = snapshot.asset_categories.filter(c => c.type === 'HARDWARE' && Number(c.isActive) === 1 && norm(c.name) === norm(name) && (!c.organisation_id || c.organisation_id === org));
    const scoped = candidates.filter(c => c.organisation_id === org && org);
    const best = scoped.length ? scoped : candidates.filter(c => !c.organisation_id);
    if (best.length > 1) throw new Error(`Multiple active categories named ${name}; choose one before migrating.`);
    if (best.length === 1) return best[0].id;
    const key = norm(name);
    if (!createdCategories.has(key)) createdCategories.set(key, { id: stableId(key, 'category'), name });
    const next = createdCategories.get(key);
    if (cats.has(next.id)) throw new Error(`Migration category ${name} conflicts with an existing record.`);
    return next.id;
  };
  const unique = (set, tag, description) => {
    if (set.has(norm(tag))) throw new Error(`${description} ${tag} already exists.`);
  };
  const validLink = x => {
    const u = units.get(x.asset_unit_id);
    if (!u || u.asset_id !== x.asset_id || u.status !== 'ASSIGNED' || activeFor(u.id).length !== 1 || x.employee_id) throw new Error('An existing hardware allocation is not a single, valid physical unit.');
    return u;
  };
  const identityMatches = (serial, deviceId) => [...units.values()].filter(u => (serial && norm(u.serial_number) === norm(serial)) || (deviceId && norm(u.device_id) === norm(deviceId)) || (serial && norm(assets.get(u.asset_id)?.serialNumber) === norm(serial)));
  const validateComputer = (s, unit, kind) => {
    if (unitKind(unit) !== kind) throw new Error(`The linked inventory computer is not a ${kind}.`);
    const a = assets.get(unit.asset_id);
    if (a.organisation_id && a.organisation_id !== s.organisation_id) throw new Error('Linked computer belongs to a different company.');
    const allUnits = [...units.values()].filter(u => u.asset_id === a.id);
    if ((a.quantity != null && Number(a.quantity) !== allUnits.length) || (a.quantityAssigned != null && Number(a.quantityAssigned) !== allUnits.filter(u => u.status === 'ASSIGNED').length)) throw new Error('Computer inventory quantity or assigned count does not match its physical units.');
    if (reservedUnits.has(unit.id)) throw new Error('The same computer is claimed by more than one workstation.');
    const serial = clean(s.serialNumber), deviceId = clean(s.deviceId);
    if ((serial && unit.serial_number && norm(serial) !== norm(unit.serial_number)) || (deviceId && unit.device_id && norm(deviceId) !== norm(unit.device_id))) throw new Error('Workstation and inventory computer have different hardware identifiers.');
    if (identityMatches(serial, deviceId).some(u => u.id !== unit.id)) throw new Error('The workstation serial/device ID identifies another inventory unit.');
    const canonical = { serial: clean(unit.serial_number) || serial, deviceId: clean(unit.device_id) || deviceId };
    if (identityMatches(canonical.serial, canonical.deviceId).some(u => u.id !== unit.id)) throw new Error('The linked computer shares a serial/device ID with another inventory unit.');
    if ((canonical.serial && reservedSerials.has(norm(canonical.serial))) || (canonical.deviceId && reservedDevices.has(norm(canonical.deviceId)))) throw new Error('Two workstations declare the same hardware identity.');
    if (serial && [...assets.values()].some(a => norm(a.serialNumber) === norm(serial) && a.id !== unit.asset_id)) throw new Error('Serial already exists on another inventory asset.');
    return canonical;
  };
  const reserveComputer = (unit, serial, deviceId) => {
    reservedUnits.add(unit.id);
    if (serial) reservedSerials.add(norm(serial));
    if (deviceId) reservedDevices.add(norm(deviceId));
  };

  for (const s of [...systems.values()].sort((a, b) => a.systemTag.localeCompare(b.systemTag))) {
    if (s.pc_unit_id) {
      if (norm(cats.get(s.category_id)?.name) !== 'desktop pc' || unitKind(units.get(s.pc_unit_id)) !== 'desktop pc') result.conflicts.push({ tag: s.systemTag, reason: 'A built PC record must reference a desktop PC inventory unit; a laptop must remain a workstation assignment.' });
      continue;
    }
    const tag = s.systemTag, type = norm(cats.get(s.category_id)?.name);
    const skip = reason => result.skipped.push({ tag, reason });
    if (!['desktop pc', 'laptop'].includes(type)) { skip('Not a PC or laptop workstation'); continue; }
    const links = active.filter(x => x.system_id === s.id);
    // Detect mismatches on either side of the assignment, including stale or
    // unitless legacy records. The updated workstation permits only one computer.
    const computerLinks = links.filter(x => computerKind(assets.get(x.asset_id)) || unitKind(units.get(x.asset_unit_id)) || existingPcs.has(x.asset_unit_id));
    try {
      if (computerLinks.length > 1) throw new Error('More than one PC/laptop is assigned to the workstation.');
      const assignment = computerLinks[0] || null;
      const linked = assignment ? validLink(assignment) : null;
      if (linked && unitKind(linked) !== type) throw new Error('Workstation category and assigned computer type do not match.');
      if (type === 'laptop') {
        const serial = clean(s.serialNumber), deviceId = clean(s.deviceId);
        const sp = specs.get(s.id) || {};
        if (!linked && !serial && !deviceId && !SPEC_FIELDS.slice(0, 6).some(f => meaningful(sp[f]))) { skip('Empty laptop workstation; no documented computer to attach'); continue; }
        const matches = linked ? [] : identityMatches(serial, deviceId);
        if (!linked && matches.length !== 1) throw new Error('Laptop has no verified inventory link; identify its existing unit by serial/device ID before migrating.');
        const unit = linked || matches[0];
        if (existingPcs.has(unit.id)) throw new Error('Laptop is incorrectly referenced as a built PC.');
        const ids = validateComputer(s, unit, 'laptop');
        if (!linked && (unit.status !== 'AVAILABLE' || activeFor(unit.id).length)) throw new Error('Matching laptop is not free or is assigned elsewhere.');
        const fillIdentifiers = (!!ids.serial && !clean(unit.serial_number)) || (!!ids.deviceId && !clean(unit.device_id));
        result.laptops.push({ source: s, unit, asset: assets.get(unit.asset_id), assignment, action: linked ? 'retain' : 'link', fillIdentifiers, ...ids });
        reserveComputer(unit, ids.serial, ids.deviceId);
        continue;
      }
      if (linked && existingPcs.has(linked.id)) {
        const pc = existingPcs.get(linked.id);
        if (pc.employee_id || norm(cats.get(pc.category_id)?.name) !== 'desktop pc') throw new Error('Existing PC record has an invalid category or direct employee assignment.');
        const ids = validateComputer(s, linked, 'desktop pc');
        result.linkedPcs.push({ source: s, unit: linked, asset: assets.get(linked.asset_id), assignment, pc });
        reserveComputer(linked, ids.serial, ids.deviceId);
        skip('A built PC is already linked and verified');
        continue;
      }
    } catch (error) { result.conflicts.push({ tag, reason: error.message }); continue; }
    const pcId = stableId(s.id, 'pc-system'), pcAssetId = stableId(s.id, 'pc-asset'), pcUnitId = stableId(s.id, 'pc-unit');
    if (systems.has(pcId)) {
      if (systems.get(pcId).pc_unit_id) skip('Already migrated (PC may have been moved)');
      else result.conflicts.push({ tag, reason: 'Migration PC record exists without its inventory reference.' });
      continue;
    }
    if (assets.has(pcAssetId) || units.has(pcUnitId)) {
      if (units.get(pcUnitId)?.status === 'DISPOSED') skip('Previously migrated PC has been dismantled; not recreating it');
      else result.conflicts.push({ tag, reason: 'Migration inventory exists without its PC record; inspect rather than recreate.' });
      continue;
    }
    try {
      const sp = specs.get(s.id) || {}, pcTag = `${tag.trim()}-CPU`;
      if (pcTag.length > 100) throw new Error('Generated PC tag exceeds 100 characters.');
      const whole = links.filter(x => norm(catName(assets.get(x.asset_id))) === 'desktop pc');
      if (whole.length > 1) throw new Error('More than one complete desktop is assigned.');
      if (links.some(x => norm(catName(assets.get(x.asset_id))) === 'laptop')) throw new Error('A laptop is assigned to this desktop workstation.');
      const original = whole.length ? validLink(whole[0]) : null;
      // Exact hardware identifiers can disambiguate an existing inventory unit.
      // Names/spec similarity alone NEVER authorizes consuming unrelated stock.
      const serial = clean(s.serialNumber), deviceId = clean(s.deviceId);
      if ((serial && reservedSerials.has(norm(serial))) || (deviceId && reservedDevices.has(norm(deviceId)))) throw new Error('Two workstations declare the same hardware identity.');
      const identity = identityMatches(serial, deviceId);
      if (identity.length > 1 || (original && identity.some(u => u.id !== original.id))) throw new Error('Serial/device ID matches multiple or different units.');
      const legacySerialAssets = [...assets.values()].filter(a => serial && norm(a.serialNumber) === norm(serial));
      if (legacySerialAssets.some(a => !identity.some(u => u.asset_id === a.id))) throw new Error('Serial already exists on an inventory asset without a matching unit.');
      const reuse = original || identity[0] || null;
      if (reuse) {
        if (!isDesktop(reuse) || existingPcs.has(reuse.id) || reservedUnits.has(reuse.id)) throw new Error('Matching unit is not an unclaimed desktop PC.');
        const a = assets.get(reuse.asset_id);
        if (a.organisation_id && a.organisation_id !== s.organisation_id) throw new Error('Matching desktop belongs to a different company.');
        if (!original && (reuse.status !== 'AVAILABLE' || activeFor(reuse.id).length)) throw new Error('Matching PC is not free or is assigned elsewhere.');
        if ((serial && reuse.serial_number && norm(serial) !== norm(reuse.serial_number)) || (deviceId && reuse.device_id && norm(deviceId) !== norm(reuse.device_id))) throw new Error('Existing desktop has conflicting hardware identifiers.');
      }
      const moves = links.filter(x => assets.get(x.asset_id)?.kind === 'HARDWARE' && categorySlot(catName(assets.get(x.asset_id)))).map(x => ({ assignment: x, unit: validLink(x), slot: categorySlot(catName(assets.get(x.asset_id))) }));
      if (!reuse && !serial && !deviceId && !moves.length && !SPEC_FIELDS.slice(0, 6).some(f => meaningful(sp[f]))) { skip('No documented PC hardware; leaving the desk as is'); continue; }
      unique(reservedTags, pcTag, 'PC system tag');
      if (norm(reuse?.unit_code) !== norm(pcTag)) unique(reservedCodes, pcTag, 'PC system tag against inventory');
      const pcCode = reuse?.unit_code || pcTag;
      if (!reuse?.unit_code) unique(reservedCodes, pcCode, 'PC unit code');
      const integrated = /\bapple\s+m\d\b/i.test(sp.processor || '');
      const parts = [], warnings = doubts(sp);
      if (integrated) warnings.push('Apple silicon: processor, memory and storage are part of the machine, so no separate items are made.');
      for (const [slot, field, category] of COMPONENTS) {
        if (moves.some(m => m.slot === slot) || integrated) continue;
        const value = slot === 'gpu' ? discreteGraphics(sp[field]) : meaningful(sp[field]);
        if (!value) {
          if (slot === 'gpu' && meaningful(sp[field])) warnings.push('Integrated or ambiguous graphics retained as a specification.');
          continue;
        }
        const name = partName(slot, value);
        // A matching unused inventory record could be the same physical item.
        // Do not guess: link it to the workstation manually, then retry.
        if ([...assets.values()].some(a => a.kind === 'HARDWARE' && categorySlot(catName(a)) === slot && [norm(value), norm(name)].includes(norm(a.name)) && [...units.values()].some(u => u.asset_id === a.id && u.status === 'AVAILABLE' && !activeFor(u.id).length))) throw new Error(`Unassigned matching ${slot} inventory exists; verify the physical unit first.`);
        // The same part in the same company is one item with several units, like the rest of the inventory.
        const categoryId = getCategory(category, s.organisation_id);
        const id = stableId(`${s.organisation_id ?? ''}:${slot}:${norm(name)}`, 'part-item'), unitId = stableId(s.id, `${slot}-unit`), code = `${tag.trim()}-${slot.toUpperCase()}`;
        if (units.has(unitId)) throw new Error(`A migration ${slot} record already exists without a linked PC.`);
        unique(reservedCodes, code, 'Part unit code');
        parts.push({ id, unitId, code, slot, categoryId, name, recorded: value, aggregate: slot === 'ram' || slot === 'storage' });
      }
      if (s.computerParts || s.accessories) warnings.push(`Typed parts or accessories stay as text on the workstation: ${[s.computerParts, s.accessories].map(clean).filter(Boolean).join('; ')}`);
      const pc = { id: pcId, assetId: reuse?.asset_id || pcAssetId, unitId: reuse?.id || pcUnitId, tag: pcTag, code: pcCode,
        name: tag.trim(), categoryId: getCategory('Desktop PC', s.organisation_id), serial: serial || reuse?.serial_number || null, deviceId: deviceId || reuse?.device_id || null,
        reuse, existingAssignment: whole[0] || null, specs: Object.fromEntries(SPEC_FIELDS.map(f => [f, sp[f] ?? null])) };
      result.workstations.push({ source: s, pc, parts, moves, warnings });
      reservedTags.add(norm(pcTag)); reservedCodes.add(norm(pcCode));
      if (reuse) reservedUnits.add(reuse.id);
      if (pc.serial) reservedSerials.add(norm(pc.serial));
      if (pc.deviceId) reservedDevices.add(norm(pc.deviceId));
      for (const p of parts) reservedCodes.add(norm(p.code));
    } catch (error) { result.conflicts.push({ tag, reason: error.message }); }
  }
  result.items = new Set(result.workstations.flatMap(w => w.parts.map(p => p.id))).size;
  const used = new Set(result.workstations.flatMap(w => [w.pc.categoryId, ...w.parts.map(p => p.categoryId)]));
  result.categories = [...createdCategories.values()].filter(c => used.has(c.id));
  return result;
}

module.exports = { FIELDS, SPEC_FIELDS, readDump, stableId, planMigration, discreteGraphics, partName };
