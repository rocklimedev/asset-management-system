import type { Permission } from '../../services/api/role.api';

export function toggleGrant(
  ids: string[],
  permission: Permission,
  checked: boolean,
  permissions: Permission[],
): string[] {
  const next = new Set(ids);
  if (checked) {
    next.add(permission.id);
    if (['credentials.manage', 'credentials.reveal'].includes(permission.key || '')) {
      const read = permissions.find((p) => p.key === 'credentials.read');
      if (read) next.add(read.id);
    }
  } else {
    next.delete(permission.id);
    if (permission.key === 'credentials.read') {
      permissions
        .filter((p) => ['credentials.manage', 'credentials.reveal'].includes(p.key || ''))
        .forEach((p) => next.delete(p.id));
    }
  }
  return [...next];
}

export const levels = [
  'No access', 'View only', 'View & Edit', 'Create', 'Full access',
];

function rank(permission: Permission) {
  const action = permission.key?.split(/[.:]/).pop();
  if (action === 'read' || action === 'view') return 1;
  if (action === 'edit' || action === 'update') return 2;
  if (action === 'create' || action === 'provision') return 3;
  // Broad grants such as assets:write include deletion.
  return 4;
}

export function moduleOptions(group: Permission[], selected: string[], locked: string[]) {
  const outside = selected.filter(id => !group.some(p => p.id === id));
  return levels.map((label, index) => {
    const grants = group.filter(p => rank(p) <= index);
    const ids = [...outside, ...grants.map(p => p.id)];
    const supported = index === 0 || index === 4 || grants.some(p => rank(p) === index);
    return {
      label, ids,
      disabled: !supported || locked.some(id => !ids.includes(id)),
      matches: supported && ids.length === selected.length && ids.every(id => selected.includes(id)),
    };
  });
}
