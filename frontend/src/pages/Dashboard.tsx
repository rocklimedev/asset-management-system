import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Check, ChevronRight, PackageOpen, Plus, Undo2, Wrench } from 'lucide-react';

import { cn } from '@/lib/utils';
import { useAuth } from '../services/context/AuthContext';
import { useAccess } from '../simple/access';
import { useAny, useOverview, type Overview } from '../simple/api';
import { Page, Problem } from '../simple/kit';
import { sentence, typeIcon } from '../simple/look';
import { Button, buttonVariants } from '../components/ui/button';

// ============================================================
// DASHBOARD
// Answers three questions and nothing else: where is everything,
// what needs me, and what can I give out. Detail lives in
// Inventory and Reports.
// ============================================================

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

function Card({
  title,
  to,
  linkLabel,
  className,
  children,
}: {
  title: string;
  to?: string;
  linkLabel?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        'flex min-w-0 flex-col rounded-2xl border border-border bg-card p-6',
        className,
      )}
    >
      <div className="mb-5 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {to && (
          <Link
            to={to}
            aria-label={linkLabel}
            title={linkLabel}
            className="-my-1 -mr-1.5 flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

/** Thin ring: in use, in stock, out of service. */
function Ring({ total, parts }: { total: number; parts: { value: number; className: string }[] }) {
  const radius = 70;
  const length = 2 * Math.PI * radius;
  const shown = parts.filter((part) => part.value > 0);
  const gap = shown.length > 1 ? 10 : 0;
  let start = 0;

  return (
    <div className="relative h-44 w-44 shrink-0">
      <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90" aria-hidden="true">
        {total === 0 && (
          <circle cx="80" cy="80" r={radius} fill="none" strokeWidth="7" className="stroke-muted" />
        )}
        {shown.map((part) => {
          // A single lost item still gets a visible mark.
          const size = Math.max((part.value / total) * length - gap, 2);
          const offset = -start - gap / 2;
          start += (part.value / total) * length;
          return (
            <circle
              key={part.className}
              cx="80"
              cy="80"
              r={radius}
              fill="none"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={`${size} ${length}`}
              strokeDashoffset={offset}
              className={part.className}
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-semibold tracking-tight tabular-nums text-foreground">
          {total}
        </span>
        <span className="text-xs text-muted-foreground">{total === 1 ? 'item' : 'items'}</span>
      </div>
    </div>
  );
}

function Equipment({ data }: { data: Overview }) {
  const out = data.repair + data.broken + data.lost;
  const rows = [
    { label: 'In use', value: data.inUse, dot: 'bg-in-use', to: '/inventory?status=ASSIGNED' },
    { label: 'In stock', value: data.free, dot: 'bg-muted', to: '/items?show=free' },
    { label: 'In repair or lost', value: out, dot: 'bg-destructive', to: '/repair-maintenance' },
  ];

  return (
    <Card title="Equipment" to="/inventory" linkLabel="Open inventory">
      <div className="flex flex-1 flex-col items-center gap-8 sm:flex-row sm:gap-10">
        <Ring
          total={data.total}
          parts={[
            { value: data.inUse, className: 'stroke-in-use' },
            { value: data.free, className: 'stroke-muted' },
            { value: out, className: 'stroke-destructive' },
          ]}
        />
        <ul className="w-full flex-1 divide-y divide-border">
          {rows.map((row) => (
            <li key={row.label}>
              <Link
                to={row.to}
                className="flex items-center gap-3 rounded py-3 text-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span aria-hidden="true" className={cn('h-2.5 w-2.5 rounded-full', row.dot)} />
                <span className="flex-1 text-muted-foreground">{row.label}</span>
                <span className="text-lg font-semibold tabular-nums text-foreground">
                  {row.value}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

type Todo = Omit<Overview['todo'][number], 'icon'>;

function Attention({ todo }: { todo: Todo[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? todo : todo.slice(0, 6);

  return (
    <Card title="Needs attention">
      {todo.length ? (
        <ul className="-my-1 divide-y divide-border">
          {shown.map((item) => (
            <li key={item.text}>
              <Link
                to={item.to}
                className="group flex items-center gap-3 rounded py-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'h-2.5 w-2.5 shrink-0 rounded-full',
                    item.tone === 'red' ? 'bg-destructive' : 'bg-warning',
                  )}
                />
                <span className="min-w-0 flex-1 text-foreground">{item.text}</span>
                <span className="hidden text-xs text-muted-foreground group-hover:text-foreground sm:inline">
                  {item.action}
                </span>
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
          {todo.length > 6 && (
            <li>
              <button
                type="button"
                aria-expanded={all}
                onClick={() => setAll(!all)}
                className="w-full rounded py-3 text-left text-sm font-medium text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              >
                {all ? 'Show less' : `Show all ${todo.length}`}
              </button>
            </li>
          )}
        </ul>
      ) : (
        <p className="flex flex-1 items-center gap-3 text-sm text-foreground">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-success-muted text-success-strong">
            <Check className="h-4 w-4" aria-hidden="true" />
          </span>
          Nothing needs you right now.
        </p>
      )}
    </Card>
  );
}

function Available({ list }: { list: Overview['freeByType'] }) {
  const top = list.slice(0, 6);
  const most = Math.max(1, ...top.map((row) => row.count));

  return (
    <Card title="Ready to give" to="/items?show=free" linkLabel="See everything in stock">
      {top.length ? (
        <ul className="grid gap-x-12 gap-y-5 md:grid-cols-2">
          {top.map((row) => {
            const Icon = typeIcon(row.type);
            return (
              <li key={row.type} className="flex items-center gap-4">
                <Icon className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="mb-2 flex justify-between gap-3 text-sm">
                    <span className="truncate text-foreground">{sentence(row.type)}</span>
                    <span className="font-semibold tabular-nums text-foreground">{row.count}</span>
                  </div>
                  <div aria-hidden="true" className="h-1 rounded-full bg-muted">
                    <div
                      className="h-1 rounded-full bg-primary"
                      style={{ width: `${(row.count / most) * 100}%` }}
                    />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Nothing in stock.</p>
      )}
    </Card>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const { data, error, refetch } = useOverview();
  const name = user?.name?.trim().split(/\s+/)[0];
  const { can } = useAccess();
  const requests = useAny<{ open: number }>(can('requests.manage') ? '/requests/open' : null);
  const open = requests.data?.open ?? 0;
  const todo: Todo[] = [
    ...(open
      ? [
          {
            tone: 'yellow' as const,
            text: `${open} open ${open === 1 ? 'request' : 'requests'}`,
            action: 'Open',
            to: '/requests',
          },
        ]
      : []),
    ...(data?.todo ?? []),
  ];
  const waiting = todo.length;

  return (
    <Page>
      <header className="flex flex-col gap-5 pb-2 pt-2 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {greeting()}
            {name && `, ${name}`}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {!data
              ? 'Your equipment at a glance.'
              : waiting
                ? `${waiting} ${waiting === 1 ? 'thing needs' : 'things need'} your attention.`
                : 'Everything is in order.'}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <Link
            to="/repair-maintenance?report=1"
            className={cn(buttonVariants({ variant: 'outline' }))}
          >
            <Wrench aria-hidden="true" />
            Report a repair
          </Link>
          <Link to="/add" className={cn(buttonVariants({ variant: 'outline' }))}>
            <Plus aria-hidden="true" />
            Add equipment
          </Link>
          <Link to="/take-back" className={cn(buttonVariants({ variant: 'outline' }))}>
            <Undo2 aria-hidden="true" />
            Take back
          </Link>
          <Link to="/give" className={cn(buttonVariants())}>
            <PackageOpen aria-hidden="true" />
            Give equipment
          </Link>
        </div>
      </header>

      {error ? (
        <div className="space-y-3">
          <Problem>{error.message}</Problem>
          <Button variant="outline" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : !data ? (
        <div role="status" aria-label="Loading" className="grid gap-6 lg:grid-cols-2">
          {[0, 1].map((key) => (
            <div
              key={key}
              className="h-72 animate-pulse rounded-2xl border border-border bg-card"
            />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <Equipment data={data} />
            <Attention todo={todo} />
          </div>
          <Available list={data.freeByType} />
        </>
      )}
    </Page>
  );
}
