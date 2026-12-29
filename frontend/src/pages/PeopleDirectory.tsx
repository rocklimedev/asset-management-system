import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Download,
  Eye,
  Link2,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import dayjs from 'dayjs';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RowActions, type RowActionItem } from '@/components/ui/row-actions';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { toast } from '@/components/ui/toast';
import { StatusPill, TablePagination, type PillTone } from '@/components/list';
import EmployeeFormModal, {
  getEmptyEmployeeForm,
  STATUS_OPTIONS,
  type EmployeeFormValues,
} from '@/components/asset-manager/EmployeeFormModal';
import EmployeeDetailDrawer from '@/components/asset-manager/EmployeeDetailDrawer';
import EmployeeAssetModal from '@/components/asset-manager/EmployeeAssetModal';
import AddUserModal from '@/components/users/AddUserModal';
import UpdateRoleModal from '@/components/users/UpdateRoleModal';
import { useGetRoleAccessQuery } from '@/services/api/role.api';
import {
  useGetEmployeeDirectoryQuery,
  useGetOrganisationsQuery,
  useLazyGetEmployeeQuery,
  useCreateEmployeeMutation,
  useUpdateEmployeeMutation,
  useRemoveEmployeeMutation,
  useDeleteEmployeeMutation,
  type Employee,
  type CreateEmployeeRequest,
  type EmployeeResponse,
} from '@/services/api/employees.api';
import {
  useGetUsersQuery,
  useDeleteUserMutation,
  useSetUserStatusMutation,
  useUpdateUserMutation,
  type User,
} from '@/services/api/users.api';
import {
  buildPeopleDirectory,
  matchesPerson,
  type DirectoryFilter,
  type PersonRow,
} from '@/lib/people-directory';
import { apiErrorMessage } from '@/types';
import { Box, Foot, Pick, Problem, saveCsv, SELECT } from '@/simple/kit';
import { initials, sentence } from '@/simple/look';
import { usePeople } from '@/simple/api';
import { Tile, Tiles, useView, ViewSwitch } from '@/simple/view';

const PAGE_SIZE = 24;
const FILTERS: { value: DirectoryFilter; label: string }[] = [
  { value: 'all', label: 'All people' },
  { value: 'linked', label: 'Employees with login' },
  { value: 'employee-only', label: 'Employees without login' },
  { value: 'user-only', label: 'Users without employee record' },
  { value: 'with-login', label: 'All login accounts' },
];
const filterFrom = (value: string | null): DirectoryFilter =>
  FILTERS.find((f) => f.value === value)?.value ?? 'all';
const employeeTone = (status: string): PillTone =>
  status === 'ACTIVE'
    ? 'ok'
    : status === 'ON_LEAVE'
      ? 'warn'
      : status === 'EXITED'
        ? 'danger'
        : 'neutral';
const identity = ({ employee, user }: PersonRow) =>
  employee && user
    ? 'Employee + user'
    : employee
      ? 'Employee'
      : user?.employeeId
        ? 'Employee record unavailable'
        : 'User only';
const accountStatus = (user: User) =>
  user.status === 'ACTIVE' ? 'Login active' : 'Login disabled';
const asEmployee = (response: Employee | EmployeeResponse) =>
  ((response as EmployeeResponse).data ?? response) as Employee;

function Employment({ employee }: { employee: Employee | null }) {
  return employee ? (
    <StatusPill tone={employeeTone(employee.status)}>{sentence(employee.status)}</StatusPill>
  ) : (
    <span className="text-xs text-muted-foreground">Not an employee</span>
  );
}

function Account({
  row,
  ready,
  onGrant,
}: {
  row: PersonRow;
  ready: boolean;
  onGrant: (employee: Employee) => void;
}) {
  if (!ready) return <span className="text-xs text-muted-foreground">Unavailable</span>;
  const { employee, user } = row;
  return user ? (
    <div className="space-y-1.5">
      <StatusPill tone={user.status === 'ACTIVE' ? 'ok' : 'danger'}>
        {accountStatus(user)}
      </StatusPill>
      <p className="text-xs font-medium">{sentence(user.role?.name) || 'No role'}</p>
      <p className="break-all text-xs text-muted-foreground">{user.email}</p>
      {employee && user.name !== employee.name && (
        <p className="text-xs text-muted-foreground">Account: {user.name}</p>
      )}
    </div>
  ) : employee ? (
    <div className="flex flex-col items-start gap-1.5">
      <StatusPill>No login</StatusPill>
      <Button size="sm" variant="outline" onClick={() => onGrant(employee)}>
        <UserPlus />
        Grant access
      </Button>
    </div>
  ) : null;
}

export default function PeopleDirectory() {
  const confirm = useConfirm();
  const [params, setParams] = useSearchParams();
  const [view, setView] = useView('team');
  const [search, setSearch] = useState(params.get('search') ?? '');
  const [status, setStatus] = useState('');
  const [organisationId, setOrganisationId] = useState('');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<EmployeeFormValues>(getEmptyEmployeeForm());
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [drawer, setDrawer] = useState<Employee | null>(null);
  const [assets, setAssets] = useState<Employee | null>(null);
  const [userModal, setUserModal] = useState<{ user?: User; employee?: Employee } | null>(null);
  const [roleUser, setRoleUser] = useState<User | null>(null);
  const [linkEmployee, setLinkEmployee] = useState<Employee | null>(null);
  const [linkUserId, setLinkUserId] = useState('');

  const access = useGetRoleAccessQuery(undefined, {
    refetchOnMountOrArgChange: true,
    pollingInterval: 30000,
  });
  const canManage = !access.isError && Boolean(access.data?.permissions.includes('users.manage'));
  const canDeleteEmployee = Boolean(access.data?.permissions.includes('assets:write'));
  const directory = useGetEmployeeDirectoryQuery(undefined, { refetchOnMountOrArgChange: true });
  const accounts = useGetUsersQuery(undefined, {
    skip: !canManage,
    refetchOnMountOrArgChange: true,
  });
  const canReadAccounts = canManage && Boolean(accounts.data) && !accounts.isError;
  const organisations = useGetOrganisationsQuery();
  const organisationOptions = Array.isArray(organisations.data)
    ? organisations.data
    : (organisations.data?.items ?? []);
  const everyone = usePeople();
  const [loadEmployee, employeeDetail] = useLazyGetEmployeeQuery();
  const [createEmployee, creating] = useCreateEmployeeMutation();
  const [updateEmployee, updating] = useUpdateEmployeeMutation();
  const [exitEmployee, exiting] = useRemoveEmployeeMutation();
  const [deleteEmployee, deletingEmployee] = useDeleteEmployeeMutation();
  const [deleteUser, deletingUser] = useDeleteUserMutation();
  const [setUserStatus, changingUser] = useSetUserStatusMutation();
  const [linkUser, linkingUser] = useUpdateUserMutation();

  const employees = directory.data ?? [];
  const users = canReadAccounts
    ? Array.isArray(accounts.data)
      ? accounts.data
      : (accounts.data?.data ?? [])
    : [];
  const rows = useMemo(() => buildPeopleDirectory(employees, users), [employees, users]);
  const filter = canReadAccounts ? filterFrom(params.get('filter')) : 'all';
  const visible = rows.filter((row) => matchesPerson(row, filter, search, status, organisationId));
  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const loading = directory.isLoading || access.isLoading || (canManage && accounts.isLoading);
  const refreshing = directory.isFetching || (canManage && accounts.isFetching);
  const accountBusy =
    deletingUser.isLoading ||
    changingUser.isLoading ||
    linkingUser.isLoading ||
    accounts.isFetching;
  const employeeBusy = employeeDetail.isFetching || exiting.isLoading || deletingEmployee.isLoading;

  function changeFilter(next: DirectoryFilter) {
    setParams(
      (previous) => {
        const n = new URLSearchParams(previous);
        if (next === 'all') n.delete('filter');
        else n.set('filter', next);
        return n;
      },
      { replace: true },
    );
    setPage(1);
  }
  function clearFilters() {
    setSearch('');
    setStatus('');
    setOrganisationId('');
    changeFilter('all');
  }
  function refresh() {
    void directory.refetch();
    if (canManage) void accounts.refetch();
    void everyone.refetch();
  }
  function grant(employee: Employee) {
    setUserModal({ employee });
  }
  function startLink(employee: Employee) {
    linkingUser.reset();
    setLinkUserId('');
    setLinkEmployee(employee);
  }
  async function saveLink() {
    if (!linkEmployee || !linkUserId) return;
    try {
      await linkUser({ id: linkUserId, employeeId: linkEmployee.id }).unwrap();
      setLinkEmployee(null);
      toast.add({ title: 'User linked to employee', type: 'success' });
    } catch {
      /* The mutation error is displayed in the dialog. */
    }
  }
  function openCreate() {
    setEditing(null);
    setForm(getEmptyEmployeeForm());
    setFormOpen(true);
  }
  function openEdit(employee: Employee) {
    setEditing(employee);
    setForm({
      employeeCode: employee.employeeCode,
      name: employee.name,
      email: employee.email || '',
      phone: employee.phone || '',
      status: employee.status,
      joiningDate: employee.joiningDate ? dayjs(employee.joiningDate).format('YYYY-MM-DD') : '',
      organisationId: employee.organisationId || '',
    });
    setDrawer(null);
    setFormOpen(true);
  }
  async function details(employee: Employee, action: 'drawer' | 'assets' | 'exit') {
    try {
      const full = asEmployee(await loadEmployee(employee.id, false).unwrap());
      if (action === 'drawer') setDrawer(full);
      else if (action === 'assets') setAssets(full);
      else {
        const count =
          (full.systems?.length ?? 0) +
          (full.assignments ?? []).filter((a) => a.status === 'ACTIVE' && !a.systemId).length;
        if (
          !(await confirm({
            title: `Mark ${full.name} as exited?`,
            description: `This will mark the employee as exited and return ${count} assigned computer${count === 1 ? ' or item' : 's or items'} to stock. Their login account, if any, must be managed separately.`,
            confirmLabel: 'Mark as exited',
            tone: 'danger',
          }))
        )
          return;
        await exitEmployee(full.id).unwrap();
        setDrawer(null);
        refresh();
        toast.add({ title: 'Employee marked as exited', type: 'success' });
      }
    } catch (error) {
      toast.add({
        title: 'Could not load or update employee',
        description: apiErrorMessage(error),
        type: 'error',
      });
    }
  }

  // Old deep links, dashboard add actions and profile login links share this directory.
  useEffect(() => {
    if (params.get('add') === '1') {
      openCreate();
      setParams(
        (p) => {
          const n = new URLSearchParams(p);
          n.delete('add');
          return n;
        },
        { replace: true },
      );
    }
    const employeeId = params.get('employee');
    if (employeeId && directory.data) {
      const employee = directory.data.find((e) => e.id === employeeId);
      if (employee) void details(employee, 'drawer');
      setParams(
        (p) => {
          const n = new URLSearchParams(p);
          n.delete('employee');
          return n;
        },
        { replace: true },
      );
    }
    const accountId = params.get('account'),
      grantId = params.get('grant');
    if (canReadAccounts && directory.data && (accountId || grantId)) {
      const user = users.find(
        (u) => (accountId && u.id === accountId) || (grantId && u.employeeId === grantId),
      );
      const employee = directory.data.find((e) => e.id === grantId);
      if (user) setUserModal({ user });
      else if (employee) grant(employee);
      setParams(
        (p) => {
          const n = new URLSearchParams(p);
          n.delete('account');
          n.delete('grant');
          return n;
        },
        { replace: true },
      );
    }
    // Deep-link parameters are consumed once; modal state does not retrigger them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, directory.data, canReadAccounts]);

  async function submitEmployee() {
    const payload: CreateEmployeeRequest = {
      employeeCode: form.employeeCode.trim(),
      name: form.name.trim(),
      email: form.email.trim() || undefined,
      phone: form.phone.trim() || undefined,
      status: form.status,
      joiningDate: form.joiningDate || undefined,
      organisationId: form.organisationId || undefined,
    };
    try {
      if (editing) await updateEmployee({ id: editing.id, ...payload }).unwrap();
      else await createEmployee(payload).unwrap();
      setFormOpen(false);
      setEditing(null);
      refresh();
      toast.add({ title: editing ? 'Changes saved' : 'Employee added', type: 'success' });
    } catch (error) {
      toast.add({
        title: 'Could not save employee',
        description: apiErrorMessage(error),
        type: 'error',
      });
    }
  }
  async function removeEmployee(employee: Employee) {
    if (
      !(await confirm({
        title: `Delete employee ${employee.name}?`,
        description:
          'The employee record will be removed from the directory. All assigned assets and computers must be returned first. Any linked login account is managed separately.',
        confirmLabel: 'Delete employee record',
        tone: 'danger',
      }))
    )
      return;
    try {
      await deleteEmployee(employee.id).unwrap();
      setDrawer(null);
      refresh();
      toast.add({ title: 'Employee record deleted', type: 'success' });
    } catch (error) {
      toast.add({
        title: 'Could not delete employee',
        description: apiErrorMessage(error),
        type: 'error',
      });
    }
  }
  async function toggleAccount(user: User) {
    const disable = user.status === 'ACTIVE';
    if (
      !(await confirm({
        title: `${disable ? 'Disable' : 'Enable'} ${user.name}'s login?`,
        description: disable
          ? 'This prevents sign-in without removing the employee record or equipment assignments.'
          : 'This enables sign-in again.',
        confirmLabel: disable ? 'Disable login' : 'Enable login',
        tone: disable ? 'danger' : 'default',
      }))
    )
      return;
    try {
      await setUserStatus({ id: user.id, status: disable ? 'DISABLED' : 'ACTIVE' }).unwrap();
      toast.add({ title: disable ? 'Login disabled' : 'Login enabled', type: 'success' });
    } catch (error) {
      toast.add({
        title: 'Could not update login',
        description: apiErrorMessage(error),
        type: 'error',
      });
    }
  }
  async function removeAccount(user: User) {
    if (
      !(await confirm({
        title: `Delete ${user.name}'s login account?`,
        description:
          'This permanently removes sign-in access. The linked employee record and equipment assignments will remain intact.',
        confirmLabel: 'Delete login account',
        tone: 'danger',
      }))
    )
      return;
    try {
      await deleteUser(user.id).unwrap();
      toast.add({ title: 'Login account deleted', type: 'success' });
    } catch (error) {
      toast.add({
        title: 'Could not delete login',
        description: apiErrorMessage(error),
        type: 'error',
      });
    }
  }
  function actions(row: PersonRow, small = false) {
    const { employee, user } = row;
    const items: RowActionItem[] = [];
    if (employee)
      items.push(
        {
          label: 'View employee details',
          icon: Eye,
          disabled: employeeBusy,
          onSelect: () => void details(employee, 'drawer'),
        },
        { label: 'Edit employee', icon: Pencil, onSelect: () => openEdit(employee) },
      );
    if (user && canReadAccounts)
      items.push(
        {
          label: 'Edit login / employee link',
          icon: Link2,
          disabled: accountBusy,
          onSelect: () => setUserModal({ user }),
        },
        {
          label: 'Change role',
          icon: ShieldCheck,
          disabled: accountBusy,
          onSelect: () => setRoleUser(user),
        },
        {
          label: user.status === 'ACTIVE' ? 'Disable login' : 'Enable login',
          icon: user.status === 'ACTIVE' ? UserX : UserCheck,
          disabled: accountBusy,
          onSelect: () => void toggleAccount(user),
        },
        {
          label: 'Delete login account',
          icon: Trash2,
          destructive: true,
          separatorBefore: true,
          disabled: accountBusy,
          onSelect: () => void removeAccount(user),
        },
      );
    if (employee && canReadAccounts && !user)
      items.push(
        {
          label: 'Grant login access',
          icon: UserPlus,
          disabled: accountBusy,
          onSelect: () => grant(employee),
        },
        {
          label: 'Link existing user',
          icon: Link2,
          disabled: accountBusy || !users.some((u) => !u.employeeId),
          onSelect: () => startLink(employee),
        },
      );
    if (employee)
      items.push(
        {
          label: 'Mark employee as exited',
          icon: UserMinus,
          destructive: true,
          separatorBefore: true,
          disabled: employeeBusy || employee.status === 'EXITED',
          onSelect: () => void details(employee, 'exit'),
        },
        {
          label: 'Delete employee record',
          icon: Trash2,
          destructive: true,
          disabled: employeeBusy || !canDeleteEmployee,
          onSelect: () => void removeEmployee(employee),
        },
      );
    return (
      <RowActions
        recordName={row.name}
        primary={
          employee
            ? {
                label: 'Manage assets',
                icon: Package,
                iconOnly: small,
                disabled: employeeBusy,
                onClick: () => void details(employee, 'assets'),
              }
            : user
              ? {
                  label: 'Edit login',
                  icon: Pencil,
                  iconOnly: small,
                  disabled: accountBusy,
                  onClick: () => setUserModal({ user }),
                }
              : undefined
        }
        items={items}
      />
    );
  }
  function exportDirectory() {
    const held = new Map(
      (everyone.data ?? []).map((p) => [p.id, p.items.map((i) => i.name).join(', ')]),
    );
    saveCsv(
      'ITOS people',
      [
        'Name',
        'Employee code',
        'Organisation',
        'Designation',
        'Employee email',
        'Employment status',
        'Equipment',
        ...(canReadAccounts ? ['Account name', 'Login email', 'Role', 'Login status'] : []),
      ],
      visible.map(({ name, employee, user }) => [
        name,
        employee?.employeeCode,
        employee?.organisation?.name,
        employee?.designation,
        employee?.email,
        employee ? sentence(employee.status) : '',
        employee ? held.get(employee.id) : '',
        ...(canReadAccounts
          ? [user?.name, user?.email, user?.role?.name, user ? sentence(user.status) : 'No login']
          : []),
      ]),
    );
  }

  const summaries = canReadAccounts
    ? [
        { label: 'People', value: rows.length, filter: 'all' as const },
        {
          label: 'Employees with login',
          value: rows.filter((r) => r.employee && r.user).length,
          filter: 'linked' as const,
        },
        {
          label: 'Employees without login',
          value: rows.filter((r) => r.employee && !r.user).length,
          filter: 'employee-only' as const,
        },
        {
          label: 'Users only',
          value: rows.filter((r) => !r.employee && r.user).length,
          filter: 'user-only' as const,
        },
      ]
    : [{ label: 'Employees', value: employees.length, filter: 'all' as const }];

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="People"
        description="Manage employees, equipment custody and optional application login accounts in one directory."
        actions={
          <>
            <Button variant="outline" disabled={refreshing} onClick={refresh}>
              <RefreshCw className={refreshing ? 'animate-spin' : ''} />
              Refresh
            </Button>
            <Button
              variant="outline"
              disabled={
                loading ||
                directory.isError ||
                !directory.data ||
                !everyone.data ||
                (canManage && !canReadAccounts)
              }
              onClick={exportDirectory}
            >
              <Download />
              Download
            </Button>
            {canReadAccounts && (
              <Button variant="outline" disabled={accountBusy} onClick={() => setUserModal({})}>
                <UserPlus />
                Add user
              </Button>
            )}
            <Button onClick={openCreate}>
              <Plus />
              Add employee
            </Button>
          </>
        }
      />
      {!loading && !directory.isError && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {summaries.map((s) => (
            <button
              type="button"
              key={s.filter}
              aria-pressed={filter === s.filter}
              onClick={() => changeFilter(s.filter)}
              className={`rounded-xl border bg-card px-4 py-3 text-left shadow-card hover:bg-muted/40 ${filter === s.filter ? 'border-primary-border' : 'border-border'}`}
            >
              <span className="block text-xs font-medium text-muted-foreground">{s.label}</span>
              <span className="mt-1 block text-2xl font-semibold tabular-nums">{s.value}</span>
            </button>
          ))}
        </div>
      )}
      {(access.isError || (canManage && accounts.isError)) && (
        <div
          role="alert"
          className="rounded-lg border border-destructive-border bg-destructive-muted p-3 text-sm text-destructive-strong"
        >
          Login access information could not be loaded. Employee records remain available.{' '}
          <button
            className="underline"
            onClick={() => {
              void access.refetch();
              if (canManage) void accounts.refetch();
            }}
          >
            Retry
          </button>
        </div>
      )}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-4">
          <div className="relative min-w-[12rem] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Search people"
              placeholder="Search name, code, email, role..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-9"
            />
          </div>
          {canReadAccounts && (
            <select
              aria-label="Person type"
              value={filter}
              onChange={(e) => changeFilter(e.target.value as DirectoryFilter)}
              className={`${SELECT} w-full sm:w-auto`}
            >
              {FILTERS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          )}
          <select
            aria-label="Employment status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className={`${SELECT} w-full sm:w-auto`}
          >
            <option value="">Employment status</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Organisation"
            value={organisationId}
            onChange={(e) => {
              setOrganisationId(e.target.value);
              setPage(1);
            }}
            className={`${SELECT} w-full sm:w-auto`}
          >
            <option value="">All organisations</option>
            {organisationOptions.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
          {(search || status || organisationId || filter !== 'all') && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              <X />
              Clear
            </Button>
          )}
          <ViewSwitch view={view} onChange={setView} />
        </div>
        {directory.isError ? (
          <div className="p-8 text-center text-sm" role="alert">
            Unable to load people.{' '}
            <Button size="sm" variant="outline" onClick={() => directory.refetch()}>
              Retry
            </Button>
          </div>
        ) : loading ? (
          <div className="p-12 text-center text-sm text-muted-foreground" role="status">
            Loading people...
          </div>
        ) : !pageRows.length ? (
          <div className="p-12 text-center text-sm text-muted-foreground">
            <Users className="mx-auto mb-3 h-8 w-8" />
            No people match these filters.
          </div>
        ) : view === 'boxes' ? (
          <div className="p-4">
            <Tiles busy={refreshing}>
              {pageRows.map((row) => (
                <Tile
                  key={row.key}
                  title={row.name}
                  to={row.employee ? `/people/${row.employee.id}` : undefined}
                  onOpen={row.user ? () => setUserModal({ user: row.user! }) : undefined}
                  sub={
                    row.employee
                      ? [row.employee.employeeCode, row.employee.organisation?.name]
                          .filter(Boolean)
                          .join(' · ')
                      : row.user?.email
                  }
                  picture={
                    <Avatar className="h-16 w-16">
                      <AvatarImage src={row.employee?.avatarUrl || undefined} />
                      <AvatarFallback className="text-lg">{initials(row.name)}</AvatarFallback>
                    </Avatar>
                  }
                  badge={
                    canReadAccounts ? (
                      <StatusPill tone={row.employee && row.user ? 'info' : 'neutral'}>
                        {identity(row)}
                      </StatusPill>
                    ) : (
                      <Employment employee={row.employee} />
                    )
                  }
                  action={actions(row, true)}
                >
                  {canManage && (
                    <div className="mt-3 space-y-1.5">
                      <StatusPill
                        tone={
                          row.user?.status === 'ACTIVE' ? 'ok' : row.user ? 'danger' : 'neutral'
                        }
                      >
                        {canReadAccounts
                          ? row.user
                            ? accountStatus(row.user)
                            : 'No login'
                          : 'Login unavailable'}
                      </StatusPill>
                      {row.user && (
                        <p className="text-xs text-muted-foreground">
                          {sentence(row.user.role?.name)} · {row.user.email}
                        </p>
                      )}
                      {row.employee && (
                        <div>
                          <Employment employee={row.employee} />
                        </div>
                      )}
                    </div>
                  )}
                </Tile>
              ))}
            </Tiles>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  {[
                    'Person',
                    'Organisation',
                    'Employment',
                    ...(canManage ? ['Login access'] : []),
                    'Actions',
                  ].map((label) => (
                    <th
                      key={label}
                      className={`px-4 py-3 font-medium ${label === 'Actions' ? 'text-right' : ''}`}
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {pageRows.map((row) => (
                  <tr key={row.key} className="align-top hover:bg-muted/30">
                    <td className="min-w-[240px] px-4 py-3">
                      <div className="flex items-start gap-3">
                        <Avatar className="h-10 w-10">
                          <AvatarImage src={row.employee?.avatarUrl || undefined} />
                          <AvatarFallback>{initials(row.name)}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 space-y-1">
                          <div>
                            {row.employee ? (
                              <Link
                                className="font-semibold hover:underline"
                                to={`/people/${row.employee.id}`}
                              >
                                {row.name}
                              </Link>
                            ) : (
                              <button
                                type="button"
                                className="text-left font-semibold hover:underline"
                                onClick={() => setUserModal({ user: row.user! })}
                              >
                                {row.name}
                              </button>
                            )}
                          </div>
                          {canReadAccounts && (
                            <span
                              className={`inline-flex items-center gap-1 text-xs ${row.employee && row.user ? 'font-medium text-primary' : 'text-muted-foreground'}`}
                            >
                              {row.employee && row.user && <Link2 className="h-3 w-3" />}
                              {identity(row)}
                            </span>
                          )}
                          {row.employee && (
                            <p className="text-xs text-muted-foreground">
                              {[row.employee.employeeCode, row.employee.designation]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                          {row.employee?.email && (
                            <p className="break-all text-xs text-muted-foreground">
                              {row.employee.email}
                            </p>
                          )}
                          {row.employee?.phone && (
                            <p className="text-xs text-muted-foreground">{row.employee.phone}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="min-w-[120px] px-4 py-3 text-sm">
                      {row.employee?.organisation?.name || '-'}
                    </td>
                    <td className="px-4 py-3">
                      <Employment employee={row.employee} />
                    </td>
                    {canManage && (
                      <td className="min-w-[190px] px-4 py-3">
                        <Account row={row} ready={canReadAccounts} onGrant={grant} />
                      </td>
                    )}
                    <td className="px-4 py-3">{actions(row)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && !directory.isError && (
          <TablePagination
            page={currentPage}
            pageSize={PAGE_SIZE}
            total={visible.length}
            totalPages={totalPages}
            onPageChange={setPage}
            noun="people"
          />
        )}
      </Card>
      <EmployeeFormModal
        open={formOpen}
        value={form}
        employees={employees}
        editingEmployee={editing}
        isCreating={creating.isLoading}
        isUpdating={updating.isLoading}
        onChange={(field, value) => setForm((p) => ({ ...p, [field]: value }))}
        onClose={() => {
          if (!creating.isLoading && !updating.isLoading) setFormOpen(false);
        }}
        onSubmit={submitEmployee}
      />
      <EmployeeDetailDrawer
        employee={drawer}
        open={!!drawer}
        onClose={() => setDrawer(null)}
        onEdit={openEdit}
        linkedLogin={
          canReadAccounts && drawer
            ? (users.find((u) => u.employeeId === drawer.id) ?? null)
            : undefined
        }
        onManageLogin={
          drawer
            ? () => {
                const u = users.find((account) => account.employeeId === drawer.id);
                setDrawer(null);
                if (u) setUserModal({ user: u });
                else grant(drawer);
              }
            : undefined
        }
      />
      <EmployeeAssetModal
        employee={assets}
        open={!!assets}
        onClose={() => setAssets(null)}
        onRemoved={() => {
          if (assets) void details(assets, 'assets');
          refresh();
        }}
      />
      {canManage && (
        <>
          <AddUserModal
            open={!!userModal}
            user={userModal?.user}
            initialEmployee={userModal?.employee}
            onClose={() => setUserModal(null)}
          />
          <UpdateRoleModal open={!!roleUser} user={roleUser} onClose={() => setRoleUser(null)} />
        </>
      )}
      {canReadAccounts && linkEmployee && (
        <Box
          title="Link existing user"
          description={`Choose the login account belonging to ${linkEmployee.name}. No new login will be created.`}
          onClose={() => {
            if (!linkingUser.isLoading) setLinkEmployee(null);
          }}
        >
          <Pick
            label="User account"
            value={linkUserId}
            onChange={setLinkUserId}
            empty="Select an unlinked user"
            options={users
              .filter((u) => !u.employeeId)
              .map((u) => ({ id: u.id, name: `${u.name} (${u.email})` }))}
          />
          <Problem>{linkingUser.error ? apiErrorMessage(linkingUser.error) : undefined}</Problem>
          <Foot
            yes="Link user"
            busy={linkingUser.isLoading}
            disabled={!linkUserId}
            onClose={() => setLinkEmployee(null)}
            onYes={() => void saveLink()}
          />
        </Box>
      )}
    </div>
  );
}
