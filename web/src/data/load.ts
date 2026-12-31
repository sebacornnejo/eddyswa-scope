import { gunzipSync } from 'fflate';
import { FAR_KM, LETTER, NEVER, type Filter, type Header, type Kind, type SourceId, type Tracks } from '../contract';
import { distance, unit } from '../lib/geo';
import { dayOf, yearOf, yearStart } from '../lib/time';

/** Descarga con tope de espera: un enlace colgado no puede dejar la página esperando para siempre. */
export async function fetchBytes(url: string, onProgress?: (part: number) => void): Promise<Uint8Array> {
  const stop = new AbortController();
  let timer = setTimeout(() => stop.abort(), 30000);
  try {
    const r = await fetch(url, { signal: stop.signal });
    if (!r.ok || !r.body) throw new Error(`${r.status}`);
    const total = Number(r.headers.get('content-length')) || 0;
    const parts: Uint8Array[] = [];
    let got = 0;
    for (const reader = r.body.getReader(); ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      got += value.length;
      if (total) onProgress?.(Math.min(1, got / total));
      clearTimeout(timer);
      timer = setTimeout(() => stop.abort(), 30000);
    }
    const all = new Uint8Array(got);
    let at = 0;
    for (const p of parts) {
      all.set(p, at);
      at += p.length;
    }
    return all;
  } finally {
    clearTimeout(timer);
  }
}

export function decode(file: Uint8Array): Tracks {
  // algunos servidores ya entregan el archivo descomprimido
  const raw = file[0] === 0x1f && file[1] === 0x8b ? gunzipSync(file) : file;
  const buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer;
  const size = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size))) as Header;
  if (head.v !== 1) throw new Error(`formato ${head.v}`);
  const { remolinos: N, puntos: M } = head;
  let at = 4 + size;
  const take = <T>(make: new (b: ArrayBuffer, o: number, n: number) => T, bytes: number, n: number): T => {
    const a = new make(buf, at, n);
    at += bytes * n;
    return a;
  };
  const day0 = take(Int32Array, 4, N);
  const n = take(Uint16Array, 2, N);
  const out = take(Uint16Array, 2, N);
  const dlon = take(Int16Array, 2, M);
  const dlat = take(Int16Array, 2, M);
  const mm = take(Uint16Array, 2, M);
  const kind = take(Uint8Array, 1, N);
  const marks = take(Uint8Array, 1, N);
  const half = take(Uint8Array, 1, M);
  const cms = take(Uint8Array, 1, M);
  if (at !== buf.byteLength) throw new Error('archivo incompleto');

  const [lon, lat, amp, rad, vel] = [0, 0, 0, 0, 0].map(() => new Float32Array(M)) as [Float32Array, Float32Array, Float32Array, Float32Array, Float32Array];
  const xyz = new Float32Array(3 * M);
  const [far, net, path] = [0, 0, 0].map(() => new Float32Array(N)) as [Float32Array, Float32Array, Float32Array];
  const start = new Int32Array(N);
  const id: string[] = [];
  const order = new Map<string, number>();
  let p = 0;
  for (let i = 0; i < N; i++) {
    start[i] = p;
    let x = 0;
    let y = 0;
    const p0 = p;
    for (let k = 0; k < n[i]!; k++, p++) {
      x += dlon[p]!;
      y += dlat[p]!;
      lon[p] = x / 100;
      lat[p] = y / 100;
      amp[p] = mm[p]! / 10;
      rad[p] = half[p]! * 2;
      vel[p] = cms[p]! / 100;
      unit(x / 100, y / 100, xyz, 3 * p);
      const d = distance(lon[p0]!, lat[p0]!, lon[p]!, lat[p]!);
      if (d > far[i]!) far[i] = d;
      net[i] = d;
      // el camino se mide cada 5 días: el centro detectado salta un poco de un día al otro
      if (k % 5 === 0 && k) path[i]! += distance(lon[p - 5]!, lat[p - 5]!, lon[p]!, lat[p]!);
    }
    const key = `${LETTER[kind[i] as Kind]}${yearOf(day0[i]!)}`;
    const c = (order.get(key) ?? 0) + 1;
    order.set(key, c);
    id.push(`${key}-${String(c).padStart(2, '0')}`);
  }
  const first = dayOf(head.desde);
  const last = dayOf(head.hasta);
  return { head, count: N, first, last, y0: yearOf(first), y1: yearOf(last), day0, n, out, kind, marks, start, id, far, net, path, lon, lat, amp, rad, vel, xyz };
}

const cache = new Map<SourceId, Promise<Tracks>>();
export function load(id: SourceId, onProgress?: (part: number) => void): Promise<Tracks> {
  let p = cache.get(id);
  if (!p) {
    p = fetchBytes(`./data/${id}.bin`, onProgress).then(decode);
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return p;
}

/** Con origen en la Confluencia, del tipo y la duración elegidos: lo que cuentan los números de arriba. El período se mira aparte. */
export const formed = (t: Tracks, i: number, f: Filter): boolean => (f.kind === 'all' || t.kind[i] === f.kind) && t.n[i]! >= f.life;
/** De esos, los que salen mar afuera: lo que se dibuja en el mapa y los anillos. */
export const passes = (t: Tracks, i: number, f: Filter): boolean => formed(t, i, f) && t.out[i] !== NEVER && (f.route !== 'far' || t.far[i]! >= FAR_KM);

export interface Tally {
  /** por año desde t.y0: formados de cada tipo, y de esos los que salen mar afuera */
  born: [Uint16Array, Uint16Array];
  left: [Uint16Array, Uint16Array];
  max: number;
}
export function tally(t: Tracks, f: Filter): Tally {
  const years = t.y1 - t.y0 + 1;
  const make = () => new Uint16Array(years);
  const r: Tally = { born: [make(), make()], left: [make(), make()], max: 1 };
  for (let i = 0; i < t.count; i++) {
    if (!formed(t, i, f)) continue;
    const y = yearOf(t.day0[i]!) - t.y0;
    const k = t.kind[i] as Kind;
    r.max = Math.max(r.max, ++r.born[k][y]!);
    if (passes(t, i, f)) r.left[k][y]!++;
  }
  return r;
}

export interface Daily {
  /** por día desde el 1 de enero de y0: activos dentro de la zona y ya mar afuera, de cada tipo */
  from: number;
  inside: [Uint8Array, Uint8Array];
  outside: [Uint8Array, Uint8Array];
}
export function daily(t: Tracks, list: number[], y0: number, y1: number): Daily {
  const from = yearStart(y0);
  const len = yearStart(y1 + 1) - from;
  const make = () => new Uint8Array(len);
  const r: Daily = { from, inside: [make(), make()], outside: [make(), make()] };
  for (const i of list) {
    const a = t.day0[i]! - from;
    const k = t.kind[i] as Kind;
    for (let d = Math.max(0, -a); d < t.n[i]! && a + d < len; d++) (d >= t.out[i]! ? r.outside : r.inside)[k][a + d]!++;
  }
  return r;
}

/** Remolinos formados entre los años dados y dentro de la época elegida (fracciones del año), por fecha. */
export function select(t: Tracks, f: Filter, y0: number, y1: number, window: [number, number], test = passes): number[] {
  const r: number[] = [];
  for (let i = 0; i < t.count; i++) {
    const y = yearOf(t.day0[i]!);
    if (y < y0 || y > y1 || !test(t, i, f)) continue;
    const q = (t.day0[i]! - yearStart(y)) / (yearStart(y + 1) - yearStart(y));
    if (q >= window[0] && q <= window[1]) r.push(i);
  }
  return r;
}
