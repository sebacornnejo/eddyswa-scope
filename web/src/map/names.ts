/** Siglas y nombres sobre el mapa: van encima de todo, con borde oscuro, y cada uno busca el lugar donde menos trayectorias tapa. */
import type { Curve } from '../data/front';
import type { Projection } from '../lib/geo';
import type { Rect } from './lens';

/** Qué partes del mapa están ocupadas por trayectorias o frentes, en celdas de CELL px. */
const CELL = 4;
export class Busy {
  private n: number;
  private on: Uint8Array;
  constructor(private p: Projection) {
    this.n = Math.ceil((2 * p.r) / CELL) + 1;
    this.on = new Uint8Array(this.n * this.n);
  }
  add(x: number, y: number, weight = 2): void {
    const [i, j] = [Math.floor((x - this.p.cx + this.p.r) / CELL), Math.floor((y - this.p.cy + this.p.r) / CELL)];
    if (i >= 0 && j >= 0 && i < this.n && j < this.n) this.on[j * this.n + i] = Math.max(weight, this.on[j * this.n + i]!);
  }
  /** Una línea entera, no solo sus puntos. */
  line(pts: { x: number; y: number }[], weight: number): void {
    for (let k = 1; k < pts.length; k++) {
      const [a, b] = [pts[k - 1]!, pts[k]!];
      const m = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / CELL));
      for (let q = 0; q <= m; q++) this.add(a.x + ((b.x - a.x) * q) / m, a.y + ((b.y - a.y) * q) / m, weight);
    }
  }
  cost(r: Rect): number {
    const at = (v: number, c: number) => Math.max(0, Math.min(this.n - 1, Math.floor((v - c + this.p.r) / CELL)));
    let s = 0;
    for (let j = at(r[1], this.p.cy); j <= at(r[3], this.p.cy); j++) for (let i = at(r[0], this.p.cx); i <= at(r[2], this.p.cx); i++) s += this.on[j * this.n + i]!;
    return s;
  }
}

export const hits = (a: Rect, b: Rect): boolean => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
export const within = (p: Projection, r: Rect, m: number): boolean => [r[0], r[2]].every((x) => [r[1], r[3]].every((y) => Math.hypot(x - p.cx, y - p.cy) < p.r - m));

/** Un nombre ya ubicado: el punto del mapa al que pertenece y cuánto se corre de él, así acompaña al mapa mientras se mueve. */
export interface Spot {
  text: string;
  size: number;
  lon: number;
  lat: number;
  dx: number;
  dy: number;
}
interface Option extends Spot {
  /** lo que cuesta este lugar aunque esté libre */
  extra: number;
}

const half = (s: { text: string; size: number }): [number, number] => [s.text.length * s.size * 0.3 + 3, s.size * 0.6 + 2];
export function box(p: Projection, s: Spot): Rect {
  const [q, [w, h]] = [p.point(s.lon, s.lat), half(s)];
  return [q.x + s.dx - w, q.y + s.dy - h, q.x + s.dx + w, q.y + s.dy + h];
}

function best(p: Projection, busy: Busy, used: Rect[], list: Option[]): Spot | null {
  let [r, least]: [Spot | null, number] = [null, Infinity];
  for (const s of list) {
    const b = box(p, s);
    if (!within(p, b, 3) || used.some((u) => hits(u, b))) continue;
    const c = busy.cost(b) + s.extra;
    if (c < least) [r, least] = [s, c];
  }
  if (r) used.push(box(p, r));
  return r;
}

const inZone = (z: [number, number][], x: number, y: number): boolean => {
  let r = false;
  for (let i = 0, j = z.length - 1; i < z.length; j = i++) {
    const [[x0, y0], [x1, y1]] = [z[i]!, z[j]!];
    if (y0 > y !== y1 > y && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0) r = !r;
  }
  return r;
};

/** La sigla de la Confluencia, adentro de la zona; las de los frentes, al lado de su línea. */
export function settle(p: Projection, busy: Busy, taken: Rect[], zone: [number, number][], fronts: [Curve, Curve] | null, title: string, names: [string, string]): Spot[] {
  const used = [...taken];
  const r: (Spot | null)[] = [];
  if (zone.length) {
    const size = p.r > 200 ? 15 : 12;
    const [xs, ys] = [zone.map((q) => q[0]), zone.map((q) => q[1])];
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const list: Option[] = [];
    for (let i = 1; i < 12; i++)
      for (let j = 1; j < 16; j++) {
        const [lon, lat] = [x0 + ((x1 - x0) * i) / 12, y0 + ((y1 - y0) * j) / 16];
        if (inZone(zone, lon, lat)) list.push({ text: title, size, lon, lat, dx: 0, dy: 0, extra: 14 * Math.hypot(i / 6 - 1, j / 8 - 1) });
      }
    r.push(best(p, busy, used, list));
  }
  fronts?.forEach((c, k) => {
    const s = { text: names[k]!, size: p.r > 200 ? 12 : 11 };
    const [w, h] = half(s);
    const list: Option[] = [];
    // cerca de una punta se entiende mejor de qué línea es
    for (let i = 0; i < c.length; i += 2)
      for (const [dx, dy] of [[0, -h - 4], [0, h + 4], [w + 5, 0], [-w - 5, 0]] as const) list.push({ ...s, lon: c[i]![0], lat: c[i]![1], dx, dy, extra: 10 * Math.min(i, c.length - 1 - i) / c.length });
    r.push(best(p, busy, used, list));
  });
  return r.filter((s) => s !== null);
}

export function drawNames(ctx: CanvasRenderingContext2D, p: Projection, spots: Spot[]): Rect[] {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  return spots.map((s) => {
    const q = p.point(s.lon, s.lat);
    ctx.font = `700 ${s.size}px 'Fira Code', monospace`;
    ctx.strokeStyle = 'rgba(10,10,16,0.9)';
    ctx.lineWidth = 4;
    ctx.strokeText(s.text, q.x + s.dx, q.y + s.dy);
    ctx.fillStyle = '#e4e4ec';
    ctx.fillText(s.text, q.x + s.dx, q.y + s.dy);
    return box(p, s);
  });
}
