import type { NetworkDocument } from '../../types/network';
import { locationScope, pathFor } from './locations';
import type { Selection } from './NetworkCanvas';

export function overviewCards(d: NetworkDocument, filter: string) {
  const loc = d.locations;
  if (!loc || !loc.addresses.length || filter === 'missing' || filter === 'review') return [];
  const { address, area } = pathFor(loc, filter);
  if (area) return [];
  const nodes = address ? loc.areas.filter((a) => a.parentId === address.id) : loc.addresses;
  const entries = nodes.map(({ id, name }) => ({ id, name }));
  if (
    !address &&
    loc.placements.length < d.racks.length + d.devices.filter((v) => !v.rackId).length
  )
    entries.push({ id: 'missing', name: 'Needs location' });
  return entries.map((node) => {
    const ids = locationScope(d, node.id)!;
    const cables = d.connections.filter((c) => ids.has(c.id));
    return {
      ...node,
      areas:
        address || node.id === 'missing'
          ? null
          : loc.areas.filter((a) => a.parentId === node.id).length,
      racks: d.racks.filter((r) => ids.has(r.id)).length,
      devices: d.devices.filter((v) => ids.has(v.id)).length,
      cables: cables.length,
      review: cables.filter((c) => c.verification !== 'confirmed' || c.status === 'unknown').length,
    };
  });
}

// Only the selected equipment and its immediate neighbours belong to a focus view.
export function equipmentFocus(d: NetworkDocument, selection: Selection) {
  const selected = new Set<string>();
  const ids = new Set<string>();
  const cables = new Set<string>();
  if (!selection) return { ids, cables };
  const { collection, id } = selection;
  if (collection === 'devices') selected.add(id);
  if (collection === 'racks') {
    ids.add(id);
    for (const v of d.devices) if (v.rackId === id) selected.add(v.id);
  }
  for (const v of selected) ids.add(v);
  for (const c of d.connections) {
    if (
      selected.has(c.source.deviceId) ||
      selected.has(c.target.deviceId) ||
      (collection === 'connections' && c.id === id) ||
      (collection === 'ports' && (c.source.portId === id || c.target.portId === id))
    ) {
      cables.add(c.id);
      ids.add(c.source.deviceId);
      ids.add(c.target.deviceId);
    }
  }
  if (collection === 'ports') {
    const port = d.ports.find((p) => p.id === id);
    if (port) ids.add(port.deviceId);
  }
  for (const v of d.devices) if (ids.has(v.id) && v.rackId) ids.add(v.rackId);
  return { ids, cables };
}

// Pack owners in rows by address and area. Rack members stay in their own column.
export function arrangeNetwork(source: NetworkDocument) {
  const d = structuredClone(source);
  const loc = d.locations;
  const groups = new Map<string, ((typeof d.racks)[number] | (typeof d.devices)[number])[]>();
  const placements = new Map(loc?.placements.map((p) => [p.entityId, p.spaceId]));
  const parents = new Map(loc?.spaces.map((s) => [s.id, s.parentId]));
  const ports = new Map<string, number>();
  for (const p of d.ports) ports.set(p.deviceId, (ports.get(p.deviceId) ?? 0) + 1);
  const height = (id: string) => 86 + Math.ceil((ports.get(id) ?? 0) / 5) * 20;
  for (const item of [...d.racks, ...d.devices.filter((v) => !v.rackId)]) {
    const key = parents.get(placements.get(item.id) ?? '') ?? '';
    const owners = groups.get(key) ?? [];
    owners.push(item);
    groups.set(key, owners);
  }
  let row = 0;
  const sections = (loc?.addresses ?? []).map((a) => ({
    address: a,
    areas: loc!.areas.filter((area) => area.parentId === a.id).map((area) => area.id),
  }));
  for (const section of [...sections, { address: undefined, areas: [''] }]) {
    const start = row;
    let right = 0;
    for (const id of section.areas) {
      const owners = groups.get(id);
      if (!owners?.length) continue;
      const areaFrame = loc?.areas.find((a) => a.id === id)?.frame;
      if (areaFrame) {
        areaFrame.x = -142;
        areaFrame.y = row - 146;
        right = Math.max(right, areaFrame.x + areaFrame.width + 28);
      }
      const columns = Math.ceil(Math.sqrt(owners.length));
      let bottom = row;
      owners.forEach((owner, i) => {
        if (i && i % columns === 0) row = bottom + 120;
        owner.x = (i % columns) * 400;
        owner.y = row;
        right = Math.max(right, owner.x + 300);
        let y = row + height(owner.id);
        if (!('rackId' in owner)) {
          for (const v of d.devices.filter((v) => v.rackId === owner.id)) {
            v.x = owner.x;
            v.y = y;
            y += height(v.id);
          }
        }
        bottom = Math.max(bottom, y);
      });
      row = Math.max(bottom + 240, areaFrame ? areaFrame.y + areaFrame.height + 200 : 0);
    }
    const frame = section.address?.frame;
    if (frame && row !== start) {
      frame.x = -170;
      frame.y = start - 216;
      frame.width = Math.max(frame.width, right - frame.x);
      row = Math.max(row, frame.y + frame.height);
    }
    row += 160;
  }
  return d;
}
