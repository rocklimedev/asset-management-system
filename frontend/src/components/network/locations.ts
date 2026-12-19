import type { NetworkDocument, NetworkLocations } from '../../types/network';

export const emptyDirectory = (): NetworkLocations => ({
  addresses: [],
  areas: [],
  spaces: [],
  placements: [],
});

export function pathFor(loc: NetworkLocations, id: string) {
  const space = loc.spaces.find((s) => s.id === id);
  const area = loc.areas.find((a) => a.id === (space?.parentId ?? id));
  const address = loc.addresses.find((a) => a.id === (area?.parentId ?? id));
  return { address, area, space };
}

export function placement(d: NetworkDocument, id: string) {
  const owner = d.devices.find((v) => v.id === id)?.rackId || id;
  return d.locations?.placements.find((p) => p.entityId === owner);
}

export function locationLabel(d: NetworkDocument, id: string, includeSpace = true) {
  const p = placement(d, id);
  if (!p || !d.locations) return 'Needs location';
  const { address, area, space } = pathFor(d.locations, p.spaceId);
  return (
    [address?.name, area?.name, includeSpace && space?.name].filter(Boolean).join(' / ') +
    (p.review ? ' · Review' : '')
  );
}

// Build once per filter change. A cable remains visible at both ends of its route.
export function locationScope(d: NetworkDocument, filter: string) {
  if (!filter || !d.locations) return null;
  const loc = d.locations;
  const spaces = new Set(
    loc.spaces
      .filter((s) => Object.values(pathFor(loc, s.id)).some((n) => n?.id === filter))
      .map((s) => s.id),
  );
  if (!['missing', 'review'].includes(filter) && !Object.values(pathFor(loc, filter)).some(Boolean))
    return null;
  const owners = new Map(loc.placements.map((p) => [p.entityId, p]));
  const ids = new Set<string>();
  for (const item of [...d.racks, ...d.devices]) {
    const p = owners.get(
      'rackId' in item && typeof item.rackId === 'string' ? item.rackId : item.id,
    );
    if (filter === 'missing' ? !p : filter === 'review' ? p?.review : p && spaces.has(p.spaceId)) {
      ids.add(item.id);
      ids.add(item.areaId);
    }
  }
  for (const p of d.ports) if (ids.has(p.deviceId)) ids.add(p.id);
  for (const c of d.connections)
    if (ids.has(c.source.deviceId) || ids.has(c.target.deviceId)) ids.add(c.id);
  return ids;
}

// Only call on a cloned map. Mounted devices inherit the rack's placement.
export function place(d: NetworkDocument, entityId: string, spaceId = '', review = false) {
  const loc = d.locations;
  if (!loc) return;
  loc.placements = loc.placements.filter((p) => p.entityId !== entityId);
  if (loc.spaces.some((s) => s.id === spaceId)) loc.placements.push({ entityId, spaceId, review });
}

export function changeRack(d: NetworkDocument, id: string, rackId: string | null, areaId: string) {
  const next = structuredClone(d);
  const device = next.devices.find((v) => v.id === id)!;
  const old = placement(d, id);
  if (rackId) place(next, id);
  else if (device.rackId && old) place(next, id, old.spaceId, old.review);
  Object.assign(device, { rackId, areaId });
  return next;
}

type Bounds = { x: number; y: number; width: number; height: number };
type LocationBox = Bounds & {
  id: string;
  name: string;
  kind: 'Address' | 'Area';
  members: Set<string>;
  collapsed: boolean;
};

function enclose(items: Bounds[]): Bounds {
  const x = Math.min(...items.map((b) => b.x)) - 28;
  const y = Math.min(...items.map((b) => b.y)) - 70;
  return {
    x,
    y,
    width: Math.max(320, Math.max(...items.map((b) => b.x + b.width)) - x + 28),
    height: Math.max(...items.map((b) => b.y + b.height)) - y + 28,
  };
}

function reserve(rect: Bounds, frame?: Bounds) {
  if (!frame) return rect;
  const x = Math.min(rect.x, frame.x);
  const y = Math.min(rect.y, frame.y);
  return {
    x,
    y,
    width: Math.max(rect.x + rect.width, frame.x + frame.width) - x,
    height: Math.max(rect.y + rect.height, frame.y + frame.height) - y,
  };
}

// Derive boundaries from saved positions. Viewing or folding a group never moves equipment.
export function canvasLocations(d: NetworkDocument, filter = '', folded = new Set<string>()) {
  const boxes: LocationBox[] = [];
  const hidden = new Map<string, LocationBox>();
  const loc = d.locations;
  if (!loc || filter === 'missing') return { boxes, hidden };
  const selected = pathFor(loc, filter);
  const counts = new Map<string, number>();
  for (const p of d.ports) counts.set(p.deviceId, (counts.get(p.deviceId) ?? 0) + 1);
  const bounds = new Map<string, Bounds>();
  const members = new Map<string, string[]>();
  for (const v of d.devices) {
    const ports = counts.get(v.id) ?? 0;
    bounds.set(v.id, {
      x: v.x - 114,
      y: v.y - 40,
      width: ports || v.rackId ? 228 : 340,
      height: 62 + Math.ceil(ports / 5) * 20,
    });
    if (v.rackId) {
      const children = members.get(v.rackId) ?? [];
      children.push(v.id);
      members.set(v.rackId, children);
    }
  }
  for (const r of d.racks) {
    const children = members.get(r.id) ?? [];
    const top = Math.min(r.y, ...children.map((id) => bounds.get(id)!.y + 40)) - 76;
    bounds.set(r.id, { x: r.x - 114, y: top, width: 228, height: r.y + 75 - top });
  }

  const byArea = new Map<string, Set<string>>();
  const parents = new Map(loc.spaces.map((s) => [s.id, s.parentId]));
  for (const p of loc.placements) {
    if (filter === 'review' && !p.review) continue;
    if (selected.space && selected.space.id !== p.spaceId) continue;
    const parent = parents.get(p.spaceId);
    if (!parent || !bounds.has(p.entityId)) continue;
    const ids = byArea.get(parent) ?? new Set<string>();
    ids.add(p.entityId);
    for (const child of members.get(p.entityId) ?? []) ids.add(child);
    byArea.set(parent, ids);
  }

  let emptyX = Math.min(0, ...[...bounds.values()].map((b) => b.x));
  const emptyY = Math.min(0, ...[...bounds.values()].map((b) => b.y)) - 350;
  function emptyBox() {
    const x = emptyX;
    emptyX += 400;
    return { x, y: emptyY, width: 320, height: 92 };
  }
  function add(box: LocationBox) {
    if (box.collapsed) {
      box.width = 320;
      box.height = 56;
      for (const id of box.members) hidden.set(id, box);
    }
    boxes.push(box);
  }
  for (const address of loc.addresses) {
    if (selected.address && selected.address.id !== address.id) continue;
    const areas: LocationBox[] = [];
    const ids = new Set<string>();
    for (const area of loc.areas) {
      if (area.parentId !== address.id || (selected.area && selected.area.id !== area.id)) continue;
      const group = byArea.get(area.id) ?? new Set<string>();
      if (filter === 'review' && !group.size) continue;
      for (const id of group) ids.add(id);
      const rect = group.size ? enclose([...group].map((id) => bounds.get(id)!)) : emptyBox();
      areas.push({
        ...area,
        ...reserve(rect, area.frame),
        kind: 'Area',
        members: group,
        collapsed: folded.has(area.id),
      });
    }
    if (filter === 'review' && !areas.length) continue;
    // Keep empty areas beside their siblings, even when the address moves.
    const occupied = areas.filter((a) => a.members.size);
    if (occupied.length) {
      let right = Math.max(...occupied.map((a) => a.x + a.width)) + 24;
      const top = Math.min(...occupied.map((a) => a.y));
      for (const area of areas) {
        if (area.members.size) continue;
        area.x = right;
        area.y = top;
        right += area.width + 24;
      }
    }
    if (!folded.has(address.id)) {
      for (const area of areas) {
        if (area.collapsed) Object.assign(area, { width: 320, height: 56 });
      }
    }
    const rect = reserve(areas.length ? enclose(areas) : emptyBox(), address.frame);
    add({ ...address, ...rect, kind: 'Address', members: ids, collapsed: folded.has(address.id) });
    if (!folded.has(address.id)) for (const area of areas) add(area);
  }
  return { boxes, hidden };
}

export function moveLocation(
  d: NetworkDocument,
  ids: Set<string>,
  dx: number,
  dy: number,
  groupId?: string,
) {
  const next = structuredClone(d);
  if (groupId && next.locations) {
    for (const node of [...next.locations.addresses, ...next.locations.areas]) {
      if (!node.frame || (node.id !== groupId && node.parentId !== groupId)) continue;
      node.frame.x += dx;
      node.frame.y += dy;
    }
  }
  for (const item of [...next.racks, ...next.devices]) {
    if (!ids.has(item.id)) continue;
    item.x += dx;
    item.y += dy;
  }
  return next;
}

export function resizeLocation(d: NetworkDocument, id: string, box?: Bounds, dx = 0, dy = 0) {
  const next = structuredClone(d);
  const address =
    next.locations?.addresses.find((a) => a.id === id) ??
    next.locations?.areas.find((a) => a.id === id);
  if (!address) return d;
  if (!box) delete address.frame;
  else
    address.frame = {
      x: box.x,
      y: box.y,
      width: Math.min(1000000, Math.max(320, box.width + dx)),
      height: Math.min(1000000, Math.max(92, box.height + dy)),
    };
  return next;
}
