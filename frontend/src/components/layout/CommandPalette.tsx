import { CornerDownRight, Search, User, Package, Monitor } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useGetEmployeesQuery } from '../../services/api/employees.api';
import { useGetAssetsQuery, useGetSystemsQuery } from '../../services/api/asset.api';
import { PAGES } from './nav-config';
import { AddSearchAsset } from '../quick/AddSearchAsset';

// ============================================================
// TYPES
// ============================================================

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

// ============================================================
// COMPONENT
// ============================================================

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState('');

  const navigate = useNavigate();

  // ==========================================================
  // EMPLOYEES
  // ==========================================================

  const { data: employeesResponse, isFetching: employeesLoading } = useGetEmployeesQuery(
    query
      ? {
          search: query,
        }
      : undefined,
    {
      skip: !open,
    },
  );

  // ==========================================================
  // ASSETS
  // ==========================================================

  const {
    currentData: assetsResponse,
    isFetching: assetsLoading,
    isError: assetsError,
  } = useGetAssetsQuery(
    query
      ? {
          search: query,
          page: 1,
          pageSize: 10,
        }
      : undefined,
    {
      skip: !open,
    },
  );

  // ==========================================================
  // NORMALIZE EMPLOYEES RESPONSE
  // ==========================================================

  const employees = Array.isArray(employeesResponse)
    ? employeesResponse
    : (employeesResponse?.items ?? []);

  // ==========================================================
  // NORMALIZE ASSETS RESPONSE
  // ==========================================================

  const assets = assetsResponse?.items ?? [];
  const { data: systems = [], isFetching: systemsLoading } = useGetSystemsQuery(
    { search: query },
    { skip: !open || !query },
  );

  // ==========================================================
  // RESET SEARCH WHEN CLOSED
  // ==========================================================

  useEffect(() => {
    if (!open) {
      setQuery('');
    }
  }, [open]);

  // ==========================================================
  // ESCAPE KEY
  // ==========================================================

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  // ==========================================================
  // NAVIGATION
  // ==========================================================

  const handleEmployeeClick = (employeeId: string) => {
    navigate(`/people/${employeeId}`);
    onClose();
  };

  const handleAssetClick = (assetId: string, kind?: string) => {
    navigate(kind === 'SOFTWARE' ? `/apps/${assetId}` : `/items/${assetId}`);
    onClose();
  };

  // ==========================================================
  // DON'T RENDER
  // ==========================================================

  if (!open) return null;

  const wanted = query.trim().toLowerCase();
  const pages = wanted
    ? PAGES.filter((page) =>
        `${page.label} ${page.section ?? ''}`.toLowerCase().includes(wanted),
      ).slice(0, 6)
    : [];

  const isLoading = employeesLoading || assetsLoading || systemsLoading;

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center pt-24">
      {/* BACKDROP */}
      <div className="absolute inset-0 bg-scrim" onClick={onClose} />

      {/* PALETTE */}
      <div className="relative w-full max-w-xl rounded-xl border border-border bg-popover text-popover-foreground shadow-overlay">
        {/* SEARCH INPUT */}
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />

          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search items, people or pages"
            className="w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />

          <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
            Esc
          </kbd>
        </div>

        {/* RESULTS */}
        <div className="max-h-80 overflow-y-auto p-2">
          {/* EMPTY SEARCH */}
          {query.length === 0 && (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              Start typing to search across the workspace.
            </p>
          )}

          {pages.length > 0 && (
            <div className="mb-2">
              <p className="px-3 py-1 text-xs font-medium tracking-wide text-muted-foreground">
                Pages
              </p>
              {pages.map((page) => (
                <button
                  key={page.to}
                  type="button"
                  onClick={() => {
                    navigate(page.to);
                    onClose();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-muted"
                >
                  <CornerDownRight
                    className="h-4 w-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span className="font-medium text-foreground">{page.label}</span>
                  {page.section && (
                    <span className="text-xs text-muted-foreground">{page.section}</span>
                  )}
                </button>
              ))}
            </div>
          )}

          {query.length > 0 && !systemsLoading && systems.length > 0 && (
            <div className="mb-2">
              <p className="px-3 py-1 text-xs font-medium tracking-wide text-muted-foreground">
                Systems
              </p>
              {systems.slice(0, 10).map((system) => (
                <button
                  key={system.id}
                  className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm hover:bg-muted"
                  onClick={() => {
                    navigate(`/asset-manager?view=computers&system=${system.id}`);
                    onClose();
                  }}
                >
                  <Monitor className="h-4 w-4" />
                  <span>
                    {system.name} · {system.systemTag}
                  </span>
                </button>
              ))}
            </div>
          )}
          {/* LOADING */}
          {query.length > 0 && isLoading && (
            <div className="px-3 py-6 text-center text-sm text-muted-foreground">Searching...</div>
          )}

          {/* ==================================================
              EMPLOYEES
          ================================================== */}

          {query.length > 0 && !employeesLoading && employees.length > 0 && (
            <div className="mb-2">
              <p className="px-3 py-1 text-xs font-medium tracking-wide text-muted-foreground">
                Team
              </p>

              {employees.slice(0, 5).map((employee) => (
                <button
                  key={employee.id}
                  type="button"
                  onClick={() => handleEmployeeClick(employee.id)}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-muted"
                >
                  <User className="h-4 w-4 shrink-0 text-muted-foreground" />

                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-foreground">
                      {employee.name ||
                        `${employee.firstName ?? ''} ${employee.lastName ?? ''}`.trim() ||
                        'Unnamed team member'}
                    </div>

                    {employee.department?.name && (
                      <div className="truncate text-xs text-muted-foreground">
                        {employee.department.name}
                      </div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* ==================================================
              ASSETS
          ================================================== */}

          {query.length > 0 && !assetsLoading && assets.length > 0 && (
            <div>
              <p className="px-3 py-1 text-xs font-medium tracking-wide text-muted-foreground">
                Assets
              </p>

              {assets.slice(0, 5).map((asset) => (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => handleAssetClick(asset.id, asset.kind)}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-muted"
                >
                  <Package className="h-4 w-4 shrink-0 text-muted-foreground" />

                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-foreground">
                      {asset.name || 'Unnamed asset'}
                    </div>

                    {asset.serialNumber && (
                      <div className="truncate text-xs text-muted-foreground">
                        Serial: {asset.serialNumber}
                      </div>
                    )}
                  </div>

                  {asset.assetTag && (
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {asset.assetTag}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}

          {/* ==================================================
              NO RESULTS
          ================================================== */}

          {query.trim() && !isLoading && !assetsError && assetsResponse && assets.length === 0 && (
            <AddSearchAsset name={query} onAdded={(asset) => handleAssetClick(asset.id)} />
          )}

          {query.length > 0 &&
            !isLoading &&
            !assetsError &&
            employees.length === 0 &&
            assets.length === 0 &&
            systems.length === 0 && (
              <div className="px-3 py-8 text-center">
                <Search className="mx-auto mb-2 h-5 w-5 text-muted-foreground" />

                <p className="text-sm font-medium text-foreground">No results found</p>

                <p className="mt-1 text-xs text-muted-foreground">
                  Try searching for an employee, asset name, or asset tag.
                </p>
              </div>
            )}
        </div>
      </div>
    </div>
  );
}

export default CommandPalette;
