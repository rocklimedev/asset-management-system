import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BACKEND } from '@/lib/api';
import store from '@/services/store';
import assetApi from '@/services/api/asset.api';
import employeesApi from '@/services/api/employees.api';

// One small client for the everyday screens. Data is always refetched when a
// screen opens, so numbers never disagree between pages.

export interface Named { id: string; name: string }
export interface Meta { types: Named[]; places: Named[]; companies: Named[]; people: Named[]; nextPersonCode: string }
export interface Todo { tone: 'red' | 'yellow'; icon: string; text: string; action: string; to: string }
export interface Overview { total: number; inUse: number; free: number; repair: number; broken: number; lost: number; freeByType: { type: string; count: number }[]; todo: Todo[] }
export interface ItemRow { id: string; name: string; type: string; typeId: string; imageUrl: string | null; total: number; free: number; inUse: number; repair: number; broken: number; lost: number; reorderLevel: number | null; low: boolean; holders: string[]; search: string }
export type PieceStatus = 'AVAILABLE' | 'ASSIGNED' | 'REPAIR' | 'DAMAGED' | 'LOST' | 'RETIRED';
export interface Photo { id: string; url: string }
export interface WorkstationAssignment { id: string; name: string; systemTag: string; type: string | null; since: string | null; pc?: boolean; employee: { id: string; name: string } | null }
export interface Piece { id: string; /** Given by the database when the unit is created. */ barcode?: number; code: string | null; serial: string | null; status: PieceStatus; notes: string | null; place: string | null; photos: Photo[]; holder: { id: string; name: string; company: string | null; since: string } | null; workstation: WorkstationAssignment | null; processor: string | null; ram: string | null; pcId?: string | null }
export interface Receipt { id: string; quantity: number; receivedOn: string; receivedBy: string; photoUrl: string | null; billUrl: string | null; billName: string | null }
export interface Story { id: string; unitId: string | null; action: string; performedBy: string; fromValue: string | null; toValue: string | null; notes: string | null; createdAt: string }
export interface ItemDetail { id: string; name: string; type: string; typeId: string; tag: string | null; price: number | null; boughtOn: string | null; vendor: string | null; warrantyExpiry: string | null; place: string | null; company: string | null; reorderLevel: number | null; photos: Photo[]; receipts: Receipt[]; history: Story[]; units: Piece[] }
export interface PieceRow { id: string; barcode: number; code: string | null; serial: string | null; status: PieceStatus; assetId: string; name: string; imageUrl: string | null; type: string; typeId?: string; holder: string | null; inside?: string | null; insideHolder?: string | null; company?: string | null; boughtOn?: string | null; warrantyExpiry?: string | null; /** The system ID only if this unit is itself a built PC (not a component or peripheral). */ pcId?: string | null }
export interface PersonRow { id: string; name: string; designation: string | null; status: string; email: string; company: string | null; items: { name: string; type: string }[] }
export interface HeldItem { assignmentId: string; since: string; unitId: string; serial: string | null; code: string | null; assetId: string; name: string; imageUrl: string | null; type: string }
export interface PersonComputer { deviceId?: string | null; serialNumber?: string | null; id: string; name: string; systemTag: string; type: string | null; processor: string | null; ram: string | null; storage: string | null; graphicsCard: string | null; computerParts: string | null; accessories: string | null; equipment: (Omit<HeldItem, 'unitId'> & { unitId: string | null })[] }
export interface PersonDetail { id: string; name: string; code: string; designation: string | null; status: string; email: string; phone: string | null; joiningDate: string | null; organisationId: string | null; company: string | null; place: string | null; items: HeldItem[]; computers: PersonComputer[]; apps: { assignmentId: string; id: string; name: string; logoUrl: string | null }[]; forms: { id: string; number: number; kind: 'HANDOVER' | 'RETURN'; count: number; byName: string; createdAt: string }[] }
export interface FixRow { id: string; status: 'DAMAGED' | 'REPAIR' | 'LOST'; serial: string | null; code: string | null; notes: string | null; assetId: string; name: string; imageUrl: string | null; type: string; lastHolder: string | null }
export interface AppRow { id: string; name: string; logoUrl: string | null; plan: string | null; licenceId: string | null; seats: number | null; used: number; endsOn: string | null; daysLeft: number | null; cost: number | null }
export interface AppDetail extends AppRow { people: { assignmentId: string; id: string | null; name: string | null; company: string | null }[]; canGet: Named[] }

export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = localStorage.getItem('accessToken');
  const form = body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`${BACKEND}${path}`, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body && !form ? { 'Content-Type': 'application/json' } : {}) },
      body: body === undefined ? undefined : form ? (body as FormData) : JSON.stringify(body),
    });
  } catch {
    throw new Error('ITOS cannot reach the server. Check that it is running.');
  }
  if (response.status === 401) window.dispatchEvent(new Event('auth:expired'));
  const text = await response.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!response.ok) {
    const message = Array.isArray(data?.message) ? data.message[0] : data?.message;
    if (response.status === 403) throw new Error('You do not have access to do this.');
    if (response.status === 413) throw new Error('This file is too big. Use one under 10 MB.');
    throw new Error(response.status < 500 && message ? String(message) : 'Something went wrong. Please try again.');
  }
  return data as T;
}

const useGet = <T,>(path: string | null, every?: number) =>
  useQuery<T, Error>({ refetchInterval: every, queryKey: ['simple', path], queryFn: () => request<T>('GET', path as string), enabled: path !== null, refetchOnMount: 'always' });

export const useMeta = () => useGet<Meta>('/simple/meta');
export const useOverview = () => useGet<Overview>('/simple/overview');
export const useItems = () => useGet<ItemRow[]>('/simple/items');
export const useItem = (id?: string) => useGet<ItemDetail>(id ? `/simple/items/${id}` : null);
export const usePieces = (on = true) => useGet<PieceRow[]>(on ? '/simple/pieces' : null);
export const usePendingBills = (on: boolean) => useGet<{ assetId: string }[]>(on ? '/simple/pending-bills' : null);
export const usePeople = () => useGet<PersonRow[]>('/simple/people');
export const usePerson = (id?: string | null) => useGet<PersonDetail>(id ? `/simple/people/${id}` : null);
export const useFix = () => useGet<FixRow[]>('/simple/fix');
export const useApps = () => useGet<AppRow[]>('/simple/apps');
export const useApp = (id?: string) => useGet<AppDetail>(id ? `/simple/apps/${id}` : null);
export const useAny = useGet;

/** Runs a change, then refreshes every screen, old and new. */
export function useAct<A, R = unknown>(run: (args: A) => Promise<R>) {
  const client = useQueryClient();
  return useMutation<R, Error, A>({
    mutationFn: run,
    onSettled: () => {
      store.dispatch(assetApi.util.resetApiState());
      store.dispatch(employeesApi.util.resetApiState());
      return client.invalidateQueries({ queryKey: ['simple'] });
    },
  });
}

/** Phone photos are large: shrink to 1600 px before sending. */
export async function shrink(file: File): Promise<File> {
  if (!file.type.startsWith('image/') && !/\.(heic|heif)$/i.test(file.name)) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 1_500_000 && /image\/(png|jpeg|webp)/.test(file.type)) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const c = canvas.getContext('2d')!;
    const keep = file.type === 'image/png';
    if (!keep) { c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height); }
    c.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const type = keep ? 'image/png' : 'image/jpeg';
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.86));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, keep ? '.png' : '.jpg'), { type }) : file;
  } catch {
    return file;
  }
}
export async function sendFile(path: string, file: File, extra: Record<string, string> = {}) {
  const form = new FormData();
  for (const [k, v] of Object.entries(extra)) form.append(k, v);
  form.append('file', await shrink(file));
  return request('POST', path, form);
}
/** Item photo or app logo. */
export const sendPhoto = (assetId: string, file: File) => sendFile(`/record-attachments/assets/${assetId}`, file, { purpose: 'image' });
export async function sendReceipt(id: string, r: { by: string; on: string; photo: File | null; bill: File | null }, quantity: number, addStock: boolean) {
  const form = new FormData();
  if (r.by) form.append('receivedById', r.by);
  form.append('receivedOn', r.on); form.append('quantity', String(quantity)); form.append('addStock', String(addStock));
  if (r.photo) form.append('photo', await shrink(r.photo));
  if (r.bill) form.append('bill', await shrink(r.bill));
  return request('POST', `/simple/items/${id}/receipts`, form);
}
