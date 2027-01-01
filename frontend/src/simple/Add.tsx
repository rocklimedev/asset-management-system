import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/services/context/AuthContext';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { CategorySelect } from '@/components/asset-manager/CategorySelect';
import { request, sendFile, sendPhoto, sendReceipt, useAct, useMeta } from './api';
import { AREA, Count, Done, Drop, Field, Head, LinkButton, newReceiving, Page, Panel, Pick, Problem, ReceivingFields, Text, Wait } from './kit';
import { count, today } from './look';

export default function AddItem() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const meta = useMeta();
  const [photo, setPhoto] = useState<File | null>(null);
  const [type, setType] = useState('');
  const [name, setName] = useState('');
  const [n, setN] = useState(1);
  const [x, setX] = useState({ price: '', warranty: '', serials: '', place: '', company: '' });
  const [r, setR] = useState(newReceiving(user?.employeeId ?? ''));
  const made = useRef<string | null>(null);
  const [check, setCheck] = useState('');
  const save = useAct(async () => {
    // If a file fails, trying again carries on with the item already made instead of adding it twice.
    if (!made.current) {
      const serials = x.serials.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
      made.current = (await request<{ id: string }>('POST', '/simple/items', { name: name.trim(), categoryId: type, quantity: n, receivedOn: r.on, ...(serials.length ? { serials } : {}), ...(x.price ? { price: Number(x.price) } : {}), ...(x.warranty ? { warrantyExpiry: x.warranty } : {}), ...(x.place ? { locationId: x.place } : {}), ...(x.company ? { organisationId: x.company } : {}) })).id;
      await sendReceipt(made.current, { ...r, photo: null, bill: null }, n, false).catch(() => undefined);
    }
    const id = made.current;
    if (photo) { await sendPhoto(id, photo); setPhoto(null); }
    if (r.photo || r.bill) {
      const { receipts } = await request<{ receipts: { id: string; photoUrl: string | null; billUrl: string | null }[] }>('GET', `/simple/items/${id}`);
      if (!receipts[0]) await sendReceipt(id, r, n, false);
      else {
        if (r.photo && !receipts[0].photoUrl) await sendFile(`/simple/receipts/${receipts[0].id}/photo`, r.photo);
        if (r.bill && !receipts[0].billUrl) await sendFile(`/simple/receipts/${receipts[0].id}/bill`, r.bill);
      }
    }
    return { id, name: name.trim(), n };
  });
  if (!meta.data) return <Wait q={meta} />;
  function openFullRecord() {
    if (photo || r.photo || r.bill) toast.add({ title: 'Select attachments again on the creation page', type: 'info' });
    navigate('/inventory/new', { state: {
      returnTo: '/add',
      draft: {
        name, kind: 'HARDWARE', categoryId: type, quantity: n,
        trackingMode: n === 1 ? 'INDIVIDUAL' : 'QUANTITY', warrantyExpiry: x.warranty,
        organisationId: x.company, locationId: x.place, purchasePrice: x.price,
        serialNumbers: x.serials.split(/[\n,]+/).map(s => s.trim()).filter(Boolean),
      },
    } });
  }
  const head = <Head title="Add equipment" description="Record a new item and how it was received." back={{ to: '/inventory', label: 'Inventory' }} actions={!save.data && <Button variant="ghost" disabled={save.isPending || Boolean(made.current)} onClick={openFullRecord}>Create full asset record</Button>} />;
  if (save.data) return <Page>{head}<Done title="Equipment added" actions={<><LinkButton variant="default" to={`/items/${save.data.id}`}>View item</LinkButton><LinkButton to={`/cards/${save.data.id}/print`}>Item card and barcode</LinkButton><Button variant="outline" onClick={() => { made.current = null; save.reset(); setName(''); setN(1); setX({ price: '', warranty: '', serials: '', place: x.place, company: x.company }); setR(newReceiving(r.by)); }}>Add another</Button></>}>{save.data.name}, {count(save.data.n, 'unit')}, is now in stock.{!r.bill && ' The bill is marked as pending.'}</Done></Page>;
  const set = (k: keyof typeof x) => (v: string) => setX((o) => ({ ...o, [k]: v }));
  return (
    <Page>
      {head}
      <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); const p = !type ? 'Select a category.' : !name.trim() ? 'Enter a name.' : !r.on ? 'Enter the date of receiving.' : r.on > today() ? 'The date of receiving is in the future.' : ''; setCheck(p); if (!p) save.mutate(undefined); }}>
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <Panel title="Item details">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2"><Text label="Name" value={name} maxLength={150} onChange={setName} placeholder="e.g. Dell Latitude 5440" /></div>
              <Field label="Category">{(id) => <CategorySelect id={id} kind="HARDWARE" categories={meta.data.types} value={type} onChange={setType} empty="Select a category" disabled={save.isPending || Boolean(made.current)} />}</Field>
              <Field label="Quantity">{() => <Count label="Quantity" value={n} onChange={setN} />}</Field>
              <Text label="Unit price" hint="₹, optional" type="number" min={0} step="any" value={x.price} onChange={set('price')} />
              <Text label="Warranty until" hint="optional" type="date" value={x.warranty} onChange={set('warranty')} />
              <Pick label="Company" hint="optional" value={x.company} onChange={set('company')} options={meta.data.companies} empty="Not set" />
              <Pick label="Location" hint="optional" value={x.place} onChange={set('place')} options={meta.data.places} empty="Not set" />
              <div className="sm:col-span-2">{n === 1 ? <Text label="Serial number" hint="optional" value={x.serials} onChange={set('serials')} /> : <Field label="Serial numbers" hint="optional, one per line">{(id) => <textarea id={id} rows={Math.min(n, 5)} value={x.serials} onChange={(e) => set('serials')(e.target.value)} className={AREA} />}</Field>}</div>
              <Drop className="sm:col-span-2" label="Item image" note="JPG, PNG or WebP" file={photo} onFile={setPhoto} />
            </div>
          </Panel>
          <Panel title="Receiving" description="Leave the bill empty if it has not arrived. It will show as pending."><ReceivingFields value={r} onChange={setR} /></Panel>
        </div>
        <Problem>{check || (save.error && (made.current ? `The item is saved, but a file did not upload. ${save.error.message}` : save.error.message))}</Problem>
        <div className="flex justify-end gap-2"><LinkButton to="/inventory">Cancel</LinkButton><Button type="submit" loading={save.isPending}>{save.isPending ? 'Saving…' : made.current ? 'Try again' : 'Add equipment'}</Button></div>
      </form>
    </Page>
  );
}
