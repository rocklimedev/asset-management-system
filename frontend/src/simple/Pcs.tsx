import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ImagePlus, Monitor, PackageOpen, Pencil, Plus, Power, Trash2, Undo2, UserPlus, Wrench } from 'lucide-react';
import type { SystemRecord } from '@/services/api/asset.api';
import type { SystemWithOrganisation } from '@/types/systems';
import { getWorkstationIdentity } from '@/types/systems';
import { AssignSystemModal } from '@/components/systems/AssignSystemModal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { request, sendFile, useAct, useAny, useMeta } from './api';
import { CardArt, useCardStyle } from './CardArt';
import { WorkstationEquipment } from './WorkstationEquipment';
import { AREA, Ask, Box, Facts, Field, Find, Foot, Head, LinkButton, Nothing, Page, Panel, Pick, Problem, STATUS, Text, Thumb, Wait } from './kit';
import { count, day } from './look';
import { computerOf, drawn, insideOf, partsOf, slotOf, usePcs, type PcRow } from './pc';
import { Stage } from './PcBuild';
import { PcScene, type ComputerPart } from './PcScene';

const GRID = 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3';
const CARD = 'group block h-full overflow-hidden rounded-xl border border-border bg-card outline-none transition-colors hover:border-input focus-visible:ring-2 focus-visible:ring-ring';

function PowerButton({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return <button type="button" aria-pressed={on} aria-label={on ? 'Switch off' : 'Switch on'} title={on ? 'Switch off' : 'Switch on'} onClick={() => onChange(!on)} className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full border border-[#6b6d80] text-white outline-none transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-highlight sm:right-4 sm:top-4 sm:h-10 sm:w-10"><Power className={on ? 'h-5 w-5 text-highlight' : 'h-5 w-5'} aria-hidden="true" /></button>;
}

function PartList({ parts, title, description, empty }: { parts: ComputerPart[]; title: string; description?: string; empty: string }) {
  return (
    <Panel title={title} description={description} flush>{parts.length ? <ul className="grid border-t border-border py-2 md:grid-cols-2">{parts.map((p) => {
      const body = <><Thumb type={p.type ?? slotOf(p.slot).label} name={p.name} /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-foreground">{p.name}</span><span className="block truncate text-xs text-muted-foreground">{p.type ?? slotOf(p.slot).label}</span></span><span className="max-w-[45%] truncate text-right text-xs tabular-nums text-muted-foreground">{p.assetId ? p.serial ?? p.code ?? 'No serial number' : 'From the record'}</span></>;
      const box = 'flex items-center gap-3 px-5 py-3';
      return <li key={p.key}>{p.assetId ? <Link to={`/items/${p.assetId}${p.unitId ? `?piece=${p.unitId}` : ''}`} className={`${box} outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring`}>{body}</Link> : <div className={box}>{body}</div>}</li>;
    })}</ul> : <Nothing>{empty}</Nothing>}</Panel>
  );
}

// ---------------------------------------------------------------------- PCs

export function Pcs() {
  const q = usePcs();
  const [text, setText] = useState('');
  if (!q.data) return <Wait q={q} />;
  const t = text.trim().toLowerCase();
  const list = q.data.filter((p) => !t || [p.name, p.tag, p.barcode, p.serial, p.holder?.name, p.company, p.workstation?.name, ...p.parts.flatMap((x) => [x.name, x.serial])].join(' ').toLowerCase().includes(t));
  return (
    <Page>
      <Head title="PCs" description="The CPU units you have built. Each one has its own barcode." actions={<LinkButton to="/pcs/build" variant="default" icon={Plus}>Build a PC</LinkButton>} />
      {q.data.length > 0 && <div className="max-w-md"><Find label="Search PC, part or serial number" value={text} onChange={setText} /></div>}
      {list.length ? <ul className={GRID}>{list.map((p) => (
        <li key={p.id}><Link to={`/pcs/${p.id}`} className={CARD}>
          {p.imageUrl ? <div className="flex aspect-[788/532] items-center justify-center overflow-hidden border-b border-border bg-white"><img src={p.imageUrl} alt="" loading="lazy" className="h-full w-full object-contain transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transform-none" /></div>
            : <Stage className="rounded-none border-0 border-b"><div className="transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transform-none"><PcScene kind="pc" still on parts={insideOf(p)} name={p.name} tag={p.tag} /></div></Stage>}
          <div className="flex items-start justify-between gap-3 p-4"><div className="min-w-0"><h2 className="truncate text-sm font-semibold text-foreground">{p.name}</h2><p className="mt-0.5 truncate text-xs text-muted-foreground">{[p.tag, p.parts.length > 0 && count(p.parts.length, 'part')].filter(Boolean).join(' · ')}</p></div><Badge variant={p.status === 'AVAILABLE' ? 'success' : 'secondary'} className="max-w-[45%] shrink-0"><span className="truncate">{p.holder?.name ?? p.workstation?.name ?? STATUS[p.status].label}</span></Badge></div>
        </Link></li>))}</ul> : t ? <Panel><Nothing>No PC matches.</Nothing></Panel>
        : <Stage className="px-6 pb-8 pt-6 text-center"><div className="mx-auto max-w-lg"><PcScene kind="pc" still parts={[]} onSlot={undefined} /></div><p className="text-lg font-semibold text-white">Build your first PC</p><p className="mt-1 text-sm text-[#d7d7d7]">Pick a cabinet, then add the parts from stock.</p></Stage>}
    </Page>
  );
}

function EditPc({ pc, onClose }: { pc: PcRow; onClose: () => void }) {
  const meta = useMeta();
  const [v, setV] = useState({ name: pc.name, serialNumber: pc.serial ?? '', operatingSystem: pc.operatingSystem ?? '', organisationId: pc.organisationId ?? '', notes: pc.notes ?? '' });
  const set = (k: keyof typeof v) => (x: string) => setV((now) => ({ ...now, [k]: x }));
  const save = useAct(() => request('PATCH', `/simple/pcs/${pc.id}`, { name: v.name.trim(), serialNumber: v.serialNumber.trim() || null, operatingSystem: v.operatingSystem.trim() || null, organisationId: v.organisationId || null, notes: v.notes.trim() || null }));
  return (
    <Box title="Edit PC" onClose={onClose}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(undefined, { onSuccess: onClose }); }}>
      <Text label="PC name" required maxLength={255} value={v.name} onChange={set('name')} />
      <div className="grid gap-4 sm:grid-cols-2"><Text label="Serial number" hint="optional" maxLength={255} value={v.serialNumber} onChange={set('serialNumber')} /><Text label="Operating system" maxLength={255} value={v.operatingSystem} onChange={set('operatingSystem')} /></div>
      <Pick label="Company" value={v.organisationId} onChange={set('organisationId')} empty="No company" options={meta.data?.companies ?? []} />
      <Field label="Notes" hint="optional">{(id) => <textarea id={id} rows={2} maxLength={5000} value={v.notes} onChange={(e) => set('notes')(e.target.value)} className={AREA} />}</Field>
      <Problem>{save.error?.message}</Problem><Foot yes="Save" busy={save.isPending} disabled={!v.name.trim()} onClose={onClose} />
    </form></Box>
  );
}

function PcImage({ pc }: { pc: PcRow }) {
  const input = useRef<HTMLInputElement>(null);
  const add = useAct((file: File) => sendFile(`/assets/${pc.assetId}/image`, file));
  const remove = useAct(() => request('POST', `/assets/${pc.assetId}/image/remove`));
  const busy = add.isPending || remove.isPending;
  return (
    <Panel title="Image" action={pc.imageUrl && <div className="-my-1.5 flex gap-1"><Button size="sm" variant="ghost" disabled={busy} onClick={() => input.current?.click()}>Change</Button><Button size="sm" variant="ghost" disabled={busy} aria-label="Remove image" onClick={() => remove.mutate(undefined)}><Trash2 aria-hidden="true" /></Button></div>}>
      {pc.imageUrl ? <img src={pc.imageUrl} alt={pc.name} className="aspect-[148/105] w-full rounded-lg border border-border bg-white object-contain" />
        : <button type="button" disabled={busy} onClick={() => input.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f?.type.startsWith('image/')) add.mutate(f); }} className="flex aspect-[148/105] w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-input text-sm font-medium text-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"><ImagePlus className="h-6 w-6 text-muted-foreground" aria-hidden="true" />{busy ? 'Uploading…' : 'Add image'}</button>}
      <input ref={input} type="file" accept="image/*" className="hidden" aria-label="PC image" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) add.mutate(f); }} />
      {(add.error ?? remove.error) && <div className="mt-3"><Problem>{(add.error ?? remove.error)?.message}</Problem></div>}
    </Panel>
  );
}

export function PcPage() {
  const { id = '' } = useParams();
  const go = useNavigate();
  const q = usePcs();
  const [on, setOn] = useState(true), [open, setOpen] = useState<'edit' | 'apart' | null>(null);
  const [style] = useCardStyle();
  const apart = useAct(() => request('POST', `/simple/pcs/${id}/take-apart`));
  if (!q.data) return <Wait q={q} />;
  const pc = q.data.find((p) => p.id === id);
  if (!pc) return <Page><Head title="PC not found" back={{ to: '/pcs', label: 'PCs' }} /></Page>;
  const parts = insideOf(pc), free = pc.status === 'AVAILABLE';
  return (
    <Page>
      <Head title={pc.name} back={{ to: '/pcs', label: 'PCs' }} description={pc.tag} actions={<>
        {free && <Button variant="ghost" onClick={() => setOpen('apart')}><PackageOpen aria-hidden="true" />Take apart</Button>}
        <Button variant="outline" onClick={() => setOpen('edit')}><Pencil aria-hidden="true" />Edit</Button>
        <LinkButton to={`/pcs/${pc.id}/build`} icon={Wrench}>Change parts</LinkButton>
        {pc.workstation ? <LinkButton variant="default" to={`/workstations/${pc.workstation.id}`} icon={Monitor}>Open workstation</LinkButton> : free && <LinkButton variant="default" to={`/workstations/build?pc=${pc.unitId}`} icon={Monitor}>Add to a workstation</LinkButton>}
      </>} />
      <Stage><div className="mx-auto max-w-4xl"><PcScene key={pc.id} kind="pc" stagger on={on} parts={parts} name={pc.name} tag={pc.tag} /></div><PowerButton on={on} onChange={setOn} /></Stage>
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        <Panel title="Details" action={<Link to={`/items/${pc.assetId}?piece=${pc.unitId}`} className="text-sm font-medium text-foreground underline-offset-4 hover:underline">Open inventory item</Link>}><Facts items={[
          ['Name', pc.name], ['PC tag', pc.tag], ['Barcode', pc.barcode], ['Serial number', pc.serial || '-'], !!pc.deviceId && ['Device ID', pc.deviceId],
          ['With', pc.holder ? <Link key="p" to={`/people/${pc.holder.id}`} className="underline-offset-4 hover:underline">{pc.holder.name}</Link> : pc.workstation?.name ?? STATUS[pc.status].label],
          !!pc.company && ['Company', pc.company], !!pc.operatingSystem && ['Operating system', [pc.operatingSystem, pc.osVersion].filter(Boolean).join(' ')],
          !!pc.processor && ['Processor', pc.processor], !!pc.ram && ['RAM', pc.ram], !!pc.localStorage && ['Storage', pc.localStorage],
          !!pc.graphicsCard && ['Graphics', pc.graphicsCard], !!pc.motherboard && ['Motherboard', pc.motherboard], !!pc.powerSupply && ['Power supply', pc.powerSupply],
          ['Record added', day(pc.createdAt)], !!pc.notes && ['Notes', pc.notes],
        ]} /></Panel>
        <Panel title="Barcode" action={<Link to={`/cards/${pc.barcode}/print`} className="text-sm font-medium text-foreground underline-offset-4 hover:underline">Print or download</Link>}><div className="overflow-hidden rounded-lg border border-border"><CardArt card={{ code: String(pc.barcode), name: pc.name, serial: pc.serial }} style={style} /></div></Panel>
        <PcImage pc={pc} />
      </div>
      <PartList parts={parts} title={count(parts.length, 'part')} empty={/\bapple\s+m\d\b/i.test(pc.processor ?? '') ? 'Integrated hardware is listed in the PC specifications.' : 'No inventory parts linked. Use Change parts to add them.'} />
      {open === 'edit' && <EditPc pc={pc} onClose={() => setOpen(null)} />}
      {open === 'apart' && <Ask title={`Take apart ${pc.name}?`} description={`${count(parts.length, 'part')} will go back to stock. The PC and its barcode ${pc.tag} will no longer be used.`} yes="Take apart" busy={apart.isPending} error={apart.error?.message} onClose={() => setOpen(null)} onYes={() => apart.mutate(undefined, { onSuccess: () => go('/pcs', { replace: true }) })} />}
    </Page>
  );
}

// -------------------------------------------------------------- workstations

type Desk = SystemWithOrganisation & { employee?: { id: string; name: string } | null; createdAt?: string; specs?: Record<string, string | null> | null };

export function Workstations() {
  const q = useAny<Desk[]>('/systems'), pcs = usePcs();
  const [text, setText] = useState(''), [only, setOnly] = useState<'' | 'pc' | 'laptop'>('');
  const all = useMemo(() => (q.data ?? []).map((s) => ({ s, parts: partsOf(s as SystemRecord) })).sort((a, b) => (a.s.employee?.name ?? '~').localeCompare(b.s.employee?.name ?? '~')), [q.data]);
  if (!q.data) return <Wait q={q} />;
  const t = text.trim().toLowerCase();
  const list = all.filter(({ s, parts }) => (!only || computerOf(parts) === only) && (!t || [s.name, s.systemTag, s.employee?.name, s.organisation?.name, ...parts.flatMap((p) => [p.name, p.serial])].join(' ').toLowerCase().includes(t)));
  return (
    <Page>
      <Head title="Workstations" description="One desk for each employee: a PC or a laptop, with everything around it." actions={<LinkButton to="/workstations/build" variant="default" icon={Plus}>Build a workstation</LinkButton>} />
      {all.length > 0 && <div className="flex flex-wrap gap-3"><div className="w-full max-w-md"><Find label="Search person, workstation or item" value={text} onChange={setText} /></div><div role="group" aria-label="Computer" className="inline-flex h-10 items-center gap-1 rounded-lg border border-border p-1">{([['', 'All'], ['pc', 'PC'], ['laptop', 'Laptop']] as const).map(([id, label]) => <button key={id} type="button" aria-pressed={only === id} onClick={() => setOnly(id)} className={`h-8 rounded-md px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${only === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}>{label}</button>)}</div></div>}
      {list.length ? <ul className={GRID}>{list.map(({ s, parts }) => (
        <li key={s.id}><Link to={`/workstations/${s.id}`} className={CARD}>
          <Stage className="rounded-none border-0 border-b"><div className="px-4 pt-3 transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transform-none"><PcScene kind="desk" still on parts={drawn(parts, pcs.data)} name={s.name} /></div></Stage>
          <div className="flex items-start justify-between gap-3 p-4"><div className="min-w-0"><h2 className="truncate text-sm font-semibold text-foreground">{s.employee?.name ?? 'No employee'}</h2><p className="mt-0.5 truncate text-xs text-muted-foreground">{s.name}</p></div>{parts.some((p) => p.unitId) && <Badge variant="secondary" className="shrink-0">{count(parts.filter((p) => p.unitId).length, 'item')}</Badge>}</div>
        </Link></li>))}</ul> : <Panel><Nothing>{t || only ? 'No workstation matches.' : 'No workstations yet. Build the first one for an employee.'}</Nothing></Panel>}
    </Page>
  );
}

export function WorkstationPage() {
  const { id = '' } = useParams();
  const go = useNavigate();
  const q = useAny<Desk>(`/systems/${id}`), pcs = usePcs();
  const [on, setOn] = useState(true), [open, setOpen] = useState<'give' | 'back' | null>(null);
  const back = useAct(() => request('POST', `/systems/${id}/return`));
  const parts = useMemo(() => (q.data ? partsOf(q.data as SystemRecord) : []), [q.data]);
  if (!q.data) return <Wait q={q} />;
  if (!pcs.data) return <Wait q={pcs} />;
  const s = q.data, linked = parts.filter((p) => p.unitId), pc = pcs.data.find((x) => linked.some((p) => p.unitId === x.unitId));
  const laptop = linked.find((p) => p.slot === 'laptop');
  const identity = getWorkstationIdentity(s);
  const serialNumber = pc ? pc.serial : identity.serialNumber, deviceId = pc ? pc.deviceId : identity.deviceId;
  const spec = (k: string) => s.specs?.[k];
  return (
    <Page>
      <Head title={s.name} back={{ to: '/workstations', label: 'Workstations' }} description={s.employee ? `${s.employee.name}'s desk` : 'No employee yet'} actions={<>
        <Button variant="outline" onClick={() => go(`/asset-manager/${s.id}/edit`)}><Pencil aria-hidden="true" />Edit details</Button>
        <LinkButton to={`/workstations/${s.id}/build`} icon={Wrench}>Change items</LinkButton>
        {s.employee ? <Button onClick={() => setOpen('back')}><Undo2 aria-hidden="true" />Take back</Button> : <Button onClick={() => setOpen('give')}><UserPlus aria-hidden="true" />Give to someone</Button>}
      </>} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Stage><PcScene key={s.id} kind="desk" stagger on={on} parts={drawn(parts, pcs.data)} name={s.name} tag={s.employee?.name} /><PowerButton on={on} onChange={setOn} /></Stage>
        <Panel title="Details"><Facts items={[
          ['Employee', s.employee ? <Link key="p" to={`/people/${s.employee.id}`} className="underline-offset-4 hover:underline">{s.employee.name}</Link> : 'No one yet'],
          !!s.organisation?.name && ['Company', s.organisation.name],
          computerOf(parts) === 'laptop' ? ['Laptop', laptop ? <Link key="laptop" to={`/items/${laptop.assetId}?piece=${laptop.unitId}`} className="underline-offset-4 hover:underline">{laptop.name}</Link> : '-'] : ['PC', pc ? <Link key="pc" to={`/pcs/${pc.id}`} className="underline-offset-4 hover:underline">{pc.name}</Link> : linked.find((p) => p.slot === 'pc')?.name ?? '-'],
          !!serialNumber && ['Serial number', serialNumber],
          !!deviceId && ['Device ID', deviceId],
          !!spec('processor') && ['Processor', spec('processor')], !!spec('ram') && ['RAM', spec('ram')],
          !!spec('operatingSystem') && ['Operating system', [spec('operatingSystem'), spec('osVersion')].filter(Boolean).join(' ')], !!spec('ipAddress') && ['IP address', spec('ipAddress')],
          !!s.createdAt && ['Added on', day(s.createdAt)], !!s.notes && ['Notes', s.notes],
        ]} /></Panel>
      </div>
      <WorkstationEquipment parts={parts} systemId={s.id} employeeId={s.employeeId ?? s.employee?.id} empty="No items yet. Use Change items to add them." />
      <AssignSystemModal open={open === 'give'} system={s} onClose={() => setOpen(null)} onAssigned={() => { setOpen(null); void q.refetch(); }} />
      {open === 'back' && <Ask title={`Take back ${s.name}?`} description={`${s.employee?.name} will no longer have this workstation. Its items stay together.`} yes="Take back" busy={back.isPending} error={back.error?.message} onClose={() => setOpen(null)} onYes={() => back.mutate(undefined, { onSuccess: () => setOpen(null) })} />}
    </Page>
  );
}
