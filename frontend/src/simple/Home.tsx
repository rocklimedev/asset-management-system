import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useAuth } from '@/services/context/AuthContext';
import { Button } from '@/components/ui/button';
import { LinkButton, Nothing, Page, Panel, Thumb, Wait } from './kit';
import { sentence } from './look';
import { RaiseRequest, RequestList, useMine, useRequests } from './Requests';

/** First page for employees: what they hold, what they asked for, and one button. */
export default function Home() {
  const { user } = useAuth();
  const go = useNavigate();
  const mine = useMine(), requests = useRequests();
  const [raise, setRaise] = useState<string | null>(null);
  if (!mine.data) return <Wait q={mine} />;
  const open = requests.data?.filter((r) => r.status === 'OPEN') ?? [];
  return (
    <Page>
      <header className="flex flex-col gap-4 pt-2 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Hello{user?.name ? `, ${user.name.trim().split(/\s+/)[0]}` : ''}</h1>
        <Button onClick={() => setRaise('')}><Plus aria-hidden="true" />Raise request</Button>
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel title="Equipment with you" flush>{mine.data.items.length ? <ul className="divide-y divide-border border-t border-border">{mine.data.items.map((i) => (
          <li key={i.unitId} className="flex items-center gap-3 px-5 py-3"><Thumb url={i.imageUrl} type={i.type} name={i.name} /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-foreground">{i.name}</span><span className="block truncate text-xs text-muted-foreground">{[sentence(i.type), i.code ?? i.serial].filter(Boolean).join(' · ')}</span></span><Button size="sm" variant="outline" aria-label={`Report a problem with ${i.name}`} onClick={() => setRaise(i.unitId)}>Report a problem</Button></li>))}</ul> : <Nothing>{mine.data.linked ? 'You have no equipment right now.' : 'Your login is not linked to a team member yet. Ask the IT team to link it.'}</Nothing>}</Panel>
        <Panel title="Open requests" flush action={<LinkButton size="sm" variant="ghost" to="/requests">See all</LinkButton>}><div className="border-t border-border">{open.length ? <RequestList list={open} manage={false} onOpen={(id) => go(`/requests?id=${id}`)} /> : <Nothing>Nothing waiting.</Nothing>}</div></Panel>
      </div>
      {raise !== null && <RaiseRequest unitId={raise} onClose={() => setRaise(null)} />}
    </Page>
  );
}
