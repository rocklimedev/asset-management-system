import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { AssetForm, type AssetCreationDraft } from '@/components/asset-manager/CreateAssetModal';
import { useMeta } from '@/simple/api';
import { useGetAssetQuery } from '@/services/api/asset.api';
import { Head, Page, Problem } from '@/simple/kit';
import { Button } from '@/components/ui/button';

interface CreationState {
  returnTo?: string;
  draft?: AssetCreationDraft;
}

export default function AssetCreate() {
  const navigate = useNavigate();
  const { assetId } = useParams();
  const { state } = useLocation();
  const { draft, returnTo } = (state ?? {}) as CreationState;
  const meta = useMeta();
  const record = useGetAssetQuery(assetId ?? '', {
    skip: !assetId,
    refetchOnMountOrArgChange: true,
  });
  const asset = record.currentData?.data;
  const back =
    returnTo && /^\/(?:inventory|asset-manager|add|(?:items|apps)\/[^/?#]+)(?:\?|$)/.test(returnTo)
      ? returnTo
      : asset
        ? `/inventory?kind=${asset.kind}&assetId=${encodeURIComponent(asset.id)}`
        : '/inventory';

  if (assetId && (!asset || (record.isFetching && !record.currentData))) {
    return (
      <Page>
        <Head title="Edit asset" back={{ to: back, label: 'Back' }} />
        {record.isError ? (
          <>
            <Problem>Could not load the asset record.</Problem>
            <Button variant="outline" onClick={() => record.refetch()}>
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
  }

  return (
    <AssetForm
      key={assetId ?? 'new'}
      open
      presentation="page"
      asset={asset}
      draft={draft}
      locations={meta.data?.places ?? []}
      organisations={meta.data?.companies ?? []}
      onClose={() => navigate(back, { replace: true })}
      onCreated={({ id, kind }) =>
        navigate(`/inventory?kind=${kind}&assetId=${encodeURIComponent(id)}`, { replace: true })
      }
      onUpdated={({ id, kind }) =>
        navigate(
          kind !== asset?.kind ? `/inventory?kind=${kind}&assetId=${encodeURIComponent(id)}` : back,
          { replace: true },
        )
      }
    />
  );
}
