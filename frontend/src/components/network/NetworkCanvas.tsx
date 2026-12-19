import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Compass, Info, Maximize2, Minus, Plus } from 'lucide-react';
import type { ConnectionEnd, NetworkDocument, Position } from '../../types/network';
import { canvasLocations, locationLabel, moveLocation, resizeLocation } from './locations';
import { moveArea, moveRack, rackDeviceConnectionIds, withinArea } from './topology';
import { KIND_META, kindColor } from './network-ui';
import { equipmentFocus, type overviewCards } from './networkViews';
import { Button } from '../ui/button';

export type Selection = {
  collection: 'areas' | 'racks' | 'devices' | 'ports' | 'connections';
  id: string;
} | null;

type Collection = 'devices' | 'racks' | 'areas';
const MINI = { w: 184, h: 116 };
const clampZoom = (k: number) => Math.max(0.12, Math.min(4, k));

export function NetworkCanvas({
  physical,
  cards,
  browse,
  locked,
  focus,
  document: d,
  onChange,
  selection,
  select,
  query,
  areaId,
  scope,
  locationFilter,
  trace,
  fitKey,
  linking,
  onPort,
  showAreas,
  showLabels,
  showRackDeviceLines,
  canvasRef,
  grid,
  snap,
  dimensionMode,
  onDimension,
  onFit,
  overlay,
}: {
  physical: boolean;
  cards: ReturnType<typeof overviewCards>;
  browse: (id: string) => void;
  locked: boolean;
  focus: boolean;
  document: NetworkDocument;
  onChange: (d: NetworkDocument) => void;
  selection: Selection;
  select: (s: Selection) => void;
  query: string;
  areaId: string;
  scope?: Set<string> | null;
  locationFilter?: string;
  trace: string[];
  fitKey: number;
  linking: boolean;
  onPort: (end: ConnectionEnd) => void;
  showAreas: boolean;
  showLabels: boolean;
  showRackDeviceLines: boolean;
  canvasRef: RefObject<SVGSVGElement>;
  grid: boolean;
  snap: boolean;
  dimensionMode: boolean;
  onDimension: (a: [number, number], b: [number, number]) => void;
  onFit: () => void;
  overlay?: ReactNode;
}) {
  const svg = canvasRef;
  const rackLines = useMemo(() => rackDeviceConnectionIds(d), [d]);
  const [folded, setFolded] = useState(new Set<string>());
  useEffect(() => {
    setFolded(new Set());
    setRackOverrides(new Map());
  }, [physical, locationFilter, linking]);
  const [rackOverrides, setRackOverrides] = useState(new Map<string, boolean>());
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const nearby = useMemo(() => equipmentFocus(d, selection), [d, selection]);
  const layout = useMemo(
    () => canvasLocations(d, locationFilter, folded),
    [d, locationFilter, folded],
  );
  const boxes = physical && !focus && !cards.length ? layout.boxes : [];
  const hidden = new Map<string, { x: number; y: number; width: number; height: number }>(
    boxes.length ? layout.hidden : [],
  );
  const scoped = physical && !!scope && !focus && !trace.length;
  const visible = (id: string) =>
    focus ? nearby.ids.has(id) : !scoped || scope!.has(id) || nearby.ids.has(id);
  const collapsedRacks = new Set<string>();
  for (const r of d.racks) {
    if (hidden.has(r.id) || linking || focus || trace.length || query) continue;
    const children = d.devices.filter((v) => v.rackId === r.id);
    if (
      !children.length ||
      children.some((v) => selection?.collection !== 'racks' && nearby.ids.has(v.id))
    )
      continue;
    if (rackOverrides.get(r.id) ?? (physical && view.k < 0.65)) {
      collapsedRacks.add(r.id);
      const card = { x: r.x - 114, y: r.y - 36, width: 228, height: 72 };
      for (const v of children) hidden.set(v.id, card);
    }
  }
  const visibleConnections = d.connections.filter((c) => {
    if (focus && !nearby.cables.has(c.id)) return false;
    if (physical && !nearby.cables.has(c.id) && !trace.includes(c.id)) return false;
    const group = hidden.get(c.source.deviceId);
    if (group && group === hidden.get(c.target.deviceId)) return false;
    return trace.includes(c.id) || focus || showRackDeviceLines || !rackLines.has(c.id);
  });
  const corners = boxes.flatMap((b) => [
    { x: b.x, y: b.y },
    { x: b.x + b.width, y: b.y + b.height },
  ]);
  const [size, setSize] = useState({ w: 900, h: 600 });
  const [showMap, setShowMap] = useState(false);
  const columns = Math.max(1, Math.min(cards.length, Math.floor(size.w / 324)));
  const rows = Math.ceil(cards.length / columns);
  const [showLegend, setShowLegend] = useState(false);
  const drag = useRef<{
    id: string;
    collection: Collection | 'location';
    members?: Set<string>;
    resize?: (typeof boxes)[number];
    start: Position;
    original: NetworkDocument;
    moved: boolean;
  } | null>(null);
  const pan = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
  const [dimStart, setDimStart] = useState<[number, number] | null>(null);

  useEffect(() => {
    setDimStart(null);
  }, [dimensionMode]);

  // Track the canvas size so zoom and the minimap stay accurate on resize.
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const measure = () => {
      const b = el.getBoundingClientRect();
      setSize({ w: b.width, h: b.height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const bounds = svg.current?.getBoundingClientRect();
    if (!bounds || !bounds.width || !bounds.height) return;
    if (cards.length) {
      const k = Math.min(
        1.15,
        (bounds.width - 32) / (columns * 324),
        (bounds.height - 96) / (rows * 168),
      );
      setView({
        k,
        x: (bounds.width - columns * 324 * k) / 2,
        y: (bounds.height - rows * 168 * k) / 2,
      });
      return;
    }
    const nodes = [...d.devices, ...d.racks].filter((v) =>
      focus
        ? nearby.ids.has(v.id)
        : (!physical || !layout.hidden.has(v.id)) &&
          (!scope || scope.has(v.id)) &&
          withinArea(d, v.areaId, areaId),
    );
    const points = [...nodes, ...corners];
    if (focus) {
      for (const v of nodes) {
        const ports = d.ports.filter((p) => p.deviceId === v.id).length;
        if (ports) points.push({ ...v, y: v.y + Math.ceil(ports / 5) * 20 });
      }
    }
    if (!points.length) return;
    const minX = Math.min(...points.map((v) => v.x)) - 150,
      maxX = Math.max(...points.map((v) => v.x)) + 150;
    const minY = Math.min(...points.map((v) => v.y)) - 120,
      maxY = Math.max(...points.map((v) => v.y)) + 120;
    const k = Math.min(bounds.width / (maxX - minX), bounds.height / (maxY - minY), 1.2);
    setView({
      x: bounds.width / 2 - ((minX + maxX) / 2) * k,
      y: bounds.height / 2 - ((minY + maxY) / 2) * k,
      k,
    });
  }, [
    fitKey,
    areaId,
    locationFilter,
    !!d.locations,
    folded,
    physical,
    cards.length,
    columns,
    focus,
    focus ? selection?.id : null,
    cards.length ? size.w : null,
    cards.length ? size.h : null,
  ]);

  const world = (x: number, y: number): [number, number] => {
    const b = svg.current!.getBoundingClientRect();
    return [(x - b.left - view.x) / view.k, (y - b.top - view.y) / view.k];
  };

  function zoomBy(factor: number) {
    setView((v) => {
      const k = clampZoom(v.k * factor),
        cx = size.w / 2,
        cy = size.h / 2;
      return { k, x: cx - ((cx - v.x) * k) / v.k, y: cy - ((cy - v.y) * k) / v.k };
    });
  }

  const portsFor = (id: string) => d.ports.filter((p) => p.deviceId === id);
  const height = (id: string) => Math.max(60, 62 + Math.ceil(portsFor(id).length / 5) * 20);
  const anchor = (end: ConnectionEnd) => {
    const group = hidden.get(end.deviceId);
    if (group) return { x: group.x + group.width / 2, y: group.y + group.height };
    const device = d.devices.find((v) => v.id === end.deviceId);
    if (!device) return { x: 0, y: 0 };
    const index = portsFor(device.id).findIndex((p) => p.id === end.portId);
    return index < 0
      ? device
      : { x: device.x - 80 + (index % 5) * 40, y: device.y + 18 + Math.floor(index / 5) * 20 };
  };
  const occupied = new Set(d.connections.flatMap((c) => [c.source.portId, c.target.portId]));
  const matches = (id: string) => {
    if (focus) return nearby.ids.has(id);
    const v = d.devices.find((v) => v.id === id);
    return (
      !!v &&
      (!scope || scope.has(id)) &&
      withinArea(d, v.areaId, areaId) &&
      (!query ||
        [
          v.name,
          v.code,
          v.ip,
          v.mac,
          v.notes,
          d.areas.find((a) => a.id === v.areaId)?.name,
          d.racks.find((r) => r.id === v.rackId)?.name,
        ]
          .join(' ')
          .toLowerCase()
          .includes(query.toLowerCase()))
    );
  };

  const start = (e: React.PointerEvent, collection: Collection, id: string) => {
    e.stopPropagation();
    if (dimensionMode) return;
    select({ collection, id });
    if (linking && collection === 'devices') {
      onPort({ deviceId: id, portId: null });
      return;
    }
    if (locked) return;
    const [x, y] = world(e.clientX, e.clientY);
    drag.current = { id, collection, start: { x, y }, original: d, moved: false };
    svg.current!.setPointerCapture(e.pointerId);
  };

  const move = (e: React.PointerEvent) => {
    const current = drag.current;
    if (current && !locked) {
      const [x, y] = world(e.clientX, e.clientY);
      let dx = x - current.start.x,
        dy = y - current.start.y;
      if (Math.hypot(dx, dy) < 2 && !current.moved) return;
      current.moved = true;
      if (snap) {
        dx = Math.round(dx / 25) * 25;
        dy = Math.round(dy / 25) * 25;
      }
      if (current.collection === 'location') {
        onChange(
          current.resize
            ? resizeLocation(current.original, current.id, current.resize, dx, dy)
            : moveLocation(current.original, current.members!, dx, dy, current.id),
        );
        return;
      }
      if (current.collection === 'racks') {
        onChange(moveRack(current.original, current.id, dx, dy));
        return;
      }
      if (current.collection === 'areas') {
        onChange(moveArea(current.original, current.id, dx, dy));
        return;
      }
      const next = structuredClone(current.original),
        selected = current.original[current.collection].find((v) => v.id === current.id)!;
      if (current.collection === 'devices') {
        const v = next.devices.find((v) => v.id === current.id)!;
        v.x = selected.x + dx;
        v.y = selected.y + dy;
      }
      onChange(next);
    } else if (pan.current) {
      // React may run the updater after pointer-up clears the pan ref.
      const { vx, vy, x, y } = pan.current;
      const nextX = vx + e.clientX - x,
        nextY = vy + e.clientY - y;
      setView((v) => ({ ...v, x: nextX, y: nextY }));
    }
  };

  // Overview geometry: bounds of the network plus the current viewport.
  const xs = [
    ...corners.map((p) => p.x),
    ...d.devices.map((v) => v.x),
    ...d.racks.map((r) => r.x),
    ...d.areas.map((a) => a.x),
  ];
  const ys = [
    ...corners.map((p) => p.y),
    ...d.devices.map((v) => v.y),
    ...d.racks.map((r) => r.y),
    ...d.areas.map((a) => a.y),
  ];
  const vx0 = -view.x / view.k,
    vy0 = -view.y / view.k;
  const vx1 = (size.w - view.x) / view.k,
    vy1 = (size.h - view.y) / view.k;
  const minX = Math.min(vx0, ...xs) - 160,
    maxX = Math.max(vx1, ...xs) + 160;
  const minY = Math.min(vy0, ...ys) - 120,
    maxY = Math.max(vy1, ...ys) + 120;
  const spanX = maxX - minX,
    spanY = maxY - minY;
  const scale = Math.min(MINI.w / spanX, MINI.h / spanY);
  const offX = (MINI.w - spanX * scale) / 2,
    offY = (MINI.h - spanY * scale) / 2;
  const toMini = (x: number, y: number) => ({
    x: (x - minX) * scale + offX,
    y: (y - minY) * scale + offY,
  });

  const kinds = Object.keys(KIND_META) as (keyof typeof KIND_META)[];

  return (
    <div className="relative h-full min-h-[520px] overflow-hidden rounded-xl border border-border bg-muted/30">
      <svg
        ref={svg}
        className="block h-full min-h-[520px] w-full touch-none"
        aria-label="Network topology canvas"
        role="group"
        onWheel={(e) => {
          e.preventDefault();
          const b = svg.current!.getBoundingClientRect(),
            x = e.clientX - b.left,
            y = e.clientY - b.top;
          setView((v) => {
            const k = clampZoom(v.k * Math.exp(-e.deltaY * 0.001));
            return { k, x: x - ((x - v.x) * k) / v.k, y: y - ((y - v.y) * k) / v.k };
          });
        }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          pan.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
          svg.current!.setPointerCapture(e.pointerId);
        }}
        onPointerMove={move}
        onPointerUp={(e) => {
          if (
            dimensionMode &&
            pan.current &&
            Math.hypot(e.clientX - pan.current.x, e.clientY - pan.current.y) < 4
          ) {
            const p = world(e.clientX, e.clientY);
            if (dimStart) {
              onDimension(dimStart, p);
              setDimStart(null);
            } else setDimStart(p);
          }
          drag.current = null;
          pan.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
          pan.current = null;
        }}
      >
        <defs>
          <pattern id="network-grid" width="25" height="25" patternUnits="userSpaceOnUse">
            <path d="M25 0H0V25" fill="none" stroke="currentColor" strokeOpacity=".12" />
          </pattern>
        </defs>
        <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
          {grid && (
            <rect x={-10000} y={-10000} width={20000} height={20000} fill="url(#network-grid)" />
          )}
          <g data-network-content="true">
            {cards.length ? (
              cards.map((card, i) => (
                <g
                  key={card.id}
                  transform={`translate(${(i % columns) * 324 + 8},${Math.floor(i / columns) * 168 + 8})`}
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  aria-label={'Open ' + card.name}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => browse(card.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      browse(card.id);
                    }
                  }}
                >
                  <title>{card.name}</title>
                  <rect
                    width={308}
                    height={152}
                    rx={16}
                    fill="hsl(var(--card))"
                    stroke={card.areas === null ? '#14b8a6' : '#818cf8'}
                    strokeWidth={2}
                  />
                  <text
                    x={20}
                    y={27}
                    fill="currentColor"
                    opacity={0.7}
                    fontSize={11}
                    fontWeight={600}
                  >
                    {card.id === 'missing'
                      ? 'UNASSIGNED'
                      : card.areas === null
                        ? 'AREA'
                        : 'ADDRESS · ' + card.areas + ' AREAS'}
                  </text>
                  <text x={278} y={32} fontSize={24} fill="currentColor">
                    ›
                  </text>
                  <text x={20} y={58} fontSize={18} fontWeight={650} fill="currentColor">
                    {card.name.length > 25 ? card.name.slice(0, 24) + '…' : card.name}
                  </text>
                  <text x={20} y={88} fontSize={14} fill="currentColor">
                    {card.racks} racks · {card.devices} devices
                  </text>
                  <path d="M20 105H288" stroke="currentColor" opacity={0.15} />
                  <circle
                    cx={25}
                    cy={129}
                    r={4}
                    fill={card.review ? '#f59e0b' : card.cables ? '#14b8a6' : '#94a3b8'}
                  />
                  <text x={38} y={133} fontSize={13} fill="currentColor">
                    {card.cables} cables · {card.review} to review
                  </text>
                </g>
              ))
            ) : (
              <>
                {boxes.map((b) => {
                  const address = b.kind === 'Address';
                  const color = address ? '#818cf8' : '#14b8a6';
                  const limit = Math.floor((b.width - 116) / 8);
                  const toggle = () =>
                    setFolded((previous) => {
                      const next = new Set(previous);
                      if (next.has(b.id)) next.delete(b.id);
                      else next.add(b.id);
                      return next;
                    });
                  const focus = () => {
                    const k = clampZoom(
                      Math.min(size.w / (b.width + 80), size.h / (b.height + 80), 2),
                    );
                    setView({
                      k,
                      x: size.w / 2 - (b.x + b.width / 2) * k,
                      y: size.h / 2 - (b.y + b.height / 2) * k,
                    });
                  };
                  return (
                    <g key={b.id} transform={`translate(${b.x},${b.y})`}>
                      <rect
                        width={b.width}
                        height={b.height}
                        rx={address ? 26 : 18}
                        fill={color}
                        fillOpacity={0.07}
                        stroke={color}
                        strokeWidth={2}
                        pointerEvents="none"
                      />
                      <g
                        className={b.members.size ? 'cursor-move' : ''}
                        onPointerDown={(e) => {
                          if (
                            locked ||
                            !b.members.size ||
                            e.button !== 0 ||
                            dimensionMode ||
                            linking
                          )
                            return;
                          e.stopPropagation();
                          const [x, y] = world(e.clientX, e.clientY);
                          drag.current = {
                            collection: 'location',
                            id: b.id,
                            members: b.members,
                            original: d,
                            start: { x, y },
                            moved: false,
                          };
                          svg.current!.setPointerCapture(e.pointerId);
                        }}
                      >
                        <rect
                          x={2}
                          y={2}
                          width={b.width - 4}
                          height={52}
                          rx={16}
                          fill={color}
                          fillOpacity={0.14}
                        />
                        <text x={18} y={20} fontSize={10} fontWeight={700} fill="currentColor">
                          {b.kind.toUpperCase()} · {b.members.size}{' '}
                          {b.members.size === 1 ? 'item' : 'items'}
                        </text>
                        <text x={18} y={40} fontSize={15} fontWeight={600} fill="currentColor">
                          {b.name.length > limit ? b.name.slice(0, limit - 1) + '…' : b.name}
                        </text>
                        <title>{locked ? b.name : b.name + ' · Drag to move equipment'}</title>
                      </g>
                      {[
                        {
                          label: b.collapsed ? 'Expand' : 'Collapse',
                          action: toggle,
                          Icon: b.collapsed ? Plus : Minus,
                        },
                        { label: 'Zoom to', action: focus, Icon: Maximize2 },
                      ].map(({ label, action, Icon }, i) => (
                        <g
                          key={label}
                          transform={`translate(${b.width - 86 + i * 38},12)`}
                          role="button"
                          tabIndex={0}
                          aria-label={label + ' ' + b.name}
                          className="cursor-pointer"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={action}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              e.stopPropagation();
                              action();
                            }
                          }}
                        >
                          <title>{label + ' ' + b.name}</title>
                          <rect
                            width={32}
                            height={32}
                            rx={8}
                            fill="hsl(var(--card))"
                            stroke={color}
                          />
                          <Icon x={7} y={7} size={18} pointerEvents="none" />
                        </g>
                      ))}
                    </g>
                  );
                })}
                {!locked &&
                  boxes
                    .filter((b) => !b.collapsed && (b.kind === 'Address' || b.members.size))
                    .map((b) => (
                      <g
                        key={b.id}
                        transform={`translate(${b.x + b.width - 32},${b.y + b.height - 32})`}
                        className="cursor-nwse-resize"
                        role="button"
                        tabIndex={0}
                        aria-label={`Resize ${b.name}. Use arrow keys to resize or Enter to restore automatic sizing.`}
                        onPointerDown={(e) => {
                          if (e.button !== 0 || dimensionMode || linking) return;
                          e.stopPropagation();
                          const [x, y] = world(e.clientX, e.clientY);
                          drag.current = {
                            collection: 'location',
                            id: b.id,
                            resize: b,
                            original: d,
                            start: { x, y },
                            moved: false,
                          };
                          e.currentTarget.setPointerCapture(e.pointerId);
                        }}
                        onDoubleClick={() => onChange(resizeLocation(d, b.id))}
                        onKeyDown={(e) => {
                          if (
                            ![
                              'ArrowLeft',
                              'ArrowRight',
                              'ArrowUp',
                              'ArrowDown',
                              'Enter',
                              ' ',
                            ].includes(e.key)
                          )
                            return;
                          e.stopPropagation();
                          e.preventDefault();
                          const dx = e.key === 'ArrowRight' ? 50 : e.key === 'ArrowLeft' ? -50 : 0;
                          const dy = e.key === 'ArrowDown' ? 50 : e.key === 'ArrowUp' ? -50 : 0;
                          onChange(resizeLocation(d, b.id, dx || dy ? b : undefined, dx, dy));
                        }}
                      >
                        <title>Drag to resize group · Double-click to fit contents</title>
                        <rect
                          width={34}
                          height={34}
                          rx={10}
                          fill={b.kind === 'Address' ? '#4f46e5' : '#0f766e'}
                        />
                        <path
                          d="M9 23L23 9 M17 24L24 17"
                          stroke="white"
                          strokeWidth={2.5}
                          strokeLinecap="round"
                        />
                      </g>
                    ))}
                {!focus &&
                  showAreas &&
                  d.areas.map((a) => (
                    <g
                      key={a.id}
                      opacity={scope && !scope.has(a.id) ? 0.2 : 1}
                      transform={`translate(${a.x},${a.y})`}
                      onPointerDown={(e) => start(e, 'areas', a.id)}
                      className="cursor-move"
                    >
                      <rect
                        x={-105}
                        y={-16}
                        width={210}
                        height={28}
                        rx={6}
                        fill="hsl(var(--card))"
                        stroke={selection?.id === a.id ? '#f59e0b' : '#16a34a'}
                        strokeDasharray="4 3"
                      />
                      <text textAnchor="middle" y={2} fontSize={10} fill="currentColor">
                        {a.name.slice(0, 34)}
                      </text>
                      <title>{a.name + ' · Map zone'}</title>
                    </g>
                  ))}

                {d.racks.map((r) => {
                  if (!visible(r.id) || hidden.has(r.id)) return null;
                  const children = d.devices.filter((v) => v.rackId === r.id);
                  const collapsed = collapsedRacks.has(r.id);
                  const toggleRack = () =>
                    setRackOverrides((prev) => new Map(prev).set(r.id, !collapsed));
                  const control =
                    children.length && !linking && !focus && !trace.length && !query ? (
                      <g
                        role="button"
                        tabIndex={0}
                        className="cursor-pointer"
                        aria-label={(collapsed ? 'Expand ' : 'Collapse ') + r.name}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={toggleRack}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            toggleRack();
                          }
                        }}
                      >
                        <rect
                          width={24}
                          height={24}
                          rx={6}
                          stroke="#94a3b8"
                          fill="hsl(var(--card))"
                        />
                        <text x={12} y={17} textAnchor="middle" fill="currentColor" fontSize={16}>
                          {collapsed ? '+' : '−'}
                        </text>
                      </g>
                    ) : null;
                  if (collapsed)
                    return (
                      <g
                        key={r.id}
                        transform={`translate(${r.x - 114},${r.y - 36})`}
                        onPointerDown={(e) => start(e, 'racks', r.id)}
                      >
                        <rect
                          width={228}
                          height={72}
                          rx={12}
                          fill="hsl(var(--card))"
                          stroke={selection?.id === r.id ? '#f59e0b' : '#14b8a6'}
                          strokeWidth={2}
                        />
                        <text x={14} y={29} fontWeight={600} fontSize={14} fill="currentColor">
                          {r.name.slice(0, 21)}
                        </text>
                        <text x={14} y={51} fontSize={12} fill="currentColor">
                          {children.length} devices
                        </text>
                        <g transform="translate(190,23)">{control}</g>
                      </g>
                    );
                  const left = Math.min(r.x - 114, ...children.map((v) => v.x - 114));
                  const top = Math.min(r.y - 53, ...children.map((v) => v.y - 53));
                  const right = Math.max(r.x + 114, ...children.map((v) => v.x + 114));
                  const bottom = Math.max(
                    r.y + 65,
                    ...children.map((v) => v.y + height(v.id) - 40),
                  );
                  const isSelected = selection?.id === r.id;
                  return (
                    <g
                      key={r.id}
                      opacity={
                        !focus && ((scope && !scope.has(r.id)) || !withinArea(d, r.areaId, areaId))
                          ? 0.2
                          : 1
                      }
                      className="cursor-move"
                      onPointerDown={(e) => start(e, 'racks', r.id)}
                    >
                      <title>
                        {locked
                          ? r.name
                          : r.name + ' · Drag to move equipment and connected devices'}
                      </title>
                      <rect
                        x={left}
                        y={top - 23}
                        width={right - left}
                        height={bottom - top + 33}
                        rx={10}
                        fill={isSelected ? 'hsl(var(--primary) / 0.04)' : 'none'}
                        stroke={isSelected ? '#f59e0b' : '#94a3b8'}
                        strokeDasharray="5 4"
                      />
                      <text
                        x={left + 8}
                        y={top - 8}
                        fontSize={11}
                        fill="currentColor"
                        className="cursor-move"
                        onPointerDown={(e) => start(e, 'racks', r.id)}
                      >
                        {r.name.slice(0, 27)}
                      </text>
                      <g transform={`translate(${right - 30},${top - 23})`}>{control}</g>
                    </g>
                  );
                })}

                {visibleConnections.map((c) => {
                  const a = anchor(c.source),
                    b = anchor(c.target);
                  const active = selection?.id === c.id || trace.includes(c.id);
                  const color = active
                    ? '#f59e0b'
                    : c.kind === 'uplink'
                      ? '#f97316'
                      : c.kind === 'crosslink'
                        ? '#2563eb'
                        : '#94a3b8';
                  const dimmed =
                    query || areaId || scope
                      ? matches(c.source.deviceId) || matches(c.target.deviceId)
                        ? 1
                        : 0.1
                      : trace.length && !active
                        ? 0.2
                        : 1;
                  return (
                    <g
                      key={c.id}
                      opacity={dimmed}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        select({ collection: 'connections', id: c.id });
                      }}
                      className="cursor-pointer"
                    >
                      <line
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke="transparent"
                        strokeWidth={15}
                      />
                      <line
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke={color}
                        strokeWidth={active ? 4 : c.kind === 'uplink' ? 2.8 : 1.3}
                        strokeDasharray={
                          c.verification === 'assumed'
                            ? '7 5'
                            : c.status === 'planned'
                              ? '2 4'
                              : undefined
                        }
                      />
                      {(showLabels || active) && (
                        <text
                          x={(a.x + b.x) / 2}
                          y={(a.y + b.y) / 2 - 5}
                          textAnchor="middle"
                          fontSize={9}
                          fill={color}
                          stroke="hsl(var(--background))"
                          strokeWidth={3}
                          paintOrder="stroke"
                        >
                          {c.cableCode || c.kind}
                        </text>
                      )}
                      <title>{[c.cableCode, c.kind, c.verification].join(' · ')}</title>
                    </g>
                  );
                })}

                {d.devices.map((v) => {
                  if (!visible(v.id) || hidden.has(v.id)) return null;
                  const ports = portsFor(v.id),
                    h = height(v.id),
                    isSelected = selection?.id === v.id,
                    color = kindColor(v.kind);
                  const cursor =
                    locked && !linking
                      ? 'cursor-pointer'
                      : linking
                        ? 'cursor-crosshair'
                        : 'cursor-move';
                  if (view.k < 0.48 && !linking && !isSelected && !focus && !v.rackId)
                    return (
                      <g
                        key={v.id}
                        transform={`translate(${v.x},${v.y})`}
                        opacity={matches(v.id) ? 1 : 0.12}
                        onPointerDown={(e) => start(e, 'devices', v.id)}
                        className={cursor}
                      >
                        <title>{v.name}</title>
                        <circle r={16} fill={color} />
                        <text x={24} y={6} fill="currentColor" fontSize={18}>
                          {v.name.slice(0, 16)}
                        </text>
                      </g>
                    );
                  if (!ports.length && !v.rackId)
                    return (
                      <g
                        key={v.id}
                        transform={`translate(${v.x},${v.y})`}
                        opacity={matches(v.id) ? 1 : 0.12}
                        onPointerDown={(e) => start(e, 'devices', v.id)}
                        className={cursor}
                      >
                        <rect
                          x={-10}
                          y={-9}
                          width={20}
                          height={18}
                          rx={4}
                          fill={color}
                          stroke={isSelected ? '#f59e0b' : color}
                          strokeWidth={isSelected ? 4 : 1}
                        />
                        <text
                          x={16}
                          y={-2}
                          fontSize={10}
                          fill="currentColor"
                          stroke="hsl(var(--background))"
                          strokeWidth={3}
                          paintOrder="stroke"
                        >
                          {v.name.slice(0, 40)}
                        </text>
                        <text x={16} y={11} fontSize={8} fill="currentColor" opacity={0.65}>
                          {v.code} · {v.kind}
                        </text>
                        <title>
                          {[
                            v.name,
                            d.locations
                              ? locationLabel(d, v.id, false)
                              : d.areas.find((a) => a.id === v.areaId)?.name,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </title>
                      </g>
                    );
                  return (
                    <g
                      key={v.id}
                      transform={`translate(${v.x},${v.y})`}
                      opacity={matches(v.id) ? 1 : 0.12}
                      onPointerDown={(e) => start(e, 'devices', v.id)}
                      className={cursor}
                    >
                      <rect
                        x={-100}
                        y={-35}
                        width={200}
                        height={h}
                        rx={8}
                        fill="hsl(var(--card))"
                        stroke={isSelected ? '#f59e0b' : color}
                        strokeWidth={isSelected ? 3 : 1.5}
                      />
                      <rect x={-100} y={-35} width={200} height={6} rx={3} fill={color} />
                      <text x={-90} y={-13} fontSize={11} fontWeight={600} fill="currentColor">
                        {v.name.slice(0, 31)}
                      </text>
                      <text x={-90} y={2} fontSize={9} fill="currentColor" opacity={0.65}>
                        {v.code} · {v.kind}
                        {v.ip ? ' · ' + v.ip : ''}
                      </text>
                      {ports.map((p, i) => {
                        const used = occupied.has(p.id),
                          selectedPort = selection?.id === p.id;
                        return (
                          <g
                            key={p.id}
                            transform={`translate(${-96 + (i % 5) * 40},${10 + Math.floor(i / 5) * 20})`}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              if (linking) onPort({ deviceId: v.id, portId: p.id });
                              else select({ collection: 'ports', id: p.id });
                            }}
                            className="cursor-pointer"
                          >
                            <rect
                              width={34}
                              height={16}
                              rx={3}
                              fill={used ? color : 'hsl(var(--muted))'}
                              stroke={selectedPort ? '#f59e0b' : '#94a3b8'}
                              strokeWidth={selectedPort ? 3 : 1}
                            />
                            <text
                              x={17}
                              y={11}
                              textAnchor="middle"
                              fontSize={9}
                              fill={used ? '#fff' : 'currentColor'}
                            >
                              {p.label.slice(0, 5)}
                            </text>
                            <title>
                              {p.label +
                                (used ? ' · Connected' : ' · Available') +
                                (p.poe ? ' · PoE' : '')}
                            </title>
                          </g>
                        );
                      })}
                      <title>
                        {[
                          v.name,
                          d.locations
                            ? locationLabel(d, v.id, false)
                            : d.areas.find((a) => a.id === v.areaId)?.name,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </title>
                    </g>
                  );
                })}

                {!focus &&
                  d.dims.map((dim) => (
                    <g key={dim.uid}>
                      <line
                        x1={dim.a[0]}
                        y1={dim.a[1]}
                        x2={dim.b[0]}
                        y2={dim.b[1]}
                        stroke="#dc2626"
                        strokeDasharray="4 3"
                      />
                      <text
                        x={(dim.a[0] + dim.b[0]) / 2}
                        y={(dim.a[1] + dim.b[1]) / 2 - 5}
                        fontSize={12}
                        fill="#dc2626"
                      >
                        {(
                          Math.hypot(dim.b[0] - dim.a[0], dim.b[1] - dim.a[1]) /
                          d.settings.unitsPerMeter
                        ).toFixed(2)}{' '}
                        m
                      </text>
                    </g>
                  ))}
              </>
            )}
            {dimStart && (
              <circle
                data-export-ignore="true"
                cx={dimStart[0]}
                cy={dimStart[1]}
                r={5}
                fill="#dc2626"
              />
            )}
          </g>
        </g>
      </svg>

      {/* Legend: explains colours and line styles without the user guessing */}
      {showLegend && (
        <div className="absolute left-3 top-3 w-56 rounded-lg border border-border bg-card p-3 text-xs shadow-card">
          <p className="mb-2 font-semibold text-foreground">Legend</p>
          <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-muted-foreground">
            {kinds.map((kind) => (
              <li key={kind} className="flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ background: KIND_META[kind].color }}
                  aria-hidden="true"
                />
                {KIND_META[kind].label}
              </li>
            ))}
          </ul>
          <div className="mt-3 space-y-1.5 border-t border-border pt-2 text-muted-foreground">
            <LineSample color="#f97316" width={2.8} label="Uplink" />
            <LineSample color="#94a3b8" width={1.3} label="Access cable" />
            <LineSample color="#94a3b8" width={1.3} dash="7 5" label="Assumed, unverified" />
            <LineSample color="#94a3b8" width={1.3} dash="2 4" label="Planned" />
          </div>
          <p className="mt-3 border-t border-border pt-2 text-muted-foreground">
            Drag the lower-right handle to resize an address or area. Double-click it to fit
            contents. Drag an address or area header to move its equipment. Use minus to collapse or
            the corners icon to zoom. Drag empty space to pan. Scroll to zoom.
          </p>
        </div>
      )}

      {overlay && <div className="absolute right-3 top-3 z-10">{overlay}</div>}

      {/* Floating view controls */}
      <div className="absolute bottom-3 left-3 flex items-center gap-1 rounded-lg border border-border bg-card p-1 shadow-card">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Zoom out"
          onClick={() => zoomBy(1 / 1.2)}
        >
          <Minus />
        </Button>
        <span
          className="w-12 text-center text-xs font-medium tabular-nums text-muted-foreground"
          aria-live="polite"
        >
          {Math.round(view.k * 100)}%
        </span>
        <Button variant="ghost" size="icon-sm" aria-label="Zoom in" onClick={() => zoomBy(1.2)}>
          <Plus />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label="Fit network to view" onClick={onFit}>
          <Maximize2 />
        </Button>
        <span className="mx-0.5 h-5 w-px bg-border" aria-hidden="true" />
        <Button
          variant={showLegend ? 'secondary' : 'ghost'}
          size="icon-sm"
          aria-label="Toggle legend"
          aria-pressed={showLegend}
          onClick={() => setShowLegend((v) => !v)}
        >
          <Info />
        </Button>
        <Button
          variant={showMap ? 'secondary' : 'ghost'}
          size="icon-sm"
          disabled={!!cards.length}
          aria-label="Toggle overview map"
          aria-pressed={showMap}
          onClick={() => setShowMap((v) => !v)}
        >
          <Compass />
        </Button>
      </div>

      {/* Overview minimap: click to jump the view */}
      {!cards.length && showMap && d.devices.length > 0 && (
        <div className="absolute bottom-3 right-3 rounded-lg border border-border bg-card p-2 shadow-card">
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Overview
          </p>
          <svg
            width={MINI.w}
            height={MINI.h}
            viewBox={`0 0 ${MINI.w} ${MINI.h}`}
            className="block cursor-pointer rounded bg-muted/40"
            role="img"
            aria-label="Overview map. Click to move the view."
            onPointerDown={(e) => {
              const b = e.currentTarget.getBoundingClientRect();
              const wx = (e.clientX - b.left - offX) / scale + minX;
              const wy = (e.clientY - b.top - offY) / scale + minY;
              setView((v) => ({ ...v, x: size.w / 2 - wx * v.k, y: size.h / 2 - wy * v.k }));
            }}
          >
            {visibleConnections.map((c) => {
              const p1 = toMini(anchor(c.source).x, anchor(c.source).y),
                p2 = toMini(anchor(c.target).x, anchor(c.target).y);
              return (
                <line
                  key={c.id}
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke="#94a3b8"
                  strokeOpacity={0.5}
                  strokeWidth={0.6}
                />
              );
            })}
            {d.devices.map((v) => {
              if (!visible(v.id) || hidden.has(v.id)) return null;
              const p = toMini(v.x, v.y);
              return (
                <rect
                  key={v.id}
                  x={p.x - 2.5}
                  y={p.y - 2}
                  width={5}
                  height={4}
                  rx={1}
                  fill={kindColor(v.kind)}
                />
              );
            })}
            <rect
              x={toMini(vx0, vy0).x}
              y={toMini(vx0, vy0).y}
              width={(vx1 - vx0) * scale}
              height={(vy1 - vy0) * scale}
              fill="hsl(var(--primary) / 0.08)"
              stroke="hsl(var(--primary))"
              strokeWidth={1}
            />
          </svg>
        </div>
      )}
    </div>
  );
}

function LineSample({
  color,
  width,
  dash,
  label,
}: {
  color: string;
  width: number;
  dash?: string;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <svg width="28" height="8" aria-hidden="true">
        <line
          x1="0"
          y1="4"
          x2="28"
          y2="4"
          stroke={color}
          strokeWidth={width}
          strokeDasharray={dash}
        />
      </svg>
      <span>{label}</span>
    </div>
  );
}
