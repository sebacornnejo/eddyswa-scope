import { COLORS, NEVER, type Kind, type Tracks } from '../contract';
import { dict } from '../i18n';
import { num } from '../lib/time';
import { set, state } from '../state';
import { $, h, mount } from './dom';

export function renderBridge(t: Tracks | null, list: number[]): void {
  const d = dict(state.lang);
  const by = [0, 0];
  let left = 0;
  if (t)
    for (const i of list) {
      by[t.kind[i]!]!++;
      if (t.out[i] !== NEVER) left++;
    }
  const L = state.lang;
  const years = state.y0 === state.y1 ? `${state.y0}` : `${state.y0}–${state.y1}`;
  mount(
    $('reads'),
    t && [
      h('div', {}, h('small', {}, h('span', { class: 'long' }, `${d.read.period} `), years), h('b', {}, num(list.length, L), h('small', {}, ` ${d.read.eddies(list.length)}`))),
      ...([0, 1] as Kind[]).map((k) =>
        h('div', { class: 'opt2' }, h('small', {}, h('i', { style: `background:${COLORS[k]}` }), k === 0 ? d.read.anti : d.read.cyc), h('b', {}, num(by[k]!, L))),
      ),
      h('div', { class: 'opt' }, h('small', {}, d.read.left, h('span', { class: 'long' }, d.read.leftOf)), h('b', {}, list.length ? `${num((100 * left) / list.length, L)} %` : '–')),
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
