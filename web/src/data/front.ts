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

/** Un frente: longitudes y latitudes seguidas. */
export type Curve = [number, number][];
/** Los dos frentes de cada año completo, por fuente: [Subantártico, Subtropical], en centésimas de grado y en diferencias (pipeline/frentes.py). */
export type Fronts = Partial<Record<SourceId, { y0: number; anual: [number[] | null, number[] | null][] }>>;

export function curves(f: Fronts, id: SourceId, year: number): [Curve, Curve] | null {
  const q = f[id]?.anual[year - f[id].y0];
  if (!q || !q[0] || !q[1]) return null;
  return q.map((v) => {
    const r: Curve = [];
    let [x, y] = [0, 0];
    for (let i = 0; i < v!.length; i += 2) r.push([(x += v![i]!) / 100, (y += v![i + 1]!) / 100]);
    return r;
  }) as [Curve, Curve];
}
