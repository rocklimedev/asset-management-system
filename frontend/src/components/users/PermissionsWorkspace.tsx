import { sentence } from '@/simple/look';
import { useState } from 'react';
import { ShieldCheck, Plus, Lock, Pencil, Trash2 } from 'lucide-react';
import {
  useCreateRoleMutation,
  useUpdateRoleMutation,
  useDeleteRoleMutation,
  useGetPermissionsQuery,
  useGetRolesQuery,
  useSetRolePermissionsMutation,
  type Role,
  type Permission,
} from '../../services/api/role.api';
import { useConfirm } from '../ui/confirm-dialog';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { ModuleAccess } from './ModuleAccess';
import { useGetRoleAccessQuery } from '../../services/api/role.api';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../ui/dialog';

function message(error: unknown) {
  const value = error as { data?: { message?: string | string[] } };
  const text = value?.data?.message;
  return Array.isArray(text) ? text.join(' ') : text || 'Unable to save changes. Please try again.';
}

function RoleEditor({
  role,
  permissions,
  onClose,
}: {
  role: Role | null;
  permissions: Permission[];
  onClose: () => void;
}) {
  const [name, setName] = useState(role?.name || '');
  const [description, setDescription] = useState(role?.description || '');
  const [selected, setSelected] = useState<string[]>((role?.permissions || []).map((p) => p.id));
  const [error, setError] = useState('');
  const [create, { isLoading: creating }] = useCreateRoleMutation();
  const [update, { isLoading: saving }] = useUpdateRoleMutation();
  const busy = creating || saving;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent
        showCloseButton={!busy}
        className="max-h-[90vh] max-w-2xl overflow-y-auto"
        onEscapeKeyDown={(e) => {
          if (busy) e.preventDefault();
        }}
        onPointerDownOutside={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>{role ? `Edit role ${role.name}` : 'Create role'}</DialogTitle>
          <DialogDescription>
            {role
              ? 'Update the role name and description without changing access.'
              : 'Choose the access granted to every user assigned this role.'}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-5"
          onSubmit={async (e) => {
            e.preventDefault();
            setError('');
            try {
              if (role)
                await update({
                  id: role.id,
                  name: name.trim(),
                  description: description.trim(),
                }).unwrap();
              else
                await create({
                  name: name.trim(),
                  description: description.trim(),
                  permissionIds: selected,
                }).unwrap();
              onClose();
            } catch (error) {
              setError(message(error));
            }
          }}
        >
          <label className="block space-y-1 text-sm font-medium">
            Role name
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={100}
              pattern="[a-z][a-z0-9_]*"
              placeholder="e.g. helpdesk_operator"
              disabled={busy}
            />
            <span className="text-xs font-normal text-muted-foreground">
              Lowercase letters, numbers and underscores; start with a letter.
            </span>
          </label>
          <label className="block space-y-1 text-sm font-medium">
            Description
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={255}
              disabled={busy}
              placeholder="What is this role responsible for?"
            />
          </label>
          {!role && (
            <>
              <div className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
                Credential access covers all employees. User and role administration can grant
                access to sensitive data. Only enable these for trusted people.
              </div>
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-medium">
                  {selected.length} of {permissions.length} selected
                </p>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => setSelected(permissions.map((p) => p.id))}
                  >
                    Select all
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => setSelected([])}
                  >
                    Clear
                  </Button>
                </div>
              </div>
              <ModuleAccess
                permissions={permissions}
                selected={selected}
                onChange={setSelected}
                disabled={busy}
              />
            </>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || (!role && permissions.length === 0)}>
              {busy ? 'Saving…' : role ? 'Save role' : 'Create role'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function PermissionsWorkspace({ canManage }: { canManage: boolean }) {
  const rolesQuery = useGetRolesQuery();
  const permissionsQuery = useGetPermissionsQuery(undefined, { skip: !canManage });
  const access = useGetRoleAccessQuery();
  const [save, saving] = useSetRolePermissionsMutation();
  const [drafts, setDrafts] = useState<Record<string, string[]>>({});
  const [savingRole, setSavingRole] = useState<string>();
  const [search, setSearch] = useState('');
  const [roleSearch, setRoleSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const roles = Array.isArray(rolesQuery.data) ? rolesQuery.data : rolesQuery.data?.data || [];
  const registered = Array.isArray(permissionsQuery.data)
    ? permissionsQuery.data
    : permissionsQuery.data?.data || [];
  const permissions = canManage
    ? registered
    : [...new Map(roles.flatMap((role) => role.permissions || []).map((p) => [p.id, p])).values()];
  const [activeId, setActiveId] = useState<string>();
  const filteredRoles = roles.filter((role) =>
    [role.name, role.description].join(' ').toLowerCase().includes(roleSearch.toLowerCase()),
  );
  const active = filteredRoles.find((role) => role.id === activeId) ?? filteredRoles[0];
  const idsFor = (role: Role) => drafts[role.id] || (role.permissions || []).map((p) => p.id);
  const changed = (role: Role) => {
    const saved = new Set((role.permissions || []).map((p) => p.id));
    const ids = idsFor(role);
    return ids.length !== saved.size || ids.some((id) => !saved.has(id));
  };
  const protectedRole = (role: Role) =>
    ['admin', 'developer', 'employee'].includes(role.name?.trim().toLowerCase() || '');
  const loading = rolesQuery.isLoading || (canManage && permissionsQuery.isLoading);
  const failed = rolesQuery.isError || (canManage && permissionsQuery.isError);
  const [editing, setEditing] = useState<Role | null>(null);
  const [deleteRole, deleting] = useDeleteRoleMutation();
  const confirm = useConfirm();
  const busy = saving.isLoading || !!savingRole || deleting.isLoading;

  async function removeRole(role: Role) {
    const confirmed = await confirm({
      title: 'Delete ' + role.name + '?',
      description:
        'This permanently deletes the role and its permission grants. Reassign any users first.',
      confirmLabel: 'Delete role',
      tone: 'danger',
    });
    if (!confirmed) return;
    setNotice('');
    setError('');
    try {
      await deleteRole(role.id).unwrap();
      setDrafts((previous) => {
        const next = { ...previous };
        delete next[role.id];
        return next;
      });
      setActiveId(undefined);
      setRoleSearch('');
      setSearch('');
      setNotice('Deleted ' + role.name + '.');
    } catch (err) {
      setError(message(err));
    }
  }

  async function saveRole(role: Role) {
    setSavingRole(role.id);
    setError('');
    setNotice('');
    try {
      await save({ id: role.id, permissionIds: idsFor(role) }).unwrap();
      const result = await rolesQuery.refetch();
      if (result.error) {
        setNotice('Permissions saved. Refresh to verify the latest access.');
        return;
      }
      setDrafts((previous) => {
        const next = { ...previous };
        delete next[role.id];
        return next;
      });
      setNotice('Permissions saved for ' + role.name + '.');
    } catch (err) {
      setError(message(err));
    } finally {
      setSavingRole(undefined);
    }
  }
  return (
    <div className="space-y-5" aria-busy={busy}>
      {!canManage && (
        <p className="rounded-lg border p-3 text-sm text-muted-foreground">
          Read-only view. The roles.manage permission is required to change access. Only permissions
          granted to existing roles are shown.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {loading ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading roles and permissions…
        </p>
      ) : failed ? (
        <div role="alert" className="space-y-2">
          <p>Unable to load the permissions matrix.</p>
          <Button
            variant="outline"
            onClick={() => {
              void rolesQuery.refetch();
              if (canManage) void permissionsQuery.refetch();
            }}
          >
            Retry
          </Button>
        </div>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
          <aside className="rounded-xl border bg-card">
            <div className="space-y-3 border-b p-4">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Roles ({roles.length})</h2>
                {canManage && (
                  <Button
                    size="sm"
                    disabled={busy || !permissions.length}
                    onClick={() => setCreating(true)}
                  >
                    <Plus className="h-4 w-4" /> New role
                  </Button>
                )}
              </div>
              <Input
                aria-label="Search roles"
                placeholder="Search roles…"
                value={roleSearch}
                onChange={(e) => setRoleSearch(e.target.value)}
              />
            </div>
            <div className="max-h-60 space-y-1 overflow-y-auto p-2 lg:max-h-[62vh]">
              {!filteredRoles.length && <p className="p-3 text-sm">No roles found.</p>}
              {filteredRoles.map((role) => (
                <button
                  key={role.id}
                  aria-pressed={active?.id === role.id}
                  className="flex w-full items-center gap-3 rounded-lg border-l-2 border-transparent p-3 text-left hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary-muted"
                  onClick={() => {
                    setActiveId(role.id);
                    setSearch('');
                    setNotice('');
                    setError('');
                  }}
                >
                  <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">
                      {sentence(role.name)}
                      {changed(role) && ' · Unsaved'}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {role.description || 'Custom role'}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </aside>
          {active && (
            <section key={active.id} className="min-w-0 space-y-4">
              <div className="divide-y rounded-xl border bg-card">
                <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-1">
                      <h2 className="mr-2 font-semibold">{active.name}</h2>
                      {canManage && (
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label="Edit role"
                            title="Edit role"
                            disabled={busy || protectedRole(active)}
                            onClick={() => setEditing(active)}
                          >
                            <Pencil className="h-4 w-4" /> Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive"
                            aria-label="Delete role"
                            title="Delete role"
                            disabled={
                              busy ||
                              protectedRole(active) ||
                              !access.data ||
                              active.id === access.data.roleId
                            }
                            onClick={() => void removeRole(active)}
                          >
                            <Trash2 className="h-4 w-4" /> Delete
                          </Button>
                        </>
                      )}
                    </div>

                    {protectedRole(active) && (
                      <p className="flex items-center gap-1 text-xs">
                        <Lock className="h-3 w-3" />
                        {active.name?.trim().toLowerCase() === 'employee' ? 'Fixed: own equipment and requests only' : 'Full access required'}
                      </p>
                    )}
                  </div>
                  {canManage && (
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        disabled={busy || !drafts[active.id]}
                        onClick={() => {
                          setDrafts((previous) => {
                            const next = { ...previous };
                            delete next[active.id];
                            return next;
                          });
                          setError('');
                        }}
                      >
                        Reset
                      </Button>
                      <Button
                        disabled={busy || !changed(active)}
                        onClick={() => void saveRole(active)}
                      >
                        {savingRole === active.id ? 'Saving…' : 'Save changes'}
                      </Button>
                    </div>
                  )}
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Expand a module to inspect individual permissions. Unavailable levels are disabled.
                No access clears all grants for that module. Only routes that check permissions are
                affected.
              </p>
              <Input
                aria-label="Search permissions"
                placeholder="Search modules or permissions…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <ModuleAccess
                permissions={permissions}
                selected={idsFor(active)}
                search={search}
                disabled={!canManage || busy || !access.data}
                locked={
                  protectedRole(active)
                    ? idsFor(active)
                    : permissions
                        .filter(
                          (p) =>
                            active.id === access.data?.roleId &&
                            p.key === 'roles.manage' &&
                            idsFor(active).includes(p.id),
                        )
                        .map((p) => p.id)
                }
                onChange={(ids) => {
                  setNotice('');
                  setError('');
                  setDrafts((previous) => ({ ...previous, [active.id]: ids }));
                }}
              />
            </section>
          )}
        </div>
      )}
      {editing && canManage && (
        <RoleEditor role={editing} permissions={permissions} onClose={() => setEditing(null)} />
      )}
      {creating && canManage && (
        <RoleEditor role={null} permissions={permissions} onClose={() => setCreating(false)} />
      )}
    </div>
  );
}
