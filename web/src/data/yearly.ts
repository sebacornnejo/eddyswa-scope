import { NEVER, type Filter, type Kind, type Tracks } from '../contract';
import { mean, median } from '../lib/stats';
import { yearDays, yearOf, yearStart } from '../lib/time';
import { passes } from './load';

export interface Group {
  born: number;
  left: number;
  life: number;
  far: number;
  lat: number;
}
/** Último año del que se puede decir cuántos cumplieron la vida mínima: los nacidos al final de la serie no tuvieron tiempo. */
export function lastFull(t: Tracks, f: Filter): number {
  let y = t.y1;
  while (y > t.y0 && yearStart(y + 1) - 1 + f.life > t.last) y--;
  return y;
}

/** Resumen de los nacidos en cada año (o grupo de años, según of), por tipo. */
export function group(t: Tracks, f: Filter, window: [number, number], of: (year: number) => number | null): Map<number, [Group, Group]> {
  const bag = new Map<number, [number[], number[]]>();
  for (let i = 0; i < t.count; i++) {
    if (!passes(t, i, f)) continue;
    const y = yearOf(t.day0[i]!);
    const g = of(y);
    if (g === null) continue;
    const q = (t.day0[i]! - yearStart(y)) / yearDays(y);
    if (q < window[0] || q > window[1]) continue;
    if (!bag.has(g)) bag.set(g, [[], []]);
    bag.get(g)![t.kind[i] as Kind].push(i);
  }
  const sum = (v: number[]): Group => ({
    born: v.length,
    left: v.length ? (100 * v.filter((i) => t.out[i] !== NEVER).length) / v.length : NaN,
    life: median(v.map((i) => t.n[i]!)),
    far: median(v.map((i) => t.far[i]!)),
    lat: mean(v.map((i) => t.lat[t.start[i]!]!)),
  });
  return new Map([...bag].map(([k, [a, c]]) => [k, [sum(a), sum(c)]]));
}
