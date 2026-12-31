/** Reparte los remolinos en carriles para que cada uno sea un arco propio, sin pisarse con otro del mismo tipo. Cada anillo se reparte por separado: así usa menos carriles. */
import type { Filter, Kind, Tracks } from '../contract';
import { select } from '../data/load';
import { yearStart } from '../lib/time';

export interface Arc {
  i: number;
  /** anillo: 0 el año más antiguo */
  ring: number;
  lane: number;
}
export interface Lanes {
  arcs: Arc[];
  /** carriles que ocupa cada tipo en cada anillo */
  depth: [number, number][];
}
/** Días libres entre dos arcos del mismo carril: sin ellos parecerían uno solo. */
const REST = 2;

/** list: los que se dibujan, por fecha. */
export function lanes(t: Tracks, list: number[], y0: number, y1: number): Lanes {
  const arcs: Arc[] = [];
  const depth: [number, number][] = [];
  for (let y = y0; y <= y1; y++) {
    const [from, to] = [yearStart(y), yearStart(y + 1)];
    const free: [number[], number[]] = [[], []];
    // vienen ordenados por fecha: el primer carril libre alcanza
    for (const i of list) {
      const end = t.day0[i]! + t.n[i]!;
      if (end <= from || t.day0[i]! >= to) continue;
      const row = free[t.kind[i] as Kind];
      let lane = row.findIndex((e) => e + REST <= t.day0[i]!);
      if (lane < 0) lane = row.length;
      row[lane] = end;
      arcs.push({ i, ring: y - y0, lane });
    }
    depth.push([free[0].length, free[1].length]);
  }
  return { arcs, depth };
}

/** Carriles que pide un año cargado de la serie (9 de cada 10 piden menos). Fija cuántos anillos se leen, sin que el límite salte de un año a otro. */
export function busy(t: Tracks, f: Filter): number {
  const n = lanes(t, select(t, f, t.y0, t.y1, [0, 1]), t.y0, t.y1).depth.map(([a, c]) => a + c).sort((a, b) => a - b);
  return Math.max(1, n[Math.floor(0.9 * (n.length - 1))] ?? 1);
}
