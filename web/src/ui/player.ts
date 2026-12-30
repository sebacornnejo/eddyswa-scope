import { dict } from '../i18n';
import { dateLabel, num } from '../lib/time';
import { set, SPEEDS, state } from '../state';
import { $, h, mount } from './dom';
import { s } from './svg';

let shown = '';
/** La fecha se escribe aparte: mientras corre cambia muchas veces por segundo. */
export function renderDate(): void {
  const text = dateLabel(state.t, state.lang);
  const el = document.querySelector('#player .date');
  if (el && (text !== shown || !el.textContent)) el.textContent = shown = text;
}

export function renderPlayer(ready: boolean, hooks: { toggle: () => void; zoom: (by: number) => void; home: () => void }): void {
  const d = dict(state.lang).play;
  const next = SPEEDS[(SPEEDS.indexOf(state.speed as (typeof SPEEDS)[number]) + 1) % SPEEDS.length]!;
  mount(
    $('player'),
    ready &&
      h(
        'div',
        {},
        h('button', { type: 'button', class: 'go', 'aria-label': state.playing ? d.pause : d.play, onclick: hooks.toggle }, state.playing ? '❚❚' : '▶'),
        h('span', { class: 'date' }, dateLabel(state.t, state.lang)),
        h('button', { type: 'button', title: d.speed, onclick: () => set({ speed: next }) }, `${num(state.speed, state.lang)} ${d.perSecond}`),
        h('button', { type: 'button', 'aria-pressed': String(state.labels), onclick: () => set({ labels: !state.labels }) }, d.labels),
      ),
  );
  mount(
    $('zoom'),
    ready && [
      h('button', { type: 'button', class: 'z', 'aria-label': d.in, onclick: () => hooks.zoom(1.4) }, '+'),
      h('button', { type: 'button', class: 'z', 'aria-label': d.out, onclick: () => hooks.zoom(1 / 1.4) }, '−'),
      h('button', { type: 'button', 'aria-label': d.home, title: d.home, onclick: hooks.home }, s('svg', { viewBox: '0 0 20 20' }, s('path', { d: 'M2 7V2h5M13 2h5v5M18 13v5h-5M7 18H2v-5' }))),
    ],
  );
}
