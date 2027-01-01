import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useGetActiveAssetAssignmentsByEmployeeQuery, type AssetAssignment } from '@/services/api/asset.api';
import { Button } from '@/components/ui/button';
import { TransferSystemAssetModal, type SystemTransferTarget } from '@/components/systems/TransferSystemAssetModal';
import { request, useAct } from './api';
import { Ask, Nothing, Panel, Thumb } from './kit';
import { sentence } from './look';
import { slotOf } from './pc';
import type { ComputerPart } from './PcScene';

const unitIdOf = (assignment: AssetAssignment) => assignment.assetUnitId ?? assignment.assetUnit?.id;

/** Employee assets belong to the person, not to any one workstation.
 * Keep different physical units of the same asset, but never repeat a unit. */
export function directEmployeeAssets(assignments: AssetAssignment[], employeeId: string, linkedUnitIds: readonly (string | null | undefined)[] = []) {
  const seenUnits = new Set(linkedUnitIds.filter(Boolean));
  const seenAssignments = new Set<string>();
  return assignments.filter((assignment) => {
    if (assignment.employeeId !== employeeId || assignment.systemId || assignment.status !== 'ACTIVE') return false;
    const unitId = unitIdOf(assignment);
    if (seenAssignments.has(assignment.id) || (unitId && seenUnits.has(unitId))) return false;
    seenAssignments.add(assignment.id);
    if (unitId) seenUnits.add(unitId);
    return true;
  });
}

const rowLink = 'outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';

type EquipmentTarget = SystemTransferTarget & { assignmentId: string; kind: 'asset' | 'component' };

export function employeeEquipmentTarget(assignment: AssetAssignment): EquipmentTarget {
  return { id: assignment.assetId, assignmentId: assignment.id, assetUnitId: unitIdOf(assignment) ?? undefined, name: [assignment.asset?.name ?? 'Asset', assignment.assetUnit?.serialNumber ?? assignment.assetUnit?.unitCode].filter(Boolean).join(' — '), kind: 'asset' };
}

export function linkedEquipmentTarget(part: ComputerPart, systemId?: string): EquipmentTarget | null {
  return systemId && part.assetId && part.assignmentId ? { id: part.assetId, assignmentId: part.assignmentId, assetUnitId: part.unitId ?? undefined, name: [part.name, part.serial ?? part.code].filter(Boolean).join(' — '), kind: 'component' } : null;
}

export function WorkstationEquipment({ parts, employeeId, systemId, linkedUnitIds = [], compact = false, renderPart, onLinkedChanged, action, empty = 'No equipment yet.' }: {
  parts: ComputerPart[];
  employeeId?: string | null;
  systemId?: string;
  linkedUnitIds?: readonly (string | null | undefined)[];
  compact?: boolean;
  renderPart?: (part: ComputerPart, transfer?: ReactNode) => ReactNode;
  onLinkedChanged?: (unitId: string) => void;
  action?: ReactNode;
  empty?: string;
}) {
  const client = useQueryClient();
  const [target, setTarget] = useState<{ mode: 'remove' | 'transfer'; asset: EquipmentTarget } | null>(null);
  const remove = useAct((asset: EquipmentTarget) => request('POST', `/assets/${asset.id}/return`, { assignmentId: asset.assignmentId, assetUnitId: asset.assetUnitId, notes: 'Removed from workstation equipment' }));
  const query = useGetActiveAssetAssignmentsByEmployeeQuery(employeeId ?? '', {
    skip: !employeeId,
    refetchOnMountOrArgChange: true,
  });
  const assets = employeeId ? directEmployeeAssets(query.currentData ?? [], employeeId, [...linkedUnitIds, ...parts.map((p) => p.unitId)]) : [];
  const title = `Workstation equipment (${parts.filter((p) => p.assetId).length + assets.length})`;
  const row = `flex min-w-0 items-center gap-3 ${compact ? 'px-3 py-2' : 'px-5 py-3'}`;
  const loading = Boolean(employeeId && !query.currentData && query.isFetching);

  function actionsFor(asset: EquipmentTarget | null, transferOnly = false) {
    if (!asset) return undefined;
    return <div className="flex shrink-0 flex-wrap items-center gap-1 px-1">
      <Button size="sm" variant="ghost" aria-label={`Reassign ${asset.name}`} onClick={() => setTarget({ mode: 'transfer', asset })}>Reassign</Button>
      {!transferOnly && <Button size="sm" variant="ghost" className="text-destructive" aria-label={`Remove ${asset.name}`} onClick={() => { remove.reset(); setTarget({ mode: 'remove', asset }); }}>Remove</Button>}
    </div>;
  }

  function linkedPart(p: ComputerPart) {
    const category = sentence(p.type ?? slotOf(p.slot).label);
    const body = <>
      <Thumb type={category} name={p.name} />
      <span className="min-w-0 flex-1">
        <span className="block break-words text-sm font-medium text-foreground">{p.name}</span>
        <span className="block text-xs text-muted-foreground">{category}{p.assetId ? ' · Workstation' : ''}</span>
      </span>
      <span className="max-w-[40%] break-all text-right text-xs tabular-nums text-muted-foreground">{p.assetId ? p.serial ?? p.code ?? 'No serial number' : 'From the record'}</span>
    </>;
    const to = `/items/${p.assetId}${p.unitId ? `?piece=${encodeURIComponent(p.unitId)}` : ''}`;
    return <li key={`workstation:${p.key}`} className="flex min-w-0 flex-wrap items-center">{p.assetId ? <Link to={to} className={`min-w-0 flex-1 ${row} ${rowLink}`}>{body}</Link> : <div className={`${row} flex-1`}>{body}</div>}{actionsFor(linkedEquipmentTarget(p, systemId))}</li>;
  }

  return (
    <Panel title={title} action={action} flush>
      {parts.length || assets.length ? <ul className={`grid border-t border-border py-2 ${compact ? 'px-2 sm:grid-cols-2' : 'md:grid-cols-2'}`}>
          {parts.map((part) => renderPart && part.unitId ? renderPart(part, actionsFor(linkedEquipmentTarget(part, systemId), true)) : linkedPart(part))}
          {assets.map((assignment) => {
            const asset = assignment.asset;
            const unit = assignment.assetUnit;
            const unitId = unitIdOf(assignment);
            const category = sentence(asset?.category?.name ?? asset?.kind) || 'Asset';
            const serial = unit?.serialNumber ?? (!unitId ? asset?.serialNumber : null);
            const code = unit?.unitCode ?? asset?.assetTag;
            const body = <>
              <Thumb url={asset?.imageUrl} type={category} name={asset?.name} className={compact ? 'h-8 w-8' : undefined} />
              <span className="min-w-0 flex-1">
                <span className="block break-words text-sm font-medium text-foreground">{asset?.name ?? 'Asset record unavailable'}</span>
                <span className="block text-xs text-muted-foreground">{category} · Employee asset</span>
                {code && <span className="block text-xs text-muted-foreground">{code}</span>}
              </span>
              {serial && <span className="max-w-[40%] break-all text-right text-xs tabular-nums text-muted-foreground">{serial}</span>}
            </>;
            const to = asset?.kind === 'SOFTWARE' ? `/apps/${assignment.assetId}` : `/items/${assignment.assetId}${unitId ? `?piece=${encodeURIComponent(unitId)}` : ''}`;
            return <li key={`employee:${assignment.id}`} className="flex min-w-0 flex-wrap items-center">{asset ? <Link to={to} className={`min-w-0 flex-1 ${row} ${rowLink}`}>{body}</Link> : <div className={`${row} flex-1`}>{body}</div>}{actionsFor(employeeEquipmentTarget(assignment))}</li>;
          })}
        </ul> : !loading && !(employeeId && query.isError) && <Nothing>{empty}</Nothing>}
      {loading && <p role="status" className="px-5 py-4 text-sm text-muted-foreground">Loading employee assets.</p>}
      {employeeId && query.isError && <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
        <p role="alert" className="text-sm text-destructive">Could not load employee assets.</p>
        <Button size="sm" variant="outline" onClick={() => query.refetch()}>Try again</Button>
      </div>}
      {target?.mode === 'remove' && <Ask title={`Remove ${target.asset.name}?`} description="This returns the selected asset to available inventory. Its record and assignment history will be kept." yes="Remove" busy={remove.isPending} error={remove.error?.message} onClose={() => { if (!remove.isPending) setTarget(null); }} onYes={() => remove.mutate(target.asset, { onSuccess: () => { if (target.asset.kind === 'component' && target.asset.assetUnitId) onLinkedChanged?.(target.asset.assetUnitId); setTarget(null); } })} />}
      {target?.mode === 'transfer' && <TransferSystemAssetModal target={target.asset} systemId={systemId ?? ''} employeeId={employeeId ?? null} employeeOnly={Boolean(renderPart)} onClose={() => setTarget(null)} onTransferred={async () => {
        await client.invalidateQueries({ queryKey: ['simple'] });
        if (target.asset.kind === 'component' && target.asset.assetUnitId) onLinkedChanged?.(target.asset.assetUnitId);
      }} />}
    </Panel>
  );
}
