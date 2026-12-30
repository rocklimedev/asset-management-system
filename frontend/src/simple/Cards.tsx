import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Download, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { useItem, usePieces, type ItemDetail, type Piece } from './api';
import { findPiece, scanPath, unitDetailPath, useHandScanner } from './barcode';
import { A6, savePng, type CardData } from './card';
import { CardArt, CardControls, useCardStyle } from './CardArt';
import { Head, LinkButton, Page, Panel, Pick, Problem, Wait } from './kit';
import { sentence } from './look';
import { usePrinter } from './print';
import { UnitCustodyCard, UnitCustodyStatus, unitAssignmentName } from './UnitCustody';

/** Browsers know A4 by name but not A6, so the size is given exactly. */
const A6_PAPER = `${A6.w}mm ${A6.h}mm`;
const cardOf = (item: ItemDetail, unit?: Piece): CardData => ({ code: String(unit?.barcode ?? unit?.code ?? item.id), name: item.name, serial: unit?.serial, boughtOn: item.boughtOn, warrantyExpiry: item.warrantyExpiry });

export function CardPage() {
  const { code = '' } = useParams();
  const go = useNavigate();
  const pieces = usePieces();
  const piece = findPiece(pieces.data ?? [], code);
  const q = useItem(piece?.assetId);
  const { print, sheet, printing } = usePrinter();
  const [style, setStyle] = useCardStyle();
  const [saving, setSaving] = useState(false);
  useHandScanner((next) => go(scanPath(next)));
  if (!pieces.data) return <Wait q={pieces} />;
  const back = { to: '/inventory', label: 'Inventory' };
  if (!piece) return <Page><Head title="Card not found" back={back} /><Problem>No item has the code “{code}”.</Problem><LinkButton to="/barcodes">Scan again</LinkButton></Page>;
  if (!q.data) return <Wait q={q} />;
  const item = q.data, unit = item.units.find((u) => u.id === piece.id), id = unit?.code ?? unit?.serial, card = cardOf(item, unit);
  const save = () => { setSaving(true); savePng(card, style).catch((e: Error) => toast.add({ title: 'Not downloaded', description: e.message, type: 'error' })).finally(() => setSaving(false)); };
  return (
    <Page>
      <Head title={item.name} back={back} description={`${sentence(item.type)}${id ? ` · ${id}` : ''}`} actions={<><Button variant="outline" loading={printing} onClick={() => print(<CardArt print card={card} style={style} />, A6_PAPER)}><Printer aria-hidden="true" />Print card</Button><Button loading={saving} onClick={save}><Download aria-hidden="true" />Download card</Button></>} />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <div className="overflow-hidden rounded-xl border border-border shadow-card"><CardArt card={card} style={style} /></div>
          <Panel title="Current status" action={unit && <UnitCustodyStatus unit={unit} />}>
            {unit && (unit.workstation || unit.holder) ? <UnitCustodyCard unit={unit} /> : <p className="text-sm text-muted-foreground">{unit?.status === 'ASSIGNED' ? 'Assignment details are unavailable.' : 'No current assignment.'}</p>}
            <div className="mt-4"><LinkButton to={unitDetailPath(item.id, piece.id, unit?.pcId)}>{unit?.pcId ? 'View PC' : 'View item'}</LinkButton></div>
          </Panel>
        </div>
        <div className="space-y-4">
          <Panel title="Card style"><CardControls style={style} onChange={setStyle} card={card} /></Panel>
          {item.units.length > 1 && <Panel><Pick label={`Unit, ${item.units.length} in total`} value={piece.id} onChange={(v) => { const u = item.units.find((x) => x.id === v); go(`/cards/${u?.barcode ?? item.id}/print`, { replace: true }); }} options={item.units.map((u) => ({ id: u.id, name: [u.barcode, u.code ?? u.serial, unitAssignmentName(u)].filter(Boolean).join(' · ') }))} /><Button variant="outline" className="mt-3 w-full" disabled={printing} onClick={() => print(<>{item.units.map((u) => <CardArt key={u.id} print card={cardOf(item, u)} style={style} />)}</>, A6_PAPER)}><Printer aria-hidden="true" />Print all {item.units.length} cards</Button></Panel>}
        </div>
      </div>
      {sheet}
    </Page>
  );
}
