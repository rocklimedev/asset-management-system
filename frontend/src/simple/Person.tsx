import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Link2, LogOut, Monitor, PackageOpen, Printer, UserPlus } from 'lucide-react';
import EmployeeCredentials from '@/components/asset-manager/EmployeeCredentials';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { request, useAct, usePerson, type HeldItem, type PersonComputer } from './api';
import { formNumber } from './Forms';
import {
  Ask,
  Done,
  Facts,
  Head,
  LinkButton,
  Logo,
  Nothing,
  Page,
  Panel,
  TABLE,
  TD,
  TH,
  Thumb,
  Wait,
} from './kit';
import { count, day, sentence } from './look';
import { useGetRoleAccessQuery } from '@/services/api/role.api';
import { useGetUsersQuery } from '@/services/api/users.api';

function PersonLogin({ employeeId }: { employeeId: string }) {
  const { data: access } = useGetRoleAccessQuery(undefined, { refetchOnMountOrArgChange: true });
  const allowed = Boolean(access?.permissions.includes('users.manage'));
  const accounts = useGetUsersQuery(undefined, { skip: !allowed, refetchOnMountOrArgChange: true });
  if (!allowed) return null;
  if (accounts.isError)
    return (
      <Panel title="Application login">
        <p className="text-sm text-muted-foreground">
          Unable to load login information.{' '}
          <button className="underline" onClick={() => accounts.refetch()}>
            Retry
          </button>
        </p>
      </Panel>
    );
  if (!accounts.data)
    return (
      <Panel title="Application login">
        <p className="text-sm text-muted-foreground">Loading login information...</p>
      </Panel>
    );
  const users = Array.isArray(accounts.data) ? accounts.data : (accounts.data.data ?? []);
  const account = users.find((user) => user.employeeId === employeeId);
  return account ? (
    <Panel
      title="Application login"
      description="Linked user account"
      action={
        <Badge variant={account.status === 'ACTIVE' ? 'success' : 'outline'}>
          {account.status === 'ACTIVE' ? 'Login active' : 'Login disabled'}
        </Badge>
      }
    >
      <Facts
        items={[
          ['Account name', account.name],
          ['Login email', account.email],
          ['Role', sentence(account.role?.name) || 'No role'],
        ]}
      />
      <div className="mt-4">
        <LinkButton icon={Link2} to={`/employees?account=${account.id}`}>
          Manage login
        </LinkButton>
      </div>
    </Panel>
  ) : (
    <Panel
      title="Application login"
      action={
        <LinkButton icon={UserPlus} size="sm" to={`/employees?grant=${employeeId}`}>
          Grant access
        </LinkButton>
      }
    >
      <p className="text-sm text-muted-foreground">
        No linked login account. This employee can hold equipment without application access.
      </p>
    </Panel>
  );
}

function AssignedComputer({ computer }: { computer: PersonComputer }) {
  const specs = [computer.processor, computer.ram, computer.storage, computer.graphicsCard].filter(
    Boolean,
  );
  return (
    <article className="min-w-0 overflow-hidden rounded-lg border border-border">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-muted/40 p-4">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Thumb type={computer.type ?? 'Computer'} className="h-11 w-11 bg-card" />
          <div className="min-w-0">
            <h3 className="break-words text-sm font-semibold text-foreground">{computer.name}</h3>
            <p className="break-words text-xs text-muted-foreground">
              {[computer.systemTag, computer.type].filter(Boolean).join(' · ')}
            </p>
          </div>
        </div>
        <LinkButton
          to={`/workstations/${computer.id}`}
          icon={Monitor}
          size="sm"
        >
          View computer
        </LinkButton>
        {specs.length > 0 && (
          <p className="w-full break-words text-xs text-muted-foreground">{specs.join(' · ')}</p>
        )}
      </div>
      <div className="border-t border-border">
        <div className="flex items-center justify-between gap-2 px-4 py-3">
          <h4 className="text-sm font-medium text-foreground">Linked equipment</h4>
          <Badge variant="outline">{count(computer.equipment.length, 'item')}</Badge>
        </div>
        {computer.equipment.length ? (
          <ul className="divide-y divide-border border-t border-border">
            {computer.equipment.map((item) => (
              <li key={item.assignmentId}>
                <Link
                  to={`/items/${item.assetId}${item.unitId ? `?piece=${item.unitId}` : ''}`}
                  className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-muted/40"
                >
                  <Thumb url={item.imageUrl} type={item.type} name={item.name} />
                  <div className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-medium text-foreground">
                      {item.name}
                    </span>
                    <span className="block text-xs text-muted-foreground">{item.type}</span>
                  </div>
                  {(item.serial || item.code) && (
                    <span className="break-all text-xs text-muted-foreground">
                      {item.serial || item.code}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 pb-4 text-sm text-muted-foreground">
            No inventory equipment linked to this computer.
          </p>
        )}
      </div>
      {(computer.deviceId || computer.serialNumber) && <dl className="grid gap-3 border-t border-border p-4 sm:grid-cols-2 text-sm"><div><dt className="text-xs text-muted-foreground">Device ID</dt><dd className="break-all font-medium">{computer.deviceId || 'Not set'}</dd></div><div><dt className="text-xs text-muted-foreground">Serial number</dt><dd className="break-all font-medium">{computer.serialNumber || 'Not set'}</dd></div></dl>}
      {(computer.computerParts || computer.accessories) && (
        <div className="grid gap-4 border-t border-border p-4 sm:grid-cols-2">
          {computer.computerParts && (
            <div className="min-w-0">
              <h4 className="mb-1 text-xs font-medium text-muted-foreground">
                Recorded computer parts
              </h4>
              <p className="whitespace-pre-wrap break-words text-sm">{computer.computerParts}</p>
            </div>
          )}
          {computer.accessories && (
            <div className="min-w-0">
              <h4 className="mb-1 text-xs font-medium text-muted-foreground">
                Recorded accessories
              </h4>
              <p className="whitespace-pre-wrap break-words text-sm">{computer.accessories}</p>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

export default function Person() {
  const { id } = useParams();
  const q = usePerson(id);
  const [returned, setReturned] = useState<string | null>(null);
  const [keys, setKeys] = useState(false);
  const [one, setOne] = useState<HeldItem | null>(null);
  const back = useAct((unitId: string) =>
    request<{ formId: string | null }>('POST', '/simple/take-back', { unitIds: [unitId] }),
  );
  if (!q.data) return <Wait q={q} />;
  const p = q.data,
    here = p.status === 'ACTIVE' || p.status === 'ON_LEAVE';
  const computers = p.computers ?? [];
  return (
    <Page>
      <Head
        title={p.name}
        back={{ to: '/employees', label: 'Team' }}
        description={[p.designation, p.company].filter(Boolean).join(' · ')}
        actions={
          <>
            {(p.items.length > 0 || computers.length > 0) && (
              <LinkButton icon={Printer} to={`/slip/${p.id}`}>
                Handover form
              </LinkButton>
            )}
            {here && p.items.length > 0 && (
              <LinkButton icon={LogOut} to={`/take-back?person=${p.id}&all=1`}>
                Offboard
              </LinkButton>
            )}
            {here && (
              <LinkButton variant="default" icon={PackageOpen} to={`/give?person=${p.id}`}>
                Give equipment
              </LinkButton>
            )}
          </>
        }
      />
      {returned && (
        <Done
          title="Equipment returned"
          actions={
            <>
              <LinkButton variant="default" icon={Printer} to={`/forms/${returned}`}>
                Print return form
              </LinkButton>
              <Button variant="outline" onClick={() => setReturned(null)}>
                Close
              </Button>
            </>
          }
        >
          It is back in stock.
        </Done>
      )}
      <Panel
        title="Details"
        action={<Badge variant={p.status === 'ACTIVE' ? 'success' : 'outline'}>{p.status}</Badge>}
      >
        <Facts
          items={[
            ['Employee code', p.code],
            [
              'Email',
              <a
                key="e"
                className="text-primary underline-offset-4 hover:underline"
                href={`mailto:${p.email}`}
              >
                {p.email}
              </a>,
            ],
            ['Phone', p.phone || '—'],
            ['Joined', day(p.joiningDate)],
          ]}
        />
      </Panel>
      <PersonLogin employeeId={p.id} />
      <Panel title="Assigned computers" description={count(computers.length, 'computer')} action={here && <LinkButton size="sm" icon={Monitor} to={`/workstations/build?person=${p.id}`}>Build workstation</LinkButton>}>
        {computers.length ? (
          <div className="space-y-4">
            {computers.map((computer) => (
              <AssignedComputer key={computer.id} computer={computer} />
            ))}
          </div>
        ) : (
          <Nothing>No computers assigned.</Nothing>
        )}
      </Panel>
      <Panel title="Directly assigned equipment" description={count(p.items.length, 'item')} flush>
        {p.items.length ? (
          <div className="relative overflow-x-auto border-t border-border">
            <table className={TABLE}>
              <thead>
                <tr>
                  {['Item', 'Serial or code', 'Given on', ''].map((h, i) => (
                    <th key={i} className={TH}>
                      {h || <span className="sr-only">Actions</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {p.items.map((i) => (
                  <tr key={i.assignmentId} className="hover:bg-muted/40">
                    <td className={TD}>
                      <Link
                        to={`/items/${i.assetId}?piece=${i.unitId}`}
                        className="flex items-center gap-3 font-medium text-foreground hover:underline"
                      >
                        <Thumb url={i.imageUrl} type={i.type} name={i.name} />
                        {i.name}
                      </Link>
                    </td>
                    <td className={TD}>{i.serial ?? i.code}</td>
                    <td className={`${TD} whitespace-nowrap`}>{day(i.since)}</td>
                    <td className={`${TD} text-right`}>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          back.reset();
                          setOne(i);
                        }}
                      >
                        Take back
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Nothing>No directly assigned equipment.</Nothing>
        )}
      </Panel>
      <Panel title="Software" description={count(p.apps.length, 'app')}>
        {p.apps.length ? (
          <div className="flex flex-wrap gap-2">
            {p.apps.map((a) => (
              <Link
                key={a.assignmentId}
                to={`/apps/${a.id}`}
                className="flex items-center gap-2 rounded-lg border border-border bg-card py-1.5 pl-1.5 pr-3 text-sm font-medium text-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Logo url={a.logoUrl} name={a.name} className="h-7 w-7 text-xs" />
                {a.name}
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No software assigned.</p>
        )}
      </Panel>
      <Panel title="Forms" description="Handover and return forms, ready to print again." flush>
        {p.forms.length ? (
          <ul className="divide-y divide-border border-t border-border">
            {p.forms.map((f) => (
              <li key={f.id} className="flex items-center gap-4 px-5 py-3 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-foreground">
                    {f.kind === 'HANDOVER' ? 'Handover' : 'Return'} {formNumber(f)}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {count(f.count, 'item')} · {day(f.createdAt)} · {f.byName}
                  </span>
                </span>
                <LinkButton size="sm" to={`/forms/${f.id}`} icon={Printer}>
                  Print
                </LinkButton>
              </li>
            ))}
          </ul>
        ) : (
          <Nothing>No forms yet. One is made each time equipment is given or taken back.</Nothing>
        )}
      </Panel>
      <Panel
        title="Saved logins"
        action={
          <Button size="sm" variant="outline" aria-expanded={keys} onClick={() => setKeys(!keys)}>
            {keys ? 'Hide' : 'Show'}
          </Button>
        }
      >
        {keys ? (
          <EmployeeCredentials employeeId={p.id} />
        ) : (
          <p className="text-sm text-muted-foreground">Hidden until you choose to show them.</p>
        )}
      </Panel>
      {one && (
        <Ask
          title="Take back this item?"
          description={`${one.name} will be returned to stock from ${p.name}.`}
          yes="Take back"
          busy={back.isPending}
          error={back.error?.message}
          onClose={() => setOne(null)}
          onYes={() =>
            back.mutate(one.unitId, {
              onSuccess: ({ formId }) => {
                setOne(null);
                setReturned(formId);
              },
            })
          }
        />
      )}
    </Page>
  );
}
