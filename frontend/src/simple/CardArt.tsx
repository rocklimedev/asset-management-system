import { useEffect, useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { A6, FINE, TEXT, cardLink, fontFamily, keepStyle, labelFor, layout, quiet, runs, savedStyle, siteAddress, type CardData, type CardStyle } from './card';
import { Field } from './kit';

/** The card as a drawing. With `print` it takes its true size on paper. */
export function CardArt({ card, style, size = A6, print }: { card: CardData; style: CardStyle; size?: { w: number; h: number }; print?: boolean }) {
  // Text is measured to fit one line, so measure again once the font has arrived.
  const [ready, setReady] = useState(0);
  useEffect(() => { let live = true; void document.fonts.ready.then(() => live && setReady(1)); return () => { live = false; }; }, []);
  const { marks } = useMemo(() => layout(card, style, size), [card, style, size, ready]);
  return (
    <svg viewBox={`0 0 ${size.w} ${size.h}`} role="img" aria-label={`Card ${card.code}, ${card.name}`} fontFamily={fontFamily()} className="block bg-white" style={print ? { width: `${size.w}mm`, height: `${size.h - 0.2}mm`, breakAfter: size === A6 ? 'page' : undefined, breakInside: 'avoid' } : { width: '100%', height: 'auto' }}>
      <rect width={size.w} height={size.h} fill="#fff" />
      {size !== A6 && <rect x="0.1" y="0.1" width={size.w - 0.2} height={size.h - 0.2} fill="none" stroke="#d7d7d7" strokeWidth="0.2" strokeDasharray="1.2 1.2" />}
      {marks.map((m, i) => {
        if (m.type === 'text') return <text key={i} x={m.x} y={m.y} fontSize={m.size} fontWeight={m.weight} fill={m.color} textAnchor={m.center ? 'middle' : 'start'} letterSpacing={m.spread ? m.spread * m.size : undefined}>{m.value}</text>;
        if (m.type === 'rect') return <rect key={i} x={m.x} y={m.y} width={m.w} height={m.h} fill={m.color} />;
        if (m.type === 'bars') { const u = m.w / (m.bits.length + quiet * 2); return <path key={i} shapeRendering="crispEdges" transform={`translate(${m.x + quiet * u} ${m.y}) scale(${u} ${m.h})`} d={runs(m.bits).map(([x, n]) => `M${x} 0h${n}v1h-${n}z`).join('')} fill="#000" />; }
        const u = m.size / m.n;
        return <path key={i} shapeRendering="crispEdges" transform={`translate(${m.x} ${m.y}) scale(${u})`} d={Array.from({ length: m.n }, (_, r) => runs(m.bits, r * m.n, (r + 1) * m.n).map(([x, n]) => `M${x} ${r}h${n}v1h-${n}z`).join('')).join('')} fill="#000" />;
      })}
    </svg>
  );
}

/** The last look is remembered on this computer. */
export function useCardStyle(): [CardStyle, (next: Partial<CardStyle>) => void] {
  const [style, setStyle] = useState(savedStyle);
  return [style, (next) => setStyle((now) => { const s = { ...now, ...next }; keepStyle(s); return s; })];
}

export function CardControls({ style, onChange, card }: { style: CardStyle; onChange: (next: Partial<CardStyle>) => void; card?: CardData }) {
  const [site, setSite] = useState(style.site);
  const address = siteAddress(site);
  const thin = card && style.kind === 'barcode' && layout(card, style, labelFor(style.kind)).bar < FINE;
  return (
    <div className="space-y-4">
      <div role="group" aria-label="Code type" className="grid grid-cols-2 gap-1 rounded-lg border border-border p-1">{([['barcode', 'Barcode'], ['qr', 'QR code']] as const).map(([id, label]) => (
        <button key={id} type="button" aria-pressed={style.kind === id} onClick={() => onChange({ kind: id })} className={cn('h-9 rounded-md text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring', style.kind === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>{label}</button>))}</div>
      <p className="text-xs text-muted-foreground">{style.kind === 'qr' ? 'Scan with a phone camera to open the full asset or PC details.' : 'Encodes the short asset number for reliable scanning in ITOS or with a handheld scanner. Use QR codes for direct website links.'}</p>
      <Field label="Name size">{(id) => <div className="flex items-center gap-3"><input id={id} type="range" min={TEXT.min} max={TEXT.max} step={1} value={style.text} onChange={(e) => onChange({ text: Number(e.target.value) })} className="h-6 min-w-0 flex-1 cursor-pointer accent-[hsl(var(--highlight))]" /><output htmlFor={id} className="w-12 text-right text-sm tabular-nums text-muted-foreground">{style.text} pt</output></div>}</Field>
      <label className="flex cursor-pointer items-center justify-between gap-3 text-sm font-medium text-foreground">Show details<input type="checkbox" checked={style.details} onChange={(e) => onChange({ details: e.target.checked })} className="h-4 w-4 accent-[hsl(var(--highlight))]" /></label>
      {style.kind === 'qr' && <Field label="Website address" hint="opens when scanned">{(id) => <><div className="flex items-center gap-2"><Input id={id} inputMode="url" spellCheck={false} autoComplete="off" value={site} aria-invalid={!address} onChange={(e) => { setSite(e.target.value); const next = siteAddress(e.target.value); if (next) onChange({ site: next }); }} onBlur={() => setSite(style.site)} /><button type="button" className="shrink-0 text-xs font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground" onClick={() => { setSite(location.origin); onChange({ site: location.origin }); }}>Use current site</button></div>
        <p className={cn('mt-1.5 break-all text-xs', address ? 'text-muted-foreground' : 'text-destructive')}>{address ? cardLink(card?.code ?? '10000001', style.site) : 'Enter an address like https://itos.example.com'}</p>
        {address && /^https?:\/\/(?:localhost|127\.|\[::1\])/i.test(address) && <p className="mt-1 text-xs text-muted-foreground">Local test labels only work on the computer running ITOS. Use the live website address for labels scanned from another device.</p>}</>}</Field>}
      {thin && <p className="text-xs text-muted-foreground">This asset code is long, so the bars may be too thin on a small label. Use the QR code for this item.</p>}
    </div>
  );
}
