/** Reparte los remolinos en carriles para que cada uno sea un arco propio, sin pisarse con otro del mismo tipo. */
import type { Filter, Kind, Tracks } from '../contract';
import { passes } from '../data/load';
import { yearStart } from '../lib/time';

export interface Arc {
  i: number;
  lane: number;
  /** nació en los años y la época elegidos; los demás estaban vivos, pero no cuentan */
  on: boolean;
}
export interface Lanes {
  arcs: Arc[];
  /** carriles que ocupa cada tipo */
  depth: [number, number];
}
/** Días libres entre dos arcos del mismo carril: sin ellos parecerían uno solo. */
const REST = 2;

export function lanes(t: Tracks, f: Filter, y0: number, y1: number, chosen: ReadonlySet<number>): Lanes {
  const [from, to] = [yearStart(y0), yearStart(y1 + 1)];
  const free: [number[], number[]] = [[], []];
  const arcs: Arc[] = [];
  // vienen ordenados por fecha de nacimiento: el primer carril libre alcanza
  for (let i = 0; i < t.count && t.day0[i]! < to; i++) {
    const end = t.day0[i]! + t.n[i]!;
    if (end <= from || !passes(t, i, f)) continue;
    const row = free[t.kind[i] as Kind];
    let lane = row.findIndex((e) => e + REST <= t.day0[i]!);
    if (lane < 0) lane = row.length;
    row[lane] = end;
    arcs.push({ i, lane, on: chosen.has(i) });
  }
  return { arcs, depth: [free[0].length, free[1].length] };
}
