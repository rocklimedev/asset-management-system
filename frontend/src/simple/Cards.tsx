import type { ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Download, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useItem, usePieces, type ItemDetail, type Piece } from './api';
import { Barcode, findPiece, saveBarcode, useHandScanner } from './barcode';
import { Face, Head, LinkButton, Page, Panel, Pick, Problem, StatusBadge, Wait } from './kit';
import { day, itemIcon, sentence } from './look';
import { usePrinter } from './print';

/** Browsers know A4 by name but not A6, so the size is given exactly. */
const A6 = '105mm 148mm';
/** Millimetres on the card as a share of its width, so the preview and the print are the same drawing. */
const mm = (n: number) => `${(n / 105) * 100}cqw`;

/** One A6 card (105 × 148 mm). Paper colours, whatever the theme. */
export function ItemCard({ item, unit, print }: { item: ItemDetail; unit?: Piece; print?: boolean }) {
  const image = unit?.photos[0]?.url ?? item.photos[0]?.url;
  const Icon = itemIcon(item.name, item.type);
  const code = unit?.code ?? unit?.serial;
  const facts = ([['Serial number', unit?.serial], ['Company', item.company], ['Purchased', item.boughtOn && day(item.boughtOn)], ['Warranty until', item.warrantyExpiry && day(item.warrantyExpiry)]] as [string, ReactNode][]).filter(([, v]) => v);
  return (
    <div style={{ containerType: 'inline-size', width: print ? '105mm' : '100%', ...(print ? { height: '147.8mm', breakAfter: 'page', overflow: 'hidden' } : { aspectRatio: '105 / 148' }) }}>
      <article aria-label={`Item card, ${item.name}`} className="flex h-full flex-col bg-white text-black" style={{ height: mm(147.8), padding: mm(7), fontSize: mm(3.6), lineHeight: 1.3 }}>
        <div className="flex shrink-0 items-center justify-center overflow-hidden" style={{ height: mm(62), borderRadius: mm(4), background: image ? '#ffffff' : '#d7d7d7', border: `${mm(0.3)} solid #d7d7d7` }}>
          {image ? <img src={image} alt={item.name} className="h-full w-full object-contain" /> : <Icon aria-hidden="true" strokeWidth={1.1} style={{ width: mm(30), height: mm(30), color: '#424453' }} />}
        </div>
        <div className="flex items-center" style={{ marginTop: mm(5), gap: mm(2), color: '#424453' }}><Icon aria-hidden="true" style={{ width: mm(5), height: mm(5) }} strokeWidth={1.8} />{sentence(item.type)}</div>
        <h2 className="line-clamp-2 font-semibold tracking-tight" style={{ marginTop: mm(1), fontSize: mm(6.4), lineHeight: 1.18 }}>{item.name}</h2>
        {facts.length > 0 && <dl className="grid grid-cols-2" style={{ marginTop: mm(4), columnGap: mm(5), rowGap: mm(2.6) }}>{facts.map(([k, v]) => <div key={k} className="min-w-0"><dt style={{ fontSize: mm(2.9), color: '#424453' }}>{k}</dt><dd className="truncate font-medium">{v}</dd></div>)}</dl>}
        {code && <div className="mt-auto flex flex-col items-center" style={{ borderTop: `${mm(0.3)} solid #d7d7d7`, paddingTop: mm(4) }}><div style={{ width: mm(84), height: mm(12) }}><Barcode code={code} className="block h-full w-full" /></div><span className="font-medium tabular-nums" style={{ marginTop: mm(1.4), letterSpacing: '0.08em' }}>{code}</span></div>}
      </article>
    </div>
  );
}

export function CardPage() {
  const { code = '' } = useParams();
  const go = useNavigate();
  const pieces = usePieces();
  const piece = findPiece(pieces.data ?? [], code);
  const q = useItem(piece?.assetId);
  const { print, sheet, printing } = usePrinter();
  useHandScanner((next) => go(`/cards/${encodeURIComponent(next)}`));
  if (!pieces.data) return <Wait q={pieces} />;
  const back = { to: '/inventory', label: 'Inventory' };
  if (!piece) return <Page><Head title="Card not found" back={back} /><Problem>No item has the code “{code}”.</Problem><LinkButton to="/barcodes">Scan again</LinkButton></Page>;
  if (!q.data) return <Wait q={q} />;
  const item = q.data, unit = item.units.find((u) => u.id === piece.id), id = unit?.code ?? unit?.serial;
  return (
    <Page>
      <Head title={item.name} back={back} description={`${sentence(item.type)}${id ? ` · ${id}` : ''}`} actions={<Button loading={printing} onClick={() => print(<ItemCard print item={item} unit={unit} />, A6)}><Printer aria-hidden="true" />Print A6 card</Button>} />
      <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
        <div className="overflow-hidden rounded-xl border border-border shadow-card"><ItemCard item={item} unit={unit} /></div>
        <div className="max-w-md space-y-4">
          <Panel title="Current status" action={unit && <StatusBadge status={unit.status} />}>
            {unit?.holder ? <Link to={`/people/${unit.holder.id}`} className="flex items-center gap-3 rounded outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"><Face name={unit.holder.name} /><span><span className="block text-sm font-medium text-foreground">{unit.holder.name}</span><span className="text-xs text-muted-foreground">Since {day(unit.holder.since)}</span></span></Link> : <p className="text-sm text-muted-foreground">Nobody has this item.</p>}
            <div className="mt-4"><LinkButton to={`/items/${item.id}?piece=${piece.id}`}>View item</LinkButton></div>
          </Panel>
          {item.units.length > 1 && <Panel><Pick label={`Unit, ${item.units.length} in total`} value={piece.id} onChange={(v) => { const u = item.units.find((x) => x.id === v); go(`/cards/${encodeURIComponent(u?.code ?? u?.serial ?? item.id)}`, { replace: true }); }} options={item.units.map((u) => ({ id: u.id, name: [u.code ?? u.serial ?? 'No code', u.holder?.name].filter(Boolean).join(' · ') }))} /><Button variant="outline" className="mt-3 w-full" disabled={printing} onClick={() => print(<>{item.units.map((u) => <ItemCard key={u.id} print item={item} unit={u} />)}</>, A6)}><Printer aria-hidden="true" />Print all {item.units.length} cards</Button></Panel>}
          {id && <Button variant="outline" className="w-full" onClick={() => saveBarcode(id)}><Download aria-hidden="true" />Download barcode</Button>}
        </div>
      </div>
      {sheet}
    </Page>
  );
}
