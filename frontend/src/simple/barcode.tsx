import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';
import type { PieceRow } from './api';

/** Code 128, black on white in both themes so any scanner can read it. */
export function Barcode({ code, className }: { code: string; className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    JsBarcode(svg, code, { format: 'CODE128', displayValue: false, margin: 0, width: 2, height: 60, background: '#ffffff', lineColor: '#000000' });
    svg.removeAttribute('width');
    svg.removeAttribute('height');
    svg.removeAttribute('style');
    svg.setAttribute('preserveAspectRatio', 'none');
  }, [code]);
  return <svg ref={ref} role="img" aria-label={`Barcode ${code}`} className={className} />;
}

export function saveBarcode(code: string) {
  const canvas = document.createElement('canvas');
  JsBarcode(canvas, code, { format: 'CODE128', width: 4, height: 160, margin: 40, fontSize: 32, font: 'Inter, sans-serif', textMargin: 12, background: '#ffffff', lineColor: '#000000' });
  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/png'); a.download = `${code}.png`; a.click();
}

/** Accepts a unit code, a serial number, an item id, or an address from an older QR label. */
export function findPiece(list: PieceRow[], raw: string) {
  let code = raw.trim();
  try { code = decodeURIComponent(code); } catch { /* a plain % in a serial number */ }
  code = code.replace(/^.*\/(scan|cards)\//, '').toLowerCase();
  return list.find((p) => p.code?.toLowerCase() === code) ?? list.find((p) => p.serial?.toLowerCase() === code) 
    ?? list.filter((p) => p.assetId === code).sort((a, b) => (a.code ?? '').localeCompare(b.code ?? ''))[0];
}

/** A handheld scanner types very fast and ends with Enter. Catches that when no field is focused. */
export function useHandScanner(onCode: (code: string) => void) {
  const handler = useRef(onCode);
  handler.current = onCode;
  useEffect(() => {
    let text = '', last = 0;
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return;
      const now = performance.now();
      if (now - last > 80) text = '';
      last = now;
      if (e.key === 'Enter' && text.length >= 3) { e.preventDefault(); const code = text; text = ''; handler.current(code); }
      else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) text += e.key;
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, []);
}
