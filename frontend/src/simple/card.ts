import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';
import { day } from './look';
import { scanPath } from './barcode';

/**
 * One card, one drawing. The preview, the print, the PNG and the ZIP all come
 * from `layout`, so what is on the screen is what comes out of the printer.
 * Everything is in millimetres.
 */
export interface CardData { /** The physical unit's identifier, encoded directly in Code 128 and included in the QR link. */ code: string; name: string; serial?: string | null; boughtOn?: string | null; warrantyExpiry?: string | null }
export interface CardStyle { kind: 'barcode' | 'qr'; /** Points, on an A6 card. */ text: number; details: boolean; site: string }
export type Mark =
  | { type: 'text'; x: number; y: number; size: number; weight: number; value: string; color: string; center?: boolean; /** Space between letters, as a share of the size. */ spread?: number }
  | { type: 'rect'; x: number; y: number; w: number; h: number; color: string }
  | { type: 'bars'; x: number; y: number; w: number; h: number; bits: string }
  | { type: 'qr'; x: number; y: number; size: number; n: number; bits: ArrayLike<number | boolean> };

export const A6 = { w: 148, h: 105 }, LABEL = { w: 95, h: 45 }, STRIP = { w: 136, h: 42 };
/** A barcode needs a wider label than a QR code, or its bars are too thin to scan. */
export const labelFor = (kind: CardStyle['kind']) => (kind === 'qr' ? LABEL : STRIP);
export const TEXT = { min: 10, max: 64, start: 28 };
const SPREAD = 0.16;
const INK = '#000000', SOFT = '#424453', LINE = '#d7d7d7', PT = 25.4 / 72, QUIET = 10, DPI = 600;
/** The bars get hard to scan below this width. */
export const FINE = 0.2;

const KEY = 'itos-card-style';
// A label generated in development must not silently point to an older live
// deployment. Production labels still default to the production origin.
const homeAddress = () => location.origin;
/** Accept a website address or an existing scan/card link. */
export function siteAddress(raw: string) {
  const text = raw.trim();
  if (!text) return null;
  try {
    const local = /^(?:localhost|127\.\d+\.\d+\.\d+|\[::1\])(?::\d+)?(?:\/|$)/i.test(text);
    const url = new URL(/^https?:\/\//i.test(text) ? text : `${local ? 'http' : 'https'}://${text}`);
    const basePath = url.pathname.replace(/\/+$/, '').replace(/\/(?:scan|cards?)(?:\/[^/]+(?:\/print)?)?$/i, '').replace(/\/+$/, '');
    return url.origin + basePath;
  } catch { return null; }
}
export function savedStyle(): CardStyle {
  const start: CardStyle = { kind: 'barcode', text: TEXT.start, details: true, site: homeAddress() };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { kind: s.kind === 'qr' ? 'qr' : 'barcode', text: s.text >= TEXT.min && s.text <= TEXT.max ? s.text : start.text, details: s.details !== false, site: siteAddress(s.site ?? '') ?? start.site };
  } catch { return start; }
}
export function keepStyle({ site, ...style }: CardStyle) {
  // The address is kept only when it was changed, so a moved site is picked up by itself.
  try { localStorage.setItem(KEY, JSON.stringify(site === homeAddress() ? style : { ...style, site })); } catch { /* lasts until the page closes */ }
}

export const cardLink = (code: string, site: string) => `${site}${scanPath(code)}`;
function code128(text: string): string {
  const out: { encodings?: { data: string }[] } = {};
  JsBarcode(out, text, { format: 'CODE128' });
  return out.encodings!.map((e) => e.data).join('');
}

let pen: CanvasRenderingContext2D | null = null;
export const fontFamily = () => getComputedStyle(document.body).fontFamily || 'sans-serif';
function width(text: string, size: number, weight: number) {
  pen ??= document.createElement('canvas').getContext('2d')!;
  pen.font = `${weight} 100px ${fontFamily()}`;
  return (pen.measureText(text).width / 100) * size;
}
/** The size asked for, or the largest that stays on one line. */
const fit = (text: string, size: number, weight: number, max: number) => Math.min(size, (size * max) / (width(text, size, weight) || 1));
function clip(text: string, size: number, weight: number, max: number) {
  if (width(text, size, weight) <= max) return text;
  let t = text;
  while (t.length > 1 && width(`${t}…`, size, weight) > max) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

export function layout(card: CardData, style: CardStyle, size: { w: number; h: number }): { marks: Mark[]; bar: number } {
  const { w, h } = size, k = w / A6.w, edge = 5 * k, inner = w - edge * 2, marks: Mark[] = [];
  const small = h / w < 0.6;
  const link = cardLink(card.code, style.site);
  let bottom = h - edge - (small ? 0 : 2);
  const text = (value: string, x: number, y: number, size: number, weight: number, color: string, center?: boolean, spread?: number) => marks.push({ type: 'text', value, x, y, size, weight, color, center, spread });

  if (style.details && !small) {
    const facts = ([['Serial number', card.serial], ['Purchased', card.boughtOn && day(card.boughtOn)], ['Warranty until', card.warrantyExpiry && day(card.warrantyExpiry)]] as [string, string | null | undefined][]).filter(([, v]) => v);
    if (facts.length) {
      const col = (inner - 6) / facts.length;
      facts.forEach(([label, value], i) => { const x = edge + 3 + i * col; text(label, x, bottom - 5.6, 2.9, 400, SOFT); text(clip(value!, 3.7, 600, col - 3), x, bottom - 0.6, 3.7, 600, INK); });
      marks.push({ type: 'rect', x: edge, y: bottom - 13, w: inner, h: 0.3, color: LINE });
      bottom -= 15;
    }
  }
  const top = edge + (small ? 0 : 1);
  const name = fit(card.name, style.text * PT * k * (size === LABEL ? 1.15 : 1), 700, inner - 2 * k);
  const code = small ? 4 : 6, gap = small ? 1.7 : 3.4;
  const words = name * 0.95 + gap + gap * 0.9 + code * 0.75;
  const space = bottom - top - words;
  let bar: number;
  if (style.kind === 'qr') {
    const side = Math.min(space, small ? 24 : 54), qr = QRCode.create(link, { errorCorrectionLevel: 'M' });
    const y = top + (space - side) / 2;
    text(card.name, w / 2, y + name * 0.8, name, 700, INK, true);
    const at = y + name * 0.95 + gap;
    marks.push({ type: 'qr', x: (w - side) / 2, y: at, size: side, n: qr.modules.size, bits: qr.modules.data });
    bar = side / qr.modules.size;
    const under = at + side + gap * 0.9 + code * 0.75;
    text(card.code, w / 2, under, code, 600, INK, true, SPREAD);
  } else {
    // A linear barcode is read at much lower resolution than a QR code. Encode
    // just the unit number (Code 128 automatically uses compact numeric pairs),
    // not the long URL. The ITOS scanner resolves the number to the same page.
    const bits = code128(card.code), tall = Math.min(space, small ? 18 : 42), y = top + (space - tall) / 2;
    // A whole number of printer dots, so every bar comes out equally sharp.
    const dot = 25.4 / DPI, fits = inner / (bits.length + QUIET * 2);
    bar = Math.max(1, Math.floor(fits / dot)) * dot;
    const full = bar * (bits.length + QUIET * 2);
    text(card.name, w / 2, y + name * 0.8, name, 700, INK, true);
    const at = y + name * 0.95 + gap;
    marks.push({ type: 'bars', x: (w - full) / 2, y: at, w: full, h: tall, bits });
    const under = at + tall + gap * 0.9 + code * 0.75;
    text(card.code, w / 2, under, code, 600, INK, true, SPREAD);
  }
  return { marks, bar };
}

/** Runs of dark modules as [start, length]. */
export function runs(bits: ArrayLike<number | boolean | string>, from = 0, to = bits.length): [number, number][] {
  const out: [number, number][] = [];
  for (let i = from; i < to; i += 1) if (bits[i] && bits[i] !== '0') { let n = 1; while (i + n < to && bits[i + n] && bits[i + n] !== '0') n += 1; out.push([i - from, n]); i += n; }
  return out;
}
export const quiet = QUIET;

// -------------------------------------------------------------------- files

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let i = 0; i < 8; i += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
/**
 * A grey PNG at 600 dots per inch. The browser's own PNG is in full colour and
 * about ten times larger, which matters with hundreds of cards in a ZIP.
 */
function greyPng(rgba: Uint8ClampedArray, w: number, h: number, zlib: (d: Uint8Array, o: { level: 1 }) => Uint8Array) {
  const raw = new Uint8Array((w + 1) * h);
  for (let y = 0, i = 0; y < h; y += 1) {
    raw[i] = y ? 2 : 0; i += 1; // each row is stored as the difference from the one above
    for (let x = 0, at = y * w * 4; x < w; x += 1, at += 4, i += 1) raw[i] = y ? rgba[at] - rgba[at - w * 4] : rgba[at];
  }
  const chunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(data.length + 12), view = new DataView(out.buffer);
    view.setUint32(0, data.length); for (let i = 0; i < 4; i += 1) out[4 + i] = type.charCodeAt(i); out.set(data, 8);
    let crc = 0xffffffff; for (let i = 4; i < data.length + 8; i += 1) crc = crcTable[(crc ^ out[i]) & 255] ^ (crc >>> 8);
    view.setUint32(data.length + 8, (crc ^ 0xffffffff) >>> 0);
    return out;
  };
  const head = new Uint8Array(13), hv = new DataView(head.buffer); hv.setUint32(0, w); hv.setUint32(4, h); head[8] = 8;
  const dpi = new Uint8Array(9), dv = new DataView(dpi.buffer), perMetre = Math.round(DPI / 0.0254); dv.setUint32(0, perMetre); dv.setUint32(4, perMetre); dpi[8] = 1;
  const all = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('pHYs', dpi), chunk('IDAT', zlib(raw, { level: 1 })), chunk('IEND', new Uint8Array())];
  const out = new Uint8Array(all.reduce((n, c) => n + c.length, 0)); let at = 0;
  for (const c of all) { out.set(c, at); at += c.length; }
  return out;
}

export async function cardPng(card: CardData, style: CardStyle, canvas = document.createElement('canvas')): Promise<Uint8Array> {
  const s = DPI / 25.4, family = fontFamily();
  canvas.width = Math.round(A6.w * s); canvas.height = Math.round(A6.h * s);
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  c.fillStyle = '#ffffff'; c.fillRect(0, 0, canvas.width, canvas.height);
  for (const m of layout(card, style, A6).marks) {
    if (m.type === 'text') { c.fillStyle = m.color; c.font = `${m.weight} ${m.size * s}px ${family}`; c.textAlign = m.center ? 'center' : 'left'; c.letterSpacing = `${(m.spread ?? 0) * m.size * s}px`; c.fillText(m.value, m.x * s, m.y * s); }
    else if (m.type === 'rect') { c.fillStyle = m.color; c.fillRect(m.x * s, m.y * s, m.w * s, m.h * s); }
    else {
      // Whole pixels only: a bar that is half a pixel wide turns grey and will not scan.
      c.fillStyle = INK;
      if (m.type === 'bars') { const px = Math.max(1, Math.round((m.w * s) / (m.bits.length + QUIET * 2))), x = Math.round((m.x + m.w / 2) * s - (m.bits.length * px) / 2); for (const [i, n] of runs(m.bits)) c.fillRect(x + i * px, Math.round(m.y * s), n * px, Math.round(m.h * s)); }
      else { const px = Math.max(1, Math.floor((m.size * s) / m.n)), off = Math.round((m.size * s - px * m.n) / 2), x = Math.round(m.x * s) + off, y = Math.round(m.y * s) + off; for (let r = 0; r < m.n; r += 1) for (const [i, n] of runs(m.bits, r * m.n, (r + 1) * m.n)) c.fillRect(x + i * px, y + r * px, n * px, px); }
    }
  }
  const { zlibSync } = await import('fflate');
  return greyPng(c.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, zlibSync);
}

function saveFile(data: Uint8Array, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type })), a = document.createElement('a');
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
/** Names that every computer accepts. */
const fileName = (card: CardData) => `${card.code} ${card.name}`.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 110).replace(/[. ]+$/, '');
const fontsReady = () => Promise.all([400, 600, 700].map((w) => document.fonts.load(`${w} 20px ${fontFamily()}`).catch(() => undefined)));

export async function savePng(card: CardData, style: CardStyle) {
  await fontsReady();
  saveFile(await cardPng(card, style), `${fileName(card)}.png`, 'image/png');
}

/** One PNG for each card in a single ZIP. `onStep` returns false to stop. */
export async function saveZip(cards: CardData[], style: CardStyle, name: string, onStep: (done: number) => boolean) {
  const { Zip, ZipPassThrough } = await import('fflate');
  await fontsReady();
  const parts: Uint8Array[] = [], used = new Set<string>(), canvas = document.createElement('canvas');
  const finished = new Promise<void>((resolve, reject) => {
    const zip = new Zip((error, data, final) => { if (error) reject(error); else { parts.push(data); if (final) resolve(); } });
    void (async () => {
      for (const [i, card] of cards.entries()) {
        const base = fileName(card); let file = base;
        for (let n = 2; used.has(file.toLowerCase()); n += 1) file = `${base} (${n})`;
        used.add(file.toLowerCase());
        const png = await cardPng(card, style, canvas);
        // A PNG is already compressed, so it is only packed.
        const entry = new ZipPassThrough(`${file}.png`); zip.add(entry); entry.push(png, true);
        await new Promise((next) => setTimeout(next)); // lets the page draw its progress
        if (!onStep(i + 1)) { zip.terminate(); throw new DOMException('Stopped', 'AbortError'); }
      }
      zip.end();
    })().catch(reject);
  });
  await finished;
  const blob = new Blob(parts as BlobPart[], { type: 'application/zip' }), url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = `${name}.zip`; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
