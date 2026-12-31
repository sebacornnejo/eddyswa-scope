import { COLORS, LIVES, type Route, type SourceId, type Tracks } from '../contract';
import { dict } from '../i18n';
import { dateLabel, yearDays, yearStart } from '../lib/time';
import { FRONT } from '../map/lens';
import { INSIDE } from '../rings/rings';
import { set, state } from '../state';
import { $, h, mount } from './dom';
import { s } from './svg';

const segment = <T extends string | number>(items: [T, string][], now: T, pick: (v: T) => void) =>
  h(
    'div',
    { class: 'seg', role: 'group' },
    items.map(([v, text]) => h('button', { type: 'button', 'data-k': String(v), 'aria-pressed': String(v === now), onclick: () => pick(v) }, text)),
  );

/** Fecha «12 mar» de una fracción del año. */
const dayName = (f: number) => dateLabel(yearStart(2001) + Math.min(364, Math.round(f * yearDays(2001))), state.lang, false);
const season = () => `${dayName(state.window[0])} – ${dayName(state.window[1])}`;
const whole = () => state.window[0] <= 0 && state.window[1] >= 1;

const line = (attrs: Record<string, string | number>) => s('svg', { viewBox: '0 0 34 14', 'aria-hidden': 'true' }, s('line', { x1: 0, x2: 34, y1: 7, y2: 7, ...attrs }));
/** Qué quiere decir cada sigla del mapa. brief: en una línea, para el teléfono. */
export function acronyms(brief = false): [string, string][] {
  const { filters: d, short } = dict(state.lang);
  return (['bmc', 'saf', 'stf'] as const).map((k) => [short[k], (brief ? d.brief : d.names)[k]]);
}
function key(): Node[] {
  const d = dict(state.lang).filters;
  return [
    h('p', { class: 'note' }, d.keyArc),
    h(
      'div',
      { class: 'key' },
      line({ stroke: COLORS[0], 'stroke-width': 5, opacity: INSIDE }), d.keyIn,
      line({ stroke: COLORS[0], 'stroke-width': 5 }), d.keyOut,
      line({ stroke: FRONT.color, 'stroke-width': FRONT.width, 'stroke-dasharray': FRONT.dash.join(' ') }), d.keyFront,
      ...acronyms().flatMap(([a, name]) => [h('b', {}, a), name]),
    ),
  ];
}

/** El menú está plegado: un botón y, en palabras, lo que hay elegido. */
export function renderTab(t: Tracks | null): void {
  const d = dict(state.lang);
  const f = state.filter;
  const open = state.panel === 'filters';
  mount(
    $('tab'),
    t && [
      h('button', { type: 'button', 'aria-expanded': String(open), 'aria-controls': 'dock', onclick: () => set({ panel: open ? 'none' : 'filters' }) }, d.tools.filters),
      h(
        'div',
        { class: 'now' },
        h('p', {}, d.filters.more(d.filters.lives[f.life])),
        f.route !== 'out' && h('p', {}, d.filters.routes[f.route]),
        !whole() && h('p', {}, `${d.filters.window} ${season()}`),
        h('p', {}, d.filters.sources[state.source]),
        h('p', { class: 'note' }, d.filters.sourceShort[state.source]),
      ),
    ],
  );
  mount($('legend'), t && [...key(), h('p', { class: 'note' }, d.filters.keyWidth)]);
  mount($('short'), t && acronyms(true).map(([a, name]) => h('span', {}, h('b', {}, a), ` ${name}`)));
  mount($('credit'), t && d.filters.credit[state.source]);
}

export function renderDock(t: Tracks | null): void {
  const d = dict(state.lang).filters;
  const f = state.filter;
  const el = $('dock');
  el.hidden = !t || state.panel !== 'filters';
  if (el.hidden) return mount(el);
  mount(
    el,
    h('div', { class: 'phead' }, h('h2', {}, d.title), h('button', { type: 'button', 'aria-label': dict(state.lang).close, onclick: () => set({ panel: 'none' }) }, '×')),
    h(
      'div',
      { class: 'pbody' },
      h('div', { class: 'group' }, h('span', {}, d.life), segment(LIVES.map((v) => [v, d.lives[v]] as [typeof v, string]), f.life, (life) => set({ filter: { ...f, life } }))),
      h('div', { class: 'group' }, h('span', {}, d.route), segment<Route>([['out', d.routes.out], ['far', d.routes.far]], f.route, (route) => set({ filter: { ...f, route } }))),
      h(
        'div',
        { class: 'group' },
        h('span', {}, d.source),
        segment<SourceId>([['modelo', d.sources.modelo], ['satelite', d.sources.satelite]], state.source, (source) => set({ source, pick: null, playing: false })),
        h('p', { class: 'note' }, d.sourceNote[state.source]),
      ),
      h(
        'div',
        { class: 'group' },
        h('span', {}, d.window),
        whole() ? h('p', { class: 'note' }, d.windowNote) : h('div', { class: 'between' }, season(), h('button', { type: 'button', class: 'link', onclick: () => set({ window: [0, 1] }) }, d.whole)),
      ),
      h('div', { class: 'group' }, h('h3', {}, d.key), key(), h('p', { class: 'note' }, d.keyWidth)),
    ),
  );
}

/** El menú se pliega solo: al tocar afuera, o cuando el cursor lo deja por un momento. */
export function autoFold(): void {
  const dock = $('dock');
  let timer = 0;
  const fold = () => state.panel === 'filters' && set({ panel: 'none' });
  const mine = (n: EventTarget | null) => n instanceof Node && (dock.contains(n) || $('tab').contains(n) || $('tools').contains(n));
  addEventListener(
    'pointerdown',
    (e) => {
      // un cierre que quedó pendiente no puede cerrar el menú recién abierto
      clearTimeout(timer);
      if (!mine(e.target)) fold();
    },
    true,
  );
  dock.addEventListener('pointerleave', (e) => {
    // con el teclado adentro no se cierra solo
    if (e.pointerType === 'mouse' && !dock.querySelector(':focus-visible')) timer = window.setTimeout(fold, 900);
  });
  dock.addEventListener('pointerenter', () => clearTimeout(timer));
}
