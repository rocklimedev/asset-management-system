import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { WorkstationForm } from '@/components/systems/WorkstationForm';
import { useGetOrganisationsQuery } from '@/services/api/employees.api';
import { useGetSystemQuery, useGetSystemSpecsQuery } from '@/services/api/asset.api';
import { Head, Page, Problem } from '@/simple/kit';
import { Button } from '@/components/ui/button';

function workstationDetail(id: string) {
  return `/asset-manager?view=computers&system=${encodeURIComponent(id)}`;
}

export default function WorkstationEditor() {
  const navigate = useNavigate();
  const { systemId } = useParams();
  const { state } = useLocation();
  const record = useGetSystemQuery(systemId ?? '', {
    skip: !systemId,
    refetchOnMountOrArgChange: true,
  });
  const specs = useGetSystemSpecsQuery(systemId ?? '', {
    skip: !systemId,
    refetchOnMountOrArgChange: true,
  });
  const organisationQuery = useGetOrganisationsQuery();
  const organisationData = organisationQuery.data;
  const organisations = Array.isArray(organisationData)
    ? organisationData
    : (organisationData?.items ?? []);
  const returnTo = (state as { returnTo?: string } | null)?.returnTo;
  const back = systemId
    ? workstationDetail(systemId)
    : returnTo && /^\/asset-manager(?:\?|$)/.test(returnTo)
      ? returnTo
      : '/asset-manager';

  // Wait for both the record and its specifications before mounting the editor.
  // Once mounted, refreshing either query must not reset the user's draft.
  const recordMissing = !!systemId && !record.currentData;
  const specsMissing = !!systemId && specs.currentData === undefined && !specs.isSuccess;
  if (recordMissing || specsMissing) {
    const failed = (recordMissing && record.isError) || (specsMissing && specs.isError);
    return (
      <Page>
        <Head title="Edit workstation" back={{ to: back, label: 'Back to asset manager' }} />
        {failed ? (
          <>
            <Problem>Could not load the workstation or its specifications.</Problem>
            <Button
              variant="outline"
              onClick={() => {
                if (recordMissing) void record.refetch();
                if (specsMissing) void specs.refetch();
              }}
            >
              Retry
            </Button>
          </>
        ) : (
          <p role="status" className="text-sm text-muted-foreground">
            Loading workstation.
          </p>
        )}
      </Page>
    );
  }

  return (
    <WorkstationForm
      key={systemId ?? 'new'}
      system={systemId ? record.currentData : undefined}
      initialSpecs={systemId ? specs.currentData : undefined}
      organisations={organisations}
      onClose={() => navigate(back, { replace: true })}
      onSaved={(id) => navigate(workstationDetail(id), { replace: true })}
    />
  );
}
