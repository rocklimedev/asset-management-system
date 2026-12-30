import { useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowDownUp, CheckCircle2, GitMerge, Package, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/components/ui/toast';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { TablePagination } from '@/components/list/TablePagination';
import {
  useGetAssetQuery,
  useGetAssetsQuery,
  type Asset,
  type AssetKind,
} from '@/services/api/asset.api';
import { Find, Head, Page, Panel, Problem, Thumb } from '@/simple/kit';
import { request, useAct, useAny } from '@/simple/api';
import { cn } from '@/lib/utils';

type Summary = {
  id: string;
  name: string;
  assetTag: string | null;
  quantity: number;
  units: number;
  assigned: number;
  attachments: number;
  receipts: number;
};
type Preview = {
  target: Summary;
  source: Summary;
  conflicts: string[];
  canMerge: boolean;
  result: {
    quantity: number;
    quantityAssigned: number;
    units: number;
    attachments: number;
    receipts: number;
    status: string;
  };
};
type Result = { id: string; kind: AssetKind; units: number };

function AssetIdentity({ asset }: { asset: Asset }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Thumb
        url={asset.imageUrl}
        type={asset.category?.name}
        name={asset.name}
        className="h-12 w-12"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{asset.name}</p>
        <p className="truncate text-xs text-muted-foreground">
          {[asset.assetTag, asset.category?.name, asset.manufacturer, asset.model]
            .filter(Boolean)
            .join(' · ') || 'Asset record'}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {asset.quantity ?? 0} units · {asset.quantityAssigned ?? 0} assigned
        </p>
      </div>
    </div>
  );
}

function PickAsset({
  target,
  onPick,
  kind,
  disabled,
}: {
  target?: Asset;
  onPick: (asset: Asset) => void;
  kind?: AssetKind;
  disabled: boolean;
}) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const query = useGetAssetsQuery(
    {
      search: search.trim() || undefined,
      kind: target?.kind ?? kind,
      categoryId: target?.categoryId,
      page,
      pageSize: 10,
      sortBy: 'name',
      sortDir: 'ASC',
    },
    { refetchOnMountOrArgChange: true },
  );
  const candidates = (query.currentData?.items ?? []).filter(
    (a) =>
      a.id !== target?.id &&
      (!target || (a.categoryId === target.categoryId && a.kind === target.kind)),
  );
  return (
    <Panel
      title={target ? 'Select duplicate asset' : 'Select asset to retain'}
      description={
        target
          ? 'Only assets in the exact same category are shown.'
          : 'This record will keep its identity and descriptive details.'
      }
      flush
    >
      <div className="px-5 pb-4">
        <Find
          label="Search asset name, tag or serial"
          value={search}
          onChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
        />
      </div>
      {query.isError ? (
        <div className="px-5 pb-5 space-y-3">
          <Problem>Could not load assets.</Problem>
          <Button variant="outline" onClick={() => query.refetch()}>
            Retry
          </Button>
        </div>
      ) : query.isFetching && !query.currentData ? (
        <p role="status" className="px-5 py-8 text-sm text-muted-foreground">
          Loading assets…
        </p>
      ) : !candidates.length ? (
        <div className="flex flex-col items-center gap-2 border-t border-border px-5 py-10 text-center text-sm text-muted-foreground">
          <Search className="h-6 w-6" aria-hidden="true" />
          {target ? 'No other matching assets on this page.' : 'No assets found.'}
        </div>
      ) : (
        <div
          className={cn(
            'divide-y divide-border border-t border-border',
            query.isFetching && 'opacity-70',
          )}
        >
          {candidates.map((asset) => (
            <button
              type="button"
              key={asset.id}
              disabled={disabled || query.isFetching}
              onClick={() => onPick(asset)}
              className="flex w-full items-center gap-4 px-5 py-3 text-left hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-50"
            >
              <div className="min-w-0 flex-1">
                <AssetIdentity asset={asset} />
              </div>
              <span className="shrink-0 text-sm font-medium text-primary">Select</span>
            </button>
          ))}
        </div>
      )}
      <TablePagination
        page={page}
        pageSize={10}
        total={query.currentData?.total ?? 0}
        totalPages={Math.max(1, Math.ceil((query.currentData?.total ?? 0) / 10))}
        onPageChange={setPage}
        disabled={disabled || query.isFetching}
        noun="assets"
      />
    </Panel>
  );
}

function SelectedAsset({
  asset,
  retained,
  onClear,
  disabled,
}: {
  asset: Asset;
  retained: boolean;
  onClear?: () => void;
  disabled: boolean;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-card">
      <div className="mb-3 flex items-center justify-between gap-2">
        <Badge variant={retained ? 'success' : 'outline'}>
          {retained ? 'Retain this record' : 'Merge into retained record'}
        </Badge>
        {onClear && (
          <Button
            size="sm"
            variant="ghost"
            onClick={onClear}
            disabled={disabled}
            aria-label={retained ? 'Change retained asset' : 'Change duplicate asset'}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>
      <AssetIdentity asset={asset} />
    </div>
  );
}

export default function AssetMergePage() {
  const { assetId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { state } = useLocation();
  const confirm = useConfirm();
  const detail = useGetAssetQuery(assetId ?? '', {
    skip: !assetId,
    refetchOnMountOrArgChange: true,
  });
  const [chosenTarget, setTarget] = useState<Asset | null>(null);
  const [chosenSource, setSource] = useState<Asset | null>(null);
  const initial = assetId ? detail.currentData?.data : undefined;
  const target = chosenTarget ?? initial;
  const source = chosenSource;
  const kind =
    params.get('kind') === 'SOFTWARE'
      ? 'SOFTWARE'
      : params.get('kind') === 'HARDWARE'
        ? 'HARDWARE'
        : undefined;
  const returnTo = (state as { returnTo?: string } | null)?.returnTo;
  const back =
    returnTo && /^\/(?:inventory|items\/[^/?#]+|apps\/[^/?#]+)(?:[/?]|$)/.test(returnTo)
      ? returnTo
      : assetId && initial
        ? initial.kind === 'SOFTWARE'
          ? `/apps/${assetId}`
          : `/items/${assetId}`
        : '/inventory';
  const preview = useAny<Preview>(
    target && source ? `/assets/${target.id}/merge-preview/${source.id}` : null,
  );
  const merge = useAct<{ targetId: string; sourceId: string }, Result>(({ targetId, sourceId }) =>
    request('POST', `/assets/${targetId}/merge`, { sourceId }),
  );
  const busy = merge.isPending;

  const clearSource = () => {
    setSource(null);
    merge.reset();
  };
  const clearTarget = () => {
    setTarget(null);
    clearSource();
  };
  async function submit() {
    if (!target || !source || !preview.data?.canMerge || preview.isFetching || busy) return;
    const approved = await confirm({
      title: 'Merge these assets?',
      description: `${source.name} will be merged into ${target.name}. The duplicate record will be removed permanently. All units, attachments, receiving records and custody history will be retained under ${target.name}.`,
      confirmLabel: 'Merge assets',
      tone: 'danger',
    });
    if (!approved) return;
    merge.mutate(
      { targetId: target.id, sourceId: source.id },
      {
        onSuccess: (result) => {
          toast.add({
            title: 'Assets merged',
            description: `${result.units} units retained.`,
            type: 'success',
          });
          navigate(result.kind === 'SOFTWARE' ? `/apps/${result.id}` : `/items/${result.id}`, {
            replace: true,
          });
        },
      },
    );
  }

  if (assetId && !target)
    return (
      <Page>
        <Head title="Merge assets" back={{ to: back, label: 'Back' }} />
        {detail.isError ? (
          <>
            <Problem>Could not load this asset.</Problem>
            <Button variant="outline" onClick={() => detail.refetch()}>
              Retry
            </Button>
          </>
        ) : (
          <p role="status" className="text-sm text-muted-foreground">
            Loading asset…
          </p>
        )}
      </Page>
    );

  return (
    <Page>
      <Head
        title="Merge assets"
        description="Consolidate duplicate records without changing the physical units or their custody."
        back={{ to: back, label: 'Back' }}
      />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(300px,400px)] lg:items-start">
        <div className="min-w-0 space-y-5">
          {!target ? (
            <PickAsset
              key="target"
              onPick={(asset) => {
                setTarget(asset);
                clearSource();
              }}
              disabled={busy}
              kind={kind}
            />
          ) : (
            <>
              <SelectedAsset
                asset={target}
                retained
                disabled={busy}
                onClear={!assetId ? clearTarget : undefined}
              />
              {source ? (
                <>
                  <div className="flex justify-center">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => {
                        setTarget(source);
                        setSource(target);
                        merge.reset();
                      }}
                    >
                      <ArrowDownUp className="h-4 w-4" aria-hidden="true" /> Swap retained asset
                    </Button>
                  </div>
                  <SelectedAsset
                    asset={source}
                    retained={false}
                    onClear={clearSource}
                    disabled={busy}
                  />
                </>
              ) : (
                <PickAsset
                  key={target.id}
                  target={target}
                  disabled={busy}
                  onPick={(asset) => {
                    setSource(asset);
                    merge.reset();
                  }}
                />
              )}
            </>
          )}
        </div>
        <div className="min-w-0 space-y-4">
          <Panel title="Merge preview">
            {!target || !source ? (
              <div className="flex flex-col items-center gap-2 py-7 text-center text-sm text-muted-foreground">
                <Package className="h-7 w-7" aria-hidden="true" />
                Select two assets to check for conflicts.
              </div>
            ) : preview.isFetching ? (
              <p role="status" className="text-sm text-muted-foreground">
                Checking inventory, custody and documents…
              </p>
            ) : preview.error ? (
              <div className="space-y-3">
                <Problem>{preview.error.message}</Problem>
                <Button variant="outline" onClick={() => preview.refetch()}>
                  Check again
                </Button>
              </div>
            ) : (
              preview.data && (
                <div className="space-y-4">
                  {preview.data.canMerge ? (
                    <div className="flex items-center gap-2 rounded-lg border border-success-border bg-success-muted p-3 text-sm text-success-strong">
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      No custody conflicts found
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <p className="text-sm font-semibold text-destructive">Merge blocked</p>
                      {preview.data.conflicts.map((conflict) => (
                        <Problem key={conflict}>{conflict}</Problem>
                      ))}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      ['Total quantity', preview.data.result.quantity],
                      ['Physical units', preview.data.result.units],
                      ['Assigned units', preview.data.result.quantityAssigned],
                      ['Asset images & documents', preview.data.result.attachments],
                      ['Receiving records', preview.data.result.receipts],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-lg border border-border bg-muted/30 p-3">
                        <p className="text-xs text-muted-foreground">{label}</p>
                        <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    The retained asset keeps its name, tag, organisation and other descriptive
                    fields. Existing unit IDs, barcodes, custody, photographs, invoices, receiving
                    records and history are preserved. The duplicate record is removed.
                  </p>
                </div>
              )
            )}
          </Panel>
          <Problem>{merge.error?.message}</Problem>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" disabled={busy} onClick={() => navigate(back)}>
              Cancel
            </Button>
            <Button
              disabled={
                busy ||
                preview.isFetching ||
                Boolean(preview.error) ||
                !preview.data?.canMerge ||
                !target ||
                !source
              }
              onClick={() => void submit()}
            >
              <GitMerge className="h-4 w-4" aria-hidden="true" />
              {busy ? 'Merging…' : 'Merge assets'}
            </Button>
          </div>
        </div>
      </div>
    </Page>
  );
}
