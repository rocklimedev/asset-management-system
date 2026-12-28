import { useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { LayoutGrid, List } from 'lucide-react';
import { cn } from '@/lib/utils';

export type View = 'list' | 'boxes';

/** List or boxes. Each page remembers the last choice on this computer. */
export function useView(page: string): [View, (view: View) => void] {
  const key = `itos-view-${page}`;
  const [params, setParams] = useSearchParams();
  const [saved, setSaved] = useState<View>(() => { try { return localStorage.getItem(key) === 'boxes' ? 'boxes' : 'list'; } catch { return 'list'; } });
  const asked = params.get('view');
  const view = asked === 'boxes' || asked === 'list' ? asked : saved;
  return [view, (next) => {
    setSaved(next);
    try { localStorage.setItem(key, next); } catch { /* the choice lasts until the page closes */ }
    if (asked) setParams((current) => { const p = new URLSearchParams(current); p.delete('view'); return p; }, { replace: true });
  }];
}

export function ViewSwitch({ view, onChange, className }: { view: View; onChange: (view: View) => void; className?: string }) {
  return (
    <div role="group" aria-label="View as" className={cn('inline-flex h-10 shrink-0 items-center gap-1 rounded-lg border border-border p-1', className)}>
      {([['list', 'List', List], ['boxes', 'Boxes', LayoutGrid]] as const).map(([id, label, Icon]) => (
        <button key={id} type="button" aria-label={label} title={label} aria-pressed={view === id} onClick={() => onChange(id)} className={cn('flex h-8 w-9 items-center justify-center rounded-md outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring', view === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}><Icon className="h-4 w-4" aria-hidden="true" /></button>
      ))}
    </div>
  );
}

export const Tiles = ({ children, busy }: { children: ReactNode; busy?: boolean }) => <ul aria-busy={busy} className={cn('grid grid-cols-2 gap-3 transition-opacity sm:gap-4 md:grid-cols-3 xl:grid-cols-5', busy && 'opacity-70')}>{children}</ul>;

/** One box. The whole box opens the record; `action` stays separately clickable. */
export function Tile({ picture, white, title, sub, badge, action, to, onOpen, children }: { picture?: ReactNode; white?: boolean; title: string; sub?: ReactNode; badge?: ReactNode; action?: ReactNode; to?: string; onOpen?: () => void; children?: ReactNode }) {
  const open = 'line-clamp-2 text-left text-sm font-semibold text-foreground outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring';
  return (
    <li className="relative flex min-w-0 flex-col rounded-xl border border-border bg-card transition-colors hover:border-input">
      {picture && <div className={cn('flex aspect-[3/2] items-center justify-center overflow-hidden rounded-t-xl border-b border-border', white ? 'bg-white' : 'bg-muted')}>{picture}</div>}
      <div className="flex min-w-0 flex-1 flex-col p-3 sm:p-4">
        {to ? <Link to={to} className={open}>{title}</Link> : <button type="button" onClick={onOpen} className={open}>{title}</button>}
        {sub && <div className="mt-0.5 truncate text-xs text-muted-foreground">{sub}</div>}
        {children}
        {(badge || action) && <div className="mt-auto flex min-h-8 flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-3">{badge ?? <span />}{action && <div className="relative z-10 ml-auto">{action}</div>}</div>}
      </div>
    </li>
  );
}
