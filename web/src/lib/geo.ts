/** Proyección acimutal equivalente de Lambert (conserva las áreas) y distancias sobre la esfera. */
import type { View } from '../contract';

export const EARTH = 6371;
const RAD = Math.PI / 180;

export function unit(lon: number, lat: number, out: Float32Array | number[], i: number): void {
  const c = Math.cos(lat * RAD);
  out[i] = c * Math.cos(lon * RAD);
  out[i + 1] = c * Math.sin(lon * RAD);
  out[i + 2] = Math.sin(lat * RAD);
}

export function distance(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const a = Math.sin(((lat2 - lat1) * RAD) / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(((lon2 - lon1) * RAD) / 2) ** 2;
  return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Rumbo inicial de 1 a 2, en grados desde el norte. */
export function bearing(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const d = (lon2 - lon1) * RAD;
  const y = Math.sin(d) * Math.cos(lat2 * RAD);
  const x = Math.cos(lat1 * RAD) * Math.sin(lat2 * RAD) - Math.sin(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.cos(d);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

/** Proyección lista para usar: de vector unitario a píxeles, con el círculo centrado en (cx, cy) y radio r. */
export class Projection {
  private e: [number, number, number];
  private n: [number, number, number];
  private u: [number, number, number];
  /** píxeles por km */
  readonly k: number;
  constructor(
    readonly view: View,
    readonly cx: number,
    readonly cy: number,
    readonly r: number,
  ) {
    const [sl, cl, sp, cp] = [Math.sin(view.lon * RAD), Math.cos(view.lon * RAD), Math.sin(view.lat * RAD), Math.cos(view.lat * RAD)];
    this.u = [cp * cl, cp * sl, sp];
    this.e = [-sl, cl, 0];
    this.n = [-sp * cl, -sp * sl, cp];
    this.k = r / view.km;
  }
  /** Escribe x, y en out. Devuelve el coseno del ángulo al centro: cerca de −1 el punto está en las antípodas. */
  put(v: ArrayLike<number>, i: number, out: { x: number; y: number }): number {
    const a = v[i]!;
    const b = v[i + 1]!;
    const c = v[i + 2]!;
    const z = a * this.u[0] + b * this.u[1] + c * this.u[2];
    const s = EARTH * this.k * Math.sqrt(2 / Math.max(1e-6, 1 + z));
    out.x = this.cx + s * (a * this.e[0] + b * this.e[1]);
    out.y = this.cy - s * (a * this.n[0] + b * this.n[1] + c * this.n[2]);
    return z;
  }
  point(lon: number, lat: number): { x: number; y: number } {
    const v = [0, 0, 0];
    unit(lon, lat, v, 0);
    const p = { x: 0, y: 0 };
    this.put(v, 0, p);
    return p;
  }
  invert(px: number, py: number): { lon: number; lat: number } {
    const x = (px - this.cx) / this.k / EARTH;
    const y = (this.cy - py) / this.k / EARTH;
    const q = x * x + y * y;
    const s = Math.sqrt(Math.max(0, 1 - q / 4));
    const z = 1 - q / 2;
    const v = [0, 1, 2].map((i) => z * this.u[i]! + s * (x * this.e[i]! + y * this.n[i]!));
    return { lon: Math.atan2(v[1]!, v[0]!) / RAD, lat: Math.asin(Math.max(-1, Math.min(1, v[2]!))) / RAD };
  }
}
