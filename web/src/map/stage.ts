/**
 * El escenario: cuatro lienzos superpuestos (mapa, trayectorias, anillos, movimiento) y los gestos sobre ellos.
 * Cada lienzo se redibuja solo cuando cambia algo que le toca.
 */
import { MAX_YEARS, type Kind, type Tracks } from '../contract';
import { curves, type Fronts } from '../data/front';
import { daily, type Daily } from '../data/load';
import { Projection } from '../lib/geo';
import { months, yearDays, yearOf, yearStart } from '../lib/time';
import { busy, lanes, type Lanes } from '../rings/lanes';
import { angle, arcAt, ring, drawCursor, drawPicked, drawRings, fraction, handle, readable, spacing, type Geometry, type State0 } from '../rings/rings';
import { set, state } from '../state';
import type { Basemap } from './basemap';
import { clip, drawBase, drawEddy, drawTracks, type Drawn, type Place, type Rect } from './lens';
import { Busy, drawNames, hits, settle, within, type Spot } from './names';

const LAYERS = ['base', 'tracks', 'rings', 'live'] as const;
type LayerName = (typeof LAYERS)[number];

/** Días de estela que deja cada remolino mientras corre el tiempo. */
const TRAIL = 120;

export interface Hover {
  x: number;
  y: number;
  /** remolino y punto bajo el cursor, o un día de los anillos */
  eddy?: { i: number; at: number };
  day?: number;
}

export class Stage {
  private el: Record<LayerName, HTMLCanvasElement>;
  private ctx: Record<LayerName, CanvasRenderingContext2D>;
  private dirty = new Set<LayerName>(LAYERS);
  private raf = 0;
  /** mientras el mapa se mueve se dibuja con menos detalle, y al soltar se completa */
  private quick = 0;
  private last = 0;
  private drawn: Drawn | null = null;
  private live: { i: number; x: number; y: number; r: number }[] = [];
  private days: { key: string; d: Daily } | null = null;
  private rows: { key: string; l: Lanes } | null = null;
  private load: { key: string; n: number } | null = null;
  /** remolino bajo el cursor: se resalta a la vez en el mapa y en su anillo */
  private hot = -1;
  /** día de su vida que señala el cursor */
  private hotDay = 0;
  private pointers = new Map<number, { x: number; y: number }>();
  private drag: null | { mode: 'pan' | 'time' | 'w0' | 'w1'; moved: boolean; x: number; y: number } = null;
  g: Geometry = { cx: 0, cy: 0, lens: 1, inner: 1, outer: 1, small: false };
  map: Basemap | null = null;
  fronts: Fronts = {};
  /** lo que ocupan los nombres del fondo: los de los remolinos los esquivan */
  /** lo que ocupan ciudades y números de la grilla, y dónde quedaron las siglas */
  private taken0: Rect[] = [];
  private spots: Spot[] = [];
  private full = 0;
  private busyMap: Busy | null = null;
  /** año de los frentes que están dibujados */
  private year = 0;
  tracks: Tracks | null = null;
  list: number[] = [];
  onHover: (h: Hover | null) => void = () => {};

  constructor(
    private host: HTMLElement,
    private words: () => { west: string; places: Place[]; title: string; frontNames: [string, string] },
    /** lo que tapan los paneles a cada lado */
    private taken: () => { left: number; right: number; bottom: number },
    private resized: () => void,
  ) {
    this.el = {} as Record<LayerName, HTMLCanvasElement>;
    this.ctx = {} as Record<LayerName, CanvasRenderingContext2D>;
    for (const k of LAYERS) {
      const c = document.createElement('canvas');
      host.append(c);
      this.el[k] = c;
      this.ctx[k] = c.getContext('2d')!;
    }
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    this.gestures(this.el.live);
  }

  get projection(): Projection {
    return new Projection(state.view, this.g.cx, this.g.cy, this.g.lens);
  }

  mark(...k: LayerName[]): void {
    for (const x of k.length ? k : LAYERS) this.dirty.add(x);
    if (!this.raf) this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const k of LAYERS) {
      this.el[k].width = Math.round(w * dpr);
      this.el[k].height = Math.round(h * dpr);
      this.ctx[k].setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    this.layout();
    this.mark();
    this.resized();
  }

  /** Carriles que pide un año cargado con estos filtros. */
  private busy(t: Tracks): number {
    const f = state.filter;
    const key = [t.head.id, f.kind, f.life, f.route].join();
    if (this.load?.key !== key) this.load = { key, n: busy(t, f) };
    return this.load.n;
  }

  /** Cuántos años juntos se leen con estos filtros en esta pantalla. */
  most(): number {
    return this.tracks ? readable(this.full, this.g.small, window.devicePixelRatio || 1, this.busy(this.tracks)) : MAX_YEARS;
  }

  /** Centra los anillos en la página y los corre solo si un panel los taparía. Con menos años, el mapa crece. */
  layout(): void {
    const { left, right, bottom } = this.taken();
    const [w, h] = [this.host.clientWidth, this.host.clientHeight - bottom];
    const small = Math.min(w, this.host.clientHeight) < 560;
    const edge = small ? 19 : 30;
    const outer = Math.min(h, w - right) / 2 - edge;
    // la ficha del teléfono achica el mapa por un momento: eso no cambia cuántos años se ven
    this.full = Math.min(this.host.clientHeight, w - right) / 2 - edge;
    const inner = outer - (state.y1 - state.y0 + 1) * ring(outer, small, window.devicePixelRatio || 1, this.tracks ? this.busy(this.tracks) : 1);
    const cx = Math.min(Math.max(w / 2, left + outer + edge), w - right - outer - edge);
    const g: Geometry = { cx, cy: h / 2, outer, inner, lens: inner - (small ? 3 : 5), small };
    // la leyenda va al costado: si los anillos llegan hasta ahí, queda solo en el menú
    document.body.classList.toggle('tight', cx - outer - edge < 250);
    if (JSON.stringify(g) === JSON.stringify(this.g)) return;
    this.g = g;
    this.host.dataset.g = [g.cx, g.cy, g.lens, g.inner, g.outer].map((v) => v.toFixed(1)).join();
    this.mark();
  }

  private ringState(): State0 {
    return { y0: state.y0, y1: state.y1, window: state.window };
  }

  private lanes(t: Tracks): Lanes {
    const f = state.filter;
    const key = [t.head.id, state.y0, state.y1, f.kind, f.life, f.route, state.window].join();
    if (this.rows?.key !== key) this.rows = { key, l: lanes(t, this.list, state.y0, state.y1) };
    return this.rows.l;
  }

  private daily(t: Tracks): Daily {
    const f = state.filter;
    const key = [t.head.id, state.y0, state.y1, f.kind, f.life, f.route, state.window].join();
    if (this.days?.key !== key) this.days = { key, d: daily(t, this.list, state.y0, state.y1) };
    return this.days.d;
  }

  /** Activos en una fecha: dentro de la zona y ya mar afuera. */
  count(day: number): { kind: Kind; inside: number; outside: number }[] {
    if (!this.tracks) return [];
    const d = this.daily(this.tracks);
    const j = Math.floor(day) - d.from;
    return ([0, 1] as Kind[]).map((kind) => ({ kind, inside: d.inside[kind][j] ?? 0, outside: d.outside[kind][j] ?? 0 }));
  }

  private frame(now: number): void {
    this.raf = 0;
    const t = this.tracks;
    if (state.playing && t) {
      const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
      this.last = now;
      const stop = this.stopAt(t);
      const next = state.t + dt * state.speed;
      if (next >= stop) set({ t: Math.floor(stop), playing: false });
      else set({ t: next });
      this.dirty.add('live');
    } else this.last = 0;
    const p = this.projection;
    const wipe = (k: LayerName) => {
      const c = this.ctx[k];
      c.clearRect(0, 0, this.host.clientWidth, this.host.clientHeight);
      return c;
    };
    if (yearOf(state.t) !== this.year) {
      this.year = yearOf(state.t);
      this.dirty.add('base');
    }
    if (this.dirty.has('base')) {
      const c = wipe('base');
      const { west, places } = this.words();
      this.taken0 = drawBase(c, p, this.map, { west, places, fronts: t && curves(this.fronts, t.head.id, this.year) }, !!this.quick);
      c.strokeStyle = '#5700ff';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(this.g.cx, this.g.cy, this.g.lens, 0, 2 * Math.PI);
      c.stroke();
    }
    if (this.dirty.has('tracks')) {
      const c = wipe('tracks');
      const pick = this.picked();
      if (t) {
        this.drawn = drawTracks(c, p, t, this.list, { dim: state.playing ? 0.22 : pick >= 0 ? 0.16 : 1, every: this.quick ? 4 : 1 });
        if (pick >= 0 && !state.playing) drawTracks(c, p, t, [pick], { dim: 1 });
      }
    }
    if (this.dirty.has('rings')) {
      const c = wipe('rings');
      if (t) drawRings(c, this.g, t, this.lanes(t), this.ringState(), months(state.lang), this.picked() >= 0);
    }
    // los nombres se acomodan cuando el mapa queda quieto; mientras se mueve, van con él
    if (t && !this.quick && (this.dirty.has('base') || this.dirty.has('tracks'))) {
      this.settle(p, t);
      this.dirty.add('live');
    }
    if (this.dirty.has('live')) this.drawLive(wipe('live'), p);
    this.dirty.clear();
    if (state.playing) this.mark('live');
  }

  private settle(p: Projection, t: Tracks): void {
    const f = curves(this.fronts, t.head.id, this.year);
    const b = (this.busyMap = new Busy(p));
    for (const c of f ?? []) b.line(c.map(([x, y]) => p.point(x, y)), 1);
    const d = this.drawn;
    for (let k = 0; d && k < d.size; k++) b.add(d.xy[2 * k]!, d.xy[2 * k + 1]!);
    const { title, frontNames } = this.words();
    this.spots = settle(p, b, this.taken0, t.head.zona, f, title, frontNames);
  }

  /** Hasta dónde corre: el final de la vida del elegido, o del período. */
  private stopAt(t: Tracks): number {
    const i = this.picked();
    return i >= 0 ? t.day0[i]! + t.n[i]! - 1 : Math.min(t.last, yearStart(state.y1 + 1) - 1);
  }

  picked(): number {
    return state.pick && this.tracks ? this.tracks.id.indexOf(state.pick) : -1;
  }

  private drawLive(c: CanvasRenderingContext2D, p: Projection): void {
    const t = this.tracks;
    this.live = [];
    if (!t) return;
    const pick = this.picked();
    // quieto, el mapa lleva solo trayectorias. Los círculos de todos salen mientras la fecha corre o se arrastra; si no, el del elegido y el que señala el cursor
    const moving = state.playing || (this.drag?.mode === 'time' && this.drag.moved);
    const alive = (pick >= 0 ? [pick] : moving ? this.list : []).filter((i) => t.day0[i]! <= state.t && t.day0[i]! + t.n[i]! - 1 >= state.t);
    if (state.playing) drawTracks(c, p, t, pick >= 0 ? [pick] : alive, { dim: 1, until: state.t, from: pick >= 0 ? undefined : state.t - TRAIL });
    // la ruta y el círculo del que está bajo el cursor se resaltan juntos: así se ve cuál es de cuál
    const hot = this.hot >= 0 && this.hot !== pick ? this.hot : -1;
    if (hot >= 0 && !state.playing) drawTracks(c, p, t, [hot], { dim: 1, glow: true });
    c.save();
    clip(c, p);
    for (const i of alive.sort((a, b) => Number(a === hot) - Number(b === hot))) {
      const q = drawEddy(c, p, t, i, state.t, { strong: i === pick, halo: i === hot, dim: hot < 0 || i === hot ? 1 : 0.3 });
      if (q) this.live.push({ i, ...q });
    }
    if (hot >= 0 && !moving) drawEddy(c, p, t, hot, this.hotDay, { halo: true });
    if (pick >= 0) this.ends(c, p, t, pick);
    this.labels(c, p, t, pick);
    c.restore();
    for (const i of new Set([this.hot, pick])) if (i >= 0) drawPicked(c, this.g, t, this.lanes(t), this.ringState(), i);
    const y = yearOf(state.t);
    drawCursor(c, this.g, this.ringState(), y, (state.t - yearStart(y)) / yearDays(y));
  }

  /** Dónde se formó (cuadrado vacío) y dónde terminó (cruz) el elegido. */
  private ends(c: CanvasRenderingContext2D, p: Projection, t: Tracks, i: number): void {
    const a = { x: 0, y: 0 };
    const s = t.start[i]!;
    c.strokeStyle = '#fff';
    c.lineWidth = 2;
    p.put(t.xyz, 3 * s, a);
    c.strokeRect(a.x - 4, a.y - 4, 8, 8);
    p.put(t.xyz, 3 * (s + t.n[i]! - 1), a);
    c.beginPath();
    c.moveTo(a.x - 5, a.y - 5);
    c.lineTo(a.x + 5, a.y + 5);
    c.moveTo(a.x + 5, a.y - 5);
    c.lineTo(a.x - 5, a.y + 5);
    c.stroke();
  }

  private labels(c: CanvasRenderingContext2D, p: Projection, t: Tracks, pick: number): void {
    c.font = "700 11px 'Fira Code', monospace";
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    const used: Rect[] = [...this.taken0, ...drawNames(c, p, this.spots)];
    c.font = "700 11px 'Fira Code', monospace";
    c.textAlign = 'left';
    const a = { x: 0, y: 0 };
    // a la derecha, a la izquierda, arriba o abajo: donde menos trayectorias tape
    const put = (i: number, x: number, y: number, gap = 0): boolean => {
      const s = t.id[i]!;
      const w = c.measureText(s).width + 8;
      const m = gap + 6;
      const free = ([[x + m, y - 8], [x - m - w, y - 8], [x - w / 2, y - m - 16], [x - w / 2, y + m]] as const)
        .map(([u, v]): Rect => [u, v, u + w, v + 16])
        .filter((b) => within(p, b, 1) && !used.some((u) => hits(u, b)))
        .map((b, k) => ({ b, cost: (state.playing ? 0 : (this.busyMap?.cost(b) ?? 0)) + k * 0.5 }))
        .sort((q, r) => q.cost - r.cost)[0];
      if (!free) return false;
      const { b } = free;
      used.push(b);
      c.fillStyle = 'rgba(0,0,0,0.78)';
      c.fillRect(b[0], b[1], w, 16);
      c.fillStyle = '#fff';
      c.fillText(s, b[0] + 4, b[1] + 8.5);
      return true;
    };
    const byReach = () => [...this.list].sort((x, y) => t.far[y]! - t.far[x]!);
    if (pick >= 0) {
      const q = this.live.find((l) => l.i === pick);
      if (q) put(pick, q.x, q.y, q.r);
    }
    if (!state.labels) {
      // sin nombres pedidos, uno solo: el que más lejos llegó, como punto de partida para el ojo
      if (pick >= 0 || state.playing) return;
      for (const i of byReach()) {
        p.put(t.xyz, 3 * (t.start[i]! + t.n[i]! - 1), a);
        if (put(i, a.x, a.y)) return;
      }
      return;
    }
    if (state.playing) for (const q of this.live) put(q.i, q.x, q.y, q.r);
    else
      for (const i of byReach()) {
        p.put(t.xyz, 3 * (t.start[i]! + t.n[i]! - 1), a);
        put(i, a.x, a.y);
      }
  }

  // ------------------------------------------------ gestos

  private find(x: number, y: number, reach: number): { i: number; at: number } | null {
    const g = this.g;
    if (Math.hypot(x - g.cx, y - g.cy) > g.lens) return null;
    const inside = this.live.filter((l) => Math.hypot(l.x - x, l.y - y) < Math.min(l.r, 24)).sort((a, b) => a.r - b.r)[0];
    let best = reach * reach;
    let r: { i: number; at: number } | null = null;
    const d = this.drawn;
    if (d && !state.playing)
      for (let k = 0; k < d.size; k++) {
        const q = (d.xy[2 * k]! - x) ** 2 + (d.xy[2 * k + 1]! - y) ** 2;
        if (q < best) {
          best = q;
          r = { i: d.who[k]!, at: d.at[k]! };
        }
      }
    if (inside && (!r || best > 9)) return { i: inside.i, at: this.tracks!.start[inside.i]! + Math.floor(state.t - this.tracks!.day0[inside.i]!) };
    return r;
  }

  /** Día bajo el puntero sobre los anillos. Con keep se queda en el año del cursor aunque el dedo se corra. */
  private dayAt(x: number, y: number, keep: boolean): number | null {
    const g = this.g;
    const r = Math.hypot(x - g.cx, y - g.cy);
    if (!this.tracks || (!keep && (r < g.inner || r > g.outer + 4))) return null;
    const years = state.y1 - state.y0 + 1;
    const f = fraction(Math.atan2(y - g.cy, x - g.cx));
    let year = state.y0 + Math.max(0, Math.min(years - 1, Math.floor((r - g.inner) / spacing(g, years))));
    if (keep) {
      // al cruzar el corte de arriba, sigue en el año de al lado; en las puntas del período, se queda
      year = yearOf(state.t);
      const by = (state.t - yearStart(year)) / yearDays(year) - f;
      if (Math.abs(by) > 0.6) {
        year += Math.sign(by);
        if (year < state.y0 || year > state.y1) return state.t;
      }
    }
    const day = yearStart(year) + Math.min(yearDays(year) - 1, Math.floor(f * yearDays(year)));
    return Math.max(this.tracks.first, Math.min(this.tracks.last, day));
  }

  private grip(x: number, y: number, touch: boolean): 'w0' | 'w1' | 'time' | null {
    const g = this.g;
    const reach = touch ? 24 : 12;
    const near = (a: number, r: number) => Math.hypot(g.cx + Math.cos(a) * r - x, g.cy + Math.sin(a) * r - y);
    const y0 = yearOf(state.t);
    const time = near(angle((state.t - yearStart(y0)) / yearDays(y0)), handle(g));
    const [w0, w1] = [near(angle(state.window[0]), g.outer + 3), near(angle(state.window[1]), g.outer + 3)];
    const best = Math.min(time, w0, w1);
    if (best > reach) return null;
    return best === time ? 'time' : best === w0 ? 'w0' : 'w1';
  }

  zoom(by: number, x = this.g.cx, y = this.g.cy): void {
    const before = this.projection.invert(x, y);
    const km = Math.max(350, Math.min(4200, state.view.km / by));
    const p = new Projection({ ...state.view, km }, this.g.cx, this.g.cy, this.g.lens);
    const after = p.invert(x, y);
    this.look(state.view.lon + before.lon - after.lon, state.view.lat + before.lat - after.lat, km);
  }

  look(lon: number, lat: number, km = state.view.km): void {
    clearTimeout(this.quick);
    this.quick = window.setTimeout(() => {
      this.quick = 0;
      this.mark('base', 'tracks');
    }, 160);
    set({ view: { lon: Math.max(-72, Math.min(20, lon)), lat: Math.max(-62, Math.min(-16, lat)), km } });
  }

  private gestures(el: HTMLElement): void {
    const at = (e: PointerEvent | WheelEvent) => {
      const b = el.getBoundingClientRect();
      return { x: e.clientX - b.left, y: e.clientY - b.top };
    };
    const inLens = (q: { x: number; y: number }) => Math.hypot(q.x - this.g.cx, q.y - this.g.cy) < this.g.lens;
    el.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      const q = at(e);
      const mode = this.grip(q.x, q.y, e.pointerType !== 'mouse') ?? (inLens(q) ? 'pan' : this.dayAt(q.x, q.y, false) !== null ? 'time' : null);
      // afuera de todo, soltar el elegido es lo natural
      if (!mode) return void (state.pick && this.choose(null));
      el.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, q);
      if (this.pointers.size === 1) this.drag = { mode, moved: false, ...q };
      if (mode === 'time' && this.pointers.size === 1) {
        const onIt = this.grip(q.x, q.y, e.pointerType !== 'mouse') === 'time';
        const d = onIt ? null : this.dayAt(q.x, q.y, false);
        set({ playing: false, ...(d === null ? {} : { t: d }) });
      }
      this.heat(-1);
      this.onHover(null);
    });
    el.addEventListener('pointermove', (e) => {
      const q = at(e);
      const old = this.pointers.get(e.pointerId);
      if (!old || !this.drag) {
        if (e.pointerType === 'mouse') this.hover(q);
        return;
      }
      if (this.pointers.size === 2) {
        const other = [...this.pointers].find(([id]) => id !== e.pointerId)![1];
        const was = Math.hypot(old.x - other.x, old.y - other.y);
        const is = Math.hypot(q.x - other.x, q.y - other.y);
        if (was > 10) this.zoom(is / was, (q.x + other.x) / 2, (q.y + other.y) / 2);
        this.drag.moved = true;
      } else if (Math.hypot(q.x - this.drag.x, q.y - this.drag.y) > 4 || this.drag.moved) {
        this.drag.moved = true;
        this.move(old, q);
      }
      this.pointers.set(e.pointerId, q);
    });
    const up = (e: PointerEvent) => {
      const q = at(e);
      const d = this.drag;
      this.pointers.delete(e.pointerId);
      if (this.pointers.size) return;
      this.drag = null;
      this.mark('live');
      if (e.type === 'pointerup' && d && !d.moved && d.mode === 'pan') {
        const f = this.find(q.x, q.y, e.pointerType === 'mouse' ? 9 : 22);
        this.choose(f);
      } else if (e.type === 'pointerup' && d && !d.moved && d.mode === 'time') {
        const f = this.arc(q.x, q.y, e.pointerType === 'mouse' ? 5 : 11);
        if (f) this.choose(f);
      }
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', () => {
      this.heat(-1);
      this.onHover(null);
    });
    el.addEventListener(
      'wheel',
      (e) => {
        const q = at(e);
        if (!inLens(q)) return;
        e.preventDefault();
        this.zoom(Math.exp(-Math.max(-80, Math.min(80, e.deltaY)) * 0.003), q.x, q.y);
      },
      { passive: false },
    );
  }

  private move(a: { x: number; y: number }, b: { x: number; y: number }): void {
    const mode = this.drag!.mode;
    if (mode === 'pan') {
      const p = this.projection;
      const [u, v] = [p.invert(a.x, a.y), p.invert(b.x, b.y)];
      this.look(state.view.lon + u.lon - v.lon, state.view.lat + u.lat - v.lat);
    } else if (mode === 'time') {
      const d = this.dayAt(b.x, b.y, true);
      if (d !== null) set({ t: d });
    } else {
      const f = fraction(Math.atan2(b.y - this.g.cy, b.x - this.g.cx));
      // en el corte, el ángulo salta de un extremo al otro: pasarse es volver al borde del año
      const [w0, w1] = state.window;
      if (mode === 'w0') set({ window: [f - w0 > 0.6 ? 0 : Math.min(f < 0.012 ? 0 : f, w1 - 0.04), w1] });
      else set({ window: [w0, w1 - f > 0.6 ? 1 : Math.max(f > 0.988 ? 1 : f, w0 + 0.04)] });
    }
  }

  /** Elige un remolino (y lleva la fecha a su vida) o suelta el que estaba. */
  choose(f: { i: number; at?: number } | null): void {
    const t = this.tracks;
    if (!t) return;
    if (!f) return set({ pick: null });
    const day = f.at === undefined ? t.day0[f.i]! : t.day0[f.i]! + f.at - t.start[f.i]!;
    set({ pick: t.id[f.i]!, t: state.playing ? state.t : day, panel: 'none' });
  }

  private arc(x: number, y: number, reach: number): { i: number; at: number } | null {
    const t = this.tracks;
    const a = t && arcAt(this.g, t, this.lanes(t), this.ringState(), x, y, reach);
    return a ? { i: a.i, at: t.start[a.i]! + a.day - t.day0[a.i]! } : null;
  }

  private heat(i: number, day = 0): void {
    if (this.hot === i && this.hotDay === day) return;
    this.hot = i;
    this.hotDay = day;
    this.mark('live');
  }

  private hover(q: { x: number; y: number }): void {
    const grip = this.grip(q.x, q.y, false);
    const f = this.find(q.x, q.y, 9) ?? (grip ? null : this.arc(q.x, q.y, 5));
    const t = this.tracks!;
    if (f) this.heat(f.i, t.day0[f.i]! + f.at - t.start[f.i]!);
    else this.heat(-1);
    const day = f || grip ? null : this.dayAt(q.x, q.y, false);
    this.el.live.style.cursor = f || grip || day !== null ? 'pointer' : Math.hypot(q.x - this.g.cx, q.y - this.g.cy) < this.g.lens ? 'grab' : 'default';
    this.onHover(f ? { ...q, eddy: f } : day !== null ? { ...q, day } : null);
  }
}

