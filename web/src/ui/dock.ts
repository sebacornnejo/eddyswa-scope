import { COLORS, LIVES, type Kind, type KindFilter, type Route, type SourceId, type Tracks } from '../contract';
import { dict } from '../i18n';
import { dateLabel, yearDays, yearStart } from '../lib/time';
import { set, setYears, state } from '../state';
import { $, h, mount } from './dom';
import { s } from './svg';

const segment = <T extends string | number>(items: [T, string][], now: T, pick: (v: T) => void, chip?: (v: T) => string | undefined) =>
  h(
    'div',
    { class: chip ? 'seg tight' : 'seg', role: 'group' },
    items.map(([v, text]) => {
      const c = chip?.(v);
      return h('button', { type: 'button', 'data-k': String(v), 'aria-pressed': String(v === now), onclick: () => pick(v) }, c && h('i', { style: `background:${c}` }), text);
    }),
  );

/** Fecha «12 mar» de una fracción del año. */
const dayName = (f: number) => dateLabel(yearStart(2001) + Math.min(364, Math.round(f * yearDays(2001))), state.lang, false);

export function renderDock(t: Tracks | null): void {
  const d = dict(state.lang).filters;
  const f = state.filter;
  const el = $('dock');
  el.classList.toggle('open', state.panel === 'filters');
  if (!t) return mount(el);
  const years = Array.from({ length: t.y1 - t.y0 + 1 }, (_, i) => t.y0 + i);
  const choose = (value: number, onpick: (y: number) => void, label: string) =>
    h('label', {}, label, h('select', { value, onchange: (e: Event) => onpick(Number((e.target as HTMLSelectElement).value)) }, years.map((y) => h('option', { value: y }, String(y)))));
  const whole = state.window[0] <= 0 && state.window[1] >= 1;
  const line = (attrs: Record<string, string | number>) => s('svg', { viewBox: '0 0 34 14', 'aria-hidden': 'true' }, s('line', { x1: 0, x2: 34, y1: 7, y2: 7, ...attrs }));
  mount(
    el,
    h('div', { class: 'phead' }, h('h2', {}, d.title), h('button', { type: 'button', class: 'mobonly', 'aria-label': dict(state.lang).close, onclick: () => set({ panel: 'none' }) }, '×')),
    h(
      'div',
      { class: 'pbody' },
      h(
        'div',
        { class: 'group' },
        h('span', {}, d.kind),
        segment<KindFilter>([['all', d.all], [0, d.kinds[0]], [1, d.kinds[1]]], f.kind, (kind) => set({ filter: { ...f, kind } }), (k) => (k === 'all' ? undefined : COLORS[k as Kind])),
        h('p', { class: 'note' }, d.kindNote[f.kind]),
      ),
      h('div', { class: 'group' }, h('span', {}, d.life), segment(LIVES.map((v) => [v, d.lives[v]] as [typeof v, string]), f.life, (life) => set({ filter: { ...f, life } }))),
      h('div', { class: 'group' }, h('span', {}, d.route), segment<Route>([['all', d.routes.all], ['out', d.routes.out], ['far', d.routes.far]], f.route, (route) => set({ filter: { ...f, route } }))),
      h(
        'div',
        { class: 'group' },
        h('span', {}, `${d.years}. ${d.max}`),
        h('div', { class: 'stepper' }, choose(state.y0, (y) => setYears(t, y, Math.min(Math.max(y, state.y1), y + 9)), d.from), choose(state.y1, (y) => setYears(t, Math.max(Math.min(y, state.y0), y - 9), y), d.to)),
      ),
      h(
        'div',
        { class: 'group' },
        h('span', {}, d.window),
        whole ? h('p', { class: 'note' }, d.windowNote) : h('div', { class: 'between' }, `${dayName(state.window[0])} – ${dayName(state.window[1])}`, h('button', { type: 'button', class: 'link', onclick: () => set({ window: [0, 1] }) }, d.whole)),
      ),
      h(
        'div',
        { class: 'group' },
        h('span', {}, d.source),
        segment<SourceId>([['modelo', d.sources.modelo], ['satelite', d.sources.satelite]], state.source, (source) => set({ source })),
        h('p', { class: 'note' }, d.sourceNote[state.source]),
      ),
      h(
        'div',
        { class: 'group' },
        h('h3', {}, d.key),
        h(
          'div',
          { class: 'key' },
          line({ stroke: COLORS[0], 'stroke-width': 2, opacity: 0.35 }), d.keyIn,
          line({ stroke: COLORS[0], 'stroke-width': 2 }), d.keyOut,
          line({ stroke: '#a8ff00', 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }), d.keyZone,
        ),
        h('p', { class: 'note' }, d.keyWidth),
      ),
    ),
  );
}
