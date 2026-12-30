import { useGetRoleAccessQuery } from '../services/api/role.api';
import React, { useEffect, useRef, useState } from 'react';
import dayjs from 'dayjs';
import { Link, useSearchParams } from 'react-router-dom';
import { usePeople } from '@/simple/api';
import { saveCsv } from '@/simple/kit';
import { sentence } from '@/simple/look';
import { Tile, Tiles, useView, ViewSwitch } from '@/simple/view';

import {
  Search,
  Download,
  Plus,
  RefreshCw,
  Eye,
  Pencil,
  UserMinus,
  Trash2,
  User,
  Mail,
  Phone,
  Users,
  X,
  ChevronLeft,
  ChevronRight,
  Package,
} from 'lucide-react';

import {
  useGetEmployeesQuery,
  useGetOrganisationsQuery,
  useGetEmployeeQuery,
  useCreateEmployeeMutation,
  useUpdateEmployeeMutation,
  useRemoveEmployeeMutation,
  useDeleteEmployeeMutation,
} from '../services/api/employees.api';

import type {
  Employee,
  EmployeeStatus,
  CreateEmployeeRequest,
  UpdateEmployeeRequest,
} from '../services/api/employees.api';

import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '../components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

import EmployeeDetailDrawer from '../components/asset-manager/EmployeeDetailDrawer';
import EmployeeAssetModal from '../components/asset-manager/EmployeeAssetModal';

import EmployeeFormModal, {
  type EmployeeFormValues,
  STATUS_OPTIONS,
  getEmptyEmployeeForm,
} from '../components/asset-manager/EmployeeFormModal';
import { PageHeader } from '@/components/layout/PageHeader';
import { ListToolbar, StatusPill, TablePagination } from '../components/list';
import type { PillTone } from '../components/list';
import { toast } from '@/components/ui/toast';
import { RowActions } from '@/components/ui/row-actions';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { apiErrorMessage } from '../types';

// ============================================================
// HELPERS
// ============================================================

const getStatusLabel = (status?: EmployeeStatus) => {
  switch (status) {
    case 'ACTIVE':
      return 'Active';

    case 'ON_LEAVE':
      return 'On leave';

    case 'INACTIVE':
      return 'Inactive';

    case 'EXITED':
      return 'Exited';

    default:
      return 'Unknown';
  }
};

const getStatusClass = (status?: EmployeeStatus) => {
  switch (status) {
    case 'ACTIVE':
      return 'border-success-border bg-success-muted text-success-strong';

    case 'ON_LEAVE':
      return 'border-warning-border bg-warning-muted text-warning-strong';

    case 'INACTIVE':
      return 'border-border bg-muted text-muted-foreground';

    case 'EXITED':
      return 'border-destructive-border bg-destructive-muted text-destructive-strong';

    default:
      return 'border-border bg-muted text-muted-foreground';
  }
};

const getInitials = (employee?: Employee | null) => {
  if (!employee?.name) {
    return '?';
  }

  return employee.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
};

const normalizeEmployees = (
  response:
    | Employee[]
    | {
        items?: Employee[];
        total?: number;
        page?: number;
        pageSize?: number;
        totalPages?: number;
      }
    | undefined,
) => {
  if (!response) {
    return {
      items: [] as Employee[],
      total: 0,
      page: 1,
      pageSize: 10,
      totalPages: 1,
    };
  }

  if (Array.isArray(response)) {
    return {
      items: response,
      total: response.length,
      page: 1,
      pageSize: response.length || 10,
      totalPages: 1,
    };
  }

  return {
    items: response.items || [],
    total: response.total || 0,
    page: response.page || 1,
    pageSize: response.pageSize || 10,
    totalPages: response.totalPages || 1,
  };
};

// ============================================================
// STATUS BADGE
// ============================================================

const statusTone = (status?: EmployeeStatus): PillTone => {
  switch (status) {
    case 'ACTIVE':
      return 'ok';
    case 'ON_LEAVE':
      return 'warn';
    case 'EXITED':
      return 'danger';
    default:
      return 'neutral';
  }
};

const StatusBadge = ({ status }: { status?: EmployeeStatus }) => (
  <StatusPill tone={statusTone(status)}>{getStatusLabel(status)}</StatusPill>
);

// ============================================================
// SUMMARY CARD
// ============================================================

const SummaryCard = ({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ElementType;
  label: string;
  value: React.ReactNode;
}) => {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div className="rounded-lg bg-muted p-2">
          <Icon className="h-5 w-5 text-muted-foreground" />
        </div>

        <div>
          <p className="text-xs text-muted-foreground">{label}</p>

          <p className="font-semibold">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
};

// ============================================================
// MAIN COMPONENT
// ============================================================

const EmployeeList: React.FC = () => {
  const confirm = useConfirm();
  const [search, setSearch] = useState('');
  const [view, setView] = useView('team');

  const [status, setStatus] = useState<EmployeeStatus | undefined>();

  const [organisationId, setOrganisationId] = useState<string | undefined>();

  const [page, setPage] = useState(1);

  const [form, setForm] = useState<EmployeeFormValues>(getEmptyEmployeeForm());

  const [modalOpen, setModalOpen] = useState(false);

  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);

  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);

  // ============================================================
  // DEEP LINK: /employees?employee=... opens that person's details
  // once, so search results can jump straight to the record.
  // ============================================================

  const everyone = usePeople();
  const [searchParams, setSearchParams] = useSearchParams();
  const deepLinkEmployeeId = searchParams.get('employee');
  const { data: deepLinkEmployeeResponse } = useGetEmployeeQuery(deepLinkEmployeeId ?? '', {
    skip: !deepLinkEmployeeId,
  });
  const handledDeepLinkRef = useRef<string | null>(null);

  useEffect(() => {
    if (!deepLinkEmployeeId || !deepLinkEmployeeResponse) return;
    if (handledDeepLinkRef.current === deepLinkEmployeeId) return;

    const raw = deepLinkEmployeeResponse as { data?: Employee } & Partial<Employee>;
    const employee = (raw.data ?? raw) as Employee;
    if (!employee.id) return;

    handledDeepLinkRef.current = deepLinkEmployeeId;
    setSelectedEmployee(employee);
    setDrawerOpen(true);
  }, [deepLinkEmployeeId, deepLinkEmployeeResponse]);

  // Employee whose assets are being managed via EmployeeAssetModal.
  const [assetModalEmployee, setAssetModalEmployee] = useState<Employee | null>(null);

  // ============================================================
  // API
  // ============================================================

  const { data, isLoading, isFetching, isError, refetch } = useGetEmployeesQuery({
    search: search || undefined,
    organisationId,
    status,
    page,
  });

  const [createEmployee, { isLoading: isCreating }] = useCreateEmployeeMutation();

  const [updateEmployee, { isLoading: isUpdating }] = useUpdateEmployeeMutation();

  const [removeEmployee, { isLoading: isDeleting }] = useRemoveEmployeeMutation();

  const {
    items: employees,
    total,
    page: responsePage,
    pageSize,
    totalPages,
  } = normalizeEmployees(data);

  // ============================================================
  // DERIVED DATA
  // ============================================================

  const activeCount = employees.filter((employee) => employee.status === 'ACTIVE').length;

  const {
    data: organisationsData,
    isLoading: loadingOrganisations,
    isError: organisationsError,
  } = useGetOrganisationsQuery();
  const organisationOptions = Array.isArray(organisationsData)
    ? organisationsData
    : (organisationsData?.items ?? []);

  // ============================================================
  // FORM
  // ============================================================

  const updateForm = (field: keyof EmployeeFormValues, value: string) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const openCreate = () => {
    setEditingEmployee(null);
    setForm(getEmptyEmployeeForm());
    setModalOpen(true);
  };

  const openEdit = (employee: Employee) => {
    setEditingEmployee(employee);

    setForm({
      employeeCode: employee.employeeCode || '',
      name: employee.name || '',
      email: employee.email || '',
      phone: employee.phone || '',
      status: employee.status || 'ACTIVE',
      joiningDate: employee.joiningDate ? dayjs(employee.joiningDate).format('YYYY-MM-DD') : '',
      organisationId: employee.organisationId || '',
    });

    setDrawerOpen(false);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (isCreating || isUpdating) {
      return;
    }

    setModalOpen(false);
    setEditingEmployee(null);
    setForm(getEmptyEmployeeForm());
  };

  // ============================================================
  // CREATE / UPDATE
  // ============================================================

  const handleSubmit = async () => {
    if (!form.employeeCode.trim()) {
      return;
    }

    if (!form.name.trim()) {
      return;
    }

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
      if (editingEmployee) {
        const updatePayload: UpdateEmployeeRequest = {
          id: editingEmployee.id,
          ...payload,
        };

        await updateEmployee(updatePayload).unwrap();
      } else {
        await createEmployee(payload).unwrap();
      }

      closeModal();

      toast.add({
        title: editingEmployee ? 'Changes saved' : 'Team member added',
        description: editingEmployee
          ? `${payload.name} has been updated.`
          : `${payload.name} can now be assigned assets.`,
        type: 'success',
      });

      await refetch();
    } catch (error) {
      toast.add({
        title: editingEmployee ? 'Could not save changes' : 'Could not add team member',
        description: apiErrorMessage(error),
        type: 'error',
      });
    }
  };

  // ============================================================
  // DELETE
  // ============================================================

  const { data: deleteAccess } = useGetRoleAccessQuery(undefined);
  const canDeleteEmployees = deleteAccess?.permissions.includes('assets:write') ?? false;
  const [deleteEmployee, { isLoading: isDeletingRecord }] = useDeleteEmployeeMutation();

  const handleDeleteRecord = async (employee: Employee) => {
    const confirmed = await confirm({
      title: `Delete ${employee.name}?`,
      description:
        'This employee will be removed from employee lists. Their history will be retained. All assigned assets and computers must be returned first.',
      confirmLabel: 'Delete team member',
      tone: 'danger',
    });
    if (!confirmed) return;
    try {
      await deleteEmployee(employee.id).unwrap();
      if (selectedEmployee?.id === employee.id) {
        setSelectedEmployee(null);
        setDrawerOpen(false);
      }
      setPage((current) => (employees.length === 1 ? Math.max(1, current - 1) : current));
      toast.add({
        title: 'Team member deleted',
        description: `${employee.name} has been removed from employee lists.`,
        type: 'success',
      });
    } catch (error) {
      toast.add({
        title: 'Could not delete team member',
        description: apiErrorMessage(error),
        type: 'error',
      });
    }
  };

  const handleDelete = async (employee: Employee) => {
    const computers = (employee.systems ?? []).map(
      (system) => `${system.name} (${system.systemTag})`,
    );

    const assetsHeld = (employee.assignments ?? [])
      .filter((assignment) => assignment.status === 'ACTIVE' && !assignment.systemId)
      .map((assignment) =>
        assignment.asset
          ? `${assignment.asset.name}${
              assignment.asset.assetTag ? ` (${assignment.asset.assetTag})` : ''
            }`
          : 'Unnamed asset',
      );

    const returned = [...computers, ...assetsHeld];
    const shown = returned.slice(0, 6).map((line) => `• ${line}`);
    const more = returned.length - shown.length;

    const preview =
      returned.length === 0
        ? `${employee.name} has nothing assigned right now.`
        : `These ${returned.length} item${
            returned.length === 1 ? '' : 's'
          } will be returned to stock:\n${shown.join('\n')}${
            more > 0 ? `\n…and ${more} more` : ''
          }`;

    const confirmed = await confirm({
      title: `Mark ${employee.name} as exited?`,
      description: `${employee.name} will be marked as Exited.\n\n${preview}\n\nThe return is recorded in each item's history.`,
      confirmLabel: 'Mark as exited',
      tone: 'danger',
    });

    if (!confirmed) {
      return;
    }

    try {
      await removeEmployee(employee.id).unwrap();

      if (selectedEmployee?.id === employee.id) {
        setSelectedEmployee(null);
        setDrawerOpen(false);
      }

      toast.add({
        title: 'Team member marked as exited',
        description: `${employee.name}'s assets have been returned to stock.`,
        type: 'success',
      });

      await refetch();
    } catch (error) {
      toast.add({
        title: 'Could not mark team member as exited',
        description: apiErrorMessage(error),
        type: 'error',
      });
    }
  };

  // ============================================================
  // FILTERS
  // ============================================================

  const clearFilters = () => {
    setSearch('');
    setStatus(undefined);
    setOrganisationId(undefined);
    setPage(1);
  };

  const hasFilters = Boolean(search) || Boolean(status) || Boolean(organisationId);

  // ============================================================
  // DETAILS
  // ============================================================

  const openDetails = (employee: Employee) => {
    setSelectedEmployee(employee);
    setDrawerOpen(true);
  };

  // ============================================================
  // ASSETS
  // ============================================================

  // The dashboard's "Add team member" opens the form straight away.
  useEffect(() => {
    if (searchParams.get('add') === '1') {
      openCreate();
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openAssetManager = (employee: Employee) => {
    setAssetModalEmployee(employee);
  };

  // ============================================================
  // PAGINATION
  // ============================================================

  const currentPage = responsePage || page;

  const canPrevious = currentPage > 1;

  const canNext = currentPage < totalPages;

  // ============================================================
  // RENDER
  // ============================================================

  const actionsFor = (employee: Employee, small = false) => (
    <RowActions
      recordName={employee.name}
      primary={{
        label: 'Manage assets',
        icon: Package,
        iconOnly: small,
        onClick: () => openAssetManager(employee),
      }}
      items={[
        {
          label: 'View details',
          icon: Eye,
          onSelect: () => openDetails(employee),
        },
        {
          label: 'Edit team member',
          icon: Pencil,
          onSelect: () => openEdit(employee),
        },
        {
          label: 'Mark as exited',
          icon: UserMinus,
          destructive: true,
          separatorBefore: true,
          disabled: isDeleting || employee.status === 'EXITED',
          onSelect: () => handleDelete(employee),
        },
        {
          label: 'Delete team member',
          icon: Trash2,
          destructive: true,
          disabled: !canDeleteEmployees || isDeleting || isDeletingRecord,
          onSelect: () => handleDeleteRecord(employee),
        },
      ]}
    />
  );

  return (
    <div className="mx-auto max-w-[1400px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* HEADER */}

      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <PageHeader
          title="Team"
          description="People in your organisation, who they report to, and the assets they currently hold."
        />

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>

          <Button
            variant="outline"
            disabled={!everyone.data}
            onClick={() =>
              saveCsv(
                'ITOS team',
                ['Name', 'Company', 'Designation', 'Email', 'Status', 'Equipment'],
                (everyone.data ?? []).map((p) => [
                  p.name,
                  p.company,
                  p.designation,
                  p.email,
                  sentence(p.status),
                  p.items.map((i) => i.name).join(', '),
                ]),
              )
            }
          >
            <Download className="mr-2 h-4 w-4" />
            Download
          </Button>

          <Button onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" />
            Add employee
          </Button>
        </div>
      </div>

      {/* SUMMARY */}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <SummaryCard icon={Users} label="Total team" value={total} />

        <SummaryCard icon={User} label="Active team" value={activeCount} />
      </div>

      {/* TABLE */}

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-foreground">Employee directory</h2>

            <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
              {total}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* SEARCH */}

            <div className="relative w-full sm:w-[280px]">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

              <Input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search team members..."
                className="pl-9"
              />
            </div>

            {/* STATUS */}

            <Select
              value={status}
              onValueChange={(value) => {
                setStatus(value as EmployeeStatus);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Status" />
              </SelectTrigger>

              <SelectContent>
                {STATUS_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* ORGANISATION */}

            <Select
              value={organisationId}
              disabled={loadingOrganisations || organisationsError}
              onValueChange={(value) => {
                setOrganisationId(value);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-[180px]">
                <SelectValue
                  placeholder={
                    loadingOrganisations
                      ? 'Loading organisations�'
                      : organisationsError
                        ? 'Organisations unavailable'
                        : 'Organisation'
                  }
                />
              </SelectTrigger>

              <SelectContent>
                {organisationOptions.map((organisation) => (
                  <SelectItem key={organisation.id} value={organisation.id}>
                    {organisation.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <X className="mr-1.5 h-4 w-4" />
                Clear filters
              </Button>
            )}

            <ViewSwitch view={view} onChange={setView} className="ml-auto" />
          </div>
        </div>

        <CardContent className="p-0">
          {isError ? (
            <div className="p-6">
              <Alert variant="destructive">
                <AlertDescription className="flex items-center justify-between">
                  <span>Failed to load employees.</span>

                  <Button variant="outline" size="sm" onClick={() => refetch()}>
                    Retry
                  </Button>
                </AlertDescription>
              </Alert>
            </div>
          ) : (
            <>
              {view === 'boxes' && !isLoading && employees.length > 0 ? (
                <div className="p-4">
                  <Tiles busy={isFetching}>
                    {employees.map((employee) => (
                      <Tile
                        key={employee.id}
                        to={`/people/${employee.id}`}
                        title={employee.name}
                        sub={
                          [employee.designation, employee.organisation?.name]
                            .filter(Boolean)
                            .join(' · ') || employee.employeeCode
                        }
                        picture={
                          <Avatar className="h-16 w-16 text-lg">
                            <AvatarImage src={employee.avatarUrl || undefined} />
                            <AvatarFallback className="bg-card text-lg text-foreground">
                              {getInitials(employee)}
                            </AvatarFallback>
                          </Avatar>
                        }
                        badge={<StatusBadge status={employee.status} />}
                        action={actionsFor(employee, true)}
                      />
                    ))}
                  </Tiles>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="min-w-[240px]">Employee</TableHead>

                        <TableHead>Organisation</TableHead>

                        <TableHead>Contact</TableHead>

                        <TableHead>Status</TableHead>

                        <TableHead className="w-[170px] text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>

                    <TableBody>
                      {isLoading || isFetching ? (
                        <TableRow>
                          <TableCell colSpan={5} className="h-32 text-center">
                            <RefreshCw className="mx-auto mb-2 h-5 w-5 animate-spin text-muted-foreground" />

                            <span className="text-sm text-muted-foreground">
                              Loading employees...
                            </span>
                          </TableCell>
                        </TableRow>
                      ) : employees.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className="h-40 text-center">
                            <Users className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />

                            <p className="font-medium">No employees found</p>

                            <p className="mt-1 text-sm text-muted-foreground">
                              Try changing your filters or add a new employee.
                            </p>
                          </TableCell>
                        </TableRow>
                      ) : (
                        employees.map((employee) => (
                          <TableRow key={employee.id} className="group">
                            {/* EMPLOYEE */}

                            <TableCell>
                              <div className="flex items-center gap-3">
                                <Avatar className="h-9 w-9">
                                  <AvatarImage src={employee.avatarUrl || undefined} />

                                  <AvatarFallback>{getInitials(employee)}</AvatarFallback>
                                </Avatar>

                                <div className="min-w-0">
                                  <Link
                                    to={`/people/${employee.id}`}
                                    className="font-medium outline-none hover:underline focus-visible:underline"
                                  >
                                    {employee.name}
                                  </Link>

                                  <p className="text-xs text-muted-foreground">
                                    {employee.employeeCode}
                                  </p>
                                </div>
                              </div>
                            </TableCell>

                            {/* ORGANISATION */}

                            <TableCell>
                              <div className="space-y-1">
                                {employee.organisation?.name || employee.organisationId || '-'}
                              </div>
                            </TableCell>

                            {/* CONTACT */}

                            <TableCell>
                              <div className="space-y-1">
                                {employee.email && (
                                  <div className="flex items-center gap-2 text-sm">
                                    <Mail className="h-3.5 w-3.5 text-muted-foreground" />

                                    <span className="max-w-[180px] truncate">{employee.email}</span>
                                  </div>
                                )}

                                {employee.phone && (
                                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                    <Phone className="h-3.5 w-3.5" />

                                    {employee.phone}
                                  </div>
                                )}

                                {!employee.email && !employee.phone && (
                                  <span className="text-sm text-muted-foreground">-</span>
                                )}
                              </div>
                            </TableCell>

                            {/* STATUS */}

                            <TableCell>
                              <StatusBadge status={employee.status} />
                            </TableCell>

                            {/* ACTIONS */}

                            <TableCell>{actionsFor(employee)}</TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}

              <TablePagination
                page={currentPage}
                pageSize={pageSize}
                total={total}
                totalPages={totalPages}
                onPageChange={setPage}
                noun="employees"
              />
            </>
          )}
        </CardContent>
      </Card>

      {/* ADD / EDIT EMPLOYEE */}

      <EmployeeFormModal
        open={modalOpen}
        value={form}
        employees={employees}
        editingEmployee={editingEmployee}
        isCreating={isCreating}
        isUpdating={isUpdating}
        onChange={updateForm}
        onClose={closeModal}
        onSubmit={handleSubmit}
      />

      {/* EMPLOYEE DETAILS */}

      <EmployeeDetailDrawer
        employee={selectedEmployee}
        open={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          setSelectedEmployee(null);
        }}
        onEdit={openEdit}
      />

      {/* EMPLOYEE ASSETS */}

      <EmployeeAssetModal
        employee={assetModalEmployee}
        open={!!assetModalEmployee}
        onClose={() => setAssetModalEmployee(null)}
        onRemoved={() => refetch()}
      />
    </div>
  );
};

export default EmployeeList;
