import { COLORS, type Kind, type KindFilter, type Tracks } from '../contract';
import { passes } from '../data/load';
import { dict } from '../i18n';
import { num } from '../lib/time';
import { set, state } from '../state';
import { $, h, mount } from './dom';

/** list: todos los formados, de los dos tipos, con los demás filtros. Los tres números son también los botones que eligen el tipo. */
export function renderBridge(t: Tracks | null, list: number[]): void {
  const d = dict(state.lang);
  const L = state.lang;
  const kind = state.filter.kind;
  const by = [0, 0];
  let [left, of] = [0, 0];
  if (t)
    for (const i of list) {
      const k = t.kind[i]!;
      by[k]!++;
      if (kind !== 'all' && k !== kind) continue;
      of++;
      if (passes(t, i, state.filter)) left++;
    }
  const years = state.y0 === state.y1 ? `${state.y0}` : `${state.y0}–${state.y1}`;
  const pick = (k: KindFilter, ...inside: (Node | string)[]) =>
    h('button', { type: 'button', 'data-k': String(k), 'aria-pressed': String(kind === k), onclick: () => set({ filter: { ...state.filter, kind: k } }) }, ...inside);
  mount(
    $('reads'),
    t && [
      pick('all', h('small', {}, h('span', { class: 'long' }, `${d.read.period} `), years), h('b', {}, num(list.length, L), h('small', {}, ` ${d.read.eddies(list.length)}`))),
      ...([0, 1] as Kind[]).map((k) => pick(k, h('small', {}, h('i', { style: `background:${COLORS[k]}` }), k === 0 ? d.read.anti : d.read.cyc), h('b', {}, num(by[k]!, L)))),
      h('div', { class: 'opt' }, h('small', {}, d.read.left, h('span', { class: 'long' }, d.read.leftOf)), h('b', {}, of ? [`${num((100 * left) / of, L)} %`, h('small', {}, ` ${num(left, L)} ${d.read.eddies(left)}`)] : '–')),
    ],
  );
  const tab = (panel: 'history' | 'about' | 'filters', text: string, cls = '') =>
    h('button', { type: 'button', class: cls, 'aria-expanded': String(state.panel === panel), 'aria-label': panel === 'about' ? d.tools.about : undefined, onclick: () => set({ panel: state.panel === panel ? 'none' : panel }) }, text);
  mount(
    $('tools'),
    tab('filters', d.tools.filters, 'mobonly'),
    tab('history', d.tools.history),
    h(
      'button',
      { type: 'button', 'aria-label': d.tools.lang, onclick: () => set({ lang: state.lang === 'es' ? 'en' : 'es' }) },
      h('span', { class: L === 'es' ? 'cur' : '' }, 'ES'),
      h('span', {}, '/'),
      h('span', { class: L === 'en' ? 'cur' : '' }, 'EN'),
    ),
    tab('about', '?'),
  );
}
