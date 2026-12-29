import {
  AppWindow,
  BatteryCharging,
  Cable,
  Camera,
  Cctv,
  CircuitBoard,
  Cpu,
  Fan,
  Headphones,
  HardDrive,
  Keyboard,
  Laptop,
  MemoryStick,
  Mic,
  Monitor,
  Mouse,
  Package,
  PcCase,
  Phone,
  Plug,
  Printer,
  Projector,
  Router,
  Server,
  Smartphone,
  Speaker,
  Tablet,
  Tv,
  Usb,
  Watch,
  Webcam,
  type LucideIcon,
} from 'lucide-react';

const SPELT: Record<string, string> = {
  ipad: 'iPad',
  cctv: 'CCTV',
  ups: 'UPS',
  ssd: 'SSD',
  ram: 'RAM',
  tv: 'TV',
  pc: 'PC',
  it: 'IT',
};

/** Sentence case for stored values: "IN_USE" becomes "In use", "Desktop pc" becomes "Desktop PC". */
export function sentence(value?: string | null) {
  if (!value) return '';
  return value
    .replace(/[_\s]+/g, ' ')
    .trim()
    .split(' ')
    .map(
      (w, i) =>
        SPELT[w.toLowerCase()] ??
        (/^[A-Z0-9]*\d[A-Z0-9]*$/.test(w) || /[a-z][A-Z]/.test(w)
          ? w
          : i
            ? w.toLowerCase()
            : w[0].toUpperCase() + w.slice(1).toLowerCase()),
    )
    .join(' ');
}
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const day = (d?: string | null) =>
  d
    ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : '—';
export const rupees = (n?: number | null) =>
  n === null || n === undefined ? '—' : `₹${Math.round(n).toLocaleString('en-IN')}`;
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const initials = (name: string) => {
  const p = name.trim().split(/\s+/);
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
};

// Order matters: "laptop charger" is a charger, "monitor stand" is a monitor accessory.
const ICONS: [RegExp, LucideIcon][] = [
  [/power ?bank|\bups\b|battery/i, BatteryCharging],
  [/charger|adapter|power supply|\bsmps\b/i, Plug],
  [/pen ?drive|flash drive|\busb hub\b|dongle/i, Usb],
  [/cable|wire\b|\bcord\b/i, Cable],
  [/\bssd\b|\bhdd\b|hard ?(disk|drive)|nvme|storage/i, HardDrive],
  [/\bram\b|memory|\bddr\d?\b/i, MemoryStick],
  [/graphics|\bgpu\b|motherboard/i, CircuitBoard],
  [/processor|\bcpu\b/i, Cpu],
  [/cooler|\bfan\b/i, Fan],
  [/keyboard/i, Keyboard],
  [/mouse|mice/i, Mouse],
  [/webcam/i, Webcam],
  [/cctv|security camera/i, Cctv],
  [/headphone|headset|earphone|earbud|airpod/i, Headphones],
  [/microphone|\bmic\b/i, Mic],
  [/speaker|soundbar/i, Speaker],
  [/projector/i, Projector],
  [/printer|scanner/i, Printer],
  [/camera/i, Camera],
  [/router|switch\b|wi-?fi|access point/i, Router],
  [/server|\bnvr\b|\bnas\b/i, Server],
  [/\btv\b|television/i, Tv],
  [/laptop|macbook|notebook|thinkpad|ideapad|latitude|elitebook|vivobook/i, Laptop],
  [/monitor|display/i, Monitor],
  [/ipad|tablet/i, Tablet],
  [/landline|ip phone|desk phone/i, Phone],
  [/phone|mobile/i, Smartphone],
  [/watch/i, Watch],
  [/desktop|computer|\bpc\b|workstation|\bcpu cabinet\b/i, PcCase],
  [/software|\bapps?\b/i, AppWindow],
];
export const typeIcon = (type?: string | null): LucideIcon =>
  ICONS.find(([r]) => r.test(type ?? ''))?.[1] ?? Package;
/** The name is more exact than the category: a projector filed under Camera still shows a projector. */
export const itemIcon = (name?: string | null, type?: string | null): LucideIcon =>
  ICONS.find(([r]) => r.test(name ?? ''))?.[1] ?? typeIcon(type);
