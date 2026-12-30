/** Tendencia de Theil-Sen (mediana de las pendientes entre todos los pares) y su significación con la prueba de Mann-Kendall. */
export interface Trend {
  /** cambio por década */
  slope: number;
  p: number;
  /** valor de la recta en el primer y el último x */
  from: number;
  to: number;
}

export function median(v: number[]): number {
  if (!v.length) return NaN;
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}
export const mean = (v: number[]): number => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN);

/** Probabilidad de alejarse más de |z| de cero en una normal (Abramowitz y Stegun 7.1.26). */
export function twoSided(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  return t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-x * x);
}

export function trend(x: number[], y: number[]): Trend | null {
  const k = x.map((_, i) => i).filter((i) => Number.isFinite(y[i]!));
  const n = k.length;
  if (n < 10) return null;
  const slopes: number[] = [];
  let s = 0;
  const ties = new Map<number, number>();
  for (let a = 0; a < n; a++) {
    const [i, yi] = [k[a]!, y[k[a]!]!];
    ties.set(yi, (ties.get(yi) ?? 0) + 1);
    for (let b = a + 1; b < n; b++) {
      const d = y[k[b]!]! - yi;
      slopes.push(d / (x[k[b]!]! - x[i]!));
      s += Math.sign(d);
    }
  }
  let v = n * (n - 1) * (2 * n + 5);
  for (const c of ties.values()) v -= c * (c - 1) * (2 * c + 5);
  const z = s === 0 ? 0 : (s - Math.sign(s)) / Math.sqrt(v / 18);
  const m = median(slopes);
  const b = median(k.map((i) => y[i]! - m * x[i]!));
  return { slope: m * 10, p: twoSided(z), from: b + m * x[k[0]!]!, to: b + m * x[k[n - 1]!]! };
}
