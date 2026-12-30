import type { SourceId } from '../contract';

/** Latitud media de la Confluencia de cada año, por fuente. */
export type Front = Partial<Record<SourceId, { y0: number; lat: (number | null)[] }>>;

/** Modelo menos satélite, en grados, sobre los años que tienen los dos; nulo si son menos de cinco. */
export function gapBetween(front: Front): number | null {
  const { modelo: m, satelite: s } = front;
  if (!m || !s) return null;
  const d: number[] = [];
  m.lat.forEach((v, i) => {
    const w = s.lat[m.y0 + i - s.y0];
    if (v !== null && w !== null && w !== undefined) d.push(v - w);
  });
  return d.length < 5 ? null : d.reduce((a, b) => a + b, 0) / d.length;
}
