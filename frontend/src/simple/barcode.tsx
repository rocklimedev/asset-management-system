import { useEffect, useRef } from 'react';
import type { PieceRow } from './api';

/** The code inside a card link or an older QR label. Anything else is already a code. */
export function codeOf(raw: string) {
  const text = raw.trim(), code = /\/(?:scan|cards?)\/([^/?#]+)/i.exec(text)?.[1] ?? text;
  try { return decodeURIComponent(code); } catch { return code; /* a plain % in a serial number */ }
}

/** Accepts a card link, a barcode number, a unit code, a serial number, an item id, or an address from an older QR label. */
export function findPiece(list: PieceRow[], raw: string) {
  const code = codeOf(raw).toLowerCase();
  return list.find((p) => String(p.barcode) === code) ?? list.find((p) => p.code?.toLowerCase() === code) ?? list.find((p) => p.serial?.toLowerCase() === code) 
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
      if (e.key === 'Enter' && text.length >= 3) { e.preventDefault(); const code = text; text = ''; handler.current(codeOf(code)); }
      else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) text += e.key;
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, []);
}
