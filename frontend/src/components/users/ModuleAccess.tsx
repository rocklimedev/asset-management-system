import { ChevronRight } from 'lucide-react';
import type { Permission } from '../../services/api/role.api';
import { moduleOptions, toggleGrant } from './permissions-matrix';

export function ModuleAccess({
  permissions, selected, onChange, disabled, locked = [], search = '',
}: {
  permissions: Permission[];
  selected: string[];
  onChange: (ids: string[]) => void;
  disabled: boolean;
  locked?: string[];
  search?: string;
}) {
  const groups = new Map<string, Permission[]>();
  for (const permission of permissions) {
    const name = (permission.key || 'other').split(/[.:]/)[0];
    const group = groups.get(name) || [];
    group.push(permission);
    groups.set(name, group);
  }
  const rows = [...groups].sort(([a], [b]) => a.localeCompare(b)).filter(([, group]) =>
    group.some(p => [p.key, p.name, p.description].join(' ').toLowerCase().includes(search.trim().toLowerCase())),
  );

  return (
    <div className="divide-y overflow-hidden rounded-xl border bg-card">
      <div className="flex justify-between bg-muted/40 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <span>Module</span><span>Access level</span>
      </div>
      {!rows.length && <p className="p-4 text-sm">No modules match your search.</p>}
      {rows.map(([name, group]) => {
        const options = moduleOptions(group, selected, locked);
        const current = options.find(option => option.matches);
        const count = group.filter(p => selected.includes(p.id)).length;
        return (
          <div key={name} className="relative p-4">
            <details className="group">
              <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 pr-36 sm:pr-48">
                <ChevronRight className="h-4 w-4 shrink-0 group-open:rotate-90" />
                <span className="min-w-0">
                  <span className="block break-words text-sm font-semibold capitalize">{name}</span>
                  <span className="block text-xs text-muted-foreground">{count} of {group.length} granted</span>
                </span>
              </summary>
              <div className="mt-3 space-y-3 rounded-lg bg-muted/40 p-3">
                {group.map(p => (
                  <label key={p.id} className="flex items-start gap-3 text-sm">
                    <input type="checkbox" className="mt-1 accent-primary"
                      checked={selected.includes(p.id)} disabled={disabled || locked.includes(p.id)}
                      onChange={e => onChange(toggleGrant(selected, p, e.target.checked, permissions))} />
                    <span className="break-all">{p.key || p.name || p.id}
                      <span className="block break-normal text-xs text-muted-foreground">{p.description}</span>
                    </span>
                  </label>
                ))}
              </div>
            </details>
            <select aria-label={name + ' access level'}
              className="absolute right-4 top-4 h-10 w-36 rounded-lg border bg-background px-2 text-sm disabled:opacity-70 sm:w-44"
              disabled={disabled || options.every(option => option.disabled || option.matches)}
              value={current?.label || 'Custom'}
              onChange={e => {
                const option = options.find(item => item.label === e.target.value);
                if (option && !option.disabled) onChange(option.ids);
              }}>
              {!current && <option disabled>Custom</option>}
              {options.map(option => (
                <option key={option.label} disabled={option.disabled}>{option.label}</option>
              ))}
            </select>
          </div>
        );
      })}
    </div>
  );
}
