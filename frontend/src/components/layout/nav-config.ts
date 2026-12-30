import {
  Archive,
  BarChart3,
  LayoutGrid,
  MessageSquareText,
  Network,
  Users,
  type LucideIcon,
} from 'lucide-react';

// ============================================================
// NAVIGATION CONFIG
// Single source of truth for the sidebar (desktop + mobile), the
// tabs at the top of a section, and the header breadcrumb.
// The sidebar holds sections only. Everything that belongs to a
// section is a tab or an action inside it.
// ============================================================

export interface NavTab {
  to: string;
  label: string;
  /** Used less often, so it sits under More. */
  more?: boolean;
}

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  tabs?: NavTab[];
  /** Other routes that belong here, such as detail pages and actions. */
  also?: string[];
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutGrid },
  {
    to: '/inventory',
    label: 'Inventory',
    icon: Archive,
    tabs: [
      { to: '/inventory', label: 'All items' },
      { to: '/pcs', label: 'PCs' },
      { to: '/workstations', label: 'Workstations' },
      { to: '/software', label: 'Software' },
      { to: '/repair-maintenance', label: 'Repairs' },
      { to: '/barcodes', label: 'Barcodes' },
      { to: '/items', label: 'Stock levels' },
      { to: '/asset-manager', label: 'Asset manager' },
      { to: '/asset-categories', label: 'Categories' },
    ],
    also: ['/cards', '/give', '/take-back', '/add', '/scan', '/apps'],
  },
  { to: '/requests', label: 'Requests', icon: MessageSquareText },
  {
    to: '/network',
    label: 'Network map',
    icon: Network,
    tabs: [
      { to: '/network', label: 'Map' },
      { to: '/network/racks', label: 'Racks' },
      { to: '/network/areas', label: 'Areas' },
    ],
  },
  {
    to: '/employees',
    label: 'People',
    icon: Users,
    tabs: [
      { to: '/employees', label: 'Team & users' },
      { to: '/roles-permissions', label: 'Roles & permissions' },
      { to: '/activity-logs', label: 'Activity' },
      { to: '/companies', label: 'Companies' },
    ],
    also: ['/people', '/users', '/users-roles'],
  },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
];

/** What an Employee sees: their own things only. */
export const EMPLOYEE_NAV: NavItem[] = [
  { to: '/', label: 'Home', icon: LayoutGrid },
  { to: '/requests', label: 'My requests', icon: MessageSquareText },
];

const within = (pathname: string, root: string) =>
  root === '/' ? pathname === '/' : pathname === root || pathname.startsWith(`${root}/`);

/** The sidebar section a route belongs to. */
export const sectionOf = (pathname: string, items: NavItem[] = NAV_ITEMS): NavItem | undefined =>
  items.find((item) =>
    [item.to, ...(item.tabs ?? []).map((tab) => tab.to), ...(item.also ?? [])].some((root) =>
      within(pathname, root),
    ),
  );

/** Labels for pages that are neither a section nor a tab. */
const PAGE_LABELS: Record<string, string> = {
  add: 'Add equipment',
  new: 'Create asset',
  edit: 'Edit asset',
  merge: 'Merge assets',
  give: 'Give equipment',
  'take-back': 'Take back equipment',
  settings: 'Settings',
  connectors: 'Connectors',
  communication: 'Communication',
};
const DETAIL_PARENT: Record<string, string> = {
  items: '/inventory',
  cards: '/inventory',
  scan: '/inventory',
  apps: '/software',
  pcs: '/pcs',
  workstations: '/workstations',
  people: '/employees',
};

/** Breadcrumb for a route: section first, then the page inside it. */
export function crumbsFor(pathname: string): { label: string; to?: string }[] {
  const section = sectionOf(pathname);
  const segments = pathname.split('/').filter(Boolean);
  const crumbs: { label: string; to?: string }[] = section
    ? [{ label: section.label, to: section.to }]
    : [];
  if (segments[0] === 'asset-manager' && (segments[1] === 'new' || segments[2] === 'edit')) {
    crumbs.push({ label: 'Asset manager', to: '/asset-manager' });
    crumbs.push({ label: segments[1] === 'new' ? 'Create workstation' : 'Edit workstation' });
    return crumbs;
  }
  const isDetail = segments.length > 1 && segments[0] in DETAIL_PARENT;
  const tab = section?.tabs?.find(
    (t) => t.to === (isDetail ? DETAIL_PARENT[segments[0]] : pathname),
  );

  if (tab && tab.to !== section?.to) crumbs.push({ label: tab.label, to: tab.to });
  if (isDetail) crumbs.push({ label: ['pcs', 'workstations'].includes(segments[0]) && segments.includes('build') ? 'Build' : 'Details' });
  else if (!tab) {
    for (const segment of segments) {
      if (PAGE_LABELS[segment]) crumbs.push({ label: PAGE_LABELS[segment] });
    }
  }
  return crumbs;
}

/** Every page and everyday action, for search. */
export const PAGES: { to: string; label: string; section?: string }[] = [
  ...NAV_ITEMS.flatMap((item) =>
    item.tabs
      ? item.tabs.map((tab) => ({ ...tab, section: item.label }))
      : [{ to: item.to, label: item.label }],
  ),
  ...['give', 'take-back', 'add'].map((key) => ({
    to: `/${key}`,
    label: PAGE_LABELS[key],
    section: 'Inventory',
  })),
  { to: '/inventory/new', label: 'Create asset', section: 'Inventory' },
  { to: '/inventory/merge', label: 'Merge assets', section: 'Inventory' },
  { to: '/asset-manager/new', label: 'Create workstation', section: 'Inventory' },
  { to: '/repair-maintenance?report=1', label: 'Report a repair', section: 'Inventory' },
  { to: '/requests?new=1', label: 'Raise request' },
  { to: '/settings', label: 'Settings' },
];
