import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Minus,
  Plus,
  Search,
  Upload,
  X,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useMeta, type PieceStatus } from './api';
import { initials, today, itemIcon } from './look';

// Small pieces shared by the give, receive and item screens. They only combine
// the existing ITOS components, so these screens follow the main theme.

export const Page = ({ children }: { children: ReactNode }) => (
  <div className="mx-auto max-w-[1400px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">{children}</div>
);
export function Head({
  title,
  description,
  actions,
  back,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { to: string; label: string };
}) {
  return (
    <div>
      {back && (
        <Link
          to={back.to}
          className="mb-3 inline-flex items-center gap-1.5 rounded text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {back.label}
        </Link>
      )}
      <PageHeader title={title} description={description} actions={actions} />
    </div>
  );
}
export function LinkButton({
  to,
  variant = 'outline',
  size,
  icon: Icon,
  children,
}: {
  to: string;
  variant?: 'default' | 'outline' | 'ghost';
  size?: 'sm';
  icon?: LucideIcon;
  children: ReactNode;
}) {
  return (
    <Link to={to} className={cn(buttonVariants({ variant, size }))}>
      {Icon && <Icon aria-hidden="true" />}
      {children}
    </Link>
  );
}
export function Panel({
  title,
  description,
  action,
  children,
  className,
  flush,
}: {
  title?: string;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  flush?: boolean;
}) {
  return (
    <section
      className={cn('min-w-0 rounded-xl border border-border bg-card shadow-card', className)}
    >
      {title && (
        <div className="flex items-start justify-between gap-3 px-5 pb-4 pt-5">
          <div>
            <h2 className="text-sm font-semibold text-foreground">{title}</h2>
            {description && <p className="mt-1 text-xs text-muted-foreground">{description}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={cn(!flush && 'px-5 pb-5', !title && !flush && 'pt-5')}>{children}</div>
    </section>
  );
}

export const STATUS: Record<
  PieceStatus,
  { label: string; variant: 'success' | 'secondary' | 'warning' | 'destructive' | 'outline' }
> = {
  AVAILABLE: { label: 'In stock', variant: 'success' },
  ASSIGNED: { label: 'With someone', variant: 'secondary' },
  REPAIR: { label: 'In repair', variant: 'destructive' },
  DAMAGED: { label: 'Damaged', variant: 'destructive' },
  LOST: { label: 'Lost', variant: 'destructive' },
  RETIRED: { label: 'Retired', variant: 'outline' },
};
export const StatusBadge = ({ status }: { status: PieceStatus }) => (
  <Badge variant={STATUS[status].variant}>{STATUS[status].label}</Badge>
);

export function Thumb({
  url,
  type,
  name,
  className,
}: {
  url?: string | null;
  type?: string | null;
  name?: string;
  className?: string;
}) {
  const Icon = itemIcon(name, type);
  return (
    <span
      className={cn(
        'flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted text-muted-foreground',
        className,
      )}
    >
      {url ? (
        <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
      )}
    </span>
  );
}
export function Logo({
  url,
  name,
  className,
}: {
  url?: string | null;
  name: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted text-sm font-semibold text-muted-foreground',
        className,
      )}
    >
      {url ? (
        <img src={url} alt="" className="h-full w-full bg-white object-contain p-1" />
      ) : (
        <span aria-hidden="true">{name[0]?.toUpperCase()}</span>
      )}
    </span>
  );
}
export function Face({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground',
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
export function Facts({ items }: { items: ([string, ReactNode] | null | false)[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
      {items
        .filter((i): i is [string, ReactNode] => Boolean(i))
        .map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className="mt-0.5 break-words text-sm font-medium text-foreground">{v}</dd>
          </div>
        ))}
    </dl>
  );
}
export function Problem({ children }: { children?: ReactNode }) {
  return children ? (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-destructive-border bg-destructive-muted px-3 py-2.5 text-sm text-destructive-strong"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  ) : null;
}
export const Nothing = ({ children }: { children: ReactNode }) => (
  <p className="px-5 py-8 text-center text-sm text-muted-foreground">{children}</p>
);
export function Wait({
  q,
}: {
  q: { isPending: boolean; error: Error | null; refetch: () => unknown };
}) {
  if (q.error)
    return (
      <Page>
        <Problem>{q.error.message}</Problem>
        <Button variant="outline" onClick={() => q.refetch()}>
          Try again
        </Button>
      </Page>
    );
  return (
    <Page>
      <div role="status" aria-label="Loading" className="space-y-4">
        <div className="h-8 w-56 animate-pulse rounded bg-muted" />
        <div className="h-64 animate-pulse rounded-xl border border-border bg-card" />
      </div>
    </Page>
  );
}

export const SELECT =
  'h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground shadow-inset outline-none focus-visible:ring-2 focus-visible:ring-ring';
export const AREA =
  'w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground shadow-inset outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring';
export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
        {hint && <span className="font-normal text-muted-foreground"> ({hint})</span>}
      </label>
      <div className="mt-1.5">{children(id)}</div>
    </div>
  );
}
export function Text({
  label,
  hint,
  value,
  onChange,
  ...rest
}: { label: string; hint?: string; value: string; onChange: (v: string) => void } & Omit<
  React.ComponentProps<'input'>,
  'value' | 'onChange'
>) {
  return (
    <Field label={label} hint={hint}>
      {(id) => <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />}
    </Field>
  );
}
export function Pick({
  label,
  hint,
  value,
  onChange,
  options,
  empty,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  options: { id: string; name: string }[];
  empty?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={SELECT}>
          {empty !== undefined && <option value="">{empty}</option>}
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}
export function PersonPick({
  label,
  value,
  onChange,
  not,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  not?: string;
}) {
  const meta = useMeta();
  return (
    <Pick
      label={label}
      value={value}
      onChange={onChange}
      empty="Select a team member"
      options={(meta.data?.people ?? []).filter((p) => p.id !== not)}
    />
  );
}
export function Find({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
}) {
  return (
    <div className="relative">
      <Search
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={label}
        aria-label={label}
        className="pl-9"
      />
    </div>
  );
}
export function Count({
  value,
  onChange,
  max = 500,
  label,
}: {
  value: number;
  onChange: (n: number) => void;
  max?: number;
  label: string;
}) {
  const b =
    'flex h-full w-8 items-center justify-center text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-40';
  return (
    <span
      role="group"
      aria-label={label}
      className="inline-flex h-9 shrink-0 items-center overflow-hidden rounded-lg border border-input bg-background"
    >
      <button
        type="button"
        aria-label="One less"
        className={b}
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
      >
        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <input
        aria-label={label}
        inputMode="numeric"
        value={value}
        onChange={(e) =>
          onChange(Math.min(max, Math.max(1, Number(e.target.value.replace(/\D/g, '')) || 1)))
        }
        className="h-full w-10 border-x border-border bg-transparent text-center text-sm tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      />
      <button
        type="button"
        aria-label="One more"
        className={b}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      >
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </span>
  );
}

/** Drop, choose or take a photo. PDF is allowed for bills. */
export function Drop({
  label,
  note,
  file,
  onFile,
  pdf,
  need,
  className,
}: {
  label: string;
  note: string;
  file: File | null;
  onFile: (f: File | null) => void;
  pdf?: boolean;
  need?: boolean;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState('');
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!file || !file.type.startsWith('image/')) {
      setUrl(undefined);
      return;
    }
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const take = (f?: File | null) => {
    if (!f) return;
    if (!(f.type.startsWith('image/') || (pdf && f.type === 'application/pdf'))) {
      setProblem(pdf ? 'Use an image or a PDF.' : 'Use an image.');
      return;
    }
    if (f.size > 25 * 1024 * 1024 || (f.type === 'application/pdf' && f.size > 10 * 1024 * 1024)) {
      setProblem('This file is too big.');
      return;
    }
    setProblem('');
    onFile(f);
  };
  return (
    <div className={className}>
      <p className="text-sm font-medium text-foreground">
        {label}
        {!need && <span className="font-normal text-muted-foreground"> (optional)</span>}
      </p>
      <div className="relative mt-1.5">
        <button
          type="button"
          onClick={() => input.current?.click()}
          aria-label={file ? `Change ${label.toLowerCase()}` : label}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            take(e.dataTransfer.files[0]);
          }}
          className={cn(
            'flex h-32 w-full flex-col items-center justify-center gap-1 overflow-hidden rounded-lg border border-dashed border-input bg-background p-3 text-center text-sm outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring',
            over && 'border-primary bg-primary-muted',
          )}
        >
          {url ? (
            <img src={url} alt="" className="max-h-full max-w-full rounded object-contain" />
          ) : (
            <>
              {file ? (
                <Check className="h-4 w-4 text-success" aria-hidden="true" />
              ) : (
                <Upload className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              )}
              <span className="max-w-full truncate font-medium text-foreground">
                {file ? file.name : 'Choose or drop a file'}
              </span>
              <span className="text-xs text-muted-foreground">{note}</span>
            </>
          )}
        </button>
        {file && (
          <button
            type="button"
            onClick={() => {
              onFile(null);
              if (input.current) input.current.value = '';
            }}
            aria-label={`Remove ${label.toLowerCase()}`}
            className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-md border border-border bg-card text-muted-foreground shadow-card hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
        <input
          ref={input}
          type="file"
          accept={pdf ? 'image/*,application/pdf' : 'image/*'}
          className="hidden"
          onChange={(e) => take(e.target.files?.[0])}
        />
      </div>
      {problem && (
        <p role="alert" className="mt-1 text-xs text-destructive-strong">
          {problem}
        </p>
      )}
    </div>
  );
}

export interface Receiving {
  by: string;
  on: string;
  photo: File | null;
  bill: File | null;
}
export const newReceiving = (by = ''): Receiving => ({ by, on: today(), photo: null, bill: null });
export function ReceivingFields({
  value,
  onChange,
}: {
  value: Receiving;
  onChange: (v: Receiving) => void;
}) {
  const meta = useMeta();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Pick
        label="Received by"
        value={value.by}
        onChange={(by) => onChange({ ...value, by })}
        options={meta.data?.people ?? []}
        empty="Me"
      />
      <Text
        label="Date of receiving"
        type="date"
        max={today()}
        required
        value={value.on}
        onChange={(on) => onChange({ ...value, on })}
      />
      <Drop
        label="Received image"
        note="The box or item as it arrived"
        file={value.photo}
        onFile={(photo) => onChange({ ...value, photo })}
      />
      <Drop
        label="Bill"
        note="PDF or image, up to 10 MB"
        pdf
        file={value.bill}
        onFile={(bill) => onChange({ ...value, bill })}
      />
    </div>
  );
}

export function Box({
  title,
  description,
  onClose,
  children,
  wide,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        aria-describedby={description ? undefined : ''}
        className={cn('max-h-[90vh] overflow-y-auto', wide && 'max-w-2xl')}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
export function Foot({
  yes,
  busy,
  disabled,
  onClose,
  onYes,
}: {
  yes: string;
  busy?: boolean;
  disabled?: boolean;
  onClose: () => void;
  onYes?: () => void;
}) {
  return (
    <DialogFooter>
      <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
        Cancel
      </Button>
      <Button type={onYes ? 'button' : 'submit'} loading={busy} disabled={disabled} onClick={onYes}>
        {yes}
      </Button>
    </DialogFooter>
  );
}
export function Ask({
  title,
  description,
  yes,
  busy,
  error,
  onYes,
  onClose,
}: {
  title: string;
  description: string;
  yes: string;
  busy?: boolean;
  error?: string;
  onYes: () => void;
  onClose: () => void;
}) {
  return (
    <Box title={title} description={description} onClose={onClose}>
      <Problem>{error}</Problem>
      <Foot yes={yes} busy={busy} onYes={onYes} onClose={onClose} />
    </Box>
  );
}
export function Done({
  title,
  children,
  actions,
}: {
  title: string;
  children: ReactNode;
  actions: ReactNode;
}) {
  return (
    <div role="status" className="rounded-xl border border-success-border bg-card p-6 shadow-card">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-success-muted text-success-strong">
          <Check className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-base font-semibold text-foreground">{title}</h2>
          <div className="mt-1 text-sm text-muted-foreground">{children}</div>
          <div className="mt-4 flex flex-wrap gap-2">{actions}</div>
        </div>
      </div>
    </div>
  );
}
export const TH = 'px-4 py-3 font-medium';
export const TD = 'px-4 py-3';
export const TABLE =
  'w-full text-left text-sm [&_tbody_tr:last-child]:border-0 [&_tbody_tr]:border-b [&_tbody_tr]:border-border [&_thead]:border-b [&_thead]:border-border [&_thead]:bg-muted/40 [&_thead]:text-xs [&_thead]:text-muted-foreground';
export function saveCsv(
  name: string,
  head: string[],
  rows: (string | number | null | undefined)[][],
) {
  // A leading = + - @ would run as a formula in Excel, so it is quoted.
  const cell = (v: unknown) => {
    const s = String(v ?? '');
    return `"${(/^[=+\-@\t]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  };
  const url = URL.createObjectURL(
    new Blob(['\ufeff' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')], {
      type: 'text/csv',
    }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
