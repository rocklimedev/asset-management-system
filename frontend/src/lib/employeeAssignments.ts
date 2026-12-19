import type { AssignedReportItem } from '../services/api/reports.api';

type EmployeeItem = AssignedReportItem & {
  employee: NonNullable<AssignedReportItem['employee']>;
};

export function employeeAssignments(rows: AssignedReportItem[]) {
  const groups = new Map<string, EmployeeItem[]>();
  let total = 0;
  for (const row of rows) {
    let employee = row.employee;
    let systemTag = row.systemTag;
    // Older report responses only returned a name or "System: TAG (Name)".
    if (employee === undefined) {
      const label = row.assignedTo?.trim() ?? '';
      const system = /^System:\s*(.*?)\s+\((.+)\)$/i.exec(label);
      if (!system && /^System:/i.test(label)) continue;
      const name = (system?.[2] ?? label).trim();
      if (!name || /^(unassigned.*|unknown( holder)?|inventory|n\/a|[-—])$/i.test(name)) continue;
      systemTag = system?.[1] ?? null;
      employee = { id: 'legacy:' + name, name, code: '', company: null, designation: null };
    }
    if (!employee?.id || !employee.name?.trim()) continue;
    const entries = groups.get(employee.id) ?? [];
    entries.push({ ...row, employee, systemTag, assignmentId: row.assignmentId ?? row.id });
    groups.set(employee.id, entries);
    total++;
  }
  return { groups, total };
}
