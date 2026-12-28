import { sentence } from '@/simple/look';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ChevronsLeft, ChevronsRight, Settings } from 'lucide-react';
import { useAuth } from '../../services/context/AuthContext';

import { cn } from '@/lib/utils';
import { AppMark } from './AppMark';
import { useAccess } from '@/simple/access';
import { useAny } from '@/simple/api';
import { EMPLOYEE_NAV, NAV_ITEMS, sectionOf, type NavItem } from './nav-config';

// ============================================================
// NAV LINK
// ============================================================

function SidebarLink({
  item,
  isActive,
  collapsed,
  count = 0,
  onNavigate,
}: {
  item: NavItem;
  /** Things waiting, such as open requests. */
  count?: number;
  isActive: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;

  return (
    <Link
      to={item.to}
      aria-current={isActive ? 'page' : undefined}
      title={collapsed ? item.label : undefined}
      onClick={onNavigate}
      aria-label={count ? `${item.label}, ${count} open` : collapsed ? item.label : undefined}
      className={cn(
          'group relative flex items-center rounded-lg text-sm font-medium transition-[box-shadow,color,background-color] duration-150',
          'outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar',
          collapsed ? 'justify-center px-0 py-2.5' : 'gap-3 px-2.5 py-2.5',
          isActive
            ? 'bg-sidebar-accent text-sidebar-accent-foreground'
            : 'text-sidebar-foreground hover:bg-sidebar-hover hover:text-sidebar-strong',
      )}
    >

          {isActive && <span aria-hidden="true" className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-highlight" />}
          <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />

          {!collapsed && (
            <span className="min-w-0">
              <span className="block truncate leading-tight">{item.label}</span>
            </span>
          )}
          {count > 0 && (
            <span
              aria-hidden="true"
              className={cn(
                'flex h-5 min-w-5 items-center justify-center rounded-full bg-highlight px-1.5 text-xs font-semibold tabular-nums text-black',
                collapsed ? 'absolute -right-0.5 -top-0.5' : 'ml-auto',
              )}
            >
              {count > 99 ? '99+' : count}
            </span>
          )}
    </Link>
  );
}

// ============================================================
// NAV LIST (shared by desktop sidebar and mobile drawer)
// ============================================================

export function NavList({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const { pathname } = useLocation();
  const { employee, can } = useAccess();
  const items = employee ? EMPLOYEE_NAV : NAV_ITEMS;
  const current = sectionOf(pathname, items);
  const waiting = useAny<{ open: number }>(can('requests.manage') ? '/requests/open' : null, 60_000);

  return (
    <nav aria-label="Main" className="flex-1 space-y-1 overflow-y-auto p-2 pt-4">
      {items.map((item) => (
        <SidebarLink
          key={item.to}
          item={item}
          isActive={item === current}
          collapsed={collapsed}
          count={item.to === '/requests' ? waiting.data?.open : undefined}
          onNavigate={onNavigate}
        />
      ))}
    </nav>
  );
}

// ============================================================
// USER CARD — who is signed in, with a one-click way to settings.
// Sits at the foot of the desktop sidebar, as in the reference.
// ============================================================

function SidebarUser({ collapsed }: { collapsed: boolean }) {
  const { user } = useAuth();

  const name = user?.name || 'Signed in';
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || '?';

  return (
    <NavLink
      to="/settings"
      title={collapsed ? name : undefined}
      aria-label={collapsed ? `${name}, settings` : undefined}
      className={cn(
        'mx-2 mb-2 flex items-center rounded-lg border border-sidebar-border bg-sidebar-hover',
        'outline-none transition-colors hover:border-sidebar-ring focus-visible:ring-2 focus-visible:ring-sidebar-ring',
        collapsed ? 'justify-center p-2' : 'gap-3 p-2.5',
      )}
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
        {initials}
      </span>

      {!collapsed && (
        <>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium leading-tight text-sidebar-strong">
              {name}
            </span>

            <span className="block truncate text-xs leading-tight text-sidebar-muted">
              {sentence(user?.role) || user?.email || ''}
            </span>
          </span>

          <Settings className="h-4 w-4 shrink-0 text-sidebar-muted" aria-hidden="true" />
        </>
      )}
    </NavLink>
  );
}

// ============================================================
// DESKTOP SIDEBAR
// ============================================================

export function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  return (
    <aside
      className={cn(
        'hidden shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 md:flex print:hidden',
        collapsed ? 'w-sidebar-collapsed' : 'w-sidebar',
      )}
    >
      {/* BRAND */}
      <div
        className={cn(
          'flex h-header shrink-0 items-center gap-2.5 border-b border-sidebar-border',
          collapsed ? 'justify-center px-0' : 'px-4',
        )}
      >
        <AppMark inverted />

        {!collapsed && (
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight tracking-tight text-sidebar-strong">
              ITOS
            </p>
            <p className="truncate text-2xs leading-tight text-sidebar-muted">Asset management</p>
          </div>
        )}
      </div>

      {/* NAVIGATION */}
      <NavList collapsed={collapsed} />

      {/* USER */}
      <div className="border-t border-sidebar-border pt-2">
        <SidebarUser collapsed={collapsed} />
      </div>

      {/* COLLAPSE */}
      <button
        type="button"
        onClick={onToggle}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        aria-expanded={!collapsed}
        className={cn(
          'flex h-11 shrink-0 items-center gap-2 border-t border-sidebar-border text-xs font-medium',
          'text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-sidebar-strong',
          'outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring',
          collapsed ? 'justify-center px-0' : 'px-4',
        )}
      >
        {collapsed ? (
          <ChevronsRight className="h-4 w-4" aria-hidden="true" />
        ) : (
          <>
            <ChevronsLeft className="h-4 w-4" aria-hidden="true" />
            Collapse menu
          </>
        )}
      </button>
    </aside>
  );
}
