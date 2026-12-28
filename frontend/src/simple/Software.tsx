import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CalendarClock, ImagePlus, Plus } from 'lucide-react';
import { AssetMore } from '@/components/asset-manager/AssetMore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { request, sendPhoto, useAct, useApp, type AppDetail, type AppRow } from './api';
import { Ask, Box, Drop, Face, Facts, Foot, Head, Logo, Nothing, Page, Panel, Pick, Problem, TABLE, TD, Text, TH, Wait } from './kit';
import { count, day, rupees } from './look';

export function Ends({ a }: { a: AppRow }) {
  if (a.daysLeft === null) return <>{a.licenceId ? 'No expiry' : 'No licence needed'}</>;
  return <span className="flex flex-wrap items-center gap-2">{day(a.endsOn)}{a.daysLeft <= 0 ? <Badge variant="destructive">Expired</Badge> : a.daysLeft <= 30 && <Badge variant="warning">{`${count(a.daysLeft, 'day')} left`}</Badge>}</span>;
}

function Renew({ app, onClose }: { app: AppRow; onClose: () => void }) {
  const next = new Date(Math.max(Date.now(), app.endsOn ? new Date(app.endsOn).getTime() : 0)); next.setFullYear(next.getFullYear() + 1);
  const [ends, setEnds] = useState(next.toISOString().slice(0, 10));
  const [cost, setCost] = useState(app.cost?.toString() ?? '');
  const save = useAct(() => request('POST', `/simple/apps/${app.id}/renew`, { endsOn: ends, ...(cost ? { cost: Number(cost) } : {}) }));
  return <Box title={`Renew ${app.name}`} description="Updates the date and cost in ITOS. It does not pay the vendor." onClose={onClose}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(undefined, { onSuccess: onClose }); }}><div className="grid gap-4 sm:grid-cols-2"><Text label="New expiry date" type="date" required value={ends} onChange={setEnds} /><Text label="Cost" hint="₹" type="number" min={0} step="any" value={cost} onChange={setCost} /></div><Problem>{save.error?.message}</Problem><Foot yes="Renew" busy={save.isPending} onClose={onClose} /></form></Box>;
}

export default function SoftwarePage() {
  const { id } = useParams();
  const q = useApp(id);
  const [open, setOpen] = useState<'renew' | 'logo' | 'give' | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [who, setWho] = useState('');
  const [off, setOff] = useState<AppDetail['people'][number] | null>(null);
  const logo = useAct(() => sendPhoto(id!, file!));
  const give = useAct(() => request('POST', `/simple/apps/${id}/give`, { employeeId: who }));
  const take = useAct((assignmentId: string) => request('POST', `/software/assignments/${assignmentId}/remove`, {}));
  if (!q.data) return <Wait q={q} />;
  const a = q.data, shut = () => { setOpen(null); setFile(null); setWho(''); give.reset(); logo.reset(); };
  return (
    <Page>
      <Head title={a.name} back={{ to: '/software', label: 'Software' }} actions={<><Button variant="outline" onClick={() => setOpen('logo')}><ImagePlus aria-hidden="true" />{a.logoUrl ? 'Change logo' : 'Add logo'}</Button>{a.licenceId && a.endsOn && <Button variant="outline" onClick={() => setOpen('renew')}><CalendarClock aria-hidden="true" />Renew</Button>}<Button onClick={() => setOpen('give')}><Plus aria-hidden="true" />Assign to someone</Button><AssetMore assetId={a.id} back="/software" /></>} />
      <Panel title="Licence"><div className="flex flex-wrap items-start gap-6"><Logo url={a.logoUrl} name={a.name} className="h-16 w-16 text-xl" /><div className="min-w-[14rem] flex-1"><Facts items={[['Seats used', a.seats ? `${a.used} of ${a.seats}` : String(a.used)], ['Expiry', <Ends key="e" a={a} />], ['Cost', rupees(a.cost)]]} /></div></div></Panel>
      <Panel title="Assigned to" description={count(a.people.length, 'person', 'people')} flush>{a.people.length ? <div className="relative overflow-x-auto border-t border-border"><table className={TABLE}><thead><tr><th className={TH}>Team member</th><th className={TH}>Company</th><th className={TH}><span className="sr-only">Actions</span></th></tr></thead><tbody>{a.people.map((p) => <tr key={p.assignmentId} className="hover:bg-muted/40"><td className={TD}>{p.id ? <Link to={`/people/${p.id}`} className="flex items-center gap-3 font-medium text-foreground hover:underline"><Face name={p.name ?? '?'} />{p.name}</Link> : 'Unassigned workstation'}</td><td className={TD}>{p.company ?? '—'}</td><td className={`${TD} text-right`}><Button size="sm" variant="outline" onClick={() => { take.reset(); setOff(p); }}>Remove</Button></td></tr>)}</tbody></table></div> : <Nothing>Nobody is using this software yet.</Nothing>}</Panel>
      {open === 'renew' && <Renew app={a} onClose={shut} />}
      {open === 'logo' && <Box title="Software logo" onClose={shut}><Drop label="Logo" note="PNG, JPG or WebP" file={file} onFile={setFile} /><Problem>{logo.error?.message}</Problem><Foot yes="Save logo" busy={logo.isPending} disabled={!file} onClose={shut} onYes={() => logo.mutate(undefined, { onSuccess: shut })} /></Box>}
      {open === 'give' && <Box title={`Assign ${a.name}`} description="Only team members with a work station are listed." onClose={shut}><Pick label="Team member" value={who} onChange={setWho} empty="Select a team member" options={a.canGet} /><Problem>{give.error?.message}</Problem><Foot yes="Assign" busy={give.isPending} disabled={!who} onClose={shut} onYes={() => give.mutate(undefined, { onSuccess: shut })} /></Box>}
      {off && <Ask title={`Remove ${a.name}?`} description={`${off.name ?? 'This workstation'} will no longer use a seat.`} yes="Remove" busy={take.isPending} error={take.error?.message} onClose={() => setOff(null)} onYes={() => take.mutate(off.assignmentId, { onSuccess: () => setOff(null) })} />}
    </Page>
  );
}
