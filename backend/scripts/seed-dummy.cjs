// Seeds the ITOS database with dummy demo data. Safe to re-run: it wipes
// demo-owned tables first (keeps roles, permissions, asset categories).
require('dotenv').config();
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const { randomUUID: uuid } = require('node:crypto');

const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'Demo@1234';
const d = (s) => new Date(s);
const daysAgo = (n) => new Date(Date.now() - n * 86400000);
const daysAhead = (n) => new Date(Date.now() + n * 86400000);
let seed = 7;
const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const mac = () => Array.from({ length: 6 }, () => Math.floor(rnd() * 256).toString(16).padStart(2, '0')).join(':').toUpperCase();

async function main() {
  const db = await mysql.createConnection({
    host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USERNAME, password: process.env.DB_PASSWORD, database: process.env.DB_NAME,
  });
  const ins = async (table, row) => {
    const cols = Object.keys(row);
    await db.query(`INSERT INTO \`${table}\` (${cols.map((c) => `\`${c}\``).join(',')}) VALUES (${cols.map(() => '?').join(',')})`,
      cols.map((c) => (row[c] !== null && typeof row[c] === 'object' && !(row[c] instanceof Date) ? JSON.stringify(row[c]) : row[c])));
    return row.id;
  };

  await db.query('SET FOREIGN_KEY_CHECKS=0');
  for (const t of ['asset_assignments', 'asset_history', 'asset_transfers', 'asset_units', 'inventory_history',
    'software_license_assignments', 'software_assignments', 'software_licenses', 'software_details', 'system_specs',
    'systems', 'assets', 'audit_logs', 'employee_credentials', 'users', 'employees', 'departments', 'locations',
    'vendors', 'organisations']) await db.query(`DELETE FROM \`${t}\``);
  await db.query('SET FOREIGN_KEY_CHECKS=1');

  const [roles] = await db.query('SELECT id, name FROM roles');
  const role = Object.fromEntries(roles.map((r) => [r.name, r.id]));
  const [cats] = await db.query('SELECT id, name FROM asset_categories');
  const cat = Object.fromEntries(cats.map((c) => [c.name, c.id]));

  // Organisations, locations, departments, vendors
  const orgs = {};
  for (const [name, code, desc] of [
    ['SP Syndicate', 'SPS', 'Parent group entity'],
    ['Rocklime', 'RCK', 'Building materials and bath fittings'],
    ['Rippotai', 'RPT', 'Architecture and interior design studio'],
    ['Chhabra Marble', 'CHM', 'Natural stone and marble trading'],
  ]) orgs[code] = await ins('organisations', { id: uuid(), name, code, description: desc, isActive: 1 });

  const locs = {};
  for (const [key, name, org] of [
    ['HO', 'Head Office — Kirti Nagar, Delhi', 'SPS'], ['RCK_SR', 'Rocklime Showroom — Kirti Nagar', 'RCK'],
    ['RCK_WH', 'Rocklime Warehouse — Mundka', 'RCK'], ['RPT_ST', 'Rippotai Studio — Gurugram', 'RPT'],
    ['CHM_YD', 'Chhabra Marble Yard — Kishangarh', 'CHM'], ['IT_STORE', 'IT Store Room — Head Office', 'SPS'],
  ]) locs[key] = await ins('locations', { id: uuid(), name, organisation_id: orgs[org] });

  const depts = {};
  for (const n of ['IT', 'Design', 'Sales', 'Accounts', 'Operations', 'Marketing', 'HR', 'Management'])
    depts[n] = await ins('departments', { id: uuid(), name: n });

  const vendors = {};
  for (const n of ['Dell India', 'Apple Authorised Reseller — Nehru Place', 'Lenovo India', 'HP India', 'Logitech',
    'Samsung India', 'Autodesk', 'Microsoft', 'Adobe', 'Zoho Corporation', 'Nehru Place IT Traders'])
    vendors[n] = await ins('vendors', { id: uuid(), name: n });

  // Employees
  const people = [
    ['Ajay Chhabra', 'SPS', 'Management', 'Founder & Director', 'HO'],
    ['Rohit Verma', 'SPS', 'IT', 'IT Manager', 'HO'],
    ['Karan Mehta', 'SPS', 'IT', 'IT Support Executive', 'HO'],
    ['Neha Kapoor', 'SPS', 'HR', 'HR Manager', 'HO'],
    ['Sunil Gupta', 'SPS', 'Accounts', 'Finance Controller', 'HO'],
    ['Pooja Sharma', 'SPS', 'Accounts', 'Accounts Executive', 'HO'],
    ['Vikas Malhotra', 'RCK', 'Sales', 'Sales Head', 'RCK_SR'],
    ['Anjali Singh', 'RCK', 'Sales', 'Showroom Executive', 'RCK_SR'],
    ['Deepak Yadav', 'RCK', 'Operations', 'Warehouse Supervisor', 'RCK_WH'],
    ['Manish Rawat', 'RCK', 'Operations', 'Dispatch Coordinator', 'RCK_WH'],
    ['Simran Arora', 'RCK', 'Marketing', 'Digital Marketing Lead', 'RCK_SR'],
    ['Aditya Bansal', 'RCK', 'Sales', 'Key Account Manager', 'RCK_SR'],
    ['Sagar Khanna', 'RPT', 'Design', 'Principal Architect', 'RPT_ST'],
    ['Ishita Jain', 'RPT', 'Design', 'Senior Architect', 'RPT_ST'],
    ['Harsh Tiwari', 'RPT', 'Design', 'Architect', 'RPT_ST'],
    ['Megha Saxena', 'RPT', 'Design', 'Interior Designer', 'RPT_ST'],
    ['Arjun Nair', 'RPT', 'Design', '3D Visualiser', 'RPT_ST'],
    ['Tanvi Bhatia', 'RPT', 'Operations', 'Project Coordinator', 'RPT_ST'],
    ['Rahul Chopra', 'RPT', 'Design', 'Junior Architect', 'RPT_ST'],
    ['Mohit Agarwal', 'CHM', 'Sales', 'Branch Manager', 'CHM_YD'],
    ['Ravi Kumawat', 'CHM', 'Operations', 'Yard Supervisor', 'CHM_YD'],
    ['Priya Joshi', 'CHM', 'Accounts', 'Billing Executive', 'CHM_YD'],
    ['Gaurav Sethi', 'CHM', 'Sales', 'Sales Executive', 'CHM_YD'],
    ['Nikita Das', 'RCK', 'Marketing', 'Content Executive', 'RCK_SR'],
  ];
  const emp = {};
  const empRows = [];
  for (let i = 0; i < people.length; i++) {
    const [name, org, dep, desig, loc] = people[i];
    const domain = { SPS: 'spsyndicate.net', RCK: 'rocklime.com', RPT: 'rippotai.in', CHM: 'chhabramarble.com' }[org];
    const row = {
      id: uuid(), employeeCode: `EMP-${String(i + 1).padStart(3, '0')}`, name,
      email: `${name.toLowerCase().replace(/\s+/g, '.')}@${domain}`, phone: `+91 98${String(10000000 + Math.floor(rnd() * 89999999)).slice(0, 8)}`,
      organisation_id: orgs[org], department_id: depts[dep], designation: desig, location_id: locs[loc],
      status: i === 21 ? 'ON_LEAVE' : 'ACTIVE', joiningDate: daysAgo(90 + Math.floor(rnd() * 1500)),
    };
    emp[name] = await ins('employees', row);
    empRows.push({ ...row, org, dep });
  }
  // managers
  const mgr = { SPS: 'Ajay Chhabra', RCK: 'Vikas Malhotra', RPT: 'Sagar Khanna', CHM: 'Mohit Agarwal' };
  for (const e of empRows) if (e.name !== mgr[e.org] && e.name !== 'Ajay Chhabra')
    await db.query('UPDATE employees SET manager_id=? WHERE id=?', [emp[mgr[e.org]], e.id]);
  for (const m of ['Vikas Malhotra', 'Sagar Khanna', 'Mohit Agarwal'])
    await db.query('UPDATE employees SET manager_id=? WHERE id=?', [emp['Ajay Chhabra'], emp[m]]);
  // one exited employee for realism
  await ins('employees', { id: uuid(), employeeCode: 'EMP-025', name: 'Varun Khurana', email: 'varun.khurana@rippotai.in',
    organisation_id: orgs.RPT, department_id: depts.Design, designation: 'Architect (ex)', location_id: locs.RPT_ST,
    status: 'EXITED', joiningDate: daysAgo(900) });

  // App users
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const users = {};
  for (const [name, email, r, e] of [
    ['Admin (Demo)', 'admin@itos.local', 'admin', 'Ajay Chhabra'],
    ['Rohit Verma', 'it@itos.local', 'developer', 'Rohit Verma'],
    ['Deepak Yadav', 'inventory@itos.local', 'inventory_manager', 'Deepak Yadav'],
  ]) users[r] = await ins('users', { id: uuid(), name, email, passwordHash: hash, role_id: role[r], status: 'ACTIVE', employee_id: emp[e] });
  const admin = users.admin;

  // Hardware assets
  const assets = [];
  const asset = async (o) => {
    const id = await ins('assets', {
      id: uuid(), kind: 'HARDWARE', status: 'AVAILABLE', condition: 'GOOD', quantity: 1, quantityAssigned: 0,
      tracking_mode: 'QUANTITY', location_id: locs.IT_STORE, ...o,
    });
    const a = { id, ...o }; assets.push(a); return a;
  };
  const history = (asset_id, action, toValue, notes, unit, when) => ins('asset_history', {
    id: uuid(), asset_id, asset_unit_id: unit || null, action, performedBy: 'Admin (Demo)', fromValue: null, toValue, notes, createdAt: when || daysAgo(30) });

  // Individually tracked models; holders = employees (null = in store)
  const individual = [
    { tag: 'LAP-MBP14', name: 'MacBook Pro 14" M3 Pro', cat: 'Laptop', mf: 'Apple', model: 'MRX33HN/A', price: 199900, vendor: 'Apple Authorised Reseller — Nehru Place', bought: 420, warranty: 365,
      holders: ['Ajay Chhabra', 'Sagar Khanna', 'Ishita Jain', null] },
    { tag: 'LAP-XPS15', name: 'Dell XPS 15 9530', cat: 'Laptop', mf: 'Dell', model: 'XPS 9530', price: 184500, vendor: 'Dell India', bought: 300, warranty: 730,
      holders: ['Arjun Nair', 'Harsh Tiwari', 'Megha Saxena'] },
    { tag: 'LAP-TPE14', name: 'Lenovo ThinkPad E14 Gen 5', cat: 'Laptop', mf: 'Lenovo', model: '21JK00BJIG', price: 68990, vendor: 'Lenovo India', bought: 250, warranty: 1095,
      holders: ['Vikas Malhotra', 'Aditya Bansal', 'Sunil Gupta', 'Neha Kapoor', 'Mohit Agarwal', 'Simran Arora', null, 'REPAIR'] },
    { tag: 'LAP-HP15', name: 'HP 15s Ryzen 5', cat: 'Laptop', mf: 'HP', model: '15s-eq2144AU', price: 46500, vendor: 'HP India', bought: 800, warranty: 365,
      holders: ['Pooja Sharma', 'Priya Joshi', 'Tanvi Bhatia', 'RETIRED'] },
    { tag: 'DSK-WS', name: 'Custom Workstation (Ryzen 9 / RTX 4080)', cat: 'Desktop PC', mf: 'Assembled', model: 'RPT-WS-24', price: 285000, vendor: 'Nehru Place IT Traders', bought: 200, warranty: 1095,
      holders: ['Arjun Nair', 'Rahul Chopra', null] },
    { tag: 'DSK-OPT', name: 'Dell OptiPlex 7010 Tower', cat: 'Desktop PC', mf: 'Dell', model: 'OptiPlex 7010', price: 62000, vendor: 'Dell India', bought: 500, warranty: 1095,
      holders: ['Anjali Singh', 'Manish Rawat', 'Ravi Kumawat', 'Gaurav Sethi', 'Karan Mehta'] },
    { tag: 'MOB-IP15', name: 'iPhone 15', cat: 'Mobile Phone', mf: 'Apple', model: 'A3090', price: 79900, vendor: 'Apple Authorised Reseller — Nehru Place', bought: 380, warranty: 365, phone: true,
      holders: ['Ajay Chhabra', 'Vikas Malhotra'] },
    { tag: 'MOB-SGA54', name: 'Samsung Galaxy A54', cat: 'Mobile Phone', mf: 'Samsung', model: 'SM-A546E', price: 33999, vendor: 'Samsung India', bought: 410, warranty: 365, phone: true,
      holders: ['Aditya Bansal', 'Deepak Yadav', 'Mohit Agarwal', 'Gaurav Sethi', null, 'LOST'] },
    { tag: 'TAB-IPADA', name: 'iPad Air 11" M2', cat: 'Ipad', mf: 'Apple', model: 'MUWD3HN/A', price: 59900, vendor: 'Apple Authorised Reseller — Nehru Place', bought: 150, warranty: 365,
      holders: ['Sagar Khanna', 'Megha Saxena', null] },
    { tag: 'MON-U27', name: 'Dell UltraSharp 27" 4K', cat: 'Monitor', mf: 'Dell', model: 'U2723QE', price: 52000, vendor: 'Dell India', bought: 220, warranty: 1095,
      holders: ['Sagar Khanna', 'Ishita Jain', 'Arjun Nair', 'Arjun Nair', 'Harsh Tiwari', 'Rahul Chopra', null, null] },
    { tag: 'CAM-SONY', name: 'Sony Alpha ZV-E10 Kit', cat: 'Camera', mf: 'Sony', model: 'ZV-E10L', price: 61990, vendor: 'Nehru Place IT Traders', bought: 330, warranty: 365,
      holders: ['Nikita Das'] },
  ];
  const assignedUnits = {}; // employee -> [{asset, unit}]
  let snSeq = 1000;
  for (const m of individual) {
    const bought = daysAgo(m.bought);
    const assigned = m.holders.filter((h) => h && !['REPAIR', 'RETIRED', 'LOST'].includes(h)).length;
    const a = await asset({
      assetTag: m.tag, name: m.name, category_id: cat[m.cat], manufacturer: m.mf, model: m.model, purchaseDate: bought,
      purchasePrice: m.price, vendor_id: vendors[m.vendor], invoiceNumber: `INV/${bought.getFullYear()}/${String(snSeq).slice(1)}`,
      warrantyStart: bought, warrantyExpiry: new Date(bought.getTime() + m.warranty * 86400000), tracking_mode: 'INDIVIDUAL',
      quantity: m.holders.length, quantityAssigned: assigned, status: assigned ? 'ASSIGNED' : 'AVAILABLE', condition: 'GOOD',
    });
    await history(a.id, 'CREATED', `${m.holders.length} units`, 'Purchased and added to inventory', null, bought);
    await ins('inventory_history', { id: uuid(), asset_id: a.id, changeType: 'RESTOCK', quantityDelta: m.holders.length,
      quantity_after: m.holders.length, quantity_assigned_after: 0, performedBy: 'Admin (Demo)', reason: 'Initial purchase', createdAt: bought });
    for (let i = 0; i < m.holders.length; i++) {
      const h = m.holders[i];
      const status = !h ? 'AVAILABLE' : ['REPAIR', 'RETIRED', 'LOST'].includes(h) ? h : 'ASSIGNED';
      const unit = {
        id: uuid(), asset_id: a.id, unit_code: `${m.tag}-${String(i + 1).padStart(3, '0')}`,
        serial_number: `${m.mf.slice(0, 2).toUpperCase()}${m.tag.replace(/\W/g, '').slice(-3)}${snSeq++}X`,
        status, condition: status === 'REPAIR' ? 'POOR' : status === 'RETIRED' ? 'FAIR' : i === 0 && m.bought < 200 ? 'NEW' : 'GOOD',
        location_id: status === 'ASSIGNED' ? empRows.find((e) => e.name === h).location_id : locs.IT_STORE,
        notes: status === 'REPAIR' ? 'Keyboard not responding — sent to Lenovo service centre' : status === 'LOST' ? 'Reported lost at site visit; FIR copy pending' : status === 'RETIRED' ? 'Battery swollen, retired' : null,
        device_id: m.cat === 'Desktop PC' || m.cat === 'Laptop' ? `${m.tag.split('-')[0]}-${String(snSeq).slice(1)}` : null,
        cellular_identities: m.phone ? [{ imei: `35${String(Math.floor(rnd() * 1e13)).padStart(13, '0')}`, simNumber: `+91 99${String(Math.floor(rnd() * 1e8)).padStart(8, '0')}`, carrier: pick(['Jio', 'Airtel', 'Vi']) }] : null,
      };
      await ins('asset_units', unit);
      if (status === 'ASSIGNED') {
        const when = daysAgo(Math.max(5, m.bought - 10 - Math.floor(rnd() * 60)));
        await ins('asset_assignments', { id: uuid(), asset_id: a.id, asset_unit_id: unit.id, employee_id: emp[h], assignedAt: when,
          assigned_by: admin, status: 'ACTIVE', notes: null });
        await history(a.id, 'ASSIGNED', h, `Unit ${unit.unit_code} issued`, unit.id, when);
        (assignedUnits[h] ||= []).push({ a, unit, m });
      } else if (status !== 'AVAILABLE') {
        await history(a.id, `STATUS_${status}`, status, unit.notes, unit.id, daysAgo(20));
      }
    }
  }

  // A completed return + transfer for history
  const tpe = assets.find((a) => a.assetTag === 'LAP-TPE14');
  await ins('asset_transfers', { id: uuid(), asset_id: tpe.id, from_employee_id: emp['Nikita Das'], to_employee_id: emp['Simran Arora'],
    requested_by_id: admin, approved_by_id: admin, status: 'COMPLETED', reason: 'Role change — marketing lead needs laptop', approvedAt: daysAgo(40), createdAt: daysAgo(41) });

  // Quantity-tracked peripherals / consumables
  const qty = [
    ['ACC-MXM3', 'Logitech MX Master 3S Mouse', 'Mouse', 'Logitech', 'MX Master 3S', 9995, 'Logitech', 15, 9, 4],
    ['ACC-M185', 'Logitech M185 Wireless Mouse', 'Mouse', 'Logitech', 'M185', 795, 'Logitech', 40, 18, 10],
    ['ACC-K120', 'Logitech K120 Keyboard', 'Keyboard', 'Logitech', 'K120', 650, 'Logitech', 30, 14, 8],
    ['ACC-MXK', 'Logitech MX Keys S', 'Keyboard', 'Logitech', 'MX Keys S', 12995, 'Logitech', 8, 6, 2],
    ['ACC-CHG65', 'USB-C 65W Charger', 'Mobile charger', 'Ugreen', 'CD217', 2499, 'Nehru Place IT Traders', 12, 4, 5],
    ['ACC-STAND', 'Dual Monitor Arm Stand', 'Monitor Stand', 'Amazon Basics', 'DMA-2', 4299, 'Nehru Place IT Traders', 6, 5, 2],
    ['ACC-SPK', 'JBL Go 3 Speaker (Conference)', 'Speaker', 'JBL', 'Go 3', 2999, 'Nehru Place IT Traders', 3, 2, 1],
    ['MON-S24', 'Samsung 24" FHD Monitor', 'Monitor', 'Samsung', 'LS24C310', 9499, 'Samsung India', 20, 17, 3],
  ];
  const qtyHolders = Object.keys(emp);
  for (const [tag, name, c, mf, model, price, vendor, q, assigned, reorder] of qty) {
    const bought = daysAgo(100 + Math.floor(rnd() * 400));
    const a = await asset({ assetTag: tag, name, category_id: cat[c], manufacturer: mf, model, purchaseDate: bought, purchasePrice: price,
      vendor_id: vendors[vendor], invoiceNumber: `INV/${bought.getFullYear()}/${Math.floor(rnd() * 9000 + 1000)}`, warrantyStart: bought,
      warrantyExpiry: new Date(bought.getTime() + 365 * 86400000), quantity: q, quantityAssigned: assigned, reorder_level: reorder,
      status: assigned ? 'ASSIGNED' : 'AVAILABLE', tracking_mode: 'QUANTITY' });
    await ins('inventory_history', { id: uuid(), asset_id: a.id, changeType: 'RESTOCK', quantityDelta: q, quantity_after: q,
      quantity_assigned_after: 0, performedBy: 'Admin (Demo)', reason: 'Bulk purchase', createdAt: bought });
    const holders = [...qtyHolders].sort(() => rnd() - 0.5).slice(0, assigned);
    for (let i = 0; i < holders.length; i++) {
      const when = daysAgo(Math.floor(rnd() * 90) + 3);
      await ins('asset_assignments', { id: uuid(), asset_id: a.id, employee_id: emp[holders[i]], assignedAt: when, assigned_by: admin, status: 'ACTIVE' });
      await ins('inventory_history', { id: uuid(), asset_id: a.id, changeType: 'ASSIGNED', quantityDelta: -1, quantity_after: q,
        quantity_assigned_after: i + 1, performedBy: 'Admin (Demo)', reason: `Issued to ${holders[i]}`, createdAt: when });
    }
    await history(a.id, 'CREATED', `${q} pcs`, 'Bulk stock added', null, bought);
  }
  // an idle asset
  await asset({ assetTag: 'MISC-PROJ', name: 'Epson EB-X51 Projector', category_id: cat['Camera'], manufacturer: 'Epson', model: 'EB-X51',
    purchaseDate: daysAgo(1100), purchasePrice: 38500, vendor_id: vendors['Nehru Place IT Traders'], status: 'IDLE', condition: 'FAIR',
    notes: 'Conference room projector — rarely used', warrantyExpiry: daysAgo(400) });

  // Systems (workstations) with specs, built from assigned computers
  const systems = [];
  let sysN = 1;
  for (const [name, list] of Object.entries(assignedUnits)) {
    const comp = list.find((x) => ['Laptop', 'Desktop PC'].includes(x.m.cat));
    if (!comp) continue;
    const e = empRows.find((x) => x.name === name);
    const isMac = comp.m.mf === 'Apple';
    const isWS = comp.m.tag === 'DSK-WS';
    const sys = {
      id: uuid(), systemTag: `SYS-${String(sysN++).padStart(3, '0')}`, name: `${name.split(' ')[0]}'s ${comp.m.cat === 'Laptop' ? 'Laptop' : 'Workstation'}`,
      employee_id: emp[name], organisation_id: e.organisation_id, category_id: cat[comp.m.cat],
      computerParts: isWS ? 'Ryzen 9 7950X, 64GB DDR5, 2TB NVMe, RTX 4080 16GB, Corsair RM850x' : null,
      accessories: list.filter((x) => x !== comp).map((x) => x.unit.unit_code).join(', ') || null,
      notes: isWS ? 'Rendering workstation (Lumion / V-Ray)' : null,
    };
    await ins('systems', sys);
    systems.push({ ...sys, e, comp, isMac });
    await ins('system_specs', {
      id: uuid(), system_id: sys.id,
      processor: isMac ? 'Apple M3 Pro (11-core)' : isWS ? 'AMD Ryzen 9 7950X' : comp.m.tag === 'LAP-XPS15' ? 'Intel Core i7-13700H' : comp.m.tag === 'DSK-OPT' ? 'Intel Core i5-13500' : comp.m.tag === 'LAP-HP15' ? 'AMD Ryzen 5 5500U' : 'Intel Core i5-1335U',
      ram: isWS ? '64 GB DDR5' : isMac ? '18 GB Unified' : comp.m.tag === 'LAP-XPS15' ? '32 GB DDR5' : comp.m.tag === 'LAP-HP15' ? '8 GB DDR4' : '16 GB DDR4',
      local_storage: isWS ? '2 TB NVMe SSD' : comp.m.tag === 'LAP-HP15' ? '512 GB SSD' : '1 TB NVMe SSD',
      graphics_card: isWS ? 'NVIDIA RTX 4080 16GB' : comp.m.tag === 'LAP-XPS15' ? 'NVIDIA RTX 4060 8GB' : isMac ? 'Integrated 14-core GPU' : 'Integrated',
      motherboard: isWS ? 'ASUS ROG Strix X670E-E' : null, power_supply: isWS ? 'Corsair RM850x' : null,
      monitor: isWS || isMac ? 'Dell UltraSharp U2723QE' : comp.m.cat === 'Desktop PC' ? 'Samsung LS24C310' : null,
      monitor_size: isWS || isMac ? '27"' : comp.m.cat === 'Desktop PC' ? '24"' : null,
      operating_system: isMac ? 'macOS' : 'Windows 11 Pro', os_version: isMac ? '15.2 Sequoia' : '24H2',
      cloud_storage: isMac ? 'iCloud' : 'OneDrive', cloud_storage_email: e.email,
      mac_address: mac(), ip_address: `192.168.${{ SPS: 1, RCK: 10, RPT: 20, CHM: 30 }[e.org]}.${20 + sysN}`,
    });
  }

  // Software
  const software = [
    { tag: 'SW-ACAD', name: 'AutoCAD 2025', vendor: 'Autodesk', publisher: 'Autodesk', type: 'SUBSCRIPTION', ver: '2025.1', seats: 6, cost: 2 * 0 + 6 * 168000, exp: 75, who: (s) => s.e.org === 'RPT' },
    { tag: 'SW-REVIT', name: 'Revit 2025', vendor: 'Autodesk', publisher: 'Autodesk', type: 'SUBSCRIPTION', ver: '2025', seats: 3, cost: 3 * 285000, exp: 75, who: (s) => ['Sagar Khanna', 'Ishita Jain', 'Harsh Tiwari'].includes(s.e.name) },
    { tag: 'SW-SKP', name: 'SketchUp Pro', vendor: 'Nehru Place IT Traders', publisher: 'Trimble', type: 'SUBSCRIPTION', ver: '2024', seats: 5, cost: 5 * 32000, exp: 20, who: (s) => s.e.org === 'RPT' },
    { tag: 'SW-M365', name: 'Microsoft 365 Business Standard', vendor: 'Microsoft', publisher: 'Microsoft', type: 'SUBSCRIPTION', ver: 'Current', seats: 25, cost: 25 * 9360, exp: 200, who: (s) => !s.isMac },
    { tag: 'SW-ADOBE', name: 'Adobe Creative Cloud All Apps', vendor: 'Adobe', publisher: 'Adobe', type: 'SUBSCRIPTION', ver: '2025', seats: 4, cost: 4 * 62000, exp: -5, who: (s) => ['Arjun Nair', 'Simran Arora', 'Megha Saxena'].includes(s.e.name) },
    { tag: 'SW-TALLY', name: 'TallyPrime Gold', vendor: 'Nehru Place IT Traders', publisher: 'Tally Solutions', type: 'PERPETUAL', ver: '5.0', seats: 3, cost: 64800, exp: null, who: (s) => s.e.dep === 'Accounts' },
    { tag: 'SW-LUMION', name: 'Lumion Pro 2024', vendor: 'Nehru Place IT Traders', publisher: 'Act-3D', type: 'COMPANY_LICENSE', ver: '2024.2', seats: 2, cost: 2 * 245000, exp: 300, who: (s) => s.comp.m.tag === 'DSK-WS' },
    { tag: 'SW-CHROME', name: 'Google Chrome', vendor: 'Nehru Place IT Traders', publisher: 'Google', type: 'FREE', ver: '131', seats: 0, cost: null, exp: null, who: () => true },
    { tag: 'SW-ZOHO', name: 'Zoho Workplace', vendor: 'Zoho Corporation', publisher: 'Zoho', type: 'SUBSCRIPTION', ver: 'Cloud', seats: 30, cost: 30 * 3600, exp: 120, who: () => false },
  ];
  for (const sw of software) {
    const a = await asset({ assetTag: sw.tag, name: sw.name, kind: 'SOFTWARE', category_id: cat['Software'], manufacturer: sw.publisher,
      purchaseDate: daysAgo(290), purchasePrice: sw.cost, vendor_id: vendors[sw.vendor], location_id: null, quantity: Math.max(sw.seats, 1) });
    await ins('software_details', { id: uuid(), asset_id: a.id, usage: sw.exp !== null && sw.exp < 0 ? 'NOT_IN_USE' : 'IN_USE',
      subscription_type: sw.type, version: sw.ver, publisher: sw.publisher, edition: sw.type === 'SUBSCRIPTION' ? 'Annual' : null });
    const targets = systems.filter(sw.who);
    let licId = null;
    if (sw.seats > 0) {
      licId = await ins('software_licenses', { id: uuid(), asset_id: a.id, vendor: sw.vendor, licenseType: sw.type === 'PERPETUAL' ? 'Perpetual' : sw.type === 'COMPANY_LICENSE' ? 'Network / Company' : 'Annual subscription',
        licenseReference: `LIC-${sw.tag.slice(3)}-${Math.floor(rnd() * 90000 + 10000)}`, totalSeats: sw.seats, assignedSeats: Math.min(targets.length, sw.seats),
        purchaseDate: daysAgo(290), expiryDate: sw.exp === null ? null : daysAhead(sw.exp), renewalDate: sw.exp === null ? null : daysAhead(sw.exp - 15), cost: sw.cost });
    }
    for (const s of targets.slice(0, sw.seats || targets.length)) {
      await ins('software_license_assignments', { id: uuid(), asset_id: a.id, license_id: licId, system_id: s.id, installation_status: 'INSTALLED',
        assignment_status: 'ACTIVE', version: sw.ver, installed_at: daysAgo(60 + Math.floor(rnd() * 200)) });
    }
    await db.query('UPDATE assets SET quantityAssigned=? WHERE id=?', [Math.min(targets.length, Math.max(sw.seats, 1)) * (targets.length ? 1 : 0), a.id]);
  }

  // Audit log trail
  const actions = [['LOGIN', 'auth'], ['CREATE', 'asset'], ['ASSIGN', 'asset'], ['UPDATE', 'employee'], ['CREATE', 'system'], ['RETURN', 'asset'], ['UPDATE', 'license']];
  for (let i = 0; i < 40; i++) {
    const [action, entity] = pick(actions);
    const a = pick(assets);
    await ins('audit_logs', { id: uuid(), user_id: pick(Object.values(users)), action, entity, entityId: entity === 'asset' ? a.id : uuid(),
      metadata: { name: entity === 'asset' ? a.name : undefined, source: 'demo-seed' }, createdAt: daysAgo(Math.floor(rnd() * 45)) });
  }

  const counts = {};
  for (const t of ['organisations', 'employees', 'users', 'assets', 'asset_units', 'asset_assignments', 'systems', 'software_licenses', 'software_license_assignments'])
    counts[t] = (await db.query(`SELECT COUNT(*) n FROM \`${t}\``))[0][0].n;
  console.log('Seeded:', counts);
  console.log(`Logins (password ${DEMO_PASSWORD}): admin@itos.local, it@itos.local, inventory@itos.local`);
  await db.end();
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
