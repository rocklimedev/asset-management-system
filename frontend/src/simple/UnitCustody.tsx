import { Link } from 'react-router-dom';
import { ArrowUpRight, Monitor } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { Piece, WorkstationAssignment } from './api';
import { Face, StatusBadge } from './kit';
import { day, sentence } from './look';

/** A part inside a PC belongs to that PC. Anything else belongs to a workstation. */
export const workstationUrl = (workstation: WorkstationAssignment) => workstation.pc ? `/pcs/${workstation.id}` :
  `/asset-manager?view=computers&system=${encodeURIComponent(workstation.id)}`;

export const unitAssignmentName = (unit?: Piece) =>
  unit?.workstation ? `${unit.workstation.name} (${unit.workstation.systemTag})` : unit?.holder?.name;

export function UnitCustodyStatus({ unit }: { unit: Piece }) {
  if (unit.status !== 'ASSIGNED') return <StatusBadge status={unit.status} />;
  return <Badge variant="secondary">{unit.workstation ? (unit.workstation.pc ? 'Inside a PC' : 'Assigned to workstation') : unit.holder ? 'Assigned to employee' : 'Assigned'}</Badge>;
}

/** Custody belongs to the workstation, not directly to its current employee. */
export function UnitCustodyCard({ unit }: { unit: Piece }) {
  const workstation = unit.workstation;
  if (workstation) return (
    <section aria-label={workstation.pc ? 'PC' : 'Assigned workstation'} className="overflow-hidden rounded-lg border border-border bg-muted/40">
      <Link to={workstationUrl(workstation)} className="flex items-center gap-3 px-3 py-3 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-primary"><Monitor className="h-5 w-5" aria-hidden="true" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-muted-foreground">{workstation.pc ? 'Inside this PC' : 'Workstation'}</span>
          <span className="block break-words text-sm font-semibold text-foreground">{workstation.name}</span>
          <span className="block break-words text-xs text-muted-foreground">{[workstation.systemTag, sentence(workstation.type)].filter(Boolean).join(' · ')}</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary"><span className="hidden sm:inline">{workstation.pc ? 'View PC' : 'View workstation'}</span><ArrowUpRight className="h-4 w-4" aria-hidden="true" /></span>
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-2 border-t border-border px-3 py-2.5 text-xs text-muted-foreground">
        <div>
          <span className="block">{workstation.pc ? 'PC is with' : 'Workstation assigned to'}</span>
          {workstation.employee ? <Link to={`/people/${workstation.employee.id}`} className="mt-0.5 inline-block break-words font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{workstation.employee.name}</Link> : <span className="mt-0.5 block font-medium text-foreground">No employee assigned</span>}
        </div>
        {workstation.since && <span className="text-right">Linked since {day(workstation.since)}</span>}
      </div>
    </section>
  );
  if (unit.holder) return (
    <Link to={`/people/${unit.holder.id}`} className="flex items-center gap-3 rounded-lg border border-border bg-muted/40 px-3 py-2.5 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
      <Face name={unit.holder.name} />
      <span className="min-w-0"><span className="block text-xs text-muted-foreground">Directly assigned to</span><span className="block break-words text-sm font-medium text-foreground">{unit.holder.name}</span><span className="text-xs text-muted-foreground">Since {day(unit.holder.since)}</span></span>
    </Link>
  );
  return null;
}

export function UnitCustodyLabel({ unit }: { unit: Piece }) {
  if (unit.workstation) return <div className="min-w-0"><Link to={workstationUrl(unit.workstation)} className="font-medium text-primary underline-offset-4 hover:underline">{unit.workstation.name}</Link><span className="block text-xs text-muted-foreground">{unit.workstation.pc ? 'PC' : 'Workstation'} · {unit.workstation.systemTag}</span>{unit.workstation.employee && <span className="block text-xs text-muted-foreground">{unit.workstation.employee.name}</span>}</div>;
  return unit.holder ? <Link to={`/people/${unit.holder.id}`} className="font-medium text-primary underline-offset-4 hover:underline">{unit.holder.name}</Link> : <span className="text-muted-foreground">{unit.status === 'ASSIGNED' ? 'Assignment unavailable' : '—'}</span>;
}
