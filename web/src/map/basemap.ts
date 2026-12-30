import { fetchBytes } from '../data/load';
import { unit, type Projection } from '../lib/geo';

export type Layer = 'tierra' | 'd1000' | 'd3000' | 'd5000';
export type Basemap = Record<Layer, Float32Array[]>;

/** Los anillos llegan como enteros en centésimas de grado, cada punto respecto del anterior. */
export async function loadBasemap(): Promise<Basemap> {
  const raw = JSON.parse(new TextDecoder().decode(await fetchBytes('./geo/mapa.json'))) as Record<Layer, number[][]>;
  const r = {} as Basemap;
  for (const [k, rings] of Object.entries(raw) as [Layer, number[][]][])
    r[k] = rings.map((q) => {
      const v = new Float32Array((q.length / 2) * 3);
      let x = 0;
      let y = 0;
      for (let i = 0; i < q.length; i += 2) {
        x += q[i]!;
        y += q[i + 1]!;
        unit(x / 100, y / 100, v, (i / 2) * 3);
      }
      return v;
    });
  return r;
}

/** Con every mayor que 1 se saltea puntos: alcanza mientras el mapa se está moviendo. */
export function trace(ctx: CanvasRenderingContext2D, p: Projection, rings: Float32Array[], every = 1): void {
  const at = { x: 0, y: 0 };
  ctx.beginPath();
  for (const v of rings) {
    let first = true;
    const step = v.length > 60 ? 3 * every : 3;
    for (let i = 0; i < v.length; i += step) {
      // muy atrás del horizonte la proyección se estira sin límite: esos puntos no se ven nunca
      if (p.put(v, i, at) < -0.9) continue;
      if (first) ctx.moveTo(at.x, at.y);
      else ctx.lineTo(at.x, at.y);
      first = false;
    }
    ctx.closePath();
  }
}
