import type { Employee } from '@/services/api/employees.api';
import type { User } from '@/services/api/users.api';

export interface PersonRow {
  key: string;
  name: string;
  employee: Employee | null;
  user: User | null;
}

export type DirectoryFilter = 'all' | 'linked' | 'employee-only' | 'user-only' | 'with-login';

/** Join only the explicit relation, never by name or email. */
export function buildPeopleDirectory(employees: Employee[], users: User[]): PersonRow[] {
  const employeeIds = new Set(employees.map((employee) => employee.id));
  const byEmployee = new Map(users.filter((user) => user.employeeId).map((user) => [user.employeeId, user]));
  return [
    ...employees.map((employee) => ({ key: `employee:${employee.id}`, name: employee.name, employee, user: byEmployee.get(employee.id) ?? null })),
    ...users.filter((user) => !user.employeeId || !employeeIds.has(user.employeeId))
      .map((user) => ({ key: `user:${user.id}`, name: user.name || user.email, employee: null, user })),
  ].sort((a, b) => a.name.localeCompare(b.name) || a.key.localeCompare(b.key));
}

export function matchesPerson(row: PersonRow, filter: DirectoryFilter, search: string, status: string, organisationId: string) {
  const { employee, user } = row;
  if (filter === 'linked' && !(employee && user)) return false;
  if (filter === 'employee-only' && !(employee && !user)) return false;
  if (filter === 'user-only' && !(user && !employee)) return false;
  if (filter === 'with-login' && !user) return false;
  if (status && employee?.status !== status) return false;
  if (organisationId && employee?.organisationId !== organisationId) return false;
  const query = search.trim().toLowerCase();
  return !query || [row.name, employee?.employeeCode, employee?.email, employee?.phone, employee?.designation, employee?.organisation?.name, user?.name, user?.email, user?.role?.name, user?.employee?.name, user?.employee?.employeeCode]
    .some((value) => String(value ?? '').toLowerCase().includes(query));
}
