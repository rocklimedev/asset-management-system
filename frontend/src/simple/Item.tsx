import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRightLeft,
  Cpu,
  IdCard,
  ImagePlus,
  PackageOpen,
  PackagePlus,
  Pencil,
  Printer,
  Trash2,
  Undo2,
  Wrench,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { AssetMore } from '@/components/asset-manager/AssetMore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  request,
  sendFile,
  sendPhoto,
  sendReceipt,
  useAct,
  useItem,
  type ItemDetail,
  type Piece,
  type Receipt,
  type Story,
} from './api';
import {
  Ask,
  Box,
  Count,
  Done,
  Drop,
  Facts,
  Field,
  Foot,
  Head,
  LinkButton,
  newReceiving,
  Nothing,
  Page,
  Panel,
  PersonPick,
  Problem,
  ReceivingFields,
  STATUS,
  TABLE,
  TD,
  TH,
  Wait,
} from './kit';
import { count, day, itemIcon, rupees, sentence } from './look';
import { ReportForm } from './Report';
import {
  UnitCustodyCard,
  UnitCustodyLabel,
  UnitCustodyStatus,
  unitAssignmentName,
} from './UnitCustody';

const LINK = 'font-medium text-primary underline-offset-4 hover:underline';

/** Turns a stored history line into plain words. */
function tell(h: Story): string {
  const to = h.toValue ?? '',
    from = h.fromValue ?? '';
  if (/RETURNED$/.test(h.action))
    return h.notes?.startsWith('Moved to ')
      ? `Transferred from ${from} to ${h.notes.slice(9)}`
      : `Returned by ${from}`;
  if (/ASSIGNED$/.test(h.action)) return `Given to ${to}`;
  switch (h.action) {
    case 'CREATED':
      return 'Added to inventory';
    case 'RECEIVED':
      return `Received by ${to}`;
    case 'TRANSFERRED':
      return `Transferred from ${from} to ${to}`;
    case 'UNIT_CREATED':
    case 'ASSET_UNIT_CREATED':
      return 'Unit added';
  }
  if (/^STATUS_|STATUS_CHANGED/.test(h.action) && to)
    return to === 'DISPOSED'
      ? 'Written off'
      : to === 'AVAILABLE'
        ? 'Returned to stock'
        : `Marked as ${(STATUS[to as Piece['status']]?.label ?? sentence(to)).toLowerCase()}`;
  return sentence(h.action.replace(/^(ASSET_)?UNIT_/, ''));
}

function Receive({ item, onClose }: { item: ItemDetail; onClose: () => void }) {
  const first = !item.receipts.length;
  const [r, setR] = useState(newReceiving());
  const [more, setMore] = useState(!first);
  const [n, setN] = useState(first ? Math.max(1, item.units.length) : 1);
  const save = useAct(() => sendReceipt(item.id, r, n, more));
  return (
    <Box wide title="Record receiving" description={item.name} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(undefined, { onSuccess: onClose });
        }}
      >
        <div className="flex flex-wrap items-end gap-6">
          <Field label="Quantity received">
            {() => <Count label="Quantity received" value={n} onChange={setN} />}
          </Field>
          <label className="flex h-9 cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={more}
              onChange={(e) => setMore(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            Add these as new units in stock
          </label>
        </div>
        <ReceivingFields value={r} onChange={setR} />
        <Problem>{save.error?.message}</Problem>
        <Foot yes="Save receiving" busy={save.isPending} onClose={onClose} />
      </form>
    </Box>
  );
}

function Receipts({ list }: { list: Receipt[] }) {
  const [add, setAdd] = useState<{ id: string; kind: 'photo' | 'bill' } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const send = useAct(() => sendFile(`/simple/receipts/${add!.id}/${add!.kind}`, file!));
  const shut = () => {
    setAdd(null);
    setFile(null);
    send.reset();
  };
  return (
    <div className="relative overflow-x-auto">
      <table className={TABLE}>
        <thead>
          <tr>
            {['Received on', 'Received by', 'Quantity', 'Image', 'Bill'].map((h) => (
              <th key={h} className={TH}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {list.map((r) => (
            <tr key={r.id}>
              <td className={cn(TD, 'whitespace-nowrap')}>{day(r.receivedOn)}</td>
              <td className={TD}>{r.receivedBy}</td>
              <td className={TD}>{r.quantity}</td>
              <td className={TD}>
                {r.photoUrl ? (
                  <a className={LINK} href={r.photoUrl} target="_blank" rel="noreferrer">
                    View image
                  </a>
                ) : (
                  <button
                    type="button"
                    className={LINK}
                    onClick={() => setAdd({ id: r.id, kind: 'photo' })}
                  >
                    Add image
                  </button>
                )}
              </td>
              <td className={TD}>
                {r.billUrl ? (
                  <a className={LINK} href={r.billUrl} target="_blank" rel="noreferrer">
                    View bill
                  </a>
                ) : (
                  <span className="flex flex-wrap items-center gap-2">
                    <Badge variant="warning">Bill pending</Badge>
                    <button
                      type="button"
                      className={LINK}
                      onClick={() => setAdd({ id: r.id, kind: 'bill' })}
                    >
                      Add bill
                    </button>
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {add && (
        <Box title={add.kind === 'bill' ? 'Add bill' : 'Add received image'} onClose={shut}>
          <Drop
            label={add.kind === 'bill' ? 'Bill' : 'Received image'}
            note={add.kind === 'bill' ? 'PDF or image, up to 10 MB' : 'JPG, PNG or WebP'}
            pdf={add.kind === 'bill'}
            file={file}
            onFile={setFile}
          />
          <Problem>{send.error?.message}</Problem>
          <Foot
            yes="Upload"
            busy={send.isPending}
            disabled={!file}
            onClose={shut}
            onYes={() => send.mutate(undefined, { onSuccess: shut })}
          />
        </Box>
      )}
    </div>
  );
}

export default function Item() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const go = useNavigate();
  const q = useItem(id);
  const [shot, setShot] = useState(0);
  const [open, setOpen] = useState<'move' | 'fix' | 'receive' | 'photo' | 'back' | null>(null);
  const [to, setTo] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [own, setOwn] = useState(false);
  const [picked, setSheet] = useState('');
  const [forms, setForms] = useState<{ label: string; id: string }[]>([]);
  const units = q.data?.units ?? [];
  const unit = units.find((u) => u.id === params.get('piece')) ?? units[0];
  const back = useAct(() =>
    request<{ formId: string | null }>('POST', '/simple/take-back', { unitIds: [unit!.id] }),
  );
  const move = useAct(() =>
    request<{ formId: string | null; returnFormId: string | null }>(
      'POST',
      `/simple/units/${unit!.id}/move`,
      { employeeId: to },
    ),
  );
  const good = useAct(() =>
    request('POST', `/simple/units/${unit!.id}/status`, { status: 'AVAILABLE' }),
  );
  const photo = useAct(() =>
    own ? sendFile(`/simple/units/${unit!.id}/photo`, file!) : sendPhoto(id!, file!),
  );
  const drop = useAct((photoId: string) =>
    request('DELETE', `/simple/items/${id}/photos/${photoId}`),
  );
  const shut = () => {
    setOpen(null);
    setFile(null);
    setTo('');
    setOwn(false);
    back.reset();
    move.reset();
    photo.reset();
  };
  const ready = (list: [string, string | null][]) =>
    setForms(list.flatMap(([label, formId]) => (formId ? [{ label, id: formId }] : [])));
  if (!q.data) return <Wait q={q} />;
  const item = q.data;
  const photos = [
    ...item.photos.map((p) => ({ ...p, piece: false })),
    ...(unit?.photos ?? []).map((p) => ({ ...p, piece: true })),
  ];
  const Icon = itemIcon(item.name, item.type);
  const shown = photos[Math.min(shot, photos.length - 1)];
  // A transfer is stored as "returned" plus "given"; one line tells it better.
  const moves = item.history.filter(
    (h) => /RETURNED$/.test(h.action) && h.notes?.startsWith('Moved to '),
  );
  const story = item.history
    .filter(
      (h) =>
        !(
          /ASSIGNED$/.test(h.action) &&
          moves.some(
            (m) =>
              m.unitId === h.unitId &&
              m.notes === `Moved to ${h.toValue}` &&
              Math.abs(Date.parse(m.createdAt) - Date.parse(h.createdAt)) < 3000,
          )
        ),
    )
    .filter((h) => !h.unitId || h.unitId === unit?.id)
    .filter((h) => units.length < 3 || h.unitId || !/ASSIGNED|RETURNED|TRANSFERRED/.test(h.action))
    .slice(0, 10);
  const sheets: [string, string][] = [
    ...(units.length > 1 ? [['units', `Units ${units.length}`] as [string, string]] : []),
    ['history', 'History'],
    ['receiving', 'Receiving'],
  ];
  const sheet = sheets.some(([key]) => key === picked) ? picked : sheets[0][0];
  const free = units.filter((u) => u.status === 'AVAILABLE').length;
  return (
    <Page>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <section aria-label="Images">
          <Link
            to="/inventory"
            className="mb-3 inline-flex items-center gap-1.5 rounded text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Inventory
          </Link>
          <div
            className={cn(
              'relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl border border-border',
              shown ? 'bg-white' : 'bg-muted',
            )}
          >
            {shown ? (
              <img src={shown.url} alt={item.name} className="h-full w-full object-contain" />
            ) : (
              <button
                type="button"
                onClick={() => setOpen('photo')}
                className="flex h-full w-full flex-col items-center justify-center gap-3 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <Icon className="h-20 w-20" strokeWidth={1.1} aria-hidden="true" />
                Add an image
              </button>
            )}
            {shown && !shown.piece && (
              <Button
                size="icon-sm"
                variant="outline"
                aria-label="Remove this image"
                className="absolute right-3 top-3"
                disabled={drop.isPending}
                onClick={() => drop.mutate(shown.id, { onSuccess: () => setShot(0) })}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            )}
            {shown?.piece && (
              <Badge variant="outline" className="absolute left-3 top-3 bg-card">
                Selected unit
              </Badge>
            )}
          </div>
          {photos.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {photos.map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  aria-label={`Image ${i + 1}`}
                  aria-pressed={p === shown}
                  onClick={() => setShot(i)}
                  className={cn(
                    'h-14 w-[4.5rem] overflow-hidden rounded-md border bg-white outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    p === shown ? 'border-primary ring-1 ring-primary' : 'border-border',
                  )}
                >
                  <img src={p.url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
              <Button variant="outline" className="h-14" onClick={() => setOpen('photo')}>
                <ImagePlus aria-hidden="true" />
                Add image
              </Button>
            </div>
          )}
          {drop.error && (
            <div className="mt-3">
              <Problem>{drop.error.message}</Problem>
            </div>
          )}
        </section>
        <div className="space-y-5 lg:pt-8">
          <Head
            title={item.name}
            description={`${sentence(item.type)} · ${free} of ${units.length} in stock`}
          />
          <div className="flex flex-wrap gap-2">
            <LinkButton
              icon={IdCard}
              to={`/cards/${unit?.barcode ?? item.id}/print`}
            >
              Item card
            </LinkButton>
            <Button
              variant="outline"
              onClick={() =>
                go(`/inventory/${item.id}/edit`, {
                  state: { returnTo: `/items/${item.id}${unit ? `?piece=${unit.id}` : ''}` },
                })
              }
            >
              <Pencil aria-hidden="true" />
              Edit
            </Button>
            <Button variant="outline" onClick={() => setOpen('receive')}>
              <PackagePlus aria-hidden="true" />
              Record receiving
            </Button>
            <AssetMore assetId={item.id} back="/inventory" />
          </div>
          {forms.length > 0 && (
            <Done
              title="Saved"
              actions={forms.map((f) => (
                <LinkButton key={f.id} icon={Printer} to={`/forms/${f.id}`}>
                  {f.label}
                </LinkButton>
              ))}
            >
              Print the form and get it signed.
            </Done>
          )}
          <Panel
            title={unit ? `Unit ${unit.code ?? unit.serial}` : 'Details'}
            action={unit && <UnitCustodyStatus unit={unit} />}
          >
            {unit && (unit.workstation || unit.holder) && (
              <div className="mb-5">
                <UnitCustodyCard unit={unit} />
              </div>
            )}
            {unit?.status === 'ASSIGNED' && !unit.workstation && !unit.holder && (
              <p className="mb-5 text-sm text-muted-foreground">
                Assignment details are unavailable.
              </p>
            )}
            {unit?.notes && !unit.holder && !unit.workstation && (
              <p className="mb-5 rounded-lg bg-muted px-3 py-2.5 text-sm text-foreground">
                {unit.notes}
              </p>
            )}
            <Facts
              items={[
                !!unit?.barcode && ['Barcode', unit.barcode],
                !!unit && ['Serial number', unit.serial ?? '—'],
                ['Location', unit?.place ?? item.place ?? '—'],
                ['Company', item.company ?? '—'],
                ['Unit price', rupees(item.price)],
                ['Purchased', day(item.boughtOn)],
                ['Vendor', item.vendor ?? '—'],
                [
                  'Warranty',
                  !item.warrantyExpiry
                    ? '—'
                    : new Date(item.warrantyExpiry) < new Date()
                      ? `Expired ${day(item.warrantyExpiry)}`
                      : `Until ${day(item.warrantyExpiry)}`,
                ],
                [
                  'Low stock alert',
                  item.reorderLevel === null ? 'Not set' : `At ${item.reorderLevel}`,
                ],
                !!unit?.processor && ['Processor', unit.processor],
                !!unit?.ram && ['Memory', unit.ram],
              ]}
            />
            {unit && (
              <div className="mt-5 flex flex-wrap gap-2 border-t border-border pt-4">
                {unit.pcId && <LinkButton to={`/pcs/${unit.pcId}`} icon={Cpu}>Open PC</LinkButton>}
                {unit.status === 'ASSIGNED' && unit.holder && !unit.workstation && (
                  <>
                    <Button onClick={() => setOpen('back')}>
                      <Undo2 aria-hidden="true" />
                      Take back
                    </Button>
                    <Button variant="outline" onClick={() => setOpen('move')}>
                      <ArrowRightLeft aria-hidden="true" />
                      Transfer
                    </Button>
                  </>
                )}
                {unit.status === 'AVAILABLE' && (
                  <LinkButton
                    variant="default"
                    icon={PackageOpen}
                    to={`/give?item=${item.id}&piece=${unit.id}`}
                  >
                    Give to someone
                  </LinkButton>
                )}
                {(unit.status === 'AVAILABLE' || unit.status === 'ASSIGNED') && (
                  <Button variant="outline" onClick={() => setOpen('fix')}>
                    <Wrench aria-hidden="true" />
                    Report a repair
                  </Button>
                )}
                {['REPAIR', 'DAMAGED', 'LOST'].includes(unit.status) && (
                  <Button loading={good.isPending} onClick={() => good.mutate(undefined)}>
                    {unit.status === 'LOST' ? 'Mark as found' : 'Mark as repaired'}
                  </Button>
                )}
              </div>
            )}
            {good.error && (
              <div className="mt-3">
                <Problem>{good.error.message}</Problem>
              </div>
            )}
          </Panel>
        </div>
      </div>
      <section className="rounded-xl border border-border bg-card shadow-card">
        <div
          role="tablist"
          aria-label="More about this item"
          className="flex gap-6 border-b border-border px-5"
        >
          {sheets.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={sheet === key}
              onClick={() => setSheet(key)}
              className={cn(
                '-mb-px border-b-2 py-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                sheet === key
                  ? 'border-highlight text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div role="tabpanel">
          {sheet === 'units' && (
            <div className="max-h-80 overflow-auto">
              <table className={TABLE}>
                <thead>
                  <tr>
                    {['Unit', 'Serial number', 'Status', 'Assigned to'].map((h) => (
                      <th key={h} className={TH}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {units.map((u) => (
                    <tr
                      key={u.id}
                      className={u.id === unit?.id ? 'bg-primary-muted' : 'hover:bg-muted/40'}
                    >
                      <td className={TD}>
                        <button
                          type="button"
                          aria-pressed={u.id === unit?.id}
                          className={LINK}
                          onClick={() => {
                            setParams({ piece: u.id }, { replace: true });
                            setShot(0);
                          }}
                        >
                          {u.code ?? 'View'}
                        </button>
                      </td>
                      <td className={TD}>{u.serial ?? '—'}</td>
                      <td className={TD}>
                        <UnitCustodyStatus unit={u} />
                      </td>
                      <td className={TD}>
                        <UnitCustodyLabel unit={u} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {sheet === 'receiving' &&
            (item.receipts.length ? (
              <div>
                <Receipts list={item.receipts} />
              </div>
            ) : (
              <Nothing>No receiving recorded yet.</Nothing>
            ))}
          {sheet === 'history' &&
            (story.length ? (
              <ul className="divide-y divide-border">
                {story.map((h) => (
                  <li
                    key={h.id}
                    className="flex items-baseline justify-between gap-4 px-5 py-3 text-sm"
                  >
                    <span className="min-w-0">
                      <span className="font-medium text-foreground">{tell(h)}</span>
                      {h.notes && !/^Unit |^Purchased|^Bulk|^Moved to /.test(h.notes) && (
                        <span className="block text-xs text-muted-foreground">{h.notes}</span>
                      )}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {day(h.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Nothing>No history yet.</Nothing>
            ))}
        </div>
      </section>
      {open === 'receive' && <Receive item={item} onClose={shut} />}
      {open === 'back' && unit?.holder && !unit.workstation && (
        <Ask
          title="Take back this item?"
          description={`${item.name} will be returned to stock from ${unit.holder.name}.`}
          yes="Take back"
          busy={back.isPending}
          error={back.error?.message}
          onClose={shut}
          onYes={() =>
            back.mutate(undefined, {
              onSuccess: (r) => {
                shut();
                ready([['Print return form', r.formId]]);
              },
            })
          }
        />
      )}
      {open === 'move' && unit?.holder && !unit.workstation && (
        <Box
          title="Transfer item"
          description={`Currently with ${unit.holder.name}.`}
          onClose={shut}
        >
          <PersonPick label="New holder" value={to} onChange={setTo} not={unit.holder.id} />
          <Problem>{move.error?.message}</Problem>
          <Foot
            yes="Transfer"
            busy={move.isPending}
            disabled={!to}
            onClose={shut}
            onYes={() =>
              move.mutate(undefined, {
                onSuccess: (r) => {
                  shut();
                  ready([
                    ['Print return form', r.returnFormId],
                    ['Print handover form', r.formId],
                  ]);
                },
              })
            }
          />
        </Box>
      )}
      {open === 'fix' && unit && (
        <Box
          title="Report a repair"
          description={`${item.name} · ${unit.serial ?? unit.code}`}
          onClose={shut}
        >
          <ReportForm
            unitId={unit.id}
            holder={unitAssignmentName(unit)}
            onClose={shut}
            onDone={() => {
              shut();
              go('/repair-maintenance');
            }}
          />
        </Box>
      )}
      {open === 'photo' && (
        <Box title="Add image" onClose={shut}>
          <Drop label="Image" note="JPG, PNG or WebP" file={file} onFile={setFile} />
          {unit && units.length > 1 && (
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={own}
                onChange={(e) => setOwn(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              Only for unit {unit.code ?? unit.serial}
            </label>
          )}
          <Problem>{photo.error?.message}</Problem>
          <Foot
            yes="Upload"
            busy={photo.isPending}
            disabled={!file}
            onClose={shut}
            onYes={() =>
              photo.mutate(undefined, {
                onSuccess: () => {
                  shut();
                  setShot(0);
                },
              })
            }
          />
        </Box>
      )}
    </Page>
  );
}
