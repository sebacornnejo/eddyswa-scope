/** Todos los años de un vistazo: anticiclónicos hacia un lado, ciclónicos hacia el otro, y un marco que elige el período. */
import { COLORS, type Kind } from '../contract';
import type { Tally } from '../data/load';

export interface Box {
  w: number;
  h: number;
  /** true: los años bajan (computadora); false: van de izquierda a derecha (teléfono) */
  vertical: boolean;
}
const PAD = { start: 10, end: 10 };

export const slot = (b: Box, years: number): number => ((b.vertical ? b.h : b.w) - PAD.start - PAD.end) / years;
export const place = (b: Box, years: number, i: number): number => PAD.start + slot(b, years) * i;
export const yearAt = (b: Box, years: number, px: number): number => (px - PAD.start) / slot(b, years);

export function drawHistory(ctx: CanvasRenderingContext2D, b: Box, t: Tally, y0: number, from: number, to: number, hover: number | null): void {
  const years = t.born[0].length;
  const s = slot(b, years);
  ctx.clearRect(0, 0, b.w, b.h);
  const left = b.vertical ? 38 : 0;
  const across = (b.vertical ? b.w - left : b.h - 16) / 2;
  const mid = (b.vertical ? left : 0) + across;
  const scale = (across - 6) / t.max;
  const bar = (i: number, v: number, way: 1 | -1) => {
    const a = place(b, years, i) + Math.min(1, s * 0.12);
    const th = Math.max(1, s - Math.min(2, s * 0.24));
    const len = v * scale;
    // en vertical los ciclónicos van a la izquierda; en horizontal, hacia abajo
    if (b.vertical) ctx.fillRect(way > 0 ? mid + 1 : mid - 1 - len, a, len, th);
    else ctx.fillRect(a, way > 0 ? mid - 1 - len : mid + 1, th, len);
  };
  ctx.font = "400 11px 'Fira Code', monospace";
  ctx.fillStyle = '#b4b4be';
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  for (let i = 0; i < years; i++) {
    const y = y0 + i;
    if (y % 10) continue;
    // donde está el marco van sus propios años; en horizontal, su texto es más ancho que el marco y no se sale del borde
    const at = place(b, years, i);
    const [f0, f1] = [place(b, years, from - y0), place(b, years, to - y0 + 1)];
    const c = Math.max(33, Math.min(b.w - 33, (f0 + f1) / 2));
    const near = b.vertical ? at > f0 - 15 && at < f1 + 15 - s : at + 30 > c - 35 && at < c + 35;
    const a = Math.round(place(b, years, i)) + 0.5;
    ctx.beginPath();
    if (b.vertical) {
      ctx.moveTo(left - 4, a);
      ctx.lineTo(b.w, a);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      if (!near) ctx.fillText(String(y), left - 7, a + s / 2);
    } else {
      ctx.moveTo(a, 0);
      ctx.lineTo(a, b.h - 14);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      if (!near) ctx.fillText(String(y), Math.min(a, b.w - 30), b.h - 3);
    }
    ctx.stroke();
  }
  for (let i = 0; i < years; i++) {
    const on = y0 + i >= from && y0 + i <= to;
    for (const k of [0, 1] as Kind[]) {
      // el color queda para los años elegidos; el resto, en gris, no le quita atención al mapa
      ctx.fillStyle = on || hover === i ? COLORS[k] : '#b4b4be';
      ctx.globalAlpha = on || hover === i ? 0.45 : 0.17;
      bar(i, t.born[k][i]!, k === 0 ? 1 : -1);
      ctx.globalAlpha = on || hover === i ? 1 : 0.36;
      bar(i, t.left[k][i]!, k === 0 ? 1 : -1);
    }
  }
  ctx.globalAlpha = 1;
  // el marco
  const a = place(b, years, from - y0) - 1;
  const z = place(b, years, to - y0 + 1) + 1;
  ctx.strokeStyle = '#a8ff00';
  ctx.lineWidth = 2;
  ctx.fillStyle = '#a8ff00';
  if (b.vertical) {
    ctx.strokeRect(left - 1, a, b.w - left, z - a);
    ctx.font = "700 12px 'Fira Code', monospace";
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    // si el marco es bajo, los dos números se separan lo justo para no pisarse
    const [c, half] = [(a + z) / 2, Math.max(8, (z - a - s) / 2)];
    if (from === to) ctx.fillText(String(from), left - 6, c);
    else for (const [y, at] of [[from, c - half], [to, c + half]] as const) ctx.fillText(String(y), left - 6, at);
    for (const q of [a, z]) ctx.fillRect(mid - 12, q - 3, 24, 6);
  } else {
    ctx.strokeRect(a, 1, z - a, b.h - 17);
    ctx.font = "700 11px 'Fira Code', monospace";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const text = from === to ? String(from) : `${from}–${to}`;
    const w = ctx.measureText(text).width / 2;
    ctx.fillText(text, Math.max(w, Math.min(b.w - w, (a + z) / 2)), b.h - 3);
  }
}
