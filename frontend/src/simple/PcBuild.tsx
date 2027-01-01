import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Barcode, Check, Plus, Power, RotateCcw, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SystemRecord } from '@/services/api/asset.api';
import { Button } from '@/components/ui/button';
import { request, sendFile, useAct, useAny, useMeta, usePieces, type PieceRow } from './api';
import { AREA, Drop, Field, Find, Head, LinkButton, Nothing, Page, Panel, PersonPick, Pick, Problem, Text, Thumb, Wait } from './kit';
import { count, sentence } from './look';
import { buildGroups, buildStock, computerOf, DESK_SLOTS, drawn, insideOf, partsOf, PC_SLOTS, slotOf, SLOTS, specsFrom, usePcs, workstationCategories, type PcRow, type SlotId } from './pc';
import { PcScene, type ComputerPart } from './PcScene';
import { WorkstationEquipment } from './WorkstationEquipment';

/** The dark stage behind the drawing. It stays dark in both themes, so the light parts stand out. */
export function Stage({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('relative overflow-hidden rounded-xl border border-border bg-[#16171f] [background-image:radial-gradient(#ffffff14_1px,transparent_1px)] [background-size:22px_22px]', className)}>{children}</div>;
}

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const partOf = (u: PieceRow, slot: SlotId): ComputerPart => ({ key: u.id, unitId: u.id, assetId: u.assetId, slot, name: u.name, type: u.type, serial: u.serial, code: u.code });

/** The chosen item flies from its row to its place in the PC. */
async function fly(from: Element | null, stage: HTMLElement | null, slot: SlotId) {
  const target = stage?.querySelector(`[data-slot="${slot}"]`) ?? stage;
  if (!from || !target || calm()) return;
  const a = from.getBoundingClientRect(), b = target.getBoundingClientRect();
  const copy = from.cloneNode(true) as HTMLElement;
  Object.assign(copy.style, { position: 'fixed', left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px`, margin: '0', zIndex: '60', pointerEvents: 'none' });
  copy.setAttribute('aria-hidden', 'true');
  document.body.append(copy);
  const x = b.left + b.width / 2 - a.left - a.width / 2, y = b.top + b.height / 2 - a.top - a.height / 2;
  try {
    await copy.animate([
      { transform: 'none', opacity: 1 },
      { transform: `translate(${x * 0.45}px, ${y * 0.45 - 70}px) scale(1.7)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${x}px, ${y}px) scale(1.1)`, opacity: 0.2 },
    ], { duration: 520, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' }).finished;
  } catch { /* the page changed */ } finally { copy.remove(); }
}

type Kind = 'pc' | 'desk';
interface Saved { id: string; tag: string; barcode?: number }
interface BuilderProps { kind: Kind; units: PieceRow[]; pcs: PcRow[]; saved?: { id: string; name: string; tag: string; employeeId?: string | null; person?: { id: string; name: string } | null; parts: ComputerPart[] } }

function Builder({ kind, units, pcs, saved }: BuilderProps) {
  const meta = useMeta();
  const [params] = useSearchParams();
  const desk = kind === 'desk';
  const start = useMemo(() => saved?.parts.filter((p) => p.unitId) ?? [], [saved]);
  // A desk has a PC or a laptop. The other one is set aside, in case they switch back.
  const [computer, setComputer] = useState<'pc' | 'laptop'>(() => (saved ? computerOf(saved.parts) : 'pc'));
  const aside = useRef<ComputerPart[]>([]);
  const slots = useMemo(() => (desk ? DESK_SLOTS.filter((s) => s.id === computer || !['pc', 'laptop'].includes(s.id)) : PC_SLOTS), [desk, computer]);
  const asked = useMemo(() => units.find((u) => u.id === params.get('pc') && u.status === 'AVAILABLE'), [units, params]);
  const [parts, setParts] = useState<ComputerPart[]>(() => (saved || !desk || !asked ? start : [partOf(asked, 'pc')]));
  const [active, setActive] = useState<SlotId>(slots[0].id);
  const [filter, setFilter] = useState('');
  const [step, setStep] = useState<'parts' | 'details'>('parts');
  const [text, setText] = useState(''), [note, setNote] = useState('');
  const [name, setName] = useState(saved?.name ?? ''), [serial, setSerial] = useState(''), [tag, setTag] = useState(''), [company, setCompany] = useState(''), [os, setOs] = useState(''), [notes, setNotes] = useState('');
  const [image, setImage] = useState<File | null>(null);
  const [person, setPerson] = useState(saved ? (saved.employeeId ?? saved.person?.id ?? '') : (params.get('person') ?? ''));
  const [over, setOver] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const incoming = useRef(new Set<string>());
  const desks = useAny<(SystemRecord & { employeeId?: string | null })[]>(desk && !saved ? '/systems' : null);

  const who = meta.data?.people.find((p) => p.id === person) ?? saved?.person ?? null;
  const title = name.trim() || (desk && who ? `${who.name.split(' ')[0]}'s workstation` : '');
  const other = desk && !saved && person ? desks.data?.find((d) => d.employeeId === person) : undefined;
  const used = (id: SlotId) => parts.filter((p) => p.slot === id).length;
  const free = useMemo(() => buildStock(units, start, desk), [units, start, desk]);
  const categories = useMemo(() => workstationCategories(meta.data?.types ?? [], units), [meta.data?.types, units]);
  const selectedCategory = desk ? categories.find((category) => filter === `category:${category.id}`) : undefined;
  const quickSlot = desk ? (filter.startsWith('slot:') ? filter.slice(5) as SlotId : undefined) : active;
  const filterLabel = selectedCategory ? sentence(selectedCategory.name) : quickSlot ? slotOf(quickSlot).label : 'All items';
  const words = text.trim().toLowerCase();
  const groups = useMemo(() => buildGroups(free, parts, { search: words, slot: quickSlot, category: selectedCategory }), [free, parts, words, quickSlot, selectedCategory]);
  const selectSlot = (id: SlotId) => { setText(''); setActive(id); if (desk) setFilter(`slot:${id}`); };

  async function add(unit: PieceRow, to: SlotId, from: Element | null) {
    const place = slotOf(to);
    if (incoming.current.has(unit.id)) return;
    if (place.max > 1 && used(to) >= place.max) { setNote(`${place.label}: ${place.max} is the most. Remove one first.`); return; }
    incoming.current.add(unit.id);
    const isComputer = desk && (to === 'pc' || to === 'laptop');
    if (isComputer && to !== computer) choose(to, false);
    setActive(to);
    await fly(from, stage.current, to);
    incoming.current.delete(unit.id);
    if (isComputer) setComputer(to);
    setParts((now) => {
      if (now.some((p) => p.unitId === unit.id) || (place.max > 1 && now.filter((p) => p.slot === to).length >= place.max)) return now;
      return [...(isComputer ? now.filter((p) => p.slot !== 'pc' && p.slot !== 'laptop') : place.max === 1 ? now.filter((p) => p.slot !== to) : now), partOf(unit, to)];
    });
    setNote(`${unit.name} added`);
  }
  function choose(next: 'pc' | 'laptop', browse = true) {
    if (next === computer) { if (browse) selectSlot(next); return; }
    const back = aside.current;
    aside.current = parts.filter((p) => p.slot === computer);
    setParts([...back, ...parts.filter((p) => p.slot !== computer)]);
    setComputer(next); setActive(next); setNote('');
    if (browse) selectSlot(next);
  }
  const remove = (key: string) => setParts((now) => now.filter((p) => p.key !== key));
  const removeTransferred = (unitId: string) => {
    setParts((now) => now.filter((p) => p.unitId !== unitId));
    aside.current = aside.current.filter((p) => p.unitId !== unitId);
  };
  const swap = (key: string, unit: PieceRow) => setParts((now) => now.map((p) => (p.key === key ? partOf(unit, p.slot) : p)));

  const save = useAct(async (): Promise<Saved & { imageFailed?: boolean }> => {
    const unitIds = parts.map((p) => p.unitId!), specs = specsFrom(parts, start);
    if (saved) { await request('PUT', `/simple/${desk ? 'workstations' : 'pcs'}/${saved.id}/parts`, { unitIds, specs }); return { id: saved.id, tag: saved.tag }; }
    if (desk) return request<Saved>('POST', '/simple/workstations', { employeeId: person, name: title, unitIds, specs, notes: notes.trim() || undefined });
    const pc = await request<Saved & { assetId: string }>('POST', '/simple/pcs', { name: title, unitIds, specs, tag: tag.trim() || undefined, serialNumber: serial.trim() || undefined, operatingSystem: os.trim() || undefined, organisationId: company || undefined, notes: notes.trim() || undefined });
    // The PC is saved by now, so an image that fails to upload must not look like a failed build.
    const imageFailed = image ? await sendFile(`/assets/${pc.assetId}/image`, image).then(() => false, () => true) : false;
    return { ...pc, imageFailed };
  });
  const done = save.data;
  const submit = () => save.mutate(undefined, { onSuccess: () => stage.current?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'center' }) });
  const again = () => { save.reset(); aside.current = []; setParts([]); setName(''); setSerial(''); setTag(''); setOs(''); setNotes(''); setNote(''); setImage(null); setPerson(''); setStep('parts'); setActive(slots[0].id); setFilter(''); };
  const changed = !saved || parts.length !== start.length || parts.some((p) => !start.some((s) => s.unitId === p.unitId));
  const base = desk ? '/workstations' : '/pcs', back = saved ? { to: `${base}/${saved.id}`, label: saved.name } : { to: base, label: desk ? 'Workstations' : 'PCs' };
  const bar = desk ? slots.filter((s) => s.id !== 'extra') : slots;
  const thing = desk ? 'item' : 'part';
  const orderedParts = SLOTS.flatMap((s) => parts.filter((p) => p.slot === s.id)).map((p) => desk ? { ...p, assignmentId: start.find((s) => s.unitId === p.unitId)?.assignmentId } : p);
  const resetParts = !saved && parts.length > 0 && <Button size="sm" variant="ghost" onClick={() => { setParts([]); setNote(''); setActive(slots[0].id); setFilter(''); }}><RotateCcw aria-hidden="true" />{desk ? 'Clear linked items' : 'Start over'}</Button>;
  const renderPart = (p: ComputerPart, transfer?: ReactNode) => {
    const choices = free.filter((f) => f.unit.assetId === p.assetId && (f.unit.id === p.unitId || !parts.some((x) => x.unitId === f.unit.id))).map((f) => f.unit);
    const code = (u: { serial: string | null; code: string | null }) => u.serial ?? u.code ?? 'No serial number';
    return (
      <li key={`workstation:${p.key}`} className="flex min-w-0 items-center gap-3 px-3 py-2"><Thumb type={p.type} name={p.name} className="h-8 w-8" />
        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-foreground">{p.name}</span>
          {desk && <span className="block truncate text-xs text-muted-foreground">{sentence(p.type)} · Workstation</span>}
          {choices.length > 1 ? <select aria-label={`Unit of ${p.name}`} value={p.unitId ?? ''} onChange={(e) => { const u = choices.find((c) => c.id === e.target.value); if (u) swap(p.key, u); }} className="-ml-1 mt-0.5 max-w-full cursor-pointer rounded bg-transparent py-0.5 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">{choices.map((c) => <option key={c.id} value={c.id}>{code(c)}</option>)}</select> : <span className="block truncate text-xs text-muted-foreground">{code(p)}</span>}</span>
        {transfer}
        <Button size="sm" variant="ghost" aria-label={`Remove ${p.name}`} title={saved && desk ? 'Remove from this build; save items to return to inventory' : 'Remove item'} onClick={() => remove(p.key)}><X aria-hidden="true" /></Button>
      </li>
    );
  };

  return (
    <Page>
      <Head title={saved ? `Change ${thing}s` : desk ? 'Build a workstation' : 'Build a PC'} back={done ? undefined : back} />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
        <div className="min-w-0">
          <Stage className={cn('transition-shadow', over && 'ring-2 ring-highlight')}>
            <div ref={stage} onDragOver={(e) => { if (e.dataTransfer.types.includes('text/itos-part')) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)}
              onDrop={(e) => { e.preventDefault(); setOver(false); const hit = free.find((f) => f.unit.id === e.dataTransfer.getData('text/itos-part')); if (hit) void add(hit.unit, hit.slot, null); }}>
              <PcScene kind={kind} computer={computer} parts={desk ? drawn(parts, pcs) : parts} name={title} tag={done?.tag ?? saved?.tag} on={Boolean(done)} active={done || step === 'details' ? undefined : desk ? (words ? undefined : quickSlot) : active} onSlot={done ? undefined : (id) => { setStep('parts'); selectSlot(id); }} />
            </div>
            <p role="status" className={!desk && / added$/.test(note) ? 'sr-only' : 'absolute left-4 top-3 max-w-[70%] truncate text-xs font-medium text-[#d7d7d7]'}>{done ? '' : note || (parts.length ? '' : desk ? `Start with a ${computer === 'pc' ? 'PC' : 'laptop'}, or tap any outline` : 'Start with a cabinet, or tap any outline')}</p>
          </Stage>
          <div className="mt-3 flex items-center gap-3" aria-label={`${bar.filter((s) => used(s.id)).length} of ${bar.length} main ${thing}s added`} role="img">
            {bar.map((s) => <span key={s.id} title={s.label} className={cn('h-1.5 flex-1 rounded-full transition-colors duration-500', used(s.id) ? 'bg-highlight' : 'bg-muted')} />)}
          </div>
        </div>

        {done ? (
          <Panel><div role="status">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-success-muted text-success-strong"><Check className="h-6 w-6" aria-hidden="true" /></span>
            <h2 className="mt-4 text-xl font-semibold tracking-tight text-foreground">{saved ? `${saved.name} is updated` : `${title} is ready`}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{[done.tag, count(parts.length, thing), desk && who?.name].filter(Boolean).join(' · ')}</p></div>
            {done.imageFailed && <div className="mt-4"><Problem>The image was not uploaded. Add it from the PC page.</Problem></div>}
            <div className="mt-6 flex flex-wrap gap-2">
              <LinkButton variant="default" to={`${base}/${done.id}`}>{desk ? 'Open workstation' : 'Open PC'}</LinkButton>
              {!desk && !saved && <LinkButton icon={Barcode} to={`/cards/${done.barcode ?? encodeURIComponent(done.tag)}/print`}>Barcode</LinkButton>}
              {!saved && <Button variant="outline" onClick={again}><Plus aria-hidden="true" />Build another</Button>}
            </div>
          </Panel>
        ) : step === 'parts' ? (
          <div className="min-w-0 space-y-4 lg:row-span-2">
            {desk && <Panel>{saved ? <p className="text-sm text-muted-foreground">For <span className="font-medium text-foreground">{saved.person?.name ?? 'no one yet'}</span></p> : <div className="space-y-4">
              <PersonPick label="Employee" value={person} onChange={setPerson} />
              {other && <p className="text-xs text-muted-foreground">Already has <Link to={`/workstations/${other.id}`} className="font-medium text-foreground underline underline-offset-4">{other.name}</Link>.</p>}
              <Text label="Workstation name" maxLength={255} value={name} onChange={setName} placeholder={title || "For example: Priya's workstation"} />
            </div>}</Panel>}
            <Panel>
              {desk && <div role="radiogroup" aria-label="Computer" className="mb-4 grid grid-cols-2 gap-2">{DESK_SLOTS.slice(0, 2).map((s) => (
                <button key={s.id} type="button" role="radio" aria-checked={computer === s.id} onClick={() => choose(s.id as 'pc' | 'laptop')} className={cn('flex h-12 items-center justify-center gap-2 rounded-lg border text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring', computer === s.id ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-foreground hover:bg-muted/40')}><s.icon className="h-5 w-5" strokeWidth={1.7} aria-hidden="true" />{s.label}</button>))}</div>}
              <div role="group" aria-label={desk ? 'Item' : 'Part'} className={cn('grid gap-2', desk ? 'grid-cols-5' : 'grid-cols-4')}>{slots.map((s) => { const n = used(s.id); return (
                <button key={s.id} type="button" aria-pressed={quickSlot === s.id && !words} onClick={() => selectSlot(s.id)} className={cn('relative flex min-h-[4.25rem] flex-col items-center justify-center gap-1.5 rounded-lg border px-0.5 py-2 text-center text-[0.6875rem] font-medium leading-tight text-foreground outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring', !desk && 'sm:text-xs', quickSlot === s.id && !words ? 'border-highlight ring-1 ring-highlight' : 'border-border hover:bg-muted/40')}>
                  <s.icon className="h-5 w-5" strokeWidth={1.7} aria-hidden="true" />{s.label}
                  {n > 0 && <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-success-strong px-1 text-[0.625rem] font-semibold text-background">{s.max > 1 ? n : <Check className="h-3 w-3" aria-label="Added" />}</span>}
                </button>); })}</div>
              <div className="mt-4 space-y-3">
                {desk && <Pick label="Category" value={filter} onChange={setFilter} empty="All categories" options={[
                  ...(quickSlot ? [{ id: `slot:${quickSlot}`, name: `${slotOf(quickSlot).label} (quick filter)` }] : []),
                  ...categories.map((category) => ({ id: `category:${category.id}`, name: sentence(category.name) })),
                ]} />}
                <Find label={selectedCategory ? `Search ${selectedCategory.name}` : `Search all ${thing}s in stock`} value={text} onChange={setText} />
              </div>
              <ul className="-mx-2 mt-3 max-h-[19rem] overflow-y-auto" aria-label={words ? `Matching ${thing}s` : `${filterLabel} in stock`}>{groups.map(({ asset, slot: to, left }) => {
                const pc = to === 'pc' && pcs.find((x) => x.unitId === asset.id);
                const switching = desk && (to === 'pc' || to === 'laptop') && to !== computer;
                return (
                  <li key={asset.assetId} draggable={left.length > 0} onDragStart={(e) => { e.dataTransfer.setData('text/itos-part', left[0].id); e.dataTransfer.effectAllowed = 'copy'; }} className={cn('flex items-center gap-3 rounded-lg px-2 py-2', left.length ? 'cursor-grab hover:bg-muted/50 active:cursor-grabbing' : 'opacity-50')}>
                    <span data-fly className="shrink-0 rounded-lg bg-card"><Thumb url={asset.imageUrl} type={asset.type} name={asset.name} className="h-10 w-10 text-foreground" /></span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-foreground">{asset.name}</span><span className="block truncate text-xs text-muted-foreground">{!left.length ? 'All used here' : pc ? `${pc.tag} · ${count(pc.parts.length, 'part')}` : `${left.length} in stock`}</span></span>
                    <Button size="sm" variant="outline" disabled={!left.length} aria-label={`${switching ? 'Switch computer and add' : 'Add'} ${asset.name}`} onClick={(e) => void add(left[0], to, e.currentTarget.closest('li')!.querySelector('[data-fly]'))}><Plus aria-hidden="true" />{switching ? 'Switch & add' : 'Add'}</Button>
                  </li>);
              })}</ul>
              {!groups.length && <Nothing>{words ? `No ${thing} matches.` : !quickSlot && !selectedCategory ? `No ${thing}s in stock.` : `No ${filterLabel} in stock.`}</Nothing>}
              {desk && !words && (quickSlot === 'pc' || (!filter && computer === 'pc') || selectedCategory?.name.trim().toLowerCase() === 'desktop pc') && <LinkButton to="/pcs/build" icon={Plus} size="sm">Build a new PC</LinkButton>}
            </Panel>
            <Problem>{saved || desk ? save.error?.message : undefined}</Problem>
            {saved ? <Button className="w-full" loading={save.isPending} disabled={(!desk && !parts.length) || !changed} onClick={submit}><Check aria-hidden="true" />Save {thing}s</Button>
              : desk ? <Button className="w-full" loading={save.isPending} disabled={!parts.length || !person || !title} onClick={submit}><Power aria-hidden="true" />Build workstation</Button>
                : <Button className="w-full" disabled={!parts.length} onClick={() => { setStep('details'); setNote(''); stage.current?.scrollIntoView({ block: 'nearest' }); }}>Next: name your PC</Button>}
          </div>
        ) : (
          <div className="min-w-0 lg:row-span-2"><Panel title="Name your PC"><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <Text label="PC name" required autoFocus maxLength={255} value={name} onChange={setName} placeholder="For example: Design PC 1" className="h-12 text-base font-semibold" />
            <div className="grid gap-4 sm:grid-cols-2">
              <Text label="Serial number" hint="optional" maxLength={255} value={serial} onChange={setSerial} />
              <Text label="PC tag" hint="optional" maxLength={100} value={tag} onChange={setTag} placeholder="Made for you" />
              <Pick label="Company" value={company} onChange={setCompany} empty="No company" options={meta.data?.companies ?? []} />
              <Text label="Operating system" maxLength={255} value={os} onChange={setOs} placeholder="Windows 11 Pro" />
            </div>
            <Drop label="Image" note="JPG or PNG" file={image} onFile={setImage} />
            <Field label="Notes" hint="optional">{(id) => <textarea id={id} rows={2} maxLength={5000} value={notes} onChange={(e) => setNotes(e.target.value)} className={AREA} />}</Field>
            <p className="text-xs text-muted-foreground">{count(parts.length, 'part')} will leave stock. The PC gets its own barcode.</p>
            <Problem>{save.error?.message}</Problem>
            <div className="flex flex-wrap justify-between gap-2"><Button type="button" variant="outline" disabled={save.isPending} onClick={() => setStep('parts')}>Back to parts</Button><Button type="submit" loading={save.isPending} disabled={!name.trim()}><Power aria-hidden="true" />Build and switch on</Button></div>
          </form></Panel></div>
        )}
        {!done && step === 'parts' && (parts.length > 0 || (desk && (person || saved))) && (desk
          ? <WorkstationEquipment parts={[...orderedParts, ...(saved?.parts.filter((p) => p.assetId && !p.unitId) ?? [])]} systemId={saved?.id} employeeId={person} linkedUnitIds={start.map((p) => p.unitId)} compact renderPart={renderPart} onLinkedChanged={removeTransferred} action={resetParts} />
          : <Panel title={count(parts.length, thing)} flush action={resetParts}>
              <ul className="grid border-t border-border px-2 py-2 sm:grid-cols-2">{orderedParts.map((p) => renderPart(p))}</ul>
            </Panel>)}
      </div>
    </Page>
  );
}

export default function PcBuild() {
  const { id } = useParams();
  const units = usePieces(), pcs = usePcs();
  if (!units.data) return <Wait q={units} />;
  if (!pcs.data) return <Wait q={pcs} />;
  const pc = id ? pcs.data.find((x) => x.id === id) : undefined;
  if (id && !pc) return <Page><Head title="PC not found" back={{ to: '/pcs', label: 'PCs' }} /></Page>;
  return <Builder key={id ?? 'new'} kind="pc" units={units.data} pcs={pcs.data} saved={pc && { id: pc.id, name: pc.name, tag: pc.tag, parts: insideOf(pc) }} />;
}

export function WorkstationBuild() {
  const { id } = useParams();
  const units = usePieces(), pcs = usePcs();
  const q = useAny<SystemRecord & { employee?: { id: string; name: string } | null }>(id ? `/systems/${id}` : null);
  if (!units.data) return <Wait q={units} />;
  if (!pcs.data) return <Wait q={pcs} />;
  if (id && !q.data) return <Wait q={q} />;
  return <Builder key={id ?? 'new'} kind="desk" units={units.data} pcs={pcs.data} saved={q.data && { id: q.data.id, name: q.data.name, tag: q.data.systemTag, employeeId: q.data.employeeId, person: q.data.employee, parts: partsOf(q.data) }} />;
}
