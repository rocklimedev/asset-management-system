import { useAuth } from '@/services/context/AuthContext';
import { useAny } from './api';

/** What the signed-in person may do, read from the server so a role change shows without signing in again. */
export function useAccess() {
  const { user } = useAuth();
  const q = useAny<{ role?: string; permissions: string[] }>('/roles/access');
  const role = (q.data?.role ?? user?.role ?? '').trim().toLowerCase();
  return { employee: role === 'employee', can: (key: string) => q.data?.permissions.includes(key) ?? false, ready: Boolean(q.data) };
}
