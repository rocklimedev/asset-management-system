import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, KeyRound, MessageSquarePlus, PackagePlus, Plus, Wrench, X, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { request, shrink, useAct, useAny } from './api';
import { useAccess } from './access';
import { AREA, Box, Drop, Facts, Field, Find, Foot, Head, Nothing, Page, Panel, Pick, Problem, Text, Thumb, Wait } from './kit';
import { count, day } from './look';

type Status = 'OPEN' | 'SOLVED' | 'DISSOLVED';
export interface RequestRow {
  id: string; number: number; kind: string; title: string; details: string | null; photoUrl: string | null; status: Status; createdAt: string; raisedBy: string; mine: number; personId: string | null; company: string | null;
  closedBy: string | null; closedAt: string | null; comment: string | null; proofUrl: string | null; unitId: string | null; code: string | null; serial: string | null; assetId: string | null; itemName: string | null; itemType: string | null; itemImage: string | null;
}
export interface Mine { linked: boolean; items: { unitId: string; serial: string | null; code: string | null; since: string; name: string; imageUrl: string | null; type: string }[] }

const KIND: Record<string, { label: string; icon: LucideIcon; hint: string }> = {
  PROBLEM: { label: 'Something is not working', icon: Wrench, hint: 'For example: laptop does not start' },
  EQUIPMENT: { label: 'I need equipment', icon: PackagePlus, hint: 'For example: need a second monitor' },
  ACCESS: { label: 'I need software or access', icon: KeyRound, hint: 'For example: need AutoCAD' },
  OTHER: { label: 'Something else', icon: MessageSquarePlus, hint: 'Say it in a few words' },
};
const STATUS: Record<Status, { label: string; variant: 'warning' | 'success' | 'outline' }> = { OPEN: { label: 'Open', variant: 'warning' }, SOLVED: { label: 'Solved', variant: 'success' }, DISSOLVED: { label: 'Dissolved', variant: 'outline' } };
export const useRequests = () => useAny<RequestRow[]>('/requests');
export const useMine = () => useAny<Mine>('/requests/mine');

function since(d: string) {
  const min = Math.floor((Date.now() - new Date(d).getTime()) / 60000);
  return min < 1 ? 'Just now' : min < 60 ? `${count(min, 'minute')} ago` : min < 1440 ? `${count(Math.floor(min / 60), 'hour')} ago` : min < 10080 ? `${count(Math.floor(min / 1440), 'day')} ago` : day(d);
}

/** Raise a request: what kind, which item, a line about it, and a photo if it helps. */
export function RaiseRequest({ unitId = '', onClose }: { unitId?: string; onClose: () => void }) {
  const mine = useMine();
  const [kind, setKind] = useState('PROBLEM');
  const [unit, setUnit] = useState(unitId);
  const [title, setTitle] = useState(''), [details, setDetails] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const items = mine.data?.items ?? [];
  const save = useAct(async () => {
    const form = new FormData();
    form.append('kind', kind); form.append('title', title.trim());
    if (details.trim()) form.append('details', details.trim());
    if (kind === 'PROBLEM' && unit) form.append('unitId', unit);
    if (file) form.append('file', await shrink(file));
    return request<{ number: number }>('POST', '/requests', form);
  });
  if (save.data) return (
    <Box title="Request sent" onClose={onClose}>
      <p role="status" className="flex items-center gap-3 text-sm text-foreground"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-success-muted text-success-strong"><Check className="h-5 w-5" aria-hidden="true" /></span>Request {save.data.number} is with the IT team. You will see the answer in Requests.</p>
      <div className="flex justify-end"><Button onClick={onClose}>Done</Button></div>
    </Box>
  );
  return (
    <Box wide title="Raise request" onClose={onClose}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(undefined); }}>
      <div role="radiogroup" aria-label="What is it about?" className="grid gap-2 sm:grid-cols-2">{Object.entries(KIND).map(([id, k]) => <button key={id} type="button" role="radio" aria-checked={kind === id} onClick={() => setKind(id)} className={cn('flex items-center gap-3 rounded-lg border p-3 text-left text-sm font-medium text-foreground outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring', kind === id ? 'border-highlight ring-1 ring-highlight' : 'border-border hover:bg-muted/40')}><k.icon className="h-5 w-5 shrink-0" strokeWidth={1.8} aria-hidden="true" />{k.label}</button>)}</div>
      {kind === 'PROBLEM' && items.length > 0 && <Pick label="Which item?" value={unit} onChange={setUnit} empty="Not about an item" options={items.map((i) => ({ id: i.unitId, name: [i.name, i.code ?? i.serial].filter(Boolean).join(' · ') }))} />}
      <Text label="In a few words" required maxLength={150} value={title} onChange={setTitle} placeholder={KIND[kind].hint} />
      <Field label="Details" hint="optional">{(id) => <textarea id={id} rows={3} maxLength={3000} value={details} onChange={(e) => setDetails(e.target.value)} className={AREA} />}</Field>
      <Drop label="Photo" note="JPG, PNG or WebP" file={file} onFile={setFile} />
      <Problem>{save.error?.message}</Problem><Foot yes="Send request" busy={save.isPending} disabled={!title.trim()} onClose={onClose} />
    </form></Box>
  );
}

const Shot = ({ url, alt }: { url: string; alt: string }) => <a href={url} target="_blank" rel="noreferrer" className="mt-2 block overflow-hidden rounded-lg border border-border bg-white outline-none focus-visible:ring-2 focus-visible:ring-ring"><img src={url} alt={alt} className="max-h-64 w-full object-contain" /></a>;

function Close({ r, how, onBack, onClose }: { r: RequestRow; how: 'SOLVED' | 'DISSOLVED'; onBack: () => void; onClose: () => void }) {
  const solve = how === 'SOLVED';
  const [comment, setComment] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const save = useAct(async () => {
    const form = new FormData();
    form.append('status', how); form.append('comment', comment.trim());
    if (file) form.append('file', await shrink(file));
    return request('POST', `/requests/${r.id}/close`, form);
  });
  return (
    <Box title={solve ? 'Solve request' : 'Dissolve request'} description={solve ? r.title : `${r.title}. Use this when nothing needs to be done, such as a duplicate.`} onClose={onClose}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(undefined, { onSuccess: onClose }); }}>
      <Drop label="Confirmation image" need={solve} note={solve ? 'Show that it is done' : 'JPG, PNG or WebP'} file={file} onFile={setFile} />
      <Field label="Comment">{(id) => <textarea id={id} required rows={3} maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={solve ? 'What was done?' : 'Why is it being closed?'} className={AREA} />}</Field>
      <p className="text-xs text-muted-foreground">{r.raisedBy} will see this.</p>
      <Problem>{save.error?.message}</Problem><Foot yes={solve ? 'Mark as solved' : 'Dissolve request'} busy={save.isPending} disabled={!comment.trim() || (solve && !file)} onClose={onBack} />
    </form></Box>
  );
}

function Detail({ r, manage, onClose }: { r: RequestRow; manage: boolean; onClose: () => void }) {
  const [how, setHow] = useState<'SOLVED' | 'DISSOLVED' | null>(null);
  if (how) return <Close r={r} how={how} onBack={() => setHow(null)} onClose={onClose} />;
  const K = KIND[r.kind], unit = r.code ?? r.serial;
  return (
    <Box title={r.title} description={`Request ${r.number} · ${K.label}`} onClose={onClose}>
      <div className="space-y-5">
        <Facts items={[['Status', <Badge key="s" variant={STATUS[r.status].variant}>{STATUS[r.status].label}</Badge>], ['Raised by', manage && r.personId ? <Link to={`/people/${r.personId}`} className="underline-offset-4 hover:underline">{r.raisedBy}</Link> : r.raisedBy], ['Raised on', day(r.createdAt)], !!r.company && ['Company', r.company]]} />
        {r.itemName && (() => { const body = <><Thumb url={r.itemImage} type={r.itemType} name={r.itemName} /><span className="min-w-0"><span className="block truncate text-sm font-medium text-foreground">{r.itemName}</span><span className="text-xs text-muted-foreground">{unit}</span></span></>; const box = 'flex items-center gap-3 rounded-lg border border-border p-3'; return manage ? <Link to={`/items/${r.assetId}?piece=${r.unitId}`} className={cn(box, 'outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring')}>{body}</Link> : <div className={box}>{body}</div>; })()}
        {r.details && <p className="whitespace-pre-wrap break-words text-sm text-foreground">{r.details}</p>}
        {r.photoUrl && <Shot url={r.photoUrl} alt="Photo sent with the request" />}
        {r.status !== 'OPEN' && <section className="border-t border-border pt-4"><h3 className="text-sm font-semibold text-foreground">{STATUS[r.status].label} by {r.closedBy}</h3><p className="text-xs text-muted-foreground">{day(r.closedAt)}</p><p className="mt-2 whitespace-pre-wrap break-words text-sm text-foreground">{r.comment}</p>{r.proofUrl && <Shot url={r.proofUrl} alt="Confirmation" />}</section>}
      </div>
      {manage && r.status === 'OPEN' && <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4"><Button variant="outline" onClick={() => setHow('DISSOLVED')}><X aria-hidden="true" />Dissolve</Button><Button onClick={() => setHow('SOLVED')}><Check aria-hidden="true" />Solve</Button></div>}
    </Box>
  );
}

export function RequestList({ list, manage, onOpen }: { list: RequestRow[]; manage: boolean; onOpen: (id: string) => void }) {
  return (
    <ul className="divide-y divide-border">{list.map((r) => { const Icon = KIND[r.kind].icon; return (
      <li key={r.id}><button type="button" onClick={() => onOpen(r.id)} className="flex w-full items-center gap-4 px-5 py-3.5 text-left outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground"><Icon className="h-[1.125rem] w-[1.125rem]" strokeWidth={1.8} aria-hidden="true" /></span>
        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-foreground">{r.title}</span><span className="block truncate text-xs text-muted-foreground">{[manage && r.raisedBy, r.itemName, r.status === 'OPEN' ? since(r.createdAt) : `${STATUS[r.status].label} ${day(r.closedAt)}`].filter(Boolean).join(' · ')}</span></span>
        <Badge variant={STATUS[r.status].variant}>{STATUS[r.status].label}</Badge>
      </button></li>); })}</ul>
  );
}

export default function Requests() {
  const [params, setParams] = useSearchParams();
  const q = useRequests();
  const access = useAccess();
  const manage = access.can('requests.manage');
  const [show, setShow] = useState<Status>('OPEN');
  const [text, setText] = useState('');
  if (!q.data || !access.ready) return <Wait q={q} />;
  const put = (next: Record<string, string>) => setParams(next, { replace: true });
  const n = (s: Status) => q.data.filter((r) => r.status === s).length;
  const t = text.trim().toLowerCase();
  const list = q.data.filter((r) => r.status === show && (!t || `${r.number} ${r.title} ${r.raisedBy} ${r.itemName ?? ''} ${r.code ?? ''}`.toLowerCase().includes(t)));
  const one = q.data.find((r) => r.id === params.get('id'));
  return (
    <Page>
      <Head title={manage ? 'Requests' : 'My requests'} actions={<Button onClick={() => put({ new: '1' })}><Plus aria-hidden="true" />Raise request</Button>} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="group" aria-label="Show" className="flex gap-1">{(Object.keys(STATUS) as Status[]).map((s) => <button key={s} type="button" aria-pressed={show === s} onClick={() => setShow(s)} className={cn('rounded-full px-3.5 py-1.5 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring', show === s ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>{STATUS[s].label} <span className="tabular-nums">{n(s)}</span></button>)}</div>
        {q.data.length > 8 && <div className="sm:w-72"><Find label="Search requests" value={text} onChange={setText} /></div>}
      </div>
      <Panel flush>{list.length ? <RequestList list={list} manage={manage} onOpen={(id) => put({ id })} /> : <Nothing>{t ? 'No requests match.' : show === 'OPEN' ? 'No open requests.' : `Nothing ${STATUS[show].label.toLowerCase()} yet.`}</Nothing>}</Panel>
      {params.get('new') === '1' && <RaiseRequest unitId={params.get('unit') ?? ''} onClose={() => put({})} />}
      {one && <Detail key={one.id} r={one} manage={manage} onClose={() => put({})} />}
    </Page>
  );
}
