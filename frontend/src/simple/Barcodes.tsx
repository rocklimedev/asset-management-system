import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Camera, Printer, ScanBarcode } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useItems, usePieces, type PieceRow } from './api';
import { Barcode, findPiece, useHandScanner } from './barcode';
import { Head, Page, Panel, Pick, Problem, Wait } from './kit';
import { count, sentence } from './look';
import { usePrinter } from './print';

function Scanner({ pieces }: { pieces: PieceRow[] }) {
  const go = useNavigate();
  const video = useRef<HTMLVideoElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(''), [problem, setProblem] = useState(''), [camera, setCamera] = useState(false);
  const open = (raw: string) => {
    const piece = findPiece(pieces, raw);
    if (piece) go(`/cards/${encodeURIComponent(piece.code ?? piece.serial ?? piece.assetId)}`);
    else { setProblem(`No item has the code “${raw.trim()}”.`); setText(''); input.current?.focus(); }
    return Boolean(piece);
  };
  useHandScanner(open);
  const latest = useRef(open);
  latest.current = open;

  useEffect(() => {
    if (!camera) return;
    let live = true, last = '';
    let stop = () => {};
    void (async () => {
      try {
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')]);
        if (!live) return;
        const hints = new Map<number, unknown>([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.CODE_128, BarcodeFormat.QR_CODE]], [DecodeHintType.TRY_HARDER, true]]);
        const reader = new BrowserMultiFormatReader(hints as never, { delayBetweenScanAttempts: 150 });
        const controls = await reader.decodeFromConstraints({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } }, video.current!, (result) => {
          const code = result?.getText();
          if (live && code && code !== last) { last = code; latest.current(code); }
        });
        if (live) stop = () => controls.stop(); else controls.stop();
      } catch {
        if (live) { setCamera(false); setProblem('The camera could not start. Allow camera access in the browser, or type the code.'); }
      }
    })();
    return () => { live = false; stop(); };
  }, [camera]);

  return (
    <Panel title="Scan" description="Use a barcode scanner, the camera, or type the code. The item card opens.">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setProblem(''); if (text.trim()) open(text); }}>
        <div className="relative flex-1"><ScanBarcode className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><Input ref={input} autoFocus autoComplete="off" spellCheck={false} aria-label="Barcode or serial number" placeholder="Scan or type a code" value={text} onChange={(e) => setText(e.target.value)} className="pl-9" /></div>
        <Button type="submit" disabled={!text.trim()}>Open</Button>
      </form>
      {problem && <div className="mt-3"><Problem>{problem}</Problem></div>}
      {camera && <div className="relative mt-4 overflow-hidden rounded-lg bg-black"><video ref={video} muted playsInline className="aspect-video w-full object-cover" /><span aria-hidden="true" className="absolute inset-x-[10%] top-1/2 h-0.5 -translate-y-1/2 bg-destructive" /></div>}
      <Button variant="outline" className="mt-3 w-full" onClick={() => { setProblem(''); setCamera(!camera); }}><Camera aria-hidden="true" />{camera ? 'Close camera' : 'Scan with camera'}</Button>
    </Panel>
  );
}

const Label = ({ p }: { p: PieceRow }) => (
  <div className="flex flex-col items-center justify-center bg-white text-center text-black" style={{ width: '64mm', height: '34mm', padding: '3mm', border: '0.2mm dashed #d7d7d7', breakInside: 'avoid', fontSize: '3mm', lineHeight: 1.25 }}>
    <span className="w-full truncate font-semibold">{p.name}</span>
    <div style={{ width: '54mm', height: '14mm', margin: '1.5mm 0' }}><Barcode code={p.code ?? p.serial!} className="block h-full w-full" /></div>
    <span className="font-medium" style={{ letterSpacing: '0.06em' }}>{p.code ?? p.serial}</span>
  </div>
);

export default function Barcodes() {
  const [params, setParams] = useSearchParams();
  const item = params.get('item') ?? '', type = params.get('type') ?? '';
  const q = usePieces(), items = useItems();
  const { print, sheet, printing } = usePrinter();
  const types = useMemo(() => [...new Set((q.data ?? []).map((p) => p.type))].sort(), [q.data]);
  if (!q.data) return <Wait q={q} />;
  if (!items.data) return <Wait q={items} />;
  const list = q.data.filter((p) => (p.code || p.serial) && (item ? p.assetId === item : type !== '' && p.type === type));
  const set = (next: { type?: string; item?: string }) => setParams(Object.fromEntries(Object.entries({ type, item, ...next }).filter(([, v]) => v)), { replace: true });
  return (
    <Page>
      <Head title="Barcodes" description="Every unit has its own barcode. Scan one to open its card." />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <Scanner pieces={q.data} />
        <Panel title="Generate barcode" description="Choose a category or a single item." action={list.length > 0 && <Button loading={printing} onClick={() => print(<div className="flex flex-wrap">{list.map((p) => <Label key={p.id} p={p} />)}</div>, 'A4', '9mm')}><Printer aria-hidden="true" />Print {count(list.length, 'label')}</Button>}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Pick label="Category" value={type} onChange={(v) => set({ type: v, item: '' })} empty="Any category" options={types.map((t) => ({ id: t, name: sentence(t) }))} />
            <Pick label="Item" value={item} onChange={(v) => set({ item: v })} empty={type ? 'All in this category' : 'Select an item'} options={items.data.filter((i) => !type || i.type === type).sort((a, b) => a.name.localeCompare(b.name)).map((i) => ({ id: i.id, name: i.name }))} />
          </div>
          {list.length > 0 && <ul className="mt-5 grid gap-3 sm:grid-cols-2">{list.map((p) => <li key={p.id}><Link to={`/cards/${encodeURIComponent(p.code ?? p.serial!)}`} aria-label={`Open card ${p.code ?? p.serial}`} className="flex flex-col items-center rounded-lg border border-border bg-white px-5 py-4 text-black outline-none transition-colors hover:border-input focus-visible:ring-2 focus-visible:ring-ring"><span className="mb-2 w-full truncate text-center text-xs font-medium">{p.name}</span><Barcode code={p.code ?? p.serial!} className="block h-12 w-full max-w-[15rem]" /><span className="mt-1.5 text-xs tracking-wider">{p.code ?? p.serial}</span></Link></li>)}</ul>}
        </Panel>
      </div>
      {sheet}
    </Page>
  );
}
