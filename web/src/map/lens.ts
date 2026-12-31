/** El mapa redondo: fondo, trayectorias y remolinos en movimiento. Solo dibuja; no guarda estado propio. */
import { COLORS, NEVER, type Kind, type Tracks } from '../contract';
import type { Curve } from '../data/front';
import type { Projection } from '../lib/geo';
import { unit } from '../lib/geo';
import { trace, type Basemap } from './basemap';

const INK = { sea: '#0a0a10', d1000: '#0e0e16', d3000: '#12121c', d5000: '#171724', land: '#000', coast: '#8b8b98', grid: 'rgba(255,255,255,0.10)', text: '#b4b4be' };

export function clip(ctx: CanvasRenderingContext2D, p: Projection): void {
  ctx.beginPath();
  ctx.arc(p.cx, p.cy, p.r, 0, 2 * Math.PI);
  ctx.clip();
}

function line(ctx: CanvasRenderingContext2D, p: Projection, pts: [number, number][]): void {
  const v = [0, 0, 0];
  const at = { x: 0, y: 0 };
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    unit(x, y, v, 0);
    p.put(v, 0, at);
    if (i) ctx.lineTo(at.x, at.y);
    else ctx.moveTo(at.x, at.y);
  });
}

/** Lugares de referencia: [lon, lat, nombre, lado del punto]. Sin lado es un nombre suelto. */
export type Place = [number, number, string, ('l' | 'r')?];

/** Color de los frentes: ni el de los remolinos ni el de la zona. */
export const FRONT = '#a98bff';

/** Rectángulo en pantalla: izquierda, arriba, derecha, abajo. */
export type Rect = [number, number, number, number];

/** Los dos frentes del año, con su nombre al este de donde chocan. Devuelve lo que ocupan los nombres. */
function drawFronts(ctx: CanvasRenderingContext2D, p: Projection, fronts: [Curve, Curve], names: [string, string]): Rect[] {
  ctx.strokeStyle = FRONT;
  ctx.lineWidth = 1.3;
  ctx.globalAlpha = 0.85;
  for (const c of fronts) {
    line(ctx, p, c);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (p.r < 200) return [];
  ctx.fillStyle = FRONT;
  ctx.textAlign = 'center';
  return fronts.flatMap((c, i): Rect[] => {
    const w = ctx.measureText(names[i]!).width / 2;
    // el lugar más cercano a 43°O donde el nombre entra entero, sin llegar a los números de la grilla
    const q = c.map(([x, y]) => ({ d: Math.abs(x + 43), ...p.point(x, y) })).filter((a) => a.d < 6 && a.x + w < p.cx + p.r * 0.76 && [-w, w].every((m) => Math.hypot(a.x + m - p.cx, a.y - p.cy) < p.r - 12)).sort((a, b) => a.d - b.d)[0];
    // el Subantártico lleva el nombre por debajo y el de Brasil por encima: así no se tocan aunque vayan juntos
    if (!q) return [];
    const y = q.y + (i ? -11 : 13);
    ctx.fillText(names[i]!, q.x, y);
    return [[q.x - w, y - 7, q.x + w, y + 7]];
  });
}

export interface Scene {
  zone: [number, number][];
  title: string;
  fronts: [Curve, Curve] | null;
  frontNames: [string, string];
  west: string;
  places: Place[];
}
export function drawBase(ctx: CanvasRenderingContext2D, p: Projection, map: Basemap | null, { zone, title, fronts, frontNames, west, places }: Scene, quick: boolean): Rect[] {
  ctx.save();
  clip(ctx, p);
  ctx.fillStyle = INK.sea;
  ctx.fillRect(p.cx - p.r, p.cy - p.r, 2 * p.r, 2 * p.r);
  if (map) {
    // las cuencas profundas, apenas más claras: se adivina la cuenca y la dorsal sin competir con los remolinos
    for (const k of ['d1000', 'd3000', 'd5000'] as const) {
      trace(ctx, p, map[k], quick ? 3 : 1);
      ctx.fillStyle = INK[k];
      ctx.fill('evenodd');
    }
    trace(ctx, p, map.d1000);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 0.7;
    ctx.stroke();
  }
  const step = p.view.km > 2600 ? 20 : p.view.km > 900 ? 10 : 5;
  ctx.strokeStyle = INK.grid;
  ctx.lineWidth = 1;
  for (let x = -120; x <= 60; x += step) {
    line(ctx, p, Array.from({ length: 41 }, (_, i) => [x, -80 + i * 2.5] as [number, number]));
    ctx.stroke();
  }
  for (let y = -80; y <= 20; y += step) {
    line(ctx, p, Array.from({ length: 73 }, (_, i) => [-120 + i * 2.5, y] as [number, number]));
    ctx.stroke();
  }
  if (map) {
    trace(ctx, p, map.tierra);
    ctx.fillStyle = INK.land;
    ctx.fill('evenodd');
    ctx.strokeStyle = INK.coast;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  // números de la grilla, sobre los dos ejes que pasan cerca del centro
  ctx.font = "400 10px 'Fira Code', monospace";
  ctx.fillStyle = INK.text;
  ctx.textBaseline = 'middle';
  const inside = (q: { x: number; y: number }, m: number) => Math.hypot(q.x - p.cx, q.y - p.cy) < p.r - m;
  ctx.textAlign = 'right';
  for (let y = -80; y <= 20; y += step) {
    const a = p.invert(p.cx + p.r * 0.86, p.cy);
    const q = p.point(a.lon, y);
    if (inside(q, 14)) ctx.fillText(`${Math.abs(y)}°${y <= 0 ? 'S' : 'N'}`, q.x, q.y - 7);
  }
  ctx.textAlign = 'left';
  for (let x = -120; x <= 60; x += step) {
    const a = p.invert(p.cx, p.cy - p.r * 0.84);
    const q = p.point(x, a.lat);
    if (inside(q, 14)) ctx.fillText(`${Math.abs(x)}°${x < 0 ? west : x ? 'E' : ''}`, q.x + 4, q.y);
  }
  for (const [x, y, name, prefer] of places) {
    const q = p.point(x, y);
    // un nombre cortado por el borde confunde: entra entero de un lado o del otro, o no va
    const w = ctx.measureText(name).width;
    const start = (s: Place[3]) => q.x + (s === 'l' ? -6 - w : s === 'r' ? 6 : -w / 2);
    // al otro lado solo si el mapa es grande: en uno chico taparía la zona
    const side = (!prefer ? [undefined] : p.r > 240 ? ([prefer, 'r', 'l'] as const) : [prefer]).find((s) => [start(s), start(s) + w].every((x) => inside({ x, y: q.y }, 6)));
    if (!side && (prefer || ![start(undefined), start(undefined) + w].every((x) => inside({ x, y: q.y }, 6)))) continue;
    ctx.fillStyle = side ? '#fff' : '#8b8b98';
    ctx.textAlign = side === 'l' ? 'right' : side === 'r' ? 'left' : 'center';
    if (side) ctx.fillRect(q.x - 1.5, q.y - 1.5, 3, 3);
    ctx.fillText(name, q.x + (side === 'l' ? -6 : side === 'r' ? 6 : 0), q.y);
  }
  const taken = fronts ? drawFronts(ctx, p, fronts, frontNames) : [];
  // la zona de la Confluencia
  line(ctx, p, zone);
  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = '#a8ff00';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // su nombre, afuera por el sudeste. En un mapa chico molesta
  if (zone.length && p.r > 200) {
    const [x, y] = zone.reduce((a, b) => (b[0] - b[1] > a[0] - a[1] ? b : a));
    const q = p.point(x, y);
    ctx.fillStyle = '#a8ff00';
    ctx.textAlign = 'left';
    if (inside({ x: q.x + 80, y: q.y - 6 }, 4)) {
      ctx.fillText(title, q.x + 7, q.y - 6);
      taken.push([q.x + 7, q.y - 13, q.x + 7 + ctx.measureText(title).width, q.y + 1]);
    }
  }
  ctx.restore();
  return taken;
}

/** Tres grosores según la amplitud (cm): los intensos se ven primero. */
const WIDTHS = [1, 1.8, 3];
const step = (cm: number) => (cm < 10 ? 0 : cm < 25 ? 1 : 2);

export interface Drawn {
  /** punto del remolino y posición en pantalla, para encontrar lo que hay bajo el cursor */
  xy: Float32Array;
  who: Int32Array;
  at: Int32Array;
  size: number;
}

/** Trayectorias de los remolinos dados. Dentro de la zona van tenues; mar afuera toman todo su color. */
export function drawTracks(ctx: CanvasRenderingContext2D, p: Projection, t: Tracks, list: number[], o: { dim: number; until?: number; from?: number; every?: number; glow?: boolean }): Drawn {
  const every = o.every ?? 1;
  let total = 0;
  for (const i of list) total += t.n[i]!;
  const d: Drawn = { xy: new Float32Array(2 * total), who: new Int32Array(total), at: new Int32Array(total), size: 0 };
  // un trazo por tipo, grosor y lado de la zona: doce en total, cualquiera sea la cantidad de remolinos
  const paths = Array.from({ length: 12 }, () => new Path2D());
  const a = { x: 0, y: 0 };
  for (const i of list) {
    const s = t.start[i]!;
    const n = t.n[i]!;
    const k = t.kind[i]! * 6;
    const out = t.out[i]!;
    const last = o.until === undefined ? n - 1 : Math.min(n - 1, Math.floor(o.until - t.day0[i]!));
    const first = o.from === undefined ? 0 : Math.max(0, Math.floor(o.from - t.day0[i]!));
    let px = 0;
    let py = 0;
    let was = -1;
    for (let j = first; j <= last; j += j < last && j + every > last ? last - j : every) {
      p.put(t.xyz, 3 * (s + j), a);
      if (j > first) {
        // mientras no cambia el grosor ni sale de la zona, es una sola línea: mucho más rápido que un trazo por día
        const is = k + step(t.amp[s + j]!) + (j > out && out !== NEVER ? 3 : 0);
        const path = paths[is]!;
        if (is !== was) path.moveTo(px, py);
        path.lineTo(a.x, a.y);
        was = is;
      }
      px = a.x;
      py = a.y;
      d.xy[2 * d.size] = px;
      d.xy[2 * d.size + 1] = py;
      d.who[d.size] = i;
      d.at[d.size++] = s + j;
    }
  }
  ctx.save();
  clip(ctx, p);
  ctx.lineCap = every > 1 ? 'butt' : 'round';
  ctx.lineJoin = every > 1 ? 'bevel' : 'round';
  if (o.glow)
    for (const [i, path] of paths.entries()) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = WIDTHS[i % 3]! + 3;
      ctx.stroke(path);
    }
  for (const outside of [0, 1])
    for (let w = 0; w < 3; w++)
      for (const k of [1, 0] as Kind[]) {
        ctx.globalAlpha = o.glow ? 1 : o.dim * (outside ? [0.7, 0.88, 1][w]! : [0.45, 0.5, 0.58][w]!);
        ctx.strokeStyle = COLORS[k];
        ctx.lineWidth = WIDTHS[w]!;
        ctx.stroke(paths[k * 6 + w + outside * 3]!);
      }
  ctx.restore();
  return d;
}

/** Dibuja un remolino como un círculo de su tamaño real, con la flecha del giro: en el sur, el anticiclón va contra reloj. */
export function drawEddy(ctx: CanvasRenderingContext2D, p: Projection, t: Tracks, i: number, when: number, strong: boolean): { x: number; y: number; r: number } | null {
  const j = when - t.day0[i]!;
  if (j < 0 || j > t.n[i]! - 1) return null;
  const s = t.start[i]! + Math.floor(j);
  const f = j - Math.floor(j);
  const a = { x: 0, y: 0 };
  p.put(t.xyz, 3 * s, a);
  let { x, y } = a;
  let rad = t.rad[s]!;
  let amp = t.amp[s]!;
  if (f > 0) {
    p.put(t.xyz, 3 * (s + 1), a);
    x += f * (a.x - x);
    y += f * (a.y - y);
    rad += f * (t.rad[s + 1]! - rad);
    amp += f * (t.amp[s + 1]! - amp);
  }
  const r = Math.max(3, rad * p.k);
  if (Math.hypot(x - p.cx, y - p.cy) > p.r + r) return null;
  const k = t.kind[i] as Kind;
  ctx.fillStyle = COLORS[k];
  ctx.strokeStyle = COLORS[k];
  ctx.globalAlpha = 0.12 + 0.4 * Math.min(1, amp / 40);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.lineWidth = strong ? 3 : 1.5;
  ctx.stroke();
  if (r > 7) {
    const way = k === 0 ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(x + r - 4, y - way * 4);
    ctx.lineTo(x + r, y + way * 2);
    ctx.lineTo(x + r + 4, y - way * 4);
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  return { x, y, r };
}
