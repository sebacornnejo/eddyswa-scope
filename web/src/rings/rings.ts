/**
 * Los años como anillos alrededor del mapa. Cada anillo es un año que avanza como un reloj, con un corte arriba donde van los números.
 * Cada arco es la historia de vida de un remolino, del primer día al último: hacia afuera los anticiclónicos, hacia el mapa los ciclónicos.
 * Apagado mientras está en la Confluencia, pleno desde que sale mar afuera.
 */
import { COLORS, MAX_YEARS, NEVER, type Kind, type Tracks } from '../contract';
import { yearDays, yearStart } from '../lib/time';
import type { Arc, Lanes } from './lanes';

/** Lo que los anillos necesitan saber del estado. */
export interface State0 {
  y0: number;
  y1: number;
  window: [number, number];
}

export const GAP = (13 * Math.PI) / 180;
const TURN = 2 * Math.PI - GAP;
export const angle = (f: number): number => -Math.PI / 2 + GAP / 2 + f * TURN;
/** Fracción del año bajo un ángulo; en el corte devuelve el extremo más cercano. */
export function fraction(a: number): number {
  let q = a + Math.PI / 2;
  q = ((q % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return Math.max(0, Math.min(1, (q - GAP / 2) / TURN));
}

export interface Geometry {
  cx: number;
  cy: number;
  /** borde del mapa, primer y último anillo */
  lens: number;
  inner: number;
  outer: number;
  small: boolean;
}

/** Parte del radio que se lleva cada año: con menos años, anillos más anchos y mapa más grande. */
const SHARE = { wide: [0.18, 0.15, 0.12, 0.1, 0.085], small: [0.23, 0.18, 0.14, 0.115, 0.1] };
export const band = (years: number, small: boolean): number => years * SHARE[small ? 'small' : 'wide'][Math.min(MAX_YEARS, years) - 1]!;

export const spacing = (g: Geometry, years: number): number => (g.outer - g.inner) / years;

export interface Rows {
  /** alto de cada carril y grosor del arco */
  unit: number;
  thick: number;
  gap: number;
  /** de la orilla interior de cada anillo a la línea que separa los dos tipos */
  base: number[];
}
/** Negro que queda siempre entre un anillo y el siguiente, y a los lados de la línea que separa los tipos. */
const between = (small: boolean): number => (small ? 4 : 6);
const MIDDLE = 3;
const pitch = (gap: number, n: number, small: boolean): number => Math.min(small ? 7 : 10, (gap - between(small) - MIDDLE) / Math.max(1, n));

export function rows(g: Geometry, years: number, depth: [number, number][]): Rows {
  const gap = spacing(g, years);
  // el mismo grosor en todos los anillos: manda el más cargado
  const unit = pitch(gap, Math.max(...depth.map(([a, c]) => a + c)), g.small);
  // entre dos arcos queda siempre 1 px de negro: con menos, en una pantalla común se ven pegados
  return { unit, thick: Math.max(1, unit - Math.max(1, Math.min(2, unit * 0.25))), gap, base: depth.map(([a, c]) => (gap - unit * (a + c) - MIDDLE) / 2 + unit * c + MIDDLE / 2) };
}

/** Cuántos anillos se leen: hasta MAX_YEARS, mientras cada carril tenga un ancho que el ojo separe en esa pantalla. */
export function readable(outer: number, small: boolean, dpr: number, busy: number): number {
  const least = dpr >= 1.5 ? 1.8 : 2.6;
  for (let n = MAX_YEARS; n > 1; n--) if (pitch((outer * band(n, small)) / n, busy, small) >= least) return n;
  return 1;
}
/** Radio de la línea que separa los tipos en el año número i (0 el más antiguo, el más cercano al mapa). */
export const baseline = (g: Geometry, r: Rows, i: number): number => g.inner + r.gap * i + r.base[i]!;
export const laneRadius = (g: Geometry, r: Rows, i: number, kind: Kind, lane: number): number => baseline(g, r, i) + (kind === 0 ? 1 : -1) * (MIDDLE / 2 + r.unit * (lane + 0.5));

const DAY1 = Date.UTC(2001, 0, 1);
/** Opacidad mientras está en la zona: contraste 4 sobre negro, y todavía lejos del pleno. */
export const INSIDE = 0.62;

function drawArc(ctx: CanvasRenderingContext2D, g: Geometry, r: Rows, t: Tracks, s: State0, { i, ring, lane }: Arc, wide: number, color: string, inside: number, outside: number): void {
  const kind = t.kind[i] as Kind;
  const a = t.day0[i]!;
  const end = a + t.n[i]!;
  const out = t.out[i] === NEVER ? end : a + t.out[i]!;
  ctx.strokeStyle = color;
  ctx.lineWidth = r.thick + wide;
  const grow = wide / 2 / g.outer;
  for (const [from, to, alpha] of [[a, out, inside], [out, end, outside]] as const) {
    // solo la parte que cae en el año de este anillo
    const [y, n] = [yearStart(s.y0 + ring), yearDays(s.y0 + ring)];
    const [f0, f1] = [Math.max(0, (from - y) / n), Math.min(1, (to - y) / n)];
    if (f1 <= f0) continue;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(0, 0, laneRadius(g, r, ring, kind, lane), angle(f0) - grow, angle(f1) + grow);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function drawRings(ctx: CanvasRenderingContext2D, g: Geometry, t: Tracks, l: Lanes, s: State0, months: string[], quiet: boolean): void {
  const years = s.y1 - s.y0 + 1;
  const r = rows(g, years, l.depth);
  ctx.save();
  ctx.translate(g.cx, g.cy);

  // meses: una raya corta que cruza todos los anillos y el nombre afuera
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.fillStyle = '#c8c8d0';
  ctx.font = `400 ${g.small ? 10 : 13}px 'Fira Code', monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let m = 0; m < 12; m++) {
    const f0 = (Date.UTC(2001, m, 1) - DAY1) / 86400000 / 365;
    const f1 = (Date.UTC(2001, m + 1, 1) - DAY1) / 86400000 / 365;
    if (m) {
      const a = angle(f0);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * g.inner, Math.sin(a) * g.inner);
      ctx.lineTo(Math.cos(a) * (g.outer + 5), Math.sin(a) * (g.outer + 5));
      ctx.stroke();
    }
    const a = angle((f0 + f1) / 2);
    const q = g.outer + (g.small ? 11 : 17);
    ctx.save();
    ctx.translate(Math.cos(a) * q, Math.sin(a) * q);
    ctx.rotate(a + (Math.sin(a) > 0.02 ? -Math.PI / 2 : Math.PI / 2));
    ctx.fillText(months[m]!, 0, 0);
    ctx.restore();
  }

  for (let i = 0; i < years; i++) {
    // la línea entre los dos tipos: tenue, para que no parezca otro remolino
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.arc(0, 0, baseline(g, r, i), angle(0), angle(1));
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = `700 ${g.small ? 10 : 13}px 'Fira Code', monospace`;
    ctx.fillText(String(s.y0 + i), 0, -(g.inner + r.gap * (i + 0.5)));
  }
  ctx.lineCap = 'butt';
  const k = quiet ? 0.4 : 1;
  for (const a of l.arcs) drawArc(ctx, g, r, t, s, a, 0, COLORS[t.kind[a.i] as Kind], INSIDE * k, k);
  ctx.restore();
}

/** El arco de un remolino, con borde blanco, encima de los demás. */
export function drawPicked(ctx: CanvasRenderingContext2D, g: Geometry, t: Tracks, l: Lanes, s: State0, i: number): void {
  const mine = l.arcs.filter((q) => q.i === i);
  if (!mine.length) return;
  const r = rows(g, s.y1 - s.y0 + 1, l.depth);
  ctx.save();
  ctx.translate(g.cx, g.cy);
  for (const a of mine) {
    drawArc(ctx, g, r, t, s, a, 4, '#fff', 1, 1);
    drawArc(ctx, g, r, t, s, a, 0, '#000', 1, 0);
    drawArc(ctx, g, r, t, s, a, 0, COLORS[t.kind[i] as Kind], INSIDE, 1);
  }
  ctx.restore();
}

/** Remolino bajo un punto de los anillos: el arco más cercano que esté vivo ese día. */
export function arcAt(g: Geometry, t: Tracks, l: Lanes, s: State0, x: number, y: number, reach: number): { i: number; day: number } | null {
  const years = s.y1 - s.y0 + 1;
  const [dx, dy] = [x - g.cx, y - g.cy];
  const d = Math.hypot(dx, dy);
  if (d < g.inner - 2 || d > g.outer + 2) return null;
  const r = rows(g, years, l.depth);
  const k = Math.max(0, Math.min(years - 1, Math.floor((d - g.inner) / r.gap)));
  const f = fraction(Math.atan2(dy, dx));
  const day = yearStart(s.y0 + k) + Math.min(yearDays(s.y0 + k) - 1, Math.floor(f * yearDays(s.y0 + k)));
  let best = Math.max(r.unit / 2 + 1, reach);
  let hit: { i: number; day: number } | null = null;
  for (const { i, ring, lane } of l.arcs) {
    if (ring !== k || day < t.day0[i]! || day >= t.day0[i]! + t.n[i]!) continue;
    const q = Math.abs(laneRadius(g, r, k, t.kind[i] as Kind, lane) - d);
    if (q < best) {
      best = q;
      hit = { i, day };
    }
  }
  return hit;
}

/** Dónde se agarra la fecha: afuera de todos los anillos, para no tapar ningún arco. */
export const handle = (g: Geometry): number => g.outer + (g.small ? 3 : 5);

/** Lo que se mueve sobre los anillos: época del año y cursor de la fecha. */
export function drawCursor(ctx: CanvasRenderingContext2D, g: Geometry, s: State0, year: number, f: number): void {
  const years = s.y1 - s.y0 + 1;
  const [a0, a1] = [angle(s.window[0]), angle(s.window[1])];
  ctx.save();
  ctx.translate(g.cx, g.cy);
  ctx.strokeStyle = '#a8ff00';
  ctx.lineCap = 'butt';
  if (s.window[0] > 0 || s.window[1] < 1) {
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, g.outer + 3, a0, a1);
    ctx.stroke();
  }
  for (const a of [a0, a1]) {
    ctx.lineWidth = g.small ? 4 : 5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (g.outer - 7), Math.sin(a) * (g.outer - 7));
    ctx.lineTo(Math.cos(a) * (g.outer + 9), Math.sin(a) * (g.outer + 9));
    ctx.stroke();
  }
  if (year >= s.y0 && year <= s.y1) {
    const a = angle(f);
    const i = year - s.y0;
    const [r0, r1] = [g.inner + spacing(g, years) * i, g.inner + spacing(g, years) * (i + 1)];
    const top = handle(g);
    const line = (from: number, to: number, color: string, width: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * from, Math.sin(a) * from);
      ctx.lineTo(Math.cos(a) * to, Math.sin(a) * to);
      ctx.stroke();
    };
    // entera pero fina; gruesa solo sobre el año de la fecha
    line(g.lens, top, 'rgba(255,255,255,0.45)', 1);
    line(r0, r1, '#000', 4);
    line(r0, r1, '#fff', 2);
    ctx.fillStyle = '#a8ff00';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * top, Math.sin(a) * top, g.small ? 6 : 7, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
