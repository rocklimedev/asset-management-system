import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronRight,
  FilePlus2,
  GitMerge,
  IdCard,
  PackageOpen,
  Plus,
  Undo2,
} from 'lucide-react';

import { TablePagination } from '../components/list/TablePagination';
import { AssetDetailDrawer } from '../components/asset-manager/AssetDetailDrawer';
import { EmptyState, SkeletonCard } from '../components/ui/EmptyState';
import { Badge } from '../components/ui/badge';
import { cn } from '@/lib/utils';
import {
  useGetAssetCategoriesQuery,
  useGetAssetQuery,
  useGetAssetsQuery,
  type Asset,
  type AssetKind,
  type AssetStatus,
} from '../services/api/asset.api';
import { useHandScanner } from '../simple/barcode';
import { Find, Head, LinkButton, Page, SELECT, Thumb } from '../simple/kit';
import { itemIcon, sentence } from '../simple/look';
import { Tile, Tiles, useView, ViewSwitch } from '../simple/view';

// ============================================================
// INVENTORY
// A list and nothing else: what it is, who has it, how many are
// left. Everything you can do to an item is on the item's page.
// ============================================================

const STATUS: Record<
  AssetStatus,
  { label: string; variant: 'success' | 'secondary' | 'destructive' | 'outline' }
> = {
  AVAILABLE: { label: 'In stock', variant: 'success' },
  ASSIGNED: { label: 'With someone', variant: 'secondary' },
  IDLE: { label: 'Idle', variant: 'outline' },
  REPAIR: { label: 'In repair', variant: 'destructive' },
  DAMAGED: { label: 'Damaged', variant: 'destructive' },
  LOST: { label: 'Lost', variant: 'destructive' },
  RETIRED: { label: 'Retired', variant: 'outline' },
  DISPOSED: { label: 'Disposed', variant: 'outline' },
};

const PAGE_SIZE = 25;

/** First holder, and how many more there are. */
function heldBy(asset: Asset) {
  const names = [
    ...new Set(
      (asset.assignments ?? [])
        .filter((assignment) => !assignment.status || assignment.status === 'ACTIVE')
        .map(
          (assignment) =>
            assignment.employee?.name ??
            assignment.system?.employee?.name ??
            assignment.system?.systemTag,
        )
        .filter(Boolean),
    ),
  ];
  return names.length > 1 ? `${names[0]} and ${names.length - 1} more` : (names[0] ?? '—');
}

function facts(asset: Asset) {
  const software = asset.kind === 'SOFTWARE';
  const quantity = asset.quantity ?? 1;
  const left = quantity - (asset.quantityAssigned ?? 0);
  return {
    software,
    quantity,
    left,
    to: software ? `/apps/${asset.id}` : `/items/${asset.id}`,
    low: asset.reorderLevel != null && left <= asset.reorderLevel,
  };
}

export default function Inventory() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [view, setView] = useView('inventory');
  // A barcode scanner opens that item's card from here too.
  useHandScanner((code) => navigate(`/cards/${encodeURIComponent(code)}`));
  const [sort, setSort] = useState<{ by: string; dir: 'ASC' | 'DESC' }>({ by: 'name', dir: 'ASC' });

  // Filters live in the address, so a link can open the list already filtered.
  const statusParam = params.get('status') ?? '';
  const status = (statusParam in STATUS ? statusParam : '') as AssetStatus | '';
  const kind: AssetKind = params.get('kind') === 'SOFTWARE' ? 'SOFTWARE' : 'HARDWARE';
  const categoryId = params.get('category') ?? '';
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1);

  function put(changes: Record<string, string>) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (!('page' in changes)) next.delete('page');
        for (const [key, value] of Object.entries(changes))
          if (value) next.set(key, value);
          else next.delete(key);
        return next;
      },
      { replace: !('page' in changes) },
    );
  }

  const { data: categories = [] } = useGetAssetCategoriesQuery({ isActive: true });
  const { data, isLoading, isFetching, isError } = useGetAssetsQuery(
    {
      search: search.trim() || undefined,
      anyUnitStatus: status || undefined,
      kind,
      categoryId: categoryId || undefined,
      sortBy: sort.by,
      sortDir: sort.dir,
      page,
      pageSize: PAGE_SIZE,
    },
    { refetchOnMountOrArgChange: true },
  );
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = Boolean(search.trim() || status || categoryId);

  // A page number past the end, for example from an old link.
  useEffect(() => {
    if (data && page > totalPages) put({ page: String(totalPages) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, page, totalPages]);

  // Older links: ?assetId= opens the record, ?create=1 redirects to the creation page.
  const recordId = params.get('assetId') ?? '';
  const { data: record } = useGetAssetQuery(recordId, { skip: !recordId });

  if (params.get('create') === '1') {
    const previous = new URLSearchParams(params);
    previous.delete('create');
    previous.delete('assetId');
    return (
      <Navigate
        to="/inventory/new"
        replace
        state={{
          returnTo: `/inventory${previous.size ? `?${previous.toString()}` : ''}`,
          draft: { kind, categoryId },
        }}
      />
    );
  }

  const heading = (key: string, label: string) => {
    const on = sort.by === key;
    const Arrow = sort.dir === 'ASC' ? ArrowUp : ArrowDown;
    return (
      <button
        type="button"
        onClick={() => {
          setSort({ by: key, dir: on && sort.dir === 'ASC' ? 'DESC' : 'ASC' });
          put({});
        }}
        className="inline-flex items-center gap-1 rounded outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        {label}
        {on && <Arrow className="h-3 w-3" aria-hidden="true" />}
      </button>
    );
  };

  return (
    <Page>
      <Head
        title="Inventory"
        actions={
          <>
            <LinkButton to="/take-back" icon={Undo2}>
              Take back
            </LinkButton>
            <LinkButton to="/give" icon={PackageOpen}>
              Give equipment
            </LinkButton>
            <LinkButton to={`/inventory/merge?kind=${kind}`} icon={GitMerge}>
              Merge assets
            </LinkButton>
            <LinkButton to="/inventory/new" icon={FilePlus2}>
              Create asset
            </LinkButton>
            <LinkButton to="/add" variant="default" icon={Plus}>
              Add equipment
            </LinkButton>
          </>
        }
      />

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="grid flex-1 gap-2 sm:grid-cols-[minmax(0,26rem)_11rem_11rem]">
          <Find
            label="Search item, serial number or person"
            value={search}
            onChange={(value) => {
              setSearch(value);
              put({});
            }}
          />
          <select
            aria-label="Category"
            value={categoryId}
            onChange={(event) => put({ category: event.target.value })}
            className={SELECT}
          >
            <option value="">All categories</option>
            {categories
              .filter((category) => category.type === kind)
              .map((category) => (
                <option key={category.id} value={category.id}>
                  {sentence(category.name)}
                </option>
              ))}
          </select>
          <select
            aria-label="Status"
            value={status}
            onChange={(event) => put({ status: event.target.value })}
            className={SELECT}
          >
            <option value="">Any status</option>
            {Object.entries(STATUS).map(([value, { label }]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <ViewSwitch view={view} onChange={setView} className="self-end sm:self-auto" />
      </div>

      {isError ? (
        <EmptyState
          title="Couldn't load equipment"
          description="Refresh the page or try again in a moment."
        />
      ) : isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, index) => (
            <SkeletonCard key={index} />
          ))}
        </div>
      ) : !items.length ? (
        <EmptyState
          title={filtered ? 'No matches' : 'No equipment yet'}
          description={
            filtered
              ? 'Clear a filter or try another word.'
              : 'Add your first laptop or phone to start tracking it.'
          }
        />
      ) : (
        <div>
          {view === 'boxes' ? (
            <Tiles busy={isFetching}>
              {items.map((asset) => {
                const f = facts(asset);
                const Icon = itemIcon(asset.name, f.software ? 'Software' : asset.category?.name);
                return (
                  <Tile
                    key={asset.id}
                    to={f.to}
                    title={asset.name}
                    sub={sentence(asset.category?.name)}
                    white={Boolean(asset.imageUrl)}
                    picture={
                      asset.imageUrl ? (
                        <img
                          src={asset.imageUrl}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <Icon
                          className="h-12 w-12 text-muted-foreground"
                          strokeWidth={1.2}
                          aria-hidden="true"
                        />
                      )
                    }
                    badge={
                      <Badge variant={STATUS[asset.status]?.variant ?? 'outline'}>
                        {STATUS[asset.status]?.label ?? sentence(asset.status)}
                      </Badge>
                    }
                    action={
                      !f.software && (
                        <Link
                          to={`/cards/${asset.id}`}
                          title="Item card and barcode"
                          aria-label={`Item card and barcode, ${asset.name}`}
                          className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <IdCard className="h-[1.125rem] w-[1.125rem]" aria-hidden="true" />
                        </Link>
                      )
                    }
                  >
                    <p className="mt-2 truncate text-xs text-muted-foreground">
                      <span className={cn(f.low && 'font-medium text-destructive-strong')}>
                        {f.left} of {f.quantity} in stock
                      </span>
                    </p>
                  </Tile>
                );
              })}
            </Tiles>
          ) : (
            <div
              className={cn(
                'relative overflow-x-auto rounded-xl border border-border bg-card transition-opacity',
                isFetching && 'opacity-70',
              )}
              aria-busy={isFetching}
            >
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border text-xs text-muted-foreground">
                  <tr>
                    <th className="px-5 py-3 font-medium">{heading('name', 'Item')}</th>
                    <th className="hidden px-5 py-3 font-medium md:table-cell">Held by</th>
                    <th className="hidden px-5 py-3 font-medium sm:table-cell">In stock</th>
                    <th className="px-5 py-3 font-medium">{heading('status', 'Status')}</th>
                    <th className="hidden w-12 px-5 py-3 sm:table-cell">
                      <span className="sr-only">Open</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.map((asset) => {
                    const { software, to, quantity, left, low } = facts(asset);
                    return (
                      <tr
                        key={asset.id}
                        onClick={() => navigate(to)}
                        className="group cursor-pointer hover:bg-muted/40"
                      >
                        <td className="px-5 py-3">
                          <span className="flex items-center gap-4">
                            <Thumb
                              url={asset.imageUrl}
                              type={software ? 'Software' : asset.category?.name}
                              name={asset.name}
                              className="h-10 w-10 text-foreground"
                            />
                            <span className="min-w-0">
                              <Link
                                to={to}
                                onClick={(event) => event.stopPropagation()}
                                className="block font-medium text-foreground outline-none hover:underline focus-visible:underline"
                              >
                                {asset.name}
                              </Link>
                              <span className="block text-xs text-muted-foreground">
                                {sentence(asset.category?.name)}
                              </span>
                            </span>
                          </span>
                        </td>
                        <td className="hidden px-5 py-3 text-muted-foreground md:table-cell">
                          {heldBy(asset)}
                        </td>
                        <td className="hidden whitespace-nowrap px-5 py-3 text-muted-foreground sm:table-cell">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5',
                              low && 'font-medium text-destructive-strong',
                            )}
                            title={low ? 'Running low' : undefined}
                          >
                            {left} of {quantity}
                            {low && (
                              <AlertTriangle className="h-3.5 w-3.5" aria-label="Running low" />
                            )}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-3">
                          <Badge variant={STATUS[asset.status]?.variant ?? 'outline'}>
                            {STATUS[asset.status]?.label ?? sentence(asset.status)}
                          </Badge>
                        </td>
                        <td className="hidden px-5 py-3 sm:table-cell">
                          <ChevronRight
                            className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {totalPages > 1 && (
            <TablePagination
              page={page}
              pageSize={PAGE_SIZE}
              total={total}
              totalPages={totalPages}
              onPageChange={(next) => put({ page: String(next) })}
              disabled={isFetching}
              noun="items"
            />
          )}
        </div>
      )}

      <AssetDetailDrawer
        asset={recordId ? (record?.data ?? null) : null}
        onClose={() => put({ assetId: '' })}
        onTransfer={() => navigate(`/items/${recordId}`)}
        onEdit={(asset) =>
          navigate(`/inventory/${asset.id}/edit`, {
            state: { returnTo: `/inventory?${params.toString()}` },
          })
        }
      />
    </Page>
  );
}
