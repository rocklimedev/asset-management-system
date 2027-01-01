import type { CSSProperties, ReactNode } from 'react';
import { useId } from 'react';
import { cn } from '@/lib/utils';
import './pc.css';
import { isInside, slotOf, type SlotId } from './pc';

export interface ComputerPart { key: string; unitId: string | null; assetId: string | null; assignmentId?: string; slot: SlotId; name: string; type: string | null; serial: string | null; code: string | null }

const METAL = '#d7d7d7', SLATE = '#424453', GOLD = '#d9af61', LIT = 'hsl(var(--highlight))';
const FROM: Record<SlotId, [number, number]> = { case: [-70, 0], board: [-110, 0], cpu: [0, -120], cooler: [0, -120], ram: [0, -130], gpu: [170, 0], storage: [150, 0], psu: [-130, 0], pc: [-90, 0], laptop: [0, -70], monitor: [140, 0], keyboard: [0, 90], mouse: [60, 60], extra: [0, -80] };

function Fan({ x, y, r, light }: { x: number; y: number; r: number; light?: boolean }) {
  const blades = Array.from({ length: 7 }, (_, i) => (i * 360) / 7);
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="#14151c" stroke="#5b5d70" strokeWidth="2" />
      {light && <circle className="pc-light" cx={x} cy={y} r={r - 3} fill="none" stroke={LIT} strokeWidth="2.5" />}
      <g className="pc-fan">
        <circle cx={x} cy={y} r={r - 6} fill="transparent" />
        {blades.map((a) => <path key={a} transform={`rotate(${a} ${x} ${y})`} d={`M${x} ${y - r * 0.2} C ${x + r * 0.5} ${y - r * 0.32}, ${x + r * 0.52} ${y - r * 0.72}, ${x + r * 0.18} ${y - r * 0.8} C ${x + r * 0.2} ${y - r * 0.5}, ${x + r * 0.05} ${y - r * 0.35}, ${x} ${y - r * 0.2} Z`} fill="#8a8c9c" />)}
      </g>
      <circle cx={x} cy={y} r={r * 0.24} fill={METAL} />
    </g>
  );
}

/** Where the names are written around a PC, and the point on the part each line starts from. */
const NOTES: { slot: SlotId; at: [number, number]; y: number; left?: boolean }[] = [
  { slot: 'cooler', at: [140, 124], y: 112, left: true }, { slot: 'cpu', at: [154, 170], y: 178, left: true }, { slot: 'gpu', at: [104, 262], y: 262, left: true }, { slot: 'psu', at: [96, 412], y: 412, left: true },
  { slot: 'ram', at: [296, 112], y: 112 }, { slot: 'board', at: [308, 212], y: 212 }, { slot: 'case', at: [420, 312], y: 312 }, { slot: 'storage', at: [374, 392], y: 412 },
];
/** A monitor arm is drawn holding the monitor. */
const ARM = /monitor.*\b(arm|stand|mount)\b|\b(arm|mount)\b/i;
const short = (text: string, n: number) => (text.length > n ? `${text.slice(0, n - 1).trimEnd()}…` : text);

/**
 * A PC (`kind="pc"`) or a whole desk, as a drawing. Each group mounts when its part is added, so its own
 * entrance plays once and the rest of the machine stays still.
 */
export function PcScene({ kind, computer, parts, name, tag, on, active, onSlot, still, stagger, className }: { kind: 'pc' | 'desk'; /** Which outline waits on an empty desk. */ computer?: 'pc' | 'laptop'; parts: ComputerPart[]; name?: string; tag?: string; on?: boolean; active?: SlotId; onSlot?: (slot: SlotId) => void; still?: boolean; stagger?: boolean; className?: string }) {
  const uid = useId().replace(/:/g, '');
  const ref = (id: string) => `url(#${uid}-${id})`;
  const of = (slot: SlotId) => parts.filter((p) => p.slot === slot);
  const has = (slot: SlotId) => of(slot).length > 0;
  const desk = kind === 'desk';
  // Outside the PC builder, parts are never left floating: they get a cabinet and a board.
  const bare = kind === 'pc' && !onSlot && !parts.length;
  const shell = !(kind === 'pc' && onSlot) && !has('case') && (bare || has('pc') || parts.some((p) => isInside(p.slot)));
  // A desktop bought ready-made is drawn as already fitted.
  const whole = bare || has('pc') && !parts.some((p) => isInside(p.slot));
  const tower = has('case') || shell;
  const inside = (slot: SlotId) => has(slot) || (whole && slot !== 'gpu');
  const order = parts.map((p) => p.key);
  const label = (name ?? '').trim();

  const part = (key: string, slot: SlotId, box: [number, number, number, number], node: ReactNode) => {
    const [dx, dy] = FROM[slot];
    const style = { '--dx': `${dx}px`, '--dy': `${dy}px`, '--delay': `${stagger ? Math.max(0, order.indexOf(key)) * 130 : 0}ms` } as CSSProperties;
    const [x, y, w, h] = box;
    return <g key={key} style={style}><g className="pc-part">{node}</g>{!still && <rect className="pc-ring" x={x - 3} y={y - 3} width={w + 6} height={h + 6} rx="8" fill="none" stroke={LIT} strokeWidth="2.5" />}</g>;
  };
  // On a desk the tower is one thing: a click anywhere on it means the PC.
  const slot = (place: SlotId, box: [number, number, number, number], node: ReactNode, full = has(place)) => {
    const [x, y, w, h] = box, id = desk && isInside(place) ? 'pc' : place, filled = full || (desk && isInside(place));
    return (
      <g data-slot={place} className={cn(onSlot && 'pc-slot', active === id && 'is-active')} onClick={onSlot && ((e) => { e.stopPropagation(); onSlot(id); })}>
        <rect x={x} y={y} width={w} height={h} fill="transparent" />
        {!filled && onSlot && <rect className="pc-ghost" x={x} y={y} width={w} height={h} rx="7" strokeWidth="1.5" />}
        {node}
      </g>
    );
  };

  const caseBody = (
    <g>
      <rect x="56" y="44" width="372" height="446" rx="20" fill={ref('shell')} stroke="#6b6d80" strokeWidth="1.5" />
      <rect x="74" y="62" width="318" height="410" rx="12" fill="#111219" stroke="#000" strokeOpacity="0.6" />
      <rect className="pc-glow" x="74" y="62" width="318" height="410" rx="12" fill={ref('inner')} />
      <rect x="402" y="78" width="4" height="376" rx="2" fill="#2b2c39" />
      <rect className="pc-light" x="402" y="78" width="4" height="376" rx="2" fill={LIT} />
      <circle cx="416" cy="66" r="5" fill="#14151c" stroke="#8a8c9c" /><circle className="pc-light" cx="416" cy="66" r="2.4" fill={LIT} />
      <rect x="84" y="490" width="44" height="9" rx="3" fill="#2b2c39" /><rect x="356" y="490" width="44" height="9" rx="3" fill="#2b2c39" />
      {[120, 198, 276].map((y) => <Fan key={y} x={356} y={y} r={29} light />)}
      <path d="M74 350 H392 V460 a12 12 0 0 1 -12 12 H86 a12 12 0 0 1 -12 -12 Z" fill="#1c1d27" />
      <path d="M74 350 H392" stroke="#5b5d70" />
    </g>
  );
  const board = (
    <g>
      <rect x="92" y="78" width="226" height="258" rx="6" fill={ref('board')} stroke="#6b6d80" />
      <g fill="none" stroke="#7a7c90" strokeOpacity="0.55" strokeWidth="1.2"><path d="M212 130 H236" /><path d="M212 142 H236" /><path d="M212 154 H236" /><path d="M166 184 V226" /><path d="M178 184 V226" /><path d="M190 184 V226" /><path d="M104 204 H140 L152 192" /><path d="M250 214 V306 H226" /><path d="M264 214 V318 H200" /></g>
      <g fill="none" stroke={LIT} strokeWidth="2"><path className="pc-trace" d="M212 142 H236" /><path className="pc-trace" d="M178 184 V230" /><path className="pc-trace" d="M250 214 V306 H200" /></g>
      <rect x="92" y="88" width="20" height="92" rx="3" fill="#8a8c9c" />{[96, 112, 128, 144, 160].map((y) => <rect key={y} x="95" y={y} width="13" height="9" rx="1.5" fill="#14151c" />)}
      <rect x="146" y="120" width="64" height="64" rx="4" fill="#23242f" stroke="#8a8c9c" /><rect x="156" y="130" width="44" height="44" rx="2" fill="none" stroke={GOLD} strokeOpacity="0.8" strokeDasharray="2 3" />
      {[0, 1, 2, 3].map((i) => <rect key={i} x={240 + i * 17} y="100" width="10" height="110" rx="2" fill="#14151c" stroke="#7a7c90" strokeWidth="0.8" />)}
      <rect x="122" y="246" width="160" height="8" rx="2" fill="#14151c" stroke="#7a7c90" strokeWidth="0.8" /><rect x="122" y="306" width="100" height="7" rx="2" fill="#14151c" stroke="#7a7c90" strokeWidth="0.8" />
      <rect x="262" y="292" width="42" height="32" rx="4" fill="#5b5d70" />
      {[120, 132, 144, 156].map((x) => <circle key={x} cx={x} cy="100" r="4" fill="#8a8c9c" />)}
      {[[98, 84], [312, 84], [98, 330], [312, 330]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="2.6" fill={GOLD} />)}
    </g>
  );
  const cpu = (
    <g><rect x="152" y="126" width="52" height="52" rx="3" fill="#3a6152" /><rect x="157" y="131" width="42" height="42" rx="4" fill={ref('metal')} stroke="#fff" strokeOpacity="0.7" strokeWidth="0.8" /><path d="M164 142 H190 M164 149 H184 M164 162 H176" stroke="#424453" strokeWidth="2" strokeLinecap="round" /><path d="M152 178 l6 0 l-6 -6 Z" fill={GOLD} /></g>
  );
  const cooler = <g><rect x="136" y="110" width="84" height="84" rx="12" fill="#2b2c39" stroke="#8a8c9c" />{[118, 126, 134, 142, 150, 158, 166, 174, 182].map((y) => <path key={y} d={`M140 ${y} H216`} stroke="#5b5d70" />)}<Fan x={178} y={152} r={38} light /></g>;
  const stick = (i: number) => <g><rect x={239 + i * 17} y="96" width="12" height="118" rx="2.5" fill={ref('metal')} />{[108, 130, 152, 174].map((y) => <rect key={y} x={241.5 + i * 17} y={y} width="7" height="15" rx="1" fill="#424453" />)}<rect x={239 + i * 17} y="96" width="12" height="7" rx="2.5" fill="#fff" fillOpacity="0.35" /><rect className="pc-light pc-ram-light" style={{ '--n': i } as CSSProperties} x={239 + i * 17} y="96" width="12" height="7" rx="2.5" fill={LIT} /></g>;
  const gpu = (
    <g><rect x="92" y="226" width="7" height="72" rx="1.5" fill="#8a8c9c" /><rect x="98" y="232" width="222" height="62" rx="8" fill={ref('metal')} /><path d="M98 240 a8 8 0 0 1 8 -8 H312 a8 8 0 0 1 8 8 V244 H98 Z" fill="#fff" fillOpacity="0.4" /><Fan x={146} y={266} r={24} /><Fan x={209} y={266} r={24} /><Fan x={272} y={266} r={24} /><rect className="pc-light" x="110" y="234.5" width="198" height="2.6" rx="1.3" fill={LIT} /></g>
  );
  const psu = (
    <g><rect x="88" y="364" width="148" height="96" rx="6" fill="#30313f" stroke="#8a8c9c" /><circle cx="140" cy="412" r="38" fill="#14151c" stroke="#5b5d70" />{[10, 19, 28].map((r) => <circle key={r} cx="140" cy="412" r={r} fill="none" stroke="#8a8c9c" strokeWidth="2" />)}<path d="M102 412 H178 M140 374 V450" stroke="#8a8c9c" strokeWidth="2" /><rect x="190" y="378" width="36" height="22" rx="3" fill="#14151c" stroke="#8a8c9c" /><path d="M210 382 l-6 8 h5 l-2 7 l7 -9 h-5 Z" className="pc-light" fill={LIT} /><rect x="190" y="410" width="36" height="6" rx="2" fill={GOLD} /><rect x="190" y="422" width="36" height="6" rx="2" fill="#5b5d70" /><rect x="190" y="434" width="36" height="6" rx="2" fill="#5b5d70" /></g>
  );
  const drive = (i: number) => { const y = 364 + i * 33; return <g><rect x="250" y={y} width="130" height="28" rx="4" fill={ref('metal')} /><rect x="258" y={y + 6} width="54" height="16" rx="2" fill="#424453" /><path d={`M264 ${y + 12} H296 M264 ${y + 17} H284`} stroke={METAL} strokeWidth="1.6" strokeLinecap="round" /><circle cx="368" cy={y + 14} r="3" fill="#14151c" /><circle className="pc-light" cx="368" cy={y + 14} r="3" fill={LIT} /></g>; };

  const arm = of('extra').some((p) => ARM.test(p.name));
  const monitors = of('monitor').slice(0, 2);
  const screens: [number, number, number, number][] = monitors.length > 1 ? [[468, 150, 196, 128], [676, 150, 196, 128]] : [[492, 92, 356, 216]];
  const screen = ([x, y, w, h]: [number, number, number, number], first: boolean) => {
    const cx = x + w / 2, foot = 486, size = Math.min(w * 0.095, (w * 1.45) / Math.max(label.length, 9));
    return (
      <g>
        {arm ? <><rect x={cx - 6} y={y + h - 4} width="12" height={foot - y - h} fill="#5b5d70" /><rect x={cx - 6} y={y + h - 4} width="4" height={foot - y - h} fill="#8a8c9c" /><circle cx={cx} cy={y + h + 26} r="11" fill="#30313f" stroke="#8a8c9c" strokeWidth="2" /><circle cx={cx} cy={y + h + 26} r="3.5" fill={METAL} /><rect x={cx - 24} y={foot - 10} width="48" height="9" rx="3" fill="#8a8c9c" /><rect x={cx - 17} y={foot - 16} width="34" height="7" rx="2" fill="#5b5d70" /></>
          : <><path d={`M${cx - 9} ${y + h} H${cx + 9} L${cx + 13} ${foot - 8} H${cx - 13} Z`} fill={ref('metal')} /><ellipse cx={cx} cy={foot - 4} rx={w * 0.2} ry="9" fill="#5b5d70" /><ellipse cx={cx} cy={foot - 7} rx={w * 0.2} ry="8" fill={METAL} /></>}
        <rect x={x} y={y} width={w} height={h} rx="12" fill="#0b0b10" stroke="#8a8c9c" strokeWidth="2" /><rect x={x + 8} y={y + 8} width={w - 16} height={h - 16} rx="6" fill="#16171f" />
        <g className="pc-boot" opacity={on ? 1 : 0}><rect x={x + 8} y={y + 8} width={w - 16} height={h - 16} rx="6" fill={ref('screen')} /></g>
        {on && <g className="pc-bar-box"><rect x={cx - w * 0.17} y={y + h / 2 - 2} width={w * 0.34} height="4" rx="2" fill="#fff" fillOpacity="0.2" /><rect className="pc-bar" x={cx - w * 0.17} y={y + h / 2 - 2} width={w * 0.34} height="4" rx="2" fill={LIT} /></g>}
        {first && label && <g className={on ? 'pc-hello' : undefined}><text x={cx} y={y + h / 2 + size * 0.3} textAnchor="middle" fontSize={size} fontWeight="650" fill={on ? '#fff' : '#8a8c9c'}>{label.length > 26 ? `${label.slice(0, 25)}…` : label}</text>{on && <><rect x={cx - 14} y={y + h / 2 + size * 0.72} width="28" height="3" rx="1.5" fill={LIT} />{tag && <text x={cx} y={y + h / 2 + size * 0.72 + 21} textAnchor="middle" fontSize={Math.max(10, size * 0.38)} fill={METAL}>{tag}</text>}</>}</g>}
      </g>
    );
  };
  // The deck is wider at the front, so each row of keys is a little wider than the one behind it.
  const keys = Array.from({ length: 4 }, (_, r) => Array.from({ length: 13 }, (_, c) => { const y = 473 + r * 7.6, left = 92 - r * 5.6, w = (304 + r * 11.2) / 13; return { n: r + c, x: left + c * w + 1.2, y, w: w - 2.4 }; })).flat();
  const words = monitors.length ? '' : label, size = Math.min(30, 440 / Math.max(words.length, 9));
  const laptop = (
    <g>
      <ellipse cx="244" cy="524" rx="212" ry="9" fill="#000" opacity="0.45" /><ellipse className="pc-glow" cx="244" cy="520" rx="260" ry="34" fill={ref('halo')} />
      <g className="lap-lid">
        <rect x="84" y="262" width="320" height="206" rx="12" fill="#0b0b10" stroke="#8a8c9c" strokeWidth="2" /><rect x="93" y="273" width="302" height="184" rx="4" fill="#16171f" />
        <g className="pc-boot" opacity={on ? 1 : 0}>
          <clipPath id={`${uid}-lap`}><rect x="93" y="273" width="302" height="184" rx="4" /></clipPath>
          <g clipPath={`url(#${uid}-lap)`}><rect x="93" y="273" width="302" height="184" fill={ref('screen')} />
            <path className="lap-wave" d="M-207 420 Q-132 380 -57 420 T93 420 T243 420 T393 420 T543 420 V470 H-207 Z" fill={LIT} fillOpacity="0.32" /><path className="lap-wave lap-slow" d="M-207 434 Q-132 404 -57 434 T93 434 T243 434 T393 434 T543 434 V470 H-207 Z" fill={LIT} fillOpacity="0.55" /></g>
        </g>
        {on && <g className="pc-bar-box"><rect x="194" y="363" width="100" height="4" rx="2" fill="#fff" fillOpacity="0.2" /><rect className="pc-bar" x="194" y="363" width="100" height="4" rx="2" fill={LIT} /></g>}
        {words && <g className={on ? 'pc-hello' : undefined}><text x="244" y={356 + size * 0.3} textAnchor="middle" fontSize={size} fontWeight="650" fill={on ? '#fff' : '#8a8c9c'}>{short(words, 26)}</text>{on && tag && <text x="244" y={356 + size * 0.3 + 22} textAnchor="middle" fontSize="13" fill={METAL}>{short(tag, 30)}</text>}</g>}
        <circle cx="244" cy="267.5" r="2" fill="#424453" /><circle className="pc-light" cx="244" cy="267.5" r="1.4" fill={LIT} />
      </g>
      <path d="M80 468 H408 L434 518 a4 4 0 0 1 -4 5 H58 a4 4 0 0 1 -4 -5 Z" fill={ref('metal')} /><path d="M54 519 H434 V522 a6 6 0 0 1 -6 6 H60 a6 6 0 0 1 -6 -6 Z" fill="#8a8c9c" />
      <rect x="120" y="465" width="248" height="5" rx="2.5" fill="#424453" />
      {keys.map((k) => <rect key={`${k.x}`} x={k.x} y={k.y} width={k.w} height="5.6" rx="1.2" fill={SLATE} />)}
      {keys.map((k) => <rect key={`${k.x}l`} className="pc-light lap-key" style={{ '--n': k.n } as CSSProperties} x={k.x} y={k.y} width={k.w} height="5.6" rx="1.2" fill={LIT} fillOpacity="0.85" />)}
      <path d="M206 505.5 H282 L285 515.5 H203 Z" fill="#8a8c9c" fillOpacity="0.55" />
      <path className="lap-top" d="M80 466 H408 L434 518 a4 4 0 0 1 -4 5 H58 a4 4 0 0 1 -4 -5 Z" fill={ref('metal')} />
    </g>
  );
  const extras = of('extra');
  const pick = (r: RegExp) => extras.find((p) => r.test(p.name));
  const webcam = pick(/webcam/i), headset = pick(/head(phone|set)|earphone/i), speaker = pick(/speaker|soundbar/i);
  const phone = pick(/phone(?!s)|mobile(?!.*charger)|ipad|tablet|galaxy|redmi|oneplus|pixel/i) ?? extras.find((p) => /phone|ipad|tablet/i.test(p.type ?? '') && !/charger/i.test(p.type ?? ''));
  const rest = extras.filter((p) => p !== webcam && p !== headset && p !== speaker && p !== phone && !(arm && monitors.length && ARM.test(p.name)));
  const lap = desk ? of('laptop')[0] : undefined;
  const alone = Boolean(lap) && !onSlot && !monitors.length && !has('keyboard') && !has('mouse') && !extras.length;
  // Things that sit on a screen go to the laptop's when there is no monitor.
  const places = lap && !monitors.length ? [[84, 262, 320, 204]] : screens;
  const [mx, my, mw] = places[0], last = places[places.length - 1];

  return (
    <svg viewBox={desk ? '0 0 900 560' : still ? '-152 16 788 532' : '-236 14 956 534'} role="img" aria-label={label ? `Drawing of ${label}` : desk ? 'Drawing of the workstation' : 'Drawing of the PC'} className={cn('pc-scene block h-auto w-full select-none', on && 'pc-on', still && 'pc-still', className)}>
      <defs>
        <linearGradient id={`${uid}-shell`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#565869" /><stop offset="0.5" stopColor="#333442" /><stop offset="1" stopColor="#23242f" /></linearGradient>
        <linearGradient id={`${uid}-board`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#4d4f61" /><stop offset="1" stopColor="#30313f" /></linearGradient>
        <linearGradient id={`${uid}-metal`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#f2f2f4" /><stop offset="1" stopColor="#a9abb8" /></linearGradient>
        <linearGradient id={`${uid}-screen`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#565869" /><stop offset="1" stopColor="#14151c" /></linearGradient>
        <radialGradient id={`${uid}-inner`} cx="0.75" cy="0.35" r="0.9"><stop stopColor={LIT} stopOpacity="0.34" /><stop offset="1" stopColor={LIT} stopOpacity="0" /></radialGradient>
        <radialGradient id={`${uid}-halo`}><stop stopColor={LIT} stopOpacity="0.3" /><stop offset="1" stopColor={LIT} stopOpacity="0" /></radialGradient>
        <linearGradient id={`${uid}-desk`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#3a3b49" /><stop offset="1" stopColor="#1c1d27" /></linearGradient>
        <linearGradient id={`${uid}-glass`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff" stopOpacity="0.13" /><stop offset="0.35" stopColor="#fff" stopOpacity="0" /></linearGradient>
      </defs>
      <ellipse className="pc-glow" cx="250" cy="270" rx="330" ry="290" fill={ref('halo')} />
      {desk ? <><path d="M26 482 H874 L900 540 H0 Z" fill={ref('desk')} /><path d="M0 540 H900 V548 H0 Z" fill="#111219" /></>
        : <><path d="M-60 482 H544 L590 534 H-106 Z" fill={ref('desk')} /><path d="M-106 534 H590 V541 H-106 Z" fill="#111219" /></>}
      {!(lap || (desk && computer === 'laptop')) && <ellipse cx="242" cy="500" rx="200" ry="12" fill="#000" opacity="0.4" />}

      {desk && !lap && computer !== 'laptop' && slot('pc', [56, 44, 372, 446], null, tower)}
      {desk && (lap || (computer === 'laptop' && !tower)) && slot('laptop', [84, 262, 320, 258], lap && part(lap.key, 'laptop', [70, 262, 348, 262], <g className={cn('lap', alone && 'lap-alone', !on && !onSlot && 'lap-shut')}>{laptop}</g>), Boolean(lap))}
      {slot('case', [56, 44, 372, 446], (shell ? [{ key: of('pc')[0]?.key ?? 'drawn-case' }] : of('case')).map((p) => part(p.key, 'case', [56, 44, 372, 446], caseBody)), shell || has('case'))}
      {slot('board', [92, 78, 226, 258], (inside('board') || shell) && part(of('board')[0]?.key ?? 'fitted-board', 'board', [92, 78, 226, 258], board), inside('board') || shell)}
      {slot('ram', [236, 94, 70, 122], (has('ram') ? of('ram') : whole ? [{ key: 'fitted-ram' }] : []).slice(0, 4).map((p, i) => part(p.key, 'ram', [239 + i * 17, 96, 12, 118], stick(i))), inside('ram'))}
      {slot('cpu', [146, 120, 64, 64], inside('cpu') && part(of('cpu')[0]?.key ?? 'fitted-cpu', 'cpu', [152, 126, 52, 52], cpu), inside('cpu'))}
      {/* Until the processor is in, the cooler's outline waits above it. */}
      {slot('cooler', inside('cpu') && !inside('cooler') ? [136, 110, 84, 84] : [120, 86, 40, 24], inside('cooler') && part(of('cooler')[0]?.key ?? 'fitted-cooler', 'cooler', [136, 110, 84, 84], cooler), inside('cooler') || !inside('cpu'))}
      {slot('gpu', [94, 228, 226, 68], of('gpu').map((p) => part(p.key, 'gpu', [94, 228, 226, 70], gpu)))}
      {slot('psu', [88, 364, 148, 96], inside('psu') && part(of('psu')[0]?.key ?? 'fitted-psu', 'psu', [88, 364, 148, 96], psu), inside('psu'))}
      {slot('storage', [250, 364, 130, 94], (has('storage') ? of('storage') : whole ? [{ key: 'fitted-storage' }] : []).slice(0, 3).map((p, i) => part(p.key, 'storage', [250, 364 + i * 33, 130, 28], drive(i))), inside('storage'))}
      {tower && <path d="M74 74 a12 12 0 0 1 12 -12 H380 a12 12 0 0 1 12 12 V460 a12 12 0 0 1 -12 12 H86 a12 12 0 0 1 -12 -12 Z" fill={ref('glass')} pointerEvents="none" />}

      {desk && <>
      {slot('monitor', monitors.length > 1 ? [468, 150, 404, 128] : screens[0], monitors.map((p, i) => part(p.key, 'monitor', screens[i], screen(screens[i], i === 0))))}
      {slot('keyboard', [548, 498, 210, 28], of('keyboard').slice(0, 1).map((p) => part(p.key, 'keyboard', [548, 498, 210, 28], <g><path d="M556 498 H750 L762 526 H544 Z" fill={METAL} /><path d="M544 526 H762 V530 H544 Z" fill="#8a8c9c" />{[0, 1, 2].map((r) => Array.from({ length: 13 }, (_, c) => <rect key={`${r}-${c}`} x={560 + c * 14.4 - r * 2.4 + (c - 6) * r * 0.45} y={501.5 + r * 7} width="11.5" height="5" rx="1.2" fill={SLATE} />))}<rect x="606" y="521.6" width="94" height="3.4" rx="1.2" fill={SLATE} /></g>)))}
      {slot('mouse', [784, 498, 32, 28], of('mouse').slice(0, 1).map((p) => part(p.key, 'mouse', [784, 498, 32, 28], <g><path d="M790 527 c-8 0 -7 -28 10 -28 s18 28 10 28 Z" fill={METAL} /><path d="M800 499 V511" stroke={SLATE} strokeWidth="1.4" /><rect className="pc-light" x="798.4" y="503" width="3.2" height="6" rx="1.6" fill={LIT} /></g>)))}
      {extras.length > 0 && <g data-slot="extra" className={cn(onSlot && 'pc-slot')} onClick={onSlot && (() => onSlot('extra'))}>
        {webcam && part(webcam.key, 'extra', [mx + mw / 2 - 18, my - 16, 36, 16], <g><rect x={mx + mw / 2 - 18} y={my - 15} width="36" height="14" rx="7" fill="#30313f" stroke="#8a8c9c" /><circle cx={mx + mw / 2} cy={my - 8} r="4" fill="#0b0b10" stroke={METAL} /><circle className="pc-light" cx={mx + mw / 2 + 11} cy={my - 8} r="1.6" fill={LIT} /></g>)}
        {speaker && part(speaker.key, 'extra', [440, 424, 34, 62], <g transform={lap ? 'translate(16 0)' : undefined}><rect x="440" y="424" width="34" height="62" rx="7" fill="#30313f" stroke="#8a8c9c" /><circle cx="457" cy="463" r="11" fill="#14151c" stroke={METAL} strokeWidth="2" /><circle cx="457" cy="441" r="5.5" fill="#14151c" stroke={METAL} strokeWidth="1.6" /></g>)}
        {headset && part(headset.key, 'extra', [last[0] + last[2] - 26, last[1] - 14, 44, 58], <g fill="none"><path d={`M${last[0] + last[2] - 22} ${last[1] + 26} v-14 a18 18 0 0 1 36 0 v14`} stroke={METAL} strokeWidth="5" /><rect x={last[0] + last[2] - 28} y={last[1] + 20} width="12" height="24" rx="5" fill="#5b5d70" /><rect x={last[0] + last[2] + 8} y={last[1] + 20} width="12" height="24" rx="5" fill="#5b5d70" /></g>)}
        {phone && part(phone.key, 'extra', [482, 502, 44, 26], <g><path d="M490 502 H516 a4 4 0 0 1 4 3 L526 524 a4 4 0 0 1 -4 5 H486 a4 4 0 0 1 -4 -5 L486 505 a4 4 0 0 1 4 -3 Z" fill="#14151c" stroke="#8a8c9c" strokeWidth="1.4" /><path d="M491 505.5 H515 L521 525 H487 Z" fill={SLATE} /><path className="pc-light" d="M491 505.5 H515 L521 525 H487 Z" fill={LIT} fillOpacity="0.55" /></g>)}
        {rest.length > 0 && part(rest[0].key, 'extra', [834, 444, 42, 40], <g><path d="M834 454 L855 444 L876 454 V476 L855 486 L834 476 Z" fill="#8a8c9c" /><path d="M834 454 L855 464 L876 454 L855 444 Z" fill={METAL} /><path d="M855 464 V486" stroke={SLATE} /></g>)}
        {rest.length > 1 && <g><circle cx="878" cy="444" r="10" fill={LIT} /><text x="878" y="448" textAnchor="middle" fontSize="11" fontWeight="700" fill="#000">{rest.length}</text></g>}
      </g>}
      </>}
      {!desk && !still && <g className="pc-notes" pointerEvents="none">{NOTES.filter((n) => has(n.slot)).map(({ slot: id, at: [x, y], y: line, left }) => {
        const list = of(id), end = left ? 36 : 448, text = left ? 26 : 458;
        return (
          <g key={`${id}-${list[0].key}`} className="pc-note" style={{ '--delay': `${stagger ? order.indexOf(list[0].key) * 130 + 500 : 500}ms` } as CSSProperties}>
            <path d={y === line ? `M${x} ${y} H${end}` : `M${x} ${y} L${left ? 60 : 432} ${line} H${end}`} fill="none" stroke={METAL} strokeOpacity="0.45" /><circle cx={x} cy={y} r="3.2" fill={LIT} />
            <text x={text} y={line - 3} textAnchor={left ? 'end' : 'start'} fontSize="12" fill="#a9abb8">{slotOf(id).label}</text>
            <text x={text} y={line + 14} textAnchor={left ? 'end' : 'start'} fontSize="15" fontWeight="600" fill="#fff">{short(`${list.length > 1 ? `${list.length} × ` : ''}${list[0].name}`, 30)}</text>
          </g>);
      })}</g>}
      {!desk && label && <g><rect x="112" y="506" width="260" height="22" rx="4" fill="#111219" stroke="#6b6d80" strokeOpacity="0.6" /><rect className="pc-light" x="112" y="526" width="260" height="2" rx="1" fill={LIT} /><text x="242" y="521.5" textAnchor="middle" fontSize="13" fontWeight="650" fill={on ? '#fff' : METAL}>{short(label, 24)}{tag && <tspan fontWeight="400" fill="#a9abb8">{`  ${tag}`}</tspan>}</text></g>}
    </svg>
  );
}
