const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

function load(name, mocks = {}) {
  const source = fs.readFileSync(`${__dirname}/../src/simple/${name}`, 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const mod = { exports: {} };
  new Function('exports', 'require', 'module', compiled)(mod.exports, id => mocks[id] ?? require(id), mod);
  return mod.exports;
}

const barcode = load('barcode.tsx');
const { cardLink, siteAddress, savedStyle } = load('card.ts', { './barcode': barcode, './look': {} });
const pieces = [
  { id: 'monitor-1', assetId: 'monitors', barcode: 10000001, code: 'MON-01', serial: 'SN-01' },
  { id: 'monitor-2', assetId: 'monitors', barcode: 10000002, code: 'MON-02', serial: 'SN-02' },
  { id: 'pc-unit', assetId: 'computer', barcode: 10000003, code: 'PC-01', serial: 'PC-SN' },
];
const items = {
  monitors: { id: 'monitors', units: [{ id: 'monitor-1' }, { id: 'monitor-2', workstation: { id: 'desk-1' }, pcId: null }] },
  computer: { id: 'computer', units: [{ id: 'pc-unit', pcId: 'pc-01', workstation: { id: 'desk-1' } }] },
};

function scan(code, { pieceQuery = {}, itemQuery = {}, itemData } = {}) {
  const Navigate = () => null;
  const Wait = () => null;
  const Page = () => null;
  const { default: ScanPage } = load('Scan.tsx', {
    'react-router-dom': { useParams: () => ({ code }), Navigate },
    '@/components/ui/button': {}, '@/components/ui/toast': {},
    './api': {
      usePieces: () => ({ data: pieces, ...pieceQuery }),
      useItem: id => ({ data: itemData ?? items[id], ...itemQuery }),
    },
    './barcode': barcode, './card': { A6: { w: 148, h: 105 } }, './CardArt': {}, './look': {}, './print': {}, './UnitCustody': {},
    './kit': { Wait, Page, Head: () => null, Problem: () => null, LinkButton: () => null },
  });
  const result = ScanPage();
  return { result, Navigate, Wait, Page };
}

test('new barcode and QR links use the scan route; legacy labels are recognized', () => {
  assert.equal(cardLink('10000002', 'https://itos.example.com'), 'https://itos.example.com/scan/10000002');
  assert.equal(siteAddress('https://itos.example.com/scan/'), 'https://itos.example.com');
  for (const raw of ['10000002', 'MON-02', 'sn-02', 'https://itos.example.com/scan/10000002', 'https://itos.example.com/cards/10000002', 'https://itos.example.com/card/10000002']) {
    assert.equal(barcode.findPiece(pieces, raw)?.id, 'monitor-2');
  }
  assert.equal(barcode.findPiece(pieces, 'https://itos.example.com/card/monitor-2')?.id, 'monitor-2');
  assert.equal(barcode.findPiece([{ ...pieces[2], pcId: 'PC-System-ID' }], 'pc-system-id')?.id, 'pc-unit');
});

test('local development label defaults to the local app, not the deployed site', () => {
  const location = global.location, storage = global.localStorage;
  try {
    global.location = { origin: 'http://localhost:5173', hostname: 'localhost' };
    global.localStorage = { getItem: () => null };
    assert.equal(savedStyle().site, 'http://localhost:5173');
    assert.equal(cardLink('10000118', savedStyle().site), 'http://localhost:5173/scan/10000118');
    assert.equal(siteAddress('localhost:5173/cards/10000118'), 'http://localhost:5173');
    assert.equal(siteAddress('https://itos.spsyndicate.net/cards/10000118'), 'https://itos.spsyndicate.net');
    global.localStorage = { getItem: () => JSON.stringify({ site: 'https://itos.spsyndicate.net' }) };
    assert.equal(savedStyle().site, 'https://itos.spsyndicate.net'); // explicit override is kept
    global.localStorage = { getItem: () => null };
    global.location = { origin: 'https://itos.spsyndicate.net', hostname: 'itos.spsyndicate.net' };
    assert.equal(savedStyle().site, 'https://itos.spsyndicate.net');
  } finally { global.location = location; global.localStorage = storage; }
});

test('a scanned PC opens its PC detail page, not its workstation or card', () => {
  const { result, Navigate } = scan('10000003');
  assert.equal(result.type, Navigate);
  assert.equal(result.props.to, '/pcs/pc-01');
  assert.equal(result.props.replace, true);
});

test('scanning one of multiple asset units opens the inventory detail with the exact unit selected', () => {
  const { result, Navigate } = scan('10000002');
  assert.equal(result.type, Navigate);
  assert.equal(result.props.to, '/items/monitors?piece=monitor-2');
});

test('barcode and QR payloads open the exact detail URL directly when the pieces API identifies PC ownership', () => {
  const current = pieces.map(p => ({ ...p, pcId: p.id === 'pc-unit' ? 'pc-01' : null }));
  current[1].inside = 'Design PC'; // an assigned peripheral must still open its own asset
  for (const raw of ['10000003', 'https://itos.example.com/scan/10000003', 'https://itos.example.com/cards/10000003']) {
    assert.equal(barcode.scannedDetailPath(current, raw), '/pcs/pc-01');
  }
  for (const raw of ['10000002', 'MON-02', 'https://itos.example.com/scan/10000002']) {
    assert.equal(barcode.scannedDetailPath(current, raw), '/items/monitors?piece=monitor-2');
  }
  assert.equal(barcode.pieceDetailPath(current[1]), '/items/monitors?piece=monitor-2');
  assert.equal(barcode.scannedDetailPath(current, 'unrecognized'), null);
  assert.equal(barcode.scannedDetailPath(pieces, '10000003'), '/scan/10000003'); // older API: QR resolver, not card
});

test('barcode list and scanner navigate to detail destinations, not print cards', () => {
  const source = fs.readFileSync(`${__dirname}/../src/simple/Barcodes.tsx`, 'utf8');
  assert.match(source, /const destination = scannedDetailPath\(pieces, raw\)/);
  assert.match(source, /if \(destination\) go\(destination\)/);
  assert.match(source, /to=\{pieceDetailPath\(a\)\}/);
  assert.match(source, /to=\{pieceDetailPath\(u\)\}/);
  assert.doesNotMatch(source, /\/cards\//);
});

test('unknown, stale, and loading scans do not redirect to the wrong record', () => {
  const unknown = scan('unknown');
  assert.equal(unknown.result.type, unknown.Page);
  const stale = scan('10000002', { itemData: { id: 'monitors', units: [{ id: 'monitor-1' }] } });
  assert.equal(stale.result.type, stale.Page);
  const loading = scan('10000002', { itemQuery: { isFetching: true } });
  assert.equal(loading.result.type, loading.Wait);
});

test('router resolves new and legacy scan links but preserves an explicit print route', () => {
  const routes = fs.readFileSync(`${__dirname}/../src/router/Routes.jsx`, 'utf8');
  assert.match(routes, /path="\/cards\/:code" element=\{<ScanPage \/>\}/);
  assert.match(routes, /path="\/card\/:code" element=\{<ScanPage \/>\}/);
  assert.match(routes, /path="\/scan\/:code" element=\{<ScanPage \/>\}/);
  assert.match(routes, /path="\/cards\/:code\/print" element=\{<CardPage \/>\}/);
  assert.match(routes, /\(\?:cards\?\|scan\)/);
  assert.match(routes, /const ScanPage = lazy\(\(\) => import\('\.\.\/simple\/Scan'\)\)/);
});
