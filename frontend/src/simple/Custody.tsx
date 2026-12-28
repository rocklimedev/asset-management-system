import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Printer, UserX } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { request, useAct, useItems, usePeople, usePerson, type PersonRow } from './api';
import { Count, Done, Face, Find, Head, LinkButton, Nothing, Page, Panel, Problem, SELECT, Thumb, Wait } from './kit';
import { count, sentence } from './look';

const BOX = 'h-4 w-4 shrink-0 rounded accent-primary';
const LIST = 'max-h-[28rem] divide-y divide-border overflow-y-auto border-t border-border';

function People({ people, value, onPick, held }: { people: PersonRow[]; value: string; onPick: (id: string) => void; held?: boolean }) {
  const [text, setText] = useState('');
  const t = text.trim().toLowerCase();
  const list = people.filter((p) => !t || `${p.name} ${p.company ?? ''} ${p.email}`.toLowerCase().includes(t)).sort((a, b) => Number(b.id === value && !t) - Number(a.id === value && !t));
  return (
    <Panel title="1. Team member" flush>
      <div className="px-5 pb-4"><Find label="Search team members" value={text} onChange={setText} /></div>
      <div role="radiogroup" aria-label="Team member" className={LIST}>
        {list.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={p.id === value} onClick={() => onPick(p.id)} className={cn('flex w-full items-center gap-3 px-5 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring', p.id === value ? 'bg-primary-muted' : 'hover:bg-muted/60')}>
            <Face name={p.name} /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-foreground">{p.name}</span><span className="block truncate text-xs text-muted-foreground">{p.company ?? 'No company'}</span></span>
            {held && <span className="text-xs tabular-nums text-muted-foreground">{count(p.items.length, 'item')}</span>}
          </button>
        ))}
        {!list.length && <Nothing>No team members match.</Nothing>}
      </div>
    </Panel>
  );
}
const Bar = ({ line, children }: { line: string; children: React.ReactNode }) => <div className="sticky bottom-4 z-10 flex items-center justify-between gap-4 rounded-xl border border-border bg-card px-5 py-3 shadow-raised"><p role="status" className="text-sm font-medium text-foreground">{line}</p>{children}</div>;

export function Give() {
  const [params] = useSearchParams();
  const people = usePeople(), items = useItems();
  const first = params.get('item'), piece = params.get('piece');
  const [who, setWho] = useState(params.get('person') ?? '');
  const [what, setWhat] = useState<Record<string, number>>(first ? { [first]: 1 } : {});
  const [type, setType] = useState('');
  const [text, setText] = useState('');
  const give = useAct(() => request<{ person: { id: string; name: string }; unitIds: string[]; count: number; formId: string | null }>('POST', '/simple/give', { employeeId: who, items: Object.entries(what).map(([assetId, n]) => ({ assetId, count: n, ...(piece && assetId === first && n === 1 ? { unitId: piece } : {}) })) }));
  const free = useMemo(() => (items.data ?? []).filter((i) => i.free > 0), [items.data]);
  const types = useMemo(() => [...new Set(free.map((i) => i.type))].sort(), [free]);
  if (!people.data) return <Wait q={people} />;
  if (!items.data) return <Wait q={items} />;
  const head = <Head title="Give equipment" back={{ to: '/inventory', label: 'Inventory' }} description="Pick a team member, then select what they are receiving." />;
  if (give.data) return <Page>{head}<Done title="Equipment given" actions={<><LinkButton variant="default" to={give.data.formId ? `/forms/${give.data.formId}` : `/slip/${give.data.person.id}?pieces=${give.data.unitIds.join(',')}`} icon={Printer}>Print handover form</LinkButton><LinkButton to={`/people/${give.data.person.id}`}>View {give.data.person.name}</LinkButton><Button variant="outline" onClick={() => { give.reset(); setWhat({}); setWho(''); }}>Give more</Button></>}>{count(give.data.count, 'item')} assigned to {give.data.person.name}.</Done></Page>;
  const t = text.trim().toLowerCase();
  const list = free.filter((i) => (!type || i.type === type) && (!t || i.search.includes(t))).sort((a, b) => Number(b.id === first) - Number(a.id === first));
  const n = Object.values(what).reduce((a, b) => a + b, 0), person = people.data.find((p) => p.id === who);
  const toggle = (id: string) => setWhat((w) => { const next = { ...w }; if (id in w) delete next[id]; else next[id] = 1; return next; });
  return (
    <Page>
      {head}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(18rem,1fr)_minmax(0,2fr)]">
        <People people={people.data} value={who} onPick={setWho} />
        <Panel title="2. Equipment in stock" flush>
          <div className="grid gap-2 px-5 pb-4 sm:grid-cols-[1fr_12rem]"><Find label="Search by name, tag or serial" value={text} onChange={setText} /><select aria-label="Category" value={type} onChange={(e) => setType(e.target.value)} className={SELECT}><option value="">All categories</option>{types.map((x) => <option key={x} value={x}>{sentence(x)}</option>)}</select></div>
          <div className={LIST}>
            {list.map((i) => { const on = i.id in what; return (
              <div key={i.id} className={cn('flex items-center gap-3 px-5 py-2.5', on ? 'bg-primary-muted' : 'hover:bg-muted/60')}>
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3"><input type="checkbox" checked={on} onChange={() => toggle(i.id)} className={BOX} /><Thumb url={i.imageUrl} type={i.type} name={i.name} /><span className="min-w-0"><span className="block truncate text-sm font-medium text-foreground">{i.name}</span><span className="block text-xs text-muted-foreground">{sentence(i.type)} · {i.free} in stock</span></span></label>
                {on && i.free > 1 && <Count label={`Quantity of ${i.name}`} value={what[i.id]} max={i.free} onChange={(c) => setWhat((w) => ({ ...w, [i.id]: c }))} />}
              </div>); })}
            {!list.length && <Nothing>Nothing in stock matches.</Nothing>}
          </div>
        </Panel>
      </div>
      <Problem>{give.error?.message}</Problem>
      <Bar line={!who ? 'Select a team member' : !n ? `Select equipment for ${person?.name ?? 'this person'}` : `${count(n, 'item')} for ${person?.name ?? ''}`}><Button loading={give.isPending} disabled={!who || !n} onClick={() => give.mutate(undefined)}>Give equipment</Button></Bar>
    </Page>
  );
}

export function TakeBack() {
  const [params] = useSearchParams();
  const go = useNavigate();
  const people = usePeople();
  const [who, setWho] = useState(params.get('person') ?? '');
  const [flip, setFlip] = useState<string[]>([]);
  const person = usePerson(who || null);
  const leaving = params.get('all') === '1' && who === params.get('person');
  const held = person.data?.items ?? [];
  const picked = held.filter((h) => flip.includes(h.unitId) !== leaving);
  const back = useAct(async () => { const n = picked.length, name = person.data!.name; const { formId } = await request<{ formId: string | null }>('POST', '/simple/take-back', { unitIds: picked.map((h) => h.unitId) }); return { formId, n, name, left: held.length - n }; });
  const leave = useAct(() => request('PATCH', `/employees/${who}`, { status: 'EXITED', ...(person.data?.joiningDate ? { joiningDate: person.data.joiningDate } : {}) }));
  if (!people.data) return <Wait q={people} />;
  const head = <Head title="Take back equipment" back={{ to: '/inventory', label: 'Inventory' }} description="Return equipment from a team member to stock." />;
  if (back.data) return (
    <Page>{head}<Done title="Equipment returned" actions={<>{back.data.formId && <LinkButton variant="default" to={`/forms/${back.data.formId}`} icon={Printer}>Print return form</LinkButton>}{leaving && !back.data.left && !leave.isSuccess && <Button variant="outline" loading={leave.isPending} onClick={() => leave.mutate(undefined)}><UserX aria-hidden="true" />Mark {back.data.name} as exited</Button>}<Button variant="outline" onClick={() => { go('/take-back', { replace: true }); back.reset(); leave.reset(); setFlip([]); setWho(''); }}>Take back more</Button></>}>{count(back.data.n, 'item')} returned to stock from {back.data.name}.{leave.isSuccess && ` ${back.data.name} is marked as exited.`}</Done><Problem>{leave.error?.message}</Problem></Page>);
  const all = picked.length === held.length;
  return (
    <Page>
      {head}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(18rem,1fr)_minmax(0,2fr)]">
        <People held people={people.data.filter((p) => p.items.length || p.id === who)} value={who} onPick={(id) => { setWho(id); setFlip([]); }} />
        <Panel title="2. Equipment they hold" flush action={held.length > 1 && <Button size="sm" variant="ghost" onClick={() => setFlip(all === leaving ? held.map((h) => h.unitId) : [])}>{all ? 'Clear all' : 'Select all'}</Button>}>
          {!who ? <Nothing>Select a team member first.</Nothing> : person.error ? <div className="px-5 pb-5"><Problem>{person.error.message}</Problem></div> : !person.data ? <Nothing>Loading…</Nothing> : !held.length ? <Nothing>{person.data.name} holds no equipment.</Nothing> : (
            <div className={LIST}>{held.map((h) => { const on = picked.includes(h); return <label key={h.assignmentId} className={cn('flex cursor-pointer items-center gap-3 px-5 py-2.5', on ? 'bg-primary-muted' : 'hover:bg-muted/60')}><input type="checkbox" checked={on} onChange={() => setFlip((o) => (o.includes(h.unitId) ? o.filter((x) => x !== h.unitId) : [...o, h.unitId]))} className={BOX} /><Thumb url={h.imageUrl} type={h.type} name={h.name} /><span className="min-w-0"><span className="block truncate text-sm font-medium text-foreground">{h.name}</span><span className="block truncate text-xs text-muted-foreground">{h.serial ?? h.code}</span></span></label>; })}</div>)}
        </Panel>
      </div>
      <Problem>{back.error?.message}</Problem>
      <Bar line={!who ? 'Select a team member' : !picked.length ? 'Select what is being returned' : `${count(picked.length, 'item')} from ${person.data?.name ?? ''}`}><Button loading={back.isPending} disabled={!picked.length} onClick={() => back.mutate(undefined)}>Take back</Button></Bar>
    </Page>
  );
}
