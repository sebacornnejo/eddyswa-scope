import { gzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { MAX_YEARS, NEVER, type Filter } from '../src/contract';
import { daily, decode, formed, select, tally } from '../src/data/load';
import { curves, gapBetween } from '../src/data/front';
import { group, lastFull } from '../src/data/yearly';
import { bearing, distance, Projection, unit } from '../src/lib/geo';
import { median, trend, twoSided } from '../src/lib/stats';
import { dateLabel, dayOf, iso, position, yearDays, yearFraction, yearOf, yearStart } from '../src/lib/time';
import { busy, lanes } from '../src/rings/lanes';
import { angle, arcAt, fraction, laneRadius, readable, ring, rows, type Geometry } from '../src/rings/rings';
import { clampYears, fitYears, fromHash, setLimit, setSpan, state, toHash } from '../src/state';

interface Fake {
  born: string;
  kind: 0 | 1;
  lon: number[];
  lat: number[];
  out?: number;
  marks?: number;
}
function file(list: Fake[], desde = '2000-01-01', hasta = '2003-12-31'): Uint8Array {
  const N = list.length;
  const M = list.reduce((a, x) => a + x.lon.length, 0);
  let head = JSON.stringify({ v: 1, id: 'modelo', desde, hasta, remolinos: N, puntos: M, minimo: 28, zona: [[-55, -36], [-46, -36]] });
  while (head.length % 4) head += ' ';
  const diff = (v: number[]) => v.map((x, i) => Math.round(x * 100) - (i ? Math.round(v[i - 1]! * 100) : 0));
  const parts: ArrayBufferView[] = [
    new Uint32Array([head.length]),
    new TextEncoder().encode(head),
    Int32Array.from(list, (x) => dayOf(x.born)),
    Uint16Array.from(list, (x) => x.lon.length),
    Uint16Array.from(list, (x) => x.out ?? NEVER),
    Int16Array.from(list.flatMap((x) => diff(x.lon))),
    Int16Array.from(list.flatMap((x) => diff(x.lat))),
    Uint16Array.from({ length: M }, () => 123),
    Uint8Array.from(list, (x) => x.kind),
    Uint8Array.from(list, (x) => x.marks ?? 0),
    Uint8Array.from({ length: M }, () => 40),
    Uint8Array.from({ length: M }, () => 55),
  ];
  const all = new Uint8Array(parts.reduce((a, p) => a + p.byteLength, 0));
  let at = 0;
  for (const p of parts) {
    all.set(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), at);
    at += p.byteLength;
  }
  return all;
}
const straight = (n: number, lon: number, lat: number, dx: number, dy = 0) => ({ lon: Array.from({ length: n }, (_, i) => lon + i * dx), lat: Array.from({ length: n }, (_, i) => lat + i * dy) });
const sample: Fake[] = [
  { born: '2000-03-01', kind: 0, ...straight(80, -52, -40, 0.1), out: 60 },
  { born: '2000-12-20', kind: 1, ...straight(30, -50, -41, 0) },
  { born: '2001-06-01', kind: 1, ...straight(200, -50, -42, 0, -0.01), marks: 1 },
  { born: '2003-11-15', kind: 0, ...straight(47, -51, -38, 0.02), marks: 2 },
];
const all: Filter = { kind: 'all', life: 28, route: 'out' };

describe('fechas', () => {
  it('va y vuelve entre fecha y día', () => {
    for (const d of ['1950-01-01', '1958-01-01', '1960-02-29', '2023-12-31', '2026-05-15']) expect(iso(dayOf(d))).toBe(d);
    expect(dayOf('1958-01-01')).toBe(2922);
    expect(yearDays(2000)).toBe(366);
    expect(yearOf(yearStart(1987))).toBe(1987);
    expect(yearOf(yearStart(1987) - 1)).toBe(1986);
    expect(yearFraction(yearStart(1999))).toBe(0);
  });
  it('escribe en los dos idiomas', () => {
    expect(dateLabel(dayOf('1987-03-12'), 'es')).toBe('12 mar 1987');
    expect(dateLabel(dayOf('1987-03-12'), 'en')).toBe('12 Mar 1987');
    expect(position(-52.13, -40.18, 'es')).toBe('40,2°S 52,1°O');
    expect(position(-52.13, -40.18, 'en')).toBe('40.2°S 52.1°W');
  });
});

describe('proyección', () => {
  const p = new Projection({ lon: -46, lat: -42, km: 1500 }, 400, 300, 250);
  it('invierte lo que proyecta', () => {
    for (const [x, y] of [[-46, -42], [-60, -35], [-30, -50], [-52, -38.5]] as const) {
      const q = p.point(x, y);
      const r = p.invert(q.x, q.y);
      expect(r.lon).toBeCloseTo(x, 4);
      expect(r.lat).toBeCloseTo(y, 4);
    }
  });
  it('conserva el área: un grado cuadrado ocupa lo mismo por km² en el centro y en el borde', () => {
    const area = (x: number, y: number) => {
      const c = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].map(([a, b]) => p.point(a!, b!));
      const s = Math.abs(c.reduce((q, a, i) => q + a.x * c[(i + 1) % 4]!.y - c[(i + 1) % 4]!.x * a.y, 0) / 2);
      return s / (Math.sin(((y + 1) * Math.PI) / 180) - Math.sin((y * Math.PI) / 180));
    };
    expect(area(-60, -55) / area(-46, -42)).toBeCloseTo(1, 2);
    expect(area(-30, -30) / area(-46, -42)).toBeCloseTo(1, 2);
  });
  it('mide distancias y rumbos', () => {
    expect(distance(-50, -40, -50, -41)).toBeCloseTo(111.19, 1);
    expect(distance(-50, -40, -49, -40)).toBeCloseTo(85.18, 1);
    expect(bearing(-50, -40, -50, -41)).toBeCloseTo(180, 5);
    expect(bearing(-50, 0, -49, 0)).toBeCloseTo(90, 5);
    const v = [0, 0, 0];
    unit(-50, -40, v, 0);
    expect(Math.hypot(...v)).toBeCloseTo(1, 6);
  });
});

describe('datos', () => {
  for (const [name, raw] of [['comprimidos', gzipSync(file(sample))], ['sin comprimir', file(sample)]] as const)
    it(`lee archivos ${name}`, () => {
      const t = decode(raw);
      expect(t.count).toBe(4);
      expect(t.id).toEqual(['A2000-01', 'C2000-01', 'C2001-01', 'A2003-01']);
      expect(t.lon[79]).toBeCloseTo(-44.1, 4);
      expect(t.amp[0]).toBeCloseTo(12.3, 4);
      expect(t.rad[0]).toBe(80);
      expect(t.vel[0]).toBeCloseTo(0.55, 5);
      expect(t.far[0]).toBeCloseTo(distance(-52, -40, -44.1, -40), 0);
      expect([t.y0, t.y1]).toEqual([2000, 2003]);
    });
  it('rechaza un archivo cortado', () => expect(() => decode(file(sample).slice(0, -5))).toThrow());

  const t = decode(file(sample));
  it('filtra por tipo, vida, recorrido, años y ventana', () => {
    expect(select(t, all, 2000, 2003, [0, 1], formed)).toEqual([0, 1, 2, 3]);
    expect(select(t, { ...all, kind: 1 }, 2000, 2003, [0, 1], formed)).toEqual([1, 2]);
    expect(select(t, { ...all, life: 70 }, 2000, 2003, [0, 1], formed)).toEqual([0, 2]);
    expect(select(t, all, 2001, 2003, [0, 1], formed)).toEqual([2, 3]);
    expect(select(t, all, 2000, 2003, [0.1, 0.5], formed)).toEqual([0, 2]);
  });
  it('dibuja solo los que salen mar afuera', () => {
    expect(select(t, all, 2000, 2003, [0, 1])).toEqual([0]);
    expect(select(t, { ...all, kind: 1 }, 2000, 2003, [0, 1])).toEqual([]);
    expect(select(t, { ...all, route: 'far' }, 2000, 2003, [0, 1])).toEqual([0]);
  });
  it('cuenta los vivos de cada día, también de un año al otro', () => {
    const d = daily(t, [0, 1, 2, 3], 2000, 2001);
    const at = (s: string) => dayOf(s) - d.from;
    expect(d.inside[0][at('2000-02-29')]).toBe(0);
    expect(d.inside[0][at('2000-03-01')]).toBe(1);
    expect(d.outside[0][at('2000-03-01') + 59]).toBe(0);
    expect(d.outside[0][at('2000-03-01') + 60]).toBe(1);
    expect(d.outside[0][at('2000-03-01') + 80]).toBe(0);
    expect(d.inside[1][at('2001-01-18')]).toBe(1);
    expect(d.inside[1][at('2001-01-19')]).toBe(0);
    const only = daily(t, [1, 2], 2001, 2001);
    expect(only.inside[1][0]).toBe(1);
  });
  it('resume por año', () => {
    const r = tally(t, all);
    expect([...r.born[0]]).toEqual([1, 0, 0, 1]);
    expect([...r.born[1]]).toEqual([1, 1, 0, 0]);
    expect([...r.left[0]]).toEqual([1, 0, 0, 0]);
    expect(lastFull(t, all)).toBe(2002);
    const g = group(t, all, [0, 1], (y) => y);
    expect(g.get(2001)![1]).toMatchObject({ born: 1, left: 0, share: 0 });
    expect(g.get(2000)![0]).toMatchObject({ born: 1, left: 1, share: 100, life: 80 });
  });
});

describe('tendencias', () => {
  it('encuentra una pendiente conocida y no se deja llevar por un valor raro', () => {
    const x = Array.from({ length: 40 }, (_, i) => 1980 + i);
    const y = x.map((v, i) => 5 + 0.3 * (v - 1980) + (i % 2 ? 0.1 : -0.1));
    y[20] = 500;
    const t = trend(x, y)!;
    expect(t.slope).toBeCloseTo(3, 1);
    expect(t.p).toBeLessThan(0.001);
  });
  it('no ve tendencia donde no la hay', () => {
    const x = Array.from({ length: 40 }, (_, i) => i);
    expect(trend(x, x.map((i) => Math.sin(i * 2.4)))!.p).toBeGreaterThan(0.3);
    expect(trend([1, 2, 3], [1, 2, 3])).toBeNull();
  });
  it('usa bien la normal y la mediana', () => {
    expect(twoSided(1.96)).toBeCloseTo(0.05, 3);
    expect(twoSided(0)).toBeCloseTo(1, 6);
    expect(median([3, 1, 2, 10])).toBe(2.5);
  });
});

describe('anillos y dirección', () => {
  it('el ángulo y la fracción del año son inversos, y el corte cae en un extremo', () => {
    for (const f of [0, 0.1, 0.25, 0.5, 0.77, 1]) expect(fraction(angle(f))).toBeCloseTo(f, 9);
    expect([0, 1]).toContain(fraction(-Math.PI / 2 + 0.001));
  });
  it('nunca junta más años de los que se leen ni sale de la serie', () => {
    const t = decode(file(sample, '1958-01-01', '2023-12-31'));
    expect(clampYears(t, 1990, 2010)).toEqual([2011 - MAX_YEARS, 2010]);
    expect(clampYears(t, 1900, 1959)).toEqual([1958, 1959]);
    expect(clampYears(t, 2030, 2040)).toEqual([2023, 2023]);
  });
  it('al cambiar de fuente conserva cuántos años se ven', () => {
    const t = decode(file(sample, '1993-01-01', '2026-05-15'));
    expect(fitYears(t, 1961, 1963)).toEqual([1993, 1995]);
    expect(fitYears(t, 2020, 2022)).toEqual([2020, 2022]);
    expect(fitYears(t, 2030, 2030)).toEqual([2026, 2026]);
  });
  it('la dirección guarda y recupera lo que se ve', () => {
    Object.assign(state, { source: 'satelite', filter: { kind: 1, life: 180, route: 'far' }, y0: 1995, y1: 1999, t: dayOf('1997-05-06'), pick: 'C1997-12' });
    expect(fromHash(toHash())).toEqual({ source: 'satelite', window: [0, 1], filter: { kind: 1, life: 180, route: 'far' }, y0: 1995, y1: 1999, t: dayOf('1997-05-06'), pick: 'C1997-12' });
  });
  it('compara la Confluencia solo en los años comunes', () => {
    const modelo = { y0: 1990, lat: [-30, -30, -30, -39, -39, null, -39, -39, -39] };
    expect(gapBetween({ modelo, satelite: { y0: 1993, lat: [-37, -37, -37, -37, -37, -37] } })).toBeCloseTo(-2);
    expect(gapBetween({ modelo, satelite: { y0: 1997, lat: [-37, -37] } })).toBeNull();
    expect(gapBetween({ modelo })).toBeNull();
  });
  it('arma los frentes del año desde las diferencias', () => {
    const f = { modelo: { y0: 1990, anual: [[[-5500, -4000, 10, 5], [-5000, -3800, -20, 0]], [null, null]] as [number[] | null, number[] | null][] } };
    expect(curves(f, 'modelo', 1990)).toEqual([[[-55, -40], [-54.9, -39.95]], [[-50, -38], [-50.2, -38]]]);
    expect(curves(f, 'modelo', 1991)).toBeNull();
    expect(curves(f, 'modelo', 2005)).toBeNull();
    expect(curves(f, 'satelite', 1990)).toBeNull();
  });
  it('ignora direcciones rotas', () => {
    expect(fromHash('#y=abc&v=999&d=hoy&e=<script>&r=x')).toEqual({ source: 'modelo', window: [0, 1], filter: { kind: 'all', life: 28, route: 'out' } });
    // la época del año también viaja en el enlace
    state.window = [0.25, 0.5];
    expect(fromHash(toHash()).window).toEqual([0.25, 0.5]);
    state.window = [0, 1];
    expect(fromHash('#w=900-100').window).toEqual([0, 1]);
  });
});

describe('anillos', () => {
  const t = decode(file([...sample, { born: '2003-11-20', kind: 0, ...straight(30, -51, -40, 0) }]));
  const s = { y0: 2000, y1: 2001, window: [0, 1] as [number, number] };
  const outer = 370;
  const inner = outer - 2 * ring(outer, false, 1, 4);
  const g: Geometry = { cx: 500, cy: 400, outer, inner, lens: inner - 5, small: false };
  it('da un arco a cada remolino, sin que dos del mismo tipo se pisen', () => {
    const l = lanes(t, [3, 4], 2003, 2003);
    expect(l.arcs.map((a) => [a.i, a.lane])).toEqual([[3, 0], [4, 1]]);
    expect(l.depth).toEqual([[2, 0]]);
    // el que se formó en diciembre sigue en el anillo siguiente, y el carril se reusa cuando queda libre
    expect(lanes(t, [1, 2], 2001, 2001).arcs).toEqual([{ i: 1, ring: 0, lane: 0 }, { i: 2, ring: 0, lane: 0 }]);
    const two = lanes(t, [0, 1, 2], 2000, 2001);
    expect(two.arcs.filter((a) => a.i === 1).map((a) => a.ring)).toEqual([0, 1]);
    // lo que no se eligió no aparece, aunque estuviera activo
    expect(lanes(t, [2], 2001, 2001).arcs.map((a) => a.i)).toEqual([2]);
    expect(busy(t, all)).toBe(1);
  });
  it('encuentra el remolino y el día bajo el cursor', () => {
    const l = lanes(t, [0, 1, 2], 2000, 2001);
    const r = rows(g, 2, l.depth);
    const day = dayOf('2001-08-10');
    const a = angle((day + 0.5 - yearStart(2001)) / 365);
    const at = (q: number) => arcAt(g, t, l, s, g.cx + Math.cos(a) * q, g.cy + Math.sin(a) * q, 3);
    expect(at(laneRadius(g, r, 1, 1, 0))).toEqual({ i: 2, day });
    expect(at(laneRadius(g, r, 0, 1, 0))).toBeNull();
    expect(at(g.outer + 20)).toBeNull();
  });
  it('los carriles entran en su anillo', () => {
    for (const years of [1, 2, 3, 4, 5]) {
      const q = { ...g, inner: outer - years * ring(outer, false, 1, 15) };
      const r = rows(q, years, Array.from({ length: years }, () => [8, 7]));
      expect(laneRadius(q, r, years - 1, 0, 7) + r.thick / 2).toBeLessThanOrEqual(q.outer);
      expect(laneRadius(q, r, 0, 1, 6) - r.thick / 2).toBeGreaterThanOrEqual(q.inner);
    }
  });
  it('muestra solo los años que se leen en cada pantalla', () => {
    expect(readable(370, false, 1, 5)).toBe(5);
    expect(readable(370, false, 1, 11)).toBe(3);
    expect(readable(370, false, 1, 20)).toBe(1);
    expect(readable(370, false, 2, 5)).toBe(5);
    expect(readable(176, true, 2, 11)).toBeLessThan(3);
    expect(readable(370, false, 1, 90)).toBe(1);
    // tres años, lo que se ve al abrir, entran en un teléfono y dejan el mapa con tres cuartos del radio
    expect(readable(171, true, 2, 4)).toBeGreaterThanOrEqual(3);
    expect(3 * ring(171, true, 2, 4)).toBeLessThan(171 / 4);
    expect(3 * ring(370, false, 1, 4)).toBeLessThan(370 / 6);
  });
  it('acorta el período cuando no se lee y lo devuelve después', () => {
    const long = decode(file(sample, '1958-01-01', '2023-12-31'));
    Object.assign(state, { y0: 2001, y1: 2003 });
    setLimit(long, 1);
    expect([state.y0, state.y1]).toEqual([2003, 2003]);
    setLimit(long, 3);
    expect([state.y0, state.y1]).toEqual([2001, 2003]);
  });
  it('cambia cuántos años se ven sin mover el último', () => {
    const long = decode(file(sample, '1958-01-01', '2023-12-31'));
    Object.assign(state, { y0: 2001, y1: 2003 });
    setSpan(long, 1);
    expect([state.y0, state.y1]).toEqual([2003, 2003]);
    Object.assign(state, { y0: 1958, y1: 1958 });
    setSpan(long, 3);
    expect([state.y0, state.y1]).toEqual([1958, 1960]);
  });
});
