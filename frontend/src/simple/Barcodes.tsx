import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Camera, ChevronDown, Download, Printer, ScanBarcode, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';
import { usePieces, type PieceRow } from './api';
import { pieceDetailPath, scannedDetailPath, useHandScanner } from './barcode';
import { labelFor, saveZip, savePng, type CardData } from './card';
import { CardArt, CardControls, useCardStyle } from './CardArt';
import { Find, Head, Nothing, Page, Panel, Problem, SELECT, STATUS, Thumb, Wait } from './kit';
import { count, sentence, today } from './look';
import { usePrinter } from './print';

function Scanner({ pieces }: { pieces: PieceRow[] }) {
  const go = useNavigate();
  const video = useRef<HTMLVideoElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(''), [problem, setProblem] = useState(''), [camera, setCamera] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const open = (raw: string) => {
    const destination = scannedDetailPath(pieces, raw);
    if (destination) go(destination);
    else { setProblem(`No item has the code “${raw.trim()}”.`); setText(''); input.current?.focus(); }
    return Boolean(destination);
  };
  useHandScanner(open);
  const latest = useRef(open);
  latest.current = open;

  useEffect(() => {
    if (!camera) return;
    const preview = video.current;
    if (!preview) return;
    let live = true, last = '';
    let stream: MediaStream | undefined, timer: ReturnType<typeof setTimeout> | undefined;
    const release = () => {
      if (timer !== undefined) clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
      if (preview.srcObject === stream) preview.srcObject = null;
    };
    const failed = (message: string) => {
      live = false;
      release();
      setCamera(false);
      setCameraReady(false);
      setProblem(message);
    };
    void (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) { failed('Camera access requires HTTPS or localhost. Open the secure ITOS website or type the barcode number.'); return; }
        const { createCameraDecoder } = await import('./camera-decoder');
        if (!live) return;
        const decode = createCameraDecoder();
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
        if (!live) { release(); return; }
        preview.srcObject = stream;
        await preview.play();
        if (!live) { release(); return; }
        setCameraReady(true);
        // Prefer continuous autofocus if the selected camera exposes it.
        const track = stream.getVideoTracks()[0];
        const capabilities = track?.getCapabilities?.() as (MediaTrackCapabilities & { focusMode?: string[] }) | undefined;
        if (capabilities?.focusMode?.includes('continuous')) void track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] }).catch(() => {});
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) { failed('The camera image could not be read. Try a different browser or enter the number printed below the barcode.'); return; }
        const frame = () => {
          if (!live) return;
          try {
            if (preview.readyState >= 2 && preview.videoWidth && preview.videoHeight) {
              // Preserve the camera resolution; avoid stretching or cropping away the quiet zones.
              const scale = Math.min(1, 1920 / Math.max(preview.videoWidth, preview.videoHeight));
              const width = Math.round(preview.videoWidth * scale), height = Math.round(preview.videoHeight * scale);
              if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
              context.drawImage(preview, 0, 0, width, height);
              const code = decode(context.getImageData(0, 0, width, height).data, width, height);
              if (code && code !== last) {
                last = code;
                if (latest.current(code)) { live = false; release(); setCamera(false); setCameraReady(false); return; }
              } else if (!code) last = '';
            }
            timer = setTimeout(frame, 180);
          } catch { failed('The camera scanner stopped unexpectedly. Please reopen it or enter the barcode number.'); }
        };
        frame();
      } catch (e) {
        if (!live) return;
        const name = e instanceof Error ? e.name : '';
        failed(name === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access in your browser and try again.' : name === 'NotFoundError' ? 'No camera was found. Connect a camera or type the barcode number.' : 'The camera could not start. Check whether another app is using it, or type the code.');
      }
    })();
    return () => { live = false; release(); };
  }, [camera]);

  return (
    <Panel>
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); setProblem(''); if (text.trim()) open(text); }}>
        <div className="relative min-w-[13rem] flex-1"><ScanBarcode className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><Input ref={input} autoComplete="off" spellCheck={false} aria-label="Barcode or serial number" placeholder="Scan or type a code" value={text} onChange={(e) => setText(e.target.value)} className="pl-9" /></div>
        <Button type="submit" disabled={!text.trim()}>Open</Button>
        <Button type="button" variant="outline" onClick={() => { setProblem(''); setCameraReady(false); setCamera(!camera); }}><Camera aria-hidden="true" />{camera ? 'Close camera' : 'Use camera'}</Button>
      </form>
      {problem && <div className="mt-3"><Problem>{problem}</Problem></div>}
      {camera && <div className="mt-4 space-y-2">
        <div className="relative mx-auto max-w-2xl overflow-hidden rounded-lg bg-black"><video ref={video} muted playsInline autoPlay className="aspect-video w-full object-contain" /><span aria-hidden="true" className="absolute inset-x-[10%] top-1/2 h-0.5 -translate-y-1/2 bg-destructive" /></div>
        <p className="text-center text-sm text-muted-foreground" role="status">{cameraReady ? 'Hold the barcode horizontally across the red line. Move closer until all the bars and both white margins are clear.' : 'Starting camera…'}</p>
      </div>}
    </Panel>
  );
}

const cardOf = (p: PieceRow): CardData => ({ code: String(p.barcode), name: p.name, serial: p.serial, boughtOn: p.boughtOn, warrantyExpiry: p.warrantyExpiry });
const PAGE = 40;

/** A checkbox that can also be half ticked. */
function Tick({ some, all, label, onChange }: { some: boolean; all: boolean; label: string; onChange: (on: boolean) => void }) {
  return <input type="checkbox" aria-label={label} checked={all} ref={(el) => { if (el) el.indeterminate = some && !all; }} onChange={() => onChange(!all)} className="h-4 w-4 shrink-0 cursor-pointer accent-[hsl(var(--highlight))]" />;
}

export default function Barcodes() {
  const [params] = useSearchParams();
  const q = usePieces();
  const { print, sheet, printing } = usePrinter();
  const [style, setStyle] = useCardStyle();
  const [text, setText] = useState(''), [type, setType] = useState(params.get('type') ?? ''), [only, setOnly] = useState(params.get('item') ?? '');
  const [picked, setPicked] = useState<Set<string>>(new Set()), [open, setOpen] = useState<string | null>(null), [shown, setShown] = useState(PAGE);
  const [step, setStep] = useState<{ done: number; of: number } | null>(null);
  const stop = useRef(false);
  useEffect(() => () => { stop.current = true; }, []);

  const every = useMemo(() => q.data ?? [], [q.data]);
  const types = useMemo(() => [...new Set(every.map((p) => p.type))].sort(), [every]);
  const words = text.trim().toLowerCase();
  const list = useMemo(() => every.filter((p) => (!only || p.assetId === only) && (!type || p.type === type) && (!words || `${p.name} ${p.type} ${p.barcode} ${p.code ?? ''} ${p.serial ?? ''} ${p.holder ?? ''} ${p.insideHolder ?? ''} ${p.inside ?? ''} ${p.company ?? ''}`.toLowerCase().includes(words))), [every, only, type, words]);
  const items = useMemo(() => { const m = new Map<string, PieceRow[]>(); for (const p of list) m.set(p.assetId, [...(m.get(p.assetId) ?? []), p]); return [...m.values()]; }, [list]);
  if (!q.data) return <Wait q={q} />;

  const chosen = every.filter((p) => picked.has(p.id)), work = chosen.length ? chosen : list;
  const set = (units: PieceRow[], on: boolean) => setPicked((now) => { const next = new Set(now); for (const u of units) if (on) next.add(u.id); else next.delete(u.id); return next; });
  const filter = (change: () => void) => { change(); setShown(PAGE); };
  const sample = cardOf(chosen[0] ?? list[0] ?? every[0] ?? ({ barcode: 10000001, name: 'Item name', serial: null } as PieceRow));
  const what = chosen.length ? `selected (${chosen.length})` : `${list.length === every.length ? 'all' : 'these'} (${list.length})`;

  async function download() {
    stop.current = false;
    try {
      if (work.length === 1) return await savePng(cardOf(work[0]), style);
      setStep({ done: 0, of: work.length });
      await saveZip(work.map(cardOf), style, `ITOS ${style.kind === 'qr' ? 'QR codes' : 'barcodes'} ${today()}`, (done) => { setStep({ done, of: work.length }); return !stop.current; });
      toast.add({ title: 'ZIP downloaded', description: `${count(work.length, 'card')} inside.`, type: 'success' });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast.add({ title: 'Not downloaded', description: (e as Error).message, type: 'error' });
    } finally { setStep(null); }
  }

  return (
    <Page>
      <Head title="Barcodes" description="Scan a barcode or QR code to open its full asset or PC details." actions={<>
        <Button variant="outline" disabled={!work.length || Boolean(step)} loading={printing} onClick={() => print(<div style={{ display: 'grid', gridTemplateColumns: `repeat(${style.kind === 'qr' ? 2 : 1}, ${labelFor(style.kind).w}mm)`, justifyContent: 'center' }}>{work.map((p) => <CardArt key={p.id} print size={labelFor(style.kind)} card={cardOf(p)} style={style} />)}</div>, 'A4', '9mm 0')}><Printer aria-hidden="true" />Print labels</Button>
        <Button disabled={!work.length || Boolean(step)} onClick={() => void download()}><Download aria-hidden="true" />Download {what}</Button>
      </>} />
      {step && <div className="flex items-center gap-4 rounded-xl border border-border bg-card px-5 py-3 shadow-card"><div className="min-w-0 flex-1"><p role="status" className="text-sm font-medium text-foreground">Making cards, {step.done} of {step.of}</p><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-highlight transition-[width]" style={{ width: `${(step.done / step.of) * 100}%` }} /></div></div><Button size="sm" variant="outline" onClick={() => { stop.current = true; }}>Stop</Button></div>}
      <Scanner pieces={q.data} />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section className="min-w-0 rounded-xl border border-border bg-card shadow-card" aria-label="Assets">
          <div className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)]">
            <Find label="Search item, code or person" value={text} onChange={(v) => filter(() => setText(v))} />
            <select aria-label="Category" value={type} onChange={(e) => filter(() => setType(e.target.value))} className={SELECT}><option value="">All categories</option>{types.map((t) => <option key={t} value={t}>{sentence(t)}</option>)}</select>
          </div>
          <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 border-y border-border px-4 py-2 text-sm">
            <Tick label="Select all" some={list.some((p) => picked.has(p.id))} all={list.length > 0 && list.every((p) => picked.has(p.id))} onChange={(on) => set(list, on)} />
            <span className="font-medium text-foreground">{chosen.length ? `${chosen.length} selected` : count(list.length, 'barcode')}</span>
            {only && <button type="button" onClick={() => filter(() => setOnly(''))} className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground">One item only<X className="h-3.5 w-3.5" aria-label="Show every item" /></button>}
            {chosen.length > 0 && <button type="button" onClick={() => setPicked(new Set())} className="ml-auto text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">Clear</button>}
          </div>
          {items.length ? <ul className="divide-y divide-border">{items.slice(0, shown).map((units) => {
            const a = units[0], one = units.length === 1, wide = open === a.assetId || (only !== '' && !one);
            return (
              <li key={a.assetId}>
                <div className="flex items-center gap-3 px-4 py-2.5">
                  <Tick label={`Select ${a.name}`} some={units.some((u) => picked.has(u.id))} all={units.every((u) => picked.has(u.id))} onChange={(on) => set(units, on)} />
                  <Thumb url={a.imageUrl} type={a.type} name={a.name} />
                  {one ? <Link to={pieceDetailPath(a)} className="min-w-0 flex-1 underline-offset-4 hover:underline"><span className="block truncate text-sm font-medium text-foreground">{a.name}</span><span className="block truncate text-xs text-muted-foreground">{[a.barcode, a.code ?? a.serial].filter(Boolean).join(' · ')}</span></Link> : <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-foreground">{a.name}</span><span className="block truncate text-xs text-muted-foreground">{count(units.length, 'unit')}</span></span>}
                  {one ? <Link to={pieceDetailPath(a)} className="whitespace-nowrap text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">View details</Link>
                    : <Button size="sm" variant="ghost" aria-expanded={wide} aria-label={`Units of ${a.name}`} onClick={() => setOpen(wide ? null : a.assetId)}><ChevronDown className={cn('transition-transform', wide && 'rotate-180')} aria-hidden="true" /></Button>}
                </div>
                {!one && wide && <ul className="grid gap-x-4 border-t border-border bg-muted/30 px-4 py-2 sm:grid-cols-2">{units.map((u) => (
                  <li key={u.id} className="flex items-center gap-3 py-1.5 text-sm"><Tick label={`Select ${u.barcode}`} some={false} all={picked.has(u.id)} onChange={(on) => set([u], on)} /><Link to={pieceDetailPath(u)} className="truncate font-medium text-foreground underline-offset-4 hover:underline">{u.barcode}</Link><span className="ml-auto truncate text-xs text-muted-foreground">{[u.code ?? u.serial, u.holder ?? u.insideHolder ?? u.inside ?? STATUS[u.status].label].filter(Boolean).join(' · ')}</span></li>))}</ul>}
              </li>);
          })}</ul> : <Nothing>No barcode matches.</Nothing>}
          {items.length > shown && <div className="border-t border-border p-3"><Button variant="ghost" className="w-full" onClick={() => setShown(shown + PAGE)}>Show more</Button></div>}
        </section>
        <div className="min-w-0 space-y-6">
          <Panel title="Card"><div className="mb-5 overflow-hidden rounded-lg border border-border"><CardArt card={sample} style={style} /></div><CardControls style={style} onChange={setStyle} card={sample} /></Panel>
        </div>
      </div>
      {sheet}
    </Page>
  );
}
