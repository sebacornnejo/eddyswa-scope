import { LIVES, MAX_YEARS, type Filter, type KindFilter, type Lang, type MinLife, type Route, type SourceId, type Tracks, type View } from './contract';
import { dayOf, iso, yearDays, yearStart } from './lib/time';

export const HOME: View = { lon: -51, lat: -42, km: 1100 };

export interface State {
  lang: Lang;
  source: SourceId;
  filter: Filter;
  y0: number;
  y1: number;
  /** ventana de nacimiento dentro del año, en fracciones: [0, 1] es el año entero */
  window: [number, number];
  /** fecha que marca el cursor, en días (con decimales mientras corre) */
  t: number;
  playing: boolean;
  /** días por segundo */
  speed: number;
  labels: boolean;
  /** remolino elegido */
  pick: string | null;
  panel: 'none' | 'history' | 'about' | 'filters';
  view: View;
}

type Key = keyof State;
type Listener = (changed: Set<Key>) => void;

export const SPEEDS = [15, 30, 60, 120] as const;

export const state: State = {
  lang: 'es',
  source: 'modelo',
  filter: { kind: 'all', life: 70, route: 'all' },
  // los últimos años completos: a los nacidos a fines de 2023 no les da el tiempo de cumplir la vida mínima
  y0: 2020,
  y1: 2022,
  window: [0, 1],
  t: 0,
  playing: false,
  speed: 30,
  labels: false,
  pick: null,
  panel: 'none',
  view: { ...HOME },
};

const listeners: Listener[] = [];
export const subscribe = (f: Listener): void => void listeners.push(f);

let pending: Set<Key> | null = null;
export function set(patch: Partial<State>): void {
  const changed = new Set<Key>();
  for (const [k, v] of Object.entries(patch) as [Key, never][]) {
    if (state[k] === v) continue;
    state[k] = v;
    changed.add(k);
  }
  if (!changed.size) return;
  if (pending) {
    changed.forEach((k) => pending!.add(k));
    return;
  }
  // varios cambios en el mismo instante se avisan juntos
  pending = changed;
  queueMicrotask(() => {
    const c = pending!;
    pending = null;
    for (const f of listeners) f(c);
  });
}

/** Ajusta los años a lo que tiene la serie y al máximo que se puede ver junto. */
export function clampYears(t: Tracks, y0: number, y1: number): [number, number] {
  const a = Math.max(t.y0, Math.min(t.y1, Math.round(Math.min(y0, y1))));
  const b = Math.max(t.y0, Math.min(t.y1, Math.round(Math.max(y0, y1))));
  return [Math.max(a, b - most + 1), b];
}

/** El mismo largo de período, corrido lo necesario para que entre en la serie. */
export function fitYears(t: Tracks, y0: number, y1: number): [number, number] {
  const len = Math.min(most, Math.abs(y1 - y0) + 1, t.y1 - t.y0 + 1);
  const a = Math.max(t.y0, Math.min(t.y1 - len + 1, Math.max(y0, y1) - len + 1));
  return [a, a + len - 1];
}

/** Cambia el período y deja el cursor en la misma época del año, dentro de lo elegido. */
/** Largo que eligió la persona. Si con otros filtros no se lee, se acorta, y vuelve cuando se puede. */
let wanted = 0;
/** Cuántos años juntos se leen con estos filtros en esta pantalla. */
let most = MAX_YEARS;
export const limit = (): number => most;
export function setLimit(t: Tracks, n: number): void {
  most = n;
  const now = state.y1 - state.y0 + 1;
  if (now > n) {
    wanted = Math.max(wanted, now);
    span(t, n);
  } else if (wanted > now && n > now) span(t, Math.min(wanted, n));
}

/** Cambia cuántos años se ven, sin mover el último. */
export function setSpan(t: Tracks, n: number): void {
  wanted = n;
  span(t, n);
}
function span(t: Tracks, n: number): void {
  const b = Math.max(state.y1, t.y0 + n - 1);
  setYears(t, b - n + 1, b);
}

export function setYears(t: Tracks, y0: number, y1: number): void {
  const [a, b] = clampYears(t, y0, y1);
  const from = yearStart(a);
  const to = yearStart(b + 1) - 1;
  let c = state.t;
  if (c < from || c > to) c = yearStart(b) + Math.floor(yearDays(b) / 2);
  set({ y0: a, y1: b, t: Math.max(t.first, Math.min(t.last, c)) });
}

// ------------------------------------------------ dirección compartible: #modelo/2019-2023/A2021-07/2021-05-02/A/70/out

const kindText = (k: KindFilter) => (k === 'all' ? 'AC' : k === 0 ? 'A' : 'C');

export function toHash(): string {
  const f = state.filter;
  const q = new URLSearchParams();
  q.set('y', `${state.y0}-${state.y1}`);
  if (state.source !== 'modelo') q.set('s', state.source);
  if (f.kind !== 'all') q.set('k', kindText(f.kind));
  if (f.life !== 70) q.set('v', String(f.life));
  if (f.route !== 'all') q.set('r', f.route);
  q.set('d', iso(state.t));
  if (state.pick) q.set('e', state.pick);
  return `#${q}`;
}

export function fromHash(hash: string): Partial<State> {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  const r: Partial<State> = {};
  const y = /^(\d{4})-(\d{4})$/.exec(q.get('y') ?? '');
  if (y) Object.assign(r, { y0: Number(y[1]), y1: Number(y[2]) });
  if (q.get('s') === 'satelite') r.source = 'satelite';
  const life = Number(q.get('v'));
  const route = q.get('r');
  r.filter = {
    kind: q.get('k') === 'A' ? 0 : q.get('k') === 'C' ? 1 : 'all',
    life: (LIVES as readonly number[]).includes(life) ? (life as MinLife) : 70,
    route: route === 'out' || route === 'far' ? (route as Route) : 'all',
  };
  const d = q.get('d') ?? '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(dayOf(d))) r.t = dayOf(d);
  const e = q.get('e') ?? '';
  if (/^[AC]\d{4}-\d{2,3}$/.test(e)) r.pick = e;
  return r;
}
