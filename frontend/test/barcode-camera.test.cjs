const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const JsBarcode = require('jsbarcode');

function load(name, mocks = {}) {
  const source = fs.readFileSync(`${__dirname}/../src/simple/${name}`, 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const mod = { exports: {} };
  new Function('exports', 'require', 'module', compiled)(mod.exports, id => mocks[id] ?? require(id), mod);
  return mod.exports;
}

const barcode = load('barcode.tsx');
const { layout, A6, labelFor, cardLink } = load('card.ts', { './barcode': barcode, './look': { day: String } });
const { createCameraDecoder } = load('camera-decoder.ts');
const decode = createCameraDecoder();
const data = { code: '10000001', name: 'Monitor' };
const style = { kind: 'barcode', text: 28, details: false, site: 'https://itos.spsyndicate.net' };

function label(kind) {
  const document = global.document, getComputedStyle = global.getComputedStyle;
  global.document = { body: {}, createElement: () => ({ getContext: () => ({ measureText: text => ({ width: text.length * 52 }) }) }) };
  global.getComputedStyle = () => ({ fontFamily: 'Arial' });
  try { return layout(data, { ...style, kind }, labelFor(kind)); }
  finally { global.document = document; global.getComputedStyle = getComputedStyle; }
}

function code128(text) {
  const out = {};
  JsBarcode(out, text, { format: 'CODE128' });
  return out.encodings.map(e => e.data).join('');
}

/** Real pixels from the generated Code 128 pattern, with a white quiet zone. */
function barsFrame(bits, module = 3, vertical = false) {
  const w = (bits.length + 20) * module, h = 140;
  const width = vertical ? h : w, height = vertical ? w : h;
  const rgba = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let i = 0; i < bits.length; i++) if (bits[i] === '1') {
    for (let y = 30; y < h - 30; y++) for (let d = 0; d < module; d++) {
      const x = (10 + i) * module + d;
      const at = (vertical ? x * width + (h - y - 1) : y * width + x) * 4;
      rgba[at] = rgba[at + 1] = rgba[at + 2] = 0;
    }
  }
  return [rgba, width, height];
}

test('printed linear barcodes encode the short number with substantially wider modules', () => {
  const { marks, bar } = label('barcode');
  const symbol = marks.find(m => m.type === 'bars');
  const oldPattern = code128(cardLink(data.code, style.site));
  assert.equal(symbol.bits, code128(data.code));
  assert.ok(symbol.bits.length < oldPattern.length / 4);
  assert.ok(bar >= 0.5);
  assert.equal(decode(...barsFrame(symbol.bits, 2)), data.code);
});

test('camera reads compact barcodes vertically and old full-URL barcodes at sufficient resolution', () => {
  assert.equal(decode(...barsFrame(code128(data.code), 3, true)), data.code);
  const old = `${style.site}/cards/${data.code}`;
  assert.equal(decode(...barsFrame(code128(old), 3)), old);
  assert.equal(barcode.codeOf(old), data.code);
});

test('QR still encodes the direct scan URL and is detected by the same frame decoder', () => {
  const symbol = label('qr').marks.find(m => m.type === 'qr');
  const module = 5, w = (symbol.n + 8) * module;
  const rgba = new Uint8ClampedArray(w * w * 4).fill(255);
  for (let y = 0; y < symbol.n; y++) for (let x = 0; x < symbol.n; x++) if (symbol.bits[y * symbol.n + x]) {
    for (let dy = 0; dy < module; dy++) for (let dx = 0; dx < module; dx++) {
      const at = (((y + 4) * module + dy) * w + (x + 4) * module + dx) * 4;
      rgba[at] = rgba[at + 1] = rgba[at + 2] = 0;
    }
  }
  assert.equal(decode(rgba, w, w), cardLink(data.code, style.site));
});

test('blank, blurred-out and undersized frames are safe to retry', () => {
  for (const shade of [255, 128, 0]) assert.equal(decode(new Uint8ClampedArray(160 * 96 * 4).fill(shade), 160, 96), null);
  assert.equal(decode(new Uint8ClampedArray(4), 1, 1), null);
});
