import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { request, useAct, usePieces } from './api';
import { AREA, Box, Field, Find, Foot, Nothing, Problem, Thumb } from './kit';

const WHAT = [{ id: 'DAMAGED', label: 'Damaged', hint: 'Needs a decision' }, { id: 'REPAIR', label: 'In repair', hint: 'Sent for service' }, { id: 'LOST', label: 'Lost', hint: 'Cannot be found' }];

export function ReportForm({ unitId, holder, onDone, onClose }: { unitId: string; holder?: string | null; onDone: () => void; onClose: () => void }) {
  const [status, setStatus] = useState('REPAIR');
  const [note, setNote] = useState('');
  const save = useAct(() => request('POST', `/simple/units/${unitId}/status`, { status, ...(note.trim() ? { note: note.trim() } : {}) }));
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(undefined, { onSuccess: onDone }); }}>
      <div role="radiogroup" aria-label="New status" className="grid gap-2 sm:grid-cols-3">{WHAT.map((w) => <button key={w.id} type="button" role="radio" aria-checked={status === w.id} onClick={() => setStatus(w.id)} className={cn('rounded-lg border p-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring', status === w.id ? 'border-primary bg-primary-muted' : 'border-border bg-card hover:border-primary-border')}><span className="block text-sm font-semibold text-foreground">{w.label}</span><span className="text-xs text-muted-foreground">{w.hint}</span></button>)}</div>
      <Field label="Notes" hint="optional">{(id) => <textarea id={id} rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Describe the issue or service provider" className={AREA} />}</Field>
      {holder && <p className="text-xs text-muted-foreground">This also returns the item from {holder}.</p>}
      <Problem>{save.error?.message}</Problem><Foot yes="Save report" busy={save.isPending} onClose={onClose} />
    </form>
  );
}

export function ReportDialog({ onClose }: { onClose: () => void }) {
  const q = usePieces();
  const [text, setText] = useState('');
  const [id, setId] = useState('');
  const t = text.trim().toLowerCase();
  const list = useMemo(() => (q.data ?? []).filter((p) => (p.status === 'ASSIGNED' || p.status === 'AVAILABLE') && (!t || `${p.name} ${p.holder ?? ''} ${p.serial ?? ''} ${p.code ?? ''} ${p.type}`.toLowerCase().includes(t))).slice(0, 40), [q.data, t]);
  const one = q.data?.find((p) => p.id === id);
  if (one) return <Box title="Report a repair" description={`${one.name} · ${one.serial ?? one.code}`} onClose={onClose}><ReportForm unitId={one.id} holder={one.holder} onDone={onClose} onClose={() => setId('')} /></Box>;
  return (
    <Box title="Report a repair" description="Select the item that is damaged, in repair or lost." onClose={onClose}>
      <Find label="Search by item, person or serial" value={text} onChange={setText} /><Problem>{q.error?.message}</Problem>
      <div className="h-80 max-h-[50vh] divide-y divide-border overflow-y-auto rounded-lg border border-border">{list.map((p) => <button key={p.id} type="button" onClick={() => setId(p.id)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"><Thumb url={p.imageUrl} type={p.type} name={p.name} /><span className="min-w-0"><span className="block truncate text-sm font-medium text-foreground">{p.name}</span><span className="block truncate text-xs text-muted-foreground">{p.holder ?? 'In stock'} · {p.serial ?? p.code}</span></span></button>)}{q.data && !list.length && <Nothing>No items match.</Nothing>}</div>
    </Box>
  );
}
