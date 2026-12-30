/**
 * Los años como anillos alrededor del mapa. Cada anillo es un año que avanza como un reloj, con un corte arriba donde van los números.
 * Hacia afuera, cuántos anticiclónicos hay vivos ese día; hacia adentro, cuántos ciclónicos. El color pleno son los que ya salieron de la zona.
 */
import { COLORS, type Kind, type KindFilter } from '../contract';
import type { Daily } from '../data/load';
import { yearDays, yearStart } from '../lib/time';

/** Lo que los anillos necesitan saber del estado. */
export interface State0 {
  y0: number;
  y1: number;
  window: [number, number];
  kind: KindFilter;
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

export const spacing = (g: Geometry, years: number): number => (g.outer - g.inner) / years;
/** Radio de la línea de base del año número i (0 el más antiguo, el más cercano al mapa). */
export const radius = (g: Geometry, years: number, i: number): number => g.inner + spacing(g, years) * (i + 0.5);

export function drawRings(ctx: CanvasRenderingContext2D, g: Geometry, d: Daily, s: State0, months: string[]): void {
  const years = s.y1 - s.y0 + 1;
  const gap = spacing(g, years);
  const both = s.kind === 'all';
  let top = 1;
  for (const k of [0, 1] as Kind[]) for (let i = 0; i < d.inside[k].length; i++) top = Math.max(top, d.inside[k][i]! + d.outside[k][i]!);
  const unitH = ((both ? 0.46 : 0.86) * gap) / Math.max(4, top);
  ctx.save();
  ctx.translate(g.cx, g.cy);

  // meses: una raya corta que cruza todos los anillos y el nombre afuera
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.fillStyle = '#b4b4be';
  ctx.font = `400 ${g.small ? 10 : 12}px 'Fira Code', monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let m = 0; m < 12; m++) {
    const f0 = (Date.UTC(2001, m, 1) - Date.UTC(2001, 0, 1)) / 86400000 / 365;
    const f1 = (Date.UTC(2001, m + 1, 1) - Date.UTC(2001, 0, 1)) / 86400000 / 365;
    if (m) {
      const a = angle(f0);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * g.inner, Math.sin(a) * g.inner);
      ctx.lineTo(Math.cos(a) * (g.outer + 5), Math.sin(a) * (g.outer + 5));
      ctx.stroke();
    }
    const a = angle((f0 + f1) / 2);
    const r = g.outer + (g.small ? 11 : 17);
    ctx.save();
    ctx.translate(Math.cos(a) * r, Math.sin(a) * r);
    ctx.rotate(a + (Math.sin(a) > 0.02 ? -Math.PI / 2 : Math.PI / 2));
    ctx.fillText(months[m]!, 0, 0);
    ctx.restore();
  }

  for (let i = 0; i < years; i++) {
    const y = s.y0 + i;
    const r = both ? radius(g, years, i) : radius(g, years, i) - (s.kind === 0 ? 0.43 : -0.43) * gap;
    const n = yearDays(y);
    const at = yearStart(y) - d.from;
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, r, angle(0), angle(1));
    ctx.stroke();
    for (const k of [0, 1] as Kind[]) {
      if (!both && s.kind !== k) continue;
      const way = k === 0 ? 1 : -1;
      for (const part of ['all', 'outside'] as const) {
        ctx.beginPath();
        for (let j = 0; j < n; ) {
          const value = (q: number) => d.outside[k][at + q]! + (part === 'all' ? d.inside[k][at + q]! : 0);
          const v = value(j);
          let e = j + 1;
          while (e < n && value(e) === v) e++;
          if (v) {
            const [a0, a1] = [angle(j / n), angle(e / n)];
            const r1 = r + way * v * unitH;
            ctx.moveTo(Math.cos(a0) * r, Math.sin(a0) * r);
            ctx.arc(0, 0, r1, a0, a1);
            ctx.arc(0, 0, r, a1, a0, true);
            ctx.closePath();
          }
          j = e;
        }
        ctx.globalAlpha = part === 'all' ? 0.38 : 1;
        ctx.fillStyle = COLORS[k];
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // el número del año, en el corte
    if (gap >= 9) {
      ctx.fillStyle = '#fff';
      ctx.font = `700 ${Math.min(g.small ? 10 : 12, gap * 0.9)}px 'Fira Code', monospace`;
      ctx.fillText(gap < 12 && years > 5 ? String(y).slice(2) : String(y), 0, -radius(g, years, i));
    }
  }
  ctx.restore();
}

/** Lo que se mueve sobre los anillos: ventana de nacimiento y cursor de la fecha. */
export function drawCursor(ctx: CanvasRenderingContext2D, g: Geometry, s: State0, year: number, f: number): void {
  const years = s.y1 - s.y0 + 1;
  const [a0, a1] = [angle(s.window[0]), angle(s.window[1])];
  ctx.save();
  ctx.translate(g.cx, g.cy);
  const whole = s.window[0] <= 0 && s.window[1] >= 1;
  if (!whole) {
    // fuera de la ventana, los anillos se apagan
    ctx.fillStyle = 'rgba(0,0,0,0.66)';
    ctx.beginPath();
    ctx.arc(0, 0, g.outer + 1, a1, a0 + 2 * Math.PI);
    ctx.arc(0, 0, g.inner, a0 + 2 * Math.PI, a1, true);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#a8ff00';
  ctx.lineCap = 'butt';
  if (!whole) {
    ctx.lineWidth = 2;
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
    const r = radius(g, years, year - s.y0);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * g.lens, Math.sin(a) * g.lens);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.stroke();
    ctx.fillStyle = '#a8ff00';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r, g.small ? 7 : 8, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
