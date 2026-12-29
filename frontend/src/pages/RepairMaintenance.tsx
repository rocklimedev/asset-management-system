import { TablePagination } from '../components/list/TablePagination';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Wrench } from 'lucide-react';
import {
  useGetAssetUnitsQuery,
  useUpdateAssetUnitStatusMutation,
  type AssetUnit,
  type AssetUnitStatus,
} from '../services/api/asset.api';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';
import { RowActions } from '../components/ui/row-actions';
import { EmptyState, SkeletonCard } from '../components/ui/EmptyState';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import { request, useAct } from '../simple/api';
import { Ask } from '../simple/kit';
import { day, itemIcon, sentence } from '../simple/look';
import { Tile, Tiles, useView, ViewSwitch } from '../simple/view';
import { ReportDialog } from '../simple/Report';
import { toast } from '../components/ui/toast';

const PAGE_SIZE = 25;
export default function RepairMaintenance() {
  const [status, setStatus] = useState<'REPAIR' | 'DAMAGED' | 'LOST'>(() => {
    const value = new URLSearchParams(window.location.search).get('status');
    return value === 'DAMAGED' || value === 'LOST' ? value : 'REPAIR';
  });
  const [search, setSearch] = useState('');
  const [view, setView] = useView('repairs');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [params, setParams] = useSearchParams();
  const reporting = params.get('report') === '1';
  const [writeOff, setWriteOff] = useState<AssetUnit | null>(null);
  const dispose = useAct((id: string) =>
    request('POST', `/simple/units/${id}/status`, { status: 'DISPOSED', note: 'Written off' }),
  );
  const [selected, setSelected] = useState<AssetUnit | null>(null);
  const [targetStatus, setTargetStatus] = useState<AssetUnitStatus>('REPAIR');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [changeStatus, mutation] = useUpdateAssetUnitStatusMutation();
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);
  const list = useGetAssetUnitsQuery({
    status,
    search: query || undefined,
    page,
    pageSize: PAGE_SIZE,
  });
  const repairCount = useGetAssetUnitsQuery({ status: 'REPAIR', pageSize: 1 });
  const lostCount = useGetAssetUnitsQuery({ status: 'LOST', pageSize: 1 });
  const damagedCount = useGetAssetUnitsQuery({ status: 'DAMAGED', pageSize: 1 });
  const counts = {
    REPAIR: repairCount.currentData?.total,
    DAMAGED: damagedCount.currentData?.total,
    LOST: lostCount.currentData?.total,
  };
  const data = list.currentData;
  useEffect(() => {
    if (data && page > Math.max(1, data.totalPages)) setPage(Math.max(1, data.totalPages));
  }, [data, page]);
  function openStart() {
    setParams({ report: '1' }, { replace: true });
  }
  function openAction(unit: AssetUnit, next: AssetUnitStatus) {
    setSelected(unit);
    setNotes('');
    setError('');
    setTargetStatus(next);
  }
  function close() {
    if (!mutation.isLoading) {
      setSelected(null);
      setError('');
    }
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!selected || mutation.isLoading || !notes.trim()) return;
    setError('');
    try {
      await changeStatus({ id: selected.id, status: targetStatus, notes: notes.trim() }).unwrap();
      toast.add({
        title:
          targetStatus === 'REPAIR'
            ? 'Repair / maintenance started'
            : targetStatus === 'AVAILABLE'
              ? 'Asset is back in stock'
              : 'Asset marked damaged',
        type: 'success',
      });
      setSelected(null);
      setNotes('');
    } catch (e) {
      setError(
        (e as { data?: { message?: string } }).data?.message ||
          'Could not update this unit. Please try again.',
      );
    }
  }
  const actionsFor = (unit: AssetUnit) => (
    <RowActions
      recordName={unit.unitCode || unit.asset?.name || 'this unit'}
      primary={{
        label:
          unit.status === 'REPAIR'
            ? 'Complete'
            : unit.status === 'LOST'
              ? 'Mark as found'
              : 'Start repair',
        disabled: mutation.isLoading,
        onClick: () => openAction(unit, unit.status === 'DAMAGED' ? 'REPAIR' : 'AVAILABLE'),
      }}
      items={[
        ...(unit.status === 'REPAIR'
          ? [{ label: 'Mark damaged', onSelect: () => openAction(unit, 'DAMAGED') }]
          : []),
        {
          label: 'Write off',
          destructive: true,
          onSelect: () => {
            dispose.reset();
            setWriteOff(unit);
          },
        },
      ]}
    />
  );

  return (
    <div className="mx-auto max-w-[1400px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="Repairs"
        actions={
          <>
            <Button onClick={openStart}>
              <Plus className="mr-2 h-4 w-4" />
              Report a repair
            </Button>
          </>
        }
      />
      <section className="space-y-4 rounded-xl border bg-card p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2" aria-label="Maintenance status">
            {(['REPAIR', 'DAMAGED', 'LOST'] as const).map((value) => (
              <Button
                key={value}
                variant={status === value ? 'default' : 'outline'}
                aria-pressed={status === value}
                onClick={() => {
                  setStatus(value);
                  setPage(1);
                }}
              >
                {value === 'REPAIR' ? 'In repair' : sentence(value)}{' '}
                <span className="tabular-nums">{counts[value] ?? ''}</span>
              </Button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Input
              className="min-w-0 sm:w-72"
              aria-label="Search repair and maintenance assets"
              placeholder="Search asset, tag, unit or serial…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <ViewSwitch view={view} onChange={setView} />
          </div>
        </div>
        {list.isError ? (
          <EmptyState
            title="Could not load maintenance assets"
            description="Try loading the list again."
            action={<Button onClick={() => list.refetch()}>Retry</Button>}
          />
        ) : !data ? (
          <SkeletonCard />
        ) : !data.items.length ? (
          <EmptyState
            icon={Wrench}
            title={
              query
                ? 'No matching units'
                : status === 'REPAIR'
                  ? 'No assets currently in repair'
                  : status === 'LOST'
                    ? 'No lost assets'
                    : 'No damaged assets'
            }
            description={
              query
                ? 'Try a different asset name, tag or serial number.'
                : 'Report a repair to move an item here.'
            }
            action={<Button onClick={openStart}>Report a repair</Button>}
          />
        ) : (
          <>
            {view === 'boxes' ? (
              <Tiles busy={list.isFetching}>
                {data.items.map((unit) => {
                  const Icon = itemIcon(unit.asset?.name, unit.asset?.category?.name);
                  return (
                    <Tile
                      key={unit.id}
                      to={`/items/${unit.assetId}?piece=${unit.id}`}
                      title={unit.asset?.name || 'View item'}
                      sub={unit.unitCode || unit.serialNumber}
                      picture={
                        <Icon
                          className="h-12 w-12 text-muted-foreground"
                          strokeWidth={1.2}
                          aria-hidden="true"
                        />
                      }
                      action={actionsFor(unit)}
                    >
                      <p className="mt-2 line-clamp-3 break-words text-xs text-foreground">
                        {unit.notes || 'No notes'}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Since {day(unit.updatedAt)}
                      </p>
                    </Tile>
                  );
                })}
              </Tiles>
            ) : (
              <div className="overflow-x-auto" aria-busy={list.isFetching}>
                <table className="w-full text-left text-sm">
                  <thead className="border-b text-xs text-muted-foreground">
                    <tr>
                      {['Item', 'Notes', 'Since', ''].map((label) => (
                        <th key={label} className="px-3 py-3 font-medium">
                          {label || <span className="sr-only">Actions</span>}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data.items.map((unit) => (
                      <tr key={unit.id} className="hover:bg-muted/40">
                        <td className="px-3 py-4">
                          <Link
                            className="font-medium underline-offset-4 hover:underline"
                            to={`/items/${unit.assetId}?piece=${unit.id}`}
                          >
                            {unit.asset?.name || 'View asset'}
                          </Link>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {unit.unitCode || unit.serialNumber}
                          </p>
                        </td>
                        <td className="max-w-xs whitespace-pre-wrap break-words px-3 py-4">
                          {unit.notes || '—'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-4">{day(unit.updatedAt)}</td>
                        <td className="px-3 py-4">{actionsFor(unit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {data.totalPages > 1 && (
              <TablePagination
                page={page}
                pageSize={PAGE_SIZE}
                total={data.total}
                totalPages={data.totalPages}
                onPageChange={setPage}
                disabled={list.isFetching}
                noun="units"
              />
            )}
          </>
        )}
      </section>
      <Dialog
        open={Boolean(selected)}
        onOpenChange={(value) => {
          if (!value) close();
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {targetStatus === 'AVAILABLE'
                ? selected?.status === 'LOST'
                  ? 'Mark as found'
                  : 'Complete maintenance'
                : targetStatus === 'DAMAGED'
                  ? 'Mark asset damaged'
                  : 'Start repair / maintenance'}
            </DialogTitle>
            <DialogDescription>
              {selected
                ? (selected.asset?.name || 'Asset') +
                  ' · ' +
                  (selected.unitCode || selected.serialNumber || selected.id)
                : 'Choose an available or damaged unit. Return assigned equipment before starting maintenance.'}
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={submit}>
            <label className="block space-y-1 text-sm">
              <span>
                {targetStatus === 'AVAILABLE'
                  ? 'Work completed / service notes'
                  : 'Issue / maintenance notes'}
              </span>
              <Textarea
                required
                maxLength={5000}
                disabled={mutation.isLoading}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Describe the issue or work completed. Include the service provider or reference if useful."
              />
            </label>
            <p className="text-xs text-muted-foreground">
              This change and your notes are saved in the asset history.
            </p>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" disabled={mutation.isLoading} onClick={close}>
                Cancel
              </Button>
              <Button type="submit" disabled={!selected || !notes.trim() || mutation.isLoading}>
                {mutation.isLoading ? 'Saving…' : 'Save maintenance status'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      {reporting && <ReportDialog onClose={() => setParams({}, { replace: true })} />}
      {writeOff && (
        <Ask
          title="Write off this unit?"
          description={`${writeOff.asset?.name || 'This unit'} will leave your stock count. Its history is kept.`}
          yes="Write off"
          busy={dispose.isPending}
          error={dispose.error?.message}
          onClose={() => setWriteOff(null)}
          onYes={() => dispose.mutate(writeOff.id, { onSuccess: () => setWriteOff(null) })}
        />
      )}
    </div>
  );
}
