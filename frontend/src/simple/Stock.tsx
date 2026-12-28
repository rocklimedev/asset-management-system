import { Link, useSearchParams } from 'react-router-dom';
import { Download } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useItems, usePendingBills } from './api';
import { Head, Nothing, Page, Panel, SELECT, saveCsv, TABLE, TD, TH, Thumb, Wait } from './kit';
import { itemIcon, sentence } from './look';
import { Tile, Tiles, useView, ViewSwitch } from './view';

const SHOW: Record<string, string> = { '': 'All stock', low: 'Running low', bills: 'Bill pending', free: 'In stock now' };

/** Counts for every item, unit by unit. */
export default function Stock() {
  const [params, setParams] = useSearchParams();
  const show = params.get('show') ?? '';
  const [view, setView] = useView('stock');
  const q = useItems(), bills = usePendingBills(show === 'bills');
  if (!q.data) return <Wait q={q} />;
  const pending = new Set(bills.data?.map((b) => b.assetId));
  const list = q.data.filter((i) => (show === 'low' ? i.low : show === 'bills' ? pending.has(i.id) : show === 'free' ? i.free > 0 : true));
  return (
    <Page>
      <Head title="Stock levels" description="How many units of each item are free, in use or out of service." actions={<><ViewSwitch view={view} onChange={setView} /><select aria-label="Show" value={show} onChange={(e) => setParams(e.target.value ? { show: e.target.value } : {}, { replace: true })} className={cn(SELECT, 'w-44')}>{Object.entries(SHOW).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select><Button variant="outline" onClick={() => saveCsv('ITOS stock levels', ['Item', 'Category', 'Total', 'In stock', 'With someone', 'In repair', 'Damaged', 'Lost', 'Held by'], list.map((i) => [i.name, sentence(i.type), i.total, i.free, i.inUse, i.repair, i.broken, i.lost, i.holders.join(', ')]))}><Download aria-hidden="true" />Download</Button></>} />
      {view === 'boxes' && list.length > 0 ? <Tiles>{list.map((i) => { const Icon = itemIcon(i.name, i.type); return (
        <Tile key={i.id} to={`/items/${i.id}`} title={i.name} sub={sentence(i.type)} white={Boolean(i.imageUrl)} picture={i.imageUrl ? <img src={i.imageUrl} alt="" loading="lazy" className="h-full w-full object-contain" /> : <Icon className="h-12 w-12 text-muted-foreground" strokeWidth={1.2} aria-hidden="true" />} badge={i.low && <Badge variant="destructive">Low</Badge>}>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-xs text-muted-foreground">{([['In stock', i.free], ['In use', i.inUse], ['Total', i.total]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="text-base font-semibold tabular-nums text-foreground">{v}</dd></div>)}</dl>
          {i.repair + i.broken + i.lost > 0 && <p className="mt-2 text-xs text-destructive-strong">{[i.repair && `${i.repair} in repair`, i.broken && `${i.broken} damaged`, i.lost && `${i.lost} lost`].filter(Boolean).join(', ')}</p>}
        </Tile>); })}</Tiles> : <Panel flush>{list.length ? <div className="relative overflow-x-auto"><table className={TABLE}><thead><tr>{['Item', 'Category', 'Total', 'In stock', 'With someone', 'In repair', 'Damaged', 'Lost'].map((h) => <th key={h} className={TH}>{h}</th>)}</tr></thead><tbody>{list.map((i) => <tr key={i.id} className="hover:bg-muted/40"><td className={TD}><Link to={`/items/${i.id}`} className="flex min-w-[12rem] items-center gap-3 font-medium text-foreground hover:underline"><Thumb url={i.imageUrl} type={i.type} name={i.name} />{i.name}</Link></td><td className={TD}>{sentence(i.type)}</td><td className={TD}>{i.total}</td><td className={TD}><span className="flex items-center gap-2">{i.free}{i.low && <Badge variant="destructive">Low</Badge>}</span></td><td className={TD}>{i.inUse}</td><td className={TD}>{i.repair}</td><td className={TD}>{i.broken}</td><td className={TD}>{i.lost}</td></tr>)}</tbody></table></div> : <Nothing>Nothing to show here.</Nothing>}</Panel>}
    </Page>
  );
}
