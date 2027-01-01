import { AppWindow, CircuitBoard, Cpu, Fan, HardDrive, Headphones, Keyboard, Laptop, MemoryStick, Monitor, Mouse, PcCase, Plug, Speaker, Webcam, Package, type LucideIcon } from 'lucide-react';
import type { SystemRecord } from '@/services/api/asset.api';
import { useAny, type Named, type PieceRow, type PieceStatus } from './api';
import type { ComputerPart } from './PcScene';

// A PC is the CPU unit: the cabinet and what is inside it. A workstation is one
// person's desk: a PC or a laptop with a monitor, keyboard, mouse and the rest. Each item is
// placed by its category first, then its name, so "Monitor stand" is never
// taken for a monitor.

export type SlotId = 'case' | 'board' | 'cpu' | 'cooler' | 'ram' | 'gpu' | 'storage' | 'psu' | 'pc' | 'laptop' | 'monitor' | 'keyboard' | 'mouse' | 'extra';
export interface Slot { id: SlotId; label: string; icon: LucideIcon; max: number }

export const PC_SLOTS: Slot[] = [
  { id: 'case', label: 'Cabinet', icon: PcCase, max: 1 },
  { id: 'board', label: 'Motherboard', icon: CircuitBoard, max: 1 },
  { id: 'cpu', label: 'Processor', icon: Cpu, max: 1 },
  { id: 'cooler', label: 'Cooler', icon: Fan, max: 1 },
  { id: 'ram', label: 'RAM', icon: MemoryStick, max: 4 },
  { id: 'gpu', label: 'Graphics card', icon: AppWindow, max: 1 },
  { id: 'storage', label: 'Storage', icon: HardDrive, max: 3 },
  { id: 'psu', label: 'Power supply', icon: Plug, max: 1 },
];
export const DESK_SLOTS: Slot[] = [
  { id: 'pc', label: 'PC', icon: PcCase, max: 1 },
  { id: 'laptop', label: 'Laptop', icon: Laptop, max: 1 },
  { id: 'monitor', label: 'Monitor', icon: Monitor, max: 2 },
  { id: 'keyboard', label: 'Keyboard', icon: Keyboard, max: 1 },
  { id: 'mouse', label: 'Mouse', icon: Mouse, max: 1 },
  { id: 'extra', label: 'Extras', icon: Package, max: 8 },
];
export const SLOTS = [...PC_SLOTS, ...DESK_SLOTS];
const INSIDE = new Set<SlotId>(PC_SLOTS.map((x) => x.id));
export const isInside = (id: SlotId) => INSIDE.has(id);
export const slotOf = (id: SlotId) => SLOTS.find((s) => s.id === id)!;

const NEVER = /projector|printer|router|switch\b|access point|cctv|\bnvr\b|server|television|\btv\b|watch|vehicle|furniture/i;
const RULES: [SlotId, RegExp][] = [
  ['extra', /stand|\barm\b|cable|adapter|charger|\bhub\b|dongle|webcam|head(phone|set)|earphone|speaker|soundbar|microphone|\bups\b|pen ?drive|mouse ?pad/i],
  ['laptop', /laptop|notebook|macbook|chromebook/i],
  ['psu', /power supply|\bsmps\b|\bpsu\b/i],
  ['cooler', /cooler|cooling|heat ?sink|\bfan\b|\baio\b/i],
  ['board', /mother ?board|main ?board/i],
  ['gpu', /graphics?|\bgpu\b|geforce|radeon|quadro|\b[rg]tx\b/i],
  ['ram', /\bram\b|memory|\bddr\d?\b|\bdimm\b/i],
  ['storage', /\bssd\b|\bhdd\b|hard ?(disk|drive)|nvme|storage/i],
  ['case', /cabinet|chassis|(pc|computer) case/i],
  ['pc', /desktop|\bcomputer|\bpc\b|workstation|tower/i],
  ['cpu', /processor|\bcpu\b|ryzen|\bcore (i\d|ultra)|xeon|threadripper/i],
  ['monitor', /monitor|display/i],
  ['keyboard', /keyboard/i],
  ['mouse', /mouse|mice/i],
];
const match = (text: string) => RULES.find(([, r]) => r.test(text))?.[0];
/** The place for an item, or null when it does not belong on a desk. */
export function slotFor(name: string, type?: string | null): SlotId | null {
  if (type && NEVER.test(type) && !/charger/i.test(type)) return null;
  return (type && match(type)) || match(name) || (NEVER.test(name) ? null : 'extra');
}

/** The drawing is not an inventory allowlist. Any other hardware is equipment
 * assigned directly to the desk, rather than a part installed inside its PC. */
export function workstationSlotFor(name: string, type?: string | null): SlotId {
  const category = type?.trim().toLowerCase();
  if (category === 'desktop pc') return 'pc';
  if (category === 'laptop') return 'laptop';
  const slot = slotFor(name, type);
  if (!category && (slot === 'pc' || slot === 'laptop')) return slot;
  return slot === 'monitor' || slot === 'keyboard' || slot === 'mouse' ? slot : 'extra';
}

export function buildStock(units: PieceRow[], assigned: ComputerPart[], desk: boolean) {
  const mine = new Set(assigned.map((p) => p.unitId));
  return units.flatMap((unit) => {
    if (unit.status !== 'AVAILABLE' && !mine.has(unit.id)) return [];
    const slot = desk ? workstationSlotFor(unit.name, unit.type) : slotFor(unit.name, unit.type);
    return slot && (desk || isInside(slot)) ? [{ unit, slot }] : [];
  });
}

/** Include every configured hardware category, even when it has no free units.
 * Older/inactive categories with stock remain discoverable too. */
export function workstationCategories(categories: Named[], units: PieceRow[]): Named[] {
  const result = new Map(categories.map((category) => [category.id, category]));
  for (const unit of units) {
    if (unit.typeId) {
      if (!result.has(unit.typeId)) result.set(unit.typeId, { id: unit.typeId, name: unit.type });
    } else if (!Array.from(result.values()).some((category) => category.name === unit.type)) {
      result.set(`name:${unit.type}`, { id: `name:${unit.type}`, name: unit.type });
    }
  }
  return [...result.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function matchesBuildCategory(unit: PieceRow, category: Named) {
  return unit.typeId && !category.id.startsWith('name:') ? unit.typeId === category.id : unit.type === category.name;
}

export function buildGroups(stock: ReturnType<typeof buildStock>, parts: ComputerPart[], filter: { search: string; slot?: SlotId; category?: Named }) {
  const words = filter.search.trim().toLowerCase();
  const used = new Set(parts.map((part) => part.unitId));
  const groups = new Map<string, { asset: PieceRow; slot: SlotId; left: PieceRow[] }>();
  for (const { unit, slot } of stock) {
    if (filter.category && !matchesBuildCategory(unit, filter.category)) continue;
    if (words ? !`${unit.name} ${unit.type} ${unit.serial ?? ''} ${unit.code ?? ''}`.toLowerCase().includes(words) : filter.slot && slot !== filter.slot) continue;
    const group = groups.get(unit.assetId) ?? { asset: unit, slot, left: [] };
    if (!used.has(unit.id)) group.left.push(unit);
    groups.set(unit.assetId, group);
  }
  return [...groups.values()].sort((a, b) => Number(!a.left.length) - Number(!b.left.length) || a.asset.name.localeCompare(b.asset.name));
}

export const extraIcon = (name: string): LucideIcon => (/webcam/i.test(name) ? Webcam : /head(phone|set)|earphone/i.test(name) ? Headphones : /speaker|soundbar/i.test(name) ? Speaker : Package);

const SPEC: [SlotId, 'processor' | 'ram' | 'localStorage' | 'graphicsCard' | 'motherboard' | 'powerSupply' | 'monitor', number][] = [
  ['cpu', 'processor', 255], ['ram', 'ram', 100], ['storage', 'localStorage', 255], ['gpu', 'graphicsCard', 255], ['board', 'motherboard', 255], ['psu', 'powerSupply', 255], ['monitor', 'monitor', 255],
];
/** "2 × Corsair 16 GB" for each group. Only slots that changed are sent, so typed details are kept. */
export function specsFrom(parts: ComputerPart[], before: ComputerPart[] = []) {
  const text = (list: ComputerPart[]) => {
    const n = new Map<string, number>();
    for (const p of list) n.set(p.name, (n.get(p.name) ?? 0) + 1);
    return [...n].map(([name, k]) => (k > 1 ? `${k} × ${name}` : name)).join(', ');
  };
  const out: Record<string, string | null> = {};
  for (const [slot, field, max] of SPEC) {
    const now = text(parts.filter((p) => p.slot === slot)), old = text(before.filter((p) => p.slot === slot));
    if (now !== old) out[field] = now.slice(0, max) || null;
  }
  return out;
}

/** What a saved workstation is made of: linked items first, then parts that are only written in its record. */
export function partsOf(system: SystemRecord): ComputerPart[] {
  const linked: ComputerPart[] = (system.assignments ?? []).filter((a) => a.status === 'ACTIVE' && a.asset).map((a) => {
    const type = a.asset!.category?.name ?? null;
    return { key: a.assetUnitId ?? a.id, unitId: a.assetUnitId ?? null, assetId: a.assetId, assignmentId: a.id, slot: workstationSlotFor(a.asset!.name, type), name: a.asset!.name, type, serial: a.assetUnit?.serialNumber ?? null, code: a.assetUnit?.unitCode ?? null };
  });
  const specs = (system as { specs?: Record<string, string | null> | null }).specs;
  // Once a PC is linked, what is inside it is shown on the PC's own page.
  const known = linked.some((p) => p.slot === 'pc' || p.slot === 'laptop');
  const portable = /laptop/i.test((system as { category?: { name?: string } | null }).category?.name ?? '');
  if (portable && !known) linked.push({ key: 'spec-laptop', unitId: null, assetId: null, slot: 'laptop', name: specs?.processor ? `Laptop, ${specs.processor}` : 'Laptop', type: 'Laptop', serial: null, code: null });
  const written = SPEC.flatMap(([slot, field]) => {
    if ((known || portable) && isInside(slot)) return [];
    const value = specs?.[field];
    return value && !/^(integrated|none|n\/?a|-)$/i.test(value.trim()) && !linked.some((p) => p.slot === slot) ? [{ key: `spec-${slot}`, unitId: null, assetId: null, slot, name: value, type: null, serial: null, code: null }] : [];
  });
  return [...linked, ...written].sort((a, b) => SLOTS.findIndex((s) => s.id === a.slot) - SLOTS.findIndex((s) => s.id === b.slot));
}

/** The computer on this desk. A desk has a PC or a laptop, never both. */
export const computerOf = (parts: ComputerPart[]): 'pc' | 'laptop' => (parts.some((p) => p.slot === 'laptop') ? 'laptop' : 'pc');

/** A PC with the parts inside it. */
export interface PcRow { id: string; name: string; tag: string; barcode: number; code: string | null; serial: string | null; deviceId?: string | null; notes: string | null; createdAt: string; organisationId: string | null; company: string | null; operatingSystem: string | null; osVersion?: string | null; processor?: string | null; ram?: string | null; localStorage?: string | null; graphicsCard?: string | null; motherboard?: string | null; powerSupply?: string | null; unitId: string; status: PieceStatus; assetId: string; imageUrl: string | null; workstation: { id: string; name: string } | null; holder: { id: string; name: string } | null; parts: { unitId: string; assetId: string; code: string | null; serial: string | null; name: string; type: string; imageUrl: string | null }[] }
export const usePcs = () => useAny<PcRow[]>('/simple/pcs');
export const insideOf = (pc: PcRow): ComputerPart[] => pc.parts.map((p) => ({ key: p.unitId, unitId: p.unitId, assetId: p.assetId, slot: slotFor(p.name, p.type) ?? 'extra', name: p.name, type: p.type, serial: p.serial, code: p.code }))
  .sort((a, b) => SLOTS.findIndex((s) => s.id === a.slot) - SLOTS.findIndex((s) => s.id === b.slot));
/** The desk as it is drawn: a PC built in ITOS shows its own parts through the glass. */
export function drawn(parts: ComputerPart[], pcs: PcRow[] = []): ComputerPart[] {
  return parts.flatMap((p) => { const pc = p.slot === 'pc' && pcs.find((x) => x.unitId === p.unitId); return pc ? [p, ...insideOf(pc)] : [p]; });
}
