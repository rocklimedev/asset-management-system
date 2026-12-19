import { Link } from 'react-router-dom';
import React from 'react';
import { AssetPool, type UpgradeTarget } from './AssetPool';
import { useGetActiveAssetAssignmentsByEmployeeQuery } from '../../services/api/asset.api';
import { useGetRoleAccessQuery } from '../../services/api/role.api';
import { useEquipmentSignoff } from './useEquipmentSignoff';
import EmployeeCredentials from './EmployeeCredentials';
import dayjs from 'dayjs';

import { Calendar, IdCard, Laptop, Mail, Pencil, Phone, User, Users } from 'lucide-react';

import type { Employee, EmployeeStatus } from '../../services/api/employees.api';

import { Button } from '../ui/button';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '../ui/drawer';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';
import { Badge } from '../ui/badge';
import { Card, CardContent } from '../ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';

interface EmployeeDetailDrawerProps {
  employee: Employee | null;
  open: boolean;
  onClose: () => void;
  onEdit: (employee: Employee) => void;
}

const getStatusLabel = (status?: EmployeeStatus) => {
  switch (status) {
    case 'ACTIVE':
      return 'Active';
    case 'ON_LEAVE':
      return 'On Leave';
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

const StatusBadge = ({ status }: { status?: EmployeeStatus }) => {
  return (
    <Badge variant="outline" className={getStatusClass(status)}>
      {getStatusLabel(status)}
    </Badge>
  );
};

const DetailSection = ({ title, children }: { title: string; children: React.ReactNode }) => {
  return (
    <section>
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
};

const DetailGrid = ({ children }: { children: React.ReactNode }) => {
  return (
    <div className="grid grid-cols-1 gap-3 rounded-lg border p-4 sm:grid-cols-2">{children}</div>
  );
};

const DetailItem = ({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ElementType;
  label: string;
  value?: React.ReactNode;
}) => {
  return (
    <div className="flex gap-3">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />

      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="truncate text-sm font-medium">{value || '-'}</p>
      </div>
    </div>
  );
};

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

const EmployeeDetailDrawer = ({ employee, open, onClose, onEdit }: EmployeeDetailDrawerProps) => {
  const { downloadSignoff, downloadingId } = useEquipmentSignoff();
  const [upgrade, setUpgrade] = React.useState<UpgradeTarget>();
  const { data: access } = useGetRoleAccessQuery(undefined, { skip: !open });
  const canUpgrade = access?.permissions.includes('assets:write');
  const { currentData: activeAssignments } = useGetActiveAssetAssignmentsByEmployeeQuery(
    employee?.id ?? '',
    { skip: !open || !employee },
  );
  React.useEffect(() => setUpgrade(undefined), [open, employee?.id]);
  if (!employee) {
    return null;
  }

  const assignments = activeAssignments ?? employee.assignments ?? [];
  const reports = employee.reports || [];

  return (
    <Drawer
      open={open}
      onOpenChange={(value) => {
        if (!value) {
          onClose();
        }
      }}
    >
      <DrawerContent className="max-h-[95vh]">
        <div className="mx-auto w-full max-w-4xl overflow-y-auto">
          <DrawerHeader>
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4">
                <Avatar className="h-16 w-16">
                  <AvatarImage src={employee.avatarUrl || undefined} />

                  <AvatarFallback className="text-lg">{getInitials(employee)}</AvatarFallback>
                </Avatar>

                <div>
                  <DrawerTitle className="text-xl">{employee.name}</DrawerTitle>

                  <DrawerDescription>{employee.employeeCode}</DrawerDescription>

                  <div className="mt-2">
                    <StatusBadge status={employee.status} />
                  </div>
                </div>
              </div>

              <Button variant="outline" size="sm" onClick={() => onEdit(employee)}>
                <Pencil className="mr-2 h-4 w-4" />
                Edit
              </Button>
            </div>
          </DrawerHeader>

          <div className="space-y-6 px-6 pb-6">
            {open && <EmployeeCredentials key={employee.id} employeeId={employee.id} />}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <SummaryCard icon={Users} label="Reports" value={reports.length} />

              <SummaryCard icon={Laptop} label="Assets" value={assignments.length} />

              <SummaryCard
                icon={Calendar}
                label="Joined"
                value={
                  employee.joiningDate ? dayjs(employee.joiningDate).format('DD MMM YYYY') : '-'
                }
              />
            </div>

            <DetailSection title="Basic Information">
              <DetailGrid>
                <DetailItem icon={IdCard} label="Team member Code" value={employee.employeeCode} />

                <DetailItem icon={User} label="Name" value={employee.name} />

                <DetailItem icon={Mail} label="Email" value={employee.email} />

                <DetailItem icon={Phone} label="Phone" value={employee.phone} />

                <DetailItem
                  icon={Calendar}
                  label="Joining Date"
                  value={
                    employee.joiningDate ? dayjs(employee.joiningDate).format('DD MMM YYYY') : null
                  }
                />
              </DetailGrid>
            </DetailSection>

            <DetailSection title="Organisation">
              <DetailGrid>
                <DetailItem
                  icon={Users}
                  label="Organisation"
                  value={
                    (employee.organisation as { name?: string } | undefined)?.name ||
                    employee.organisationId
                  }
                />
              </DetailGrid>
            </DetailSection>

            {reports.length > 0 && (
              <DetailSection title="Reporting Team">
                <div className="space-y-2">
                  {reports.map((report) => (
                    <div key={report.id} className="flex items-center gap-3 rounded-lg border p-3">
                      <Avatar className="h-9 w-9">
                        <AvatarImage src={report.avatarUrl || undefined} />

                        <AvatarFallback>{getInitials(report)}</AvatarFallback>
                      </Avatar>

                      <div className="min-w-0">
                        <p className="font-medium">{report.name}</p>

                        <p className="text-sm text-muted-foreground">{report.employeeCode}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </DetailSection>
            )}

            {!!employee.systems?.length && (
              <DetailSection title="Assigned Systems">
                {employee.systems.map((system) => (
                  <Link
                    key={system.id}
                    to={`/asset-manager?view=computers&system=${system.id}`}
                    className="mb-2 block rounded-lg border p-3 text-sm"
                  >
                    <p className="font-medium">
                      {system.name} · {system.systemTag} ·{' '}
                      {system.category?.name ?? 'Category not set'}
                    </p>
                    <p className="text-muted-foreground">
                      {system.assignments
                        ?.map((a) => a.asset?.name)
                        .filter(Boolean)
                        .join(', ') || 'No peripherals yet'}
                    </p>
                  </Link>
                ))}
              </DetailSection>
            )}
            {assignments.length > 0 && (
              <DetailSection title="Assigned Assets">
                <div className="overflow-hidden rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Asset</TableHead>
                        <TableHead>Asset Tag</TableHead>
                        <TableHead>Assigned</TableHead>
                        {canUpgrade && <TableHead>Action</TableHead>}
                      </TableRow>
                    </TableHeader>

                    <TableBody>
                      {assignments.map((assignment: any, index) => (
                        <TableRow key={assignment.id || index}>
                          <TableCell>
                            {assignment.asset?.name ||
                              assignment.asset?.assetTag ||
                              assignment.assetId ||
                              '-'}
                          </TableCell>

                          <TableCell>
                            {assignment.asset?.assetTag || assignment.assetTag || '-'}
                            <div className="text-xs text-muted-foreground">
                              {assignment.assetUnit?.unitCode || assignment.assetUnit?.serialNumber}
                            </div>
                          </TableCell>

                          <TableCell>
                            {assignment.assignedAt
                              ? dayjs(assignment.assignedAt).format('DD MMM YYYY')
                              : '-'}
                          </TableCell>
                          {canUpgrade && (
                            <TableCell>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={!assignment.id}
                                onClick={() =>
                                  setUpgrade({
                                    assignmentId: assignment.id,
                                    employeeId: employee.id,
                                    name: [
                                      assignment.asset?.name || 'Asset',
                                      assignment.assetUnit?.unitCode ||
                                        assignment.assetUnit?.serialNumber,
                                    ]
                                      .filter(Boolean)
                                      .join(' · '),
                                  })
                                }
                              >
                                Upgrade
                              </Button>
                            </TableCell>
                          )}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </DetailSection>
            )}

            <DetailSection title="Record Information">
              <DetailGrid>
                <DetailItem
                  icon={Calendar}
                  label="Created"
                  value={
                    employee.createdAt
                      ? dayjs(employee.createdAt).format('DD MMM YYYY, hh:mm A')
                      : null
                  }
                />

                <DetailItem
                  icon={Calendar}
                  label="Updated"
                  value={
                    employee.updatedAt
                      ? dayjs(employee.updatedAt).format('DD MMM YYYY, hh:mm A')
                      : null
                  }
                />

                <DetailItem icon={IdCard} label="Team member ID" value={employee.id} />
              </DetailGrid>
            </DetailSection>
          </div>

          <DrawerFooter>
            <Button
              variant="outline"
              disabled={downloadingId === employee.id}
              onClick={() => downloadSignoff(employee)}
            >
              {downloadingId === employee.id
                ? 'Preparing document…'
                : 'Download equipment sign-off (.docx)'}
            </Button>
            <DrawerClose asChild>
              <Button variant="outline">Close</Button>
            </DrawerClose>

            <Button onClick={() => onEdit(employee)}>
              <Pencil className="mr-2 h-4 w-4" />
              Edit Employee
            </Button>
          </DrawerFooter>
        </div>
        {open && upgrade && upgrade.employeeId === employee.id && (
          <AssetPool
            open
            employee={employee}
            upgrade={upgrade}
            onClose={() => setUpgrade(undefined)}
          />
        )}
      </DrawerContent>
    </Drawer>
  );
};

export default EmployeeDetailDrawer;
