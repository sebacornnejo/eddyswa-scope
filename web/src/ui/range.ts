/** Botones sobre las barras de los años: mover de a un año y cambiar cuántos se ven. Lo demás se hace arrastrando el marco. */
import type { Tracks } from '../contract';
import { dict } from '../i18n';
import { limit, setSpan, setYears, state } from '../state';
import { $, h, mount } from './dom';

export function renderRange(t: Tracks | null): void {
  const d = dict(state.lang).range;
  const n = state.y1 - state.y0 + 1;
  const max = limit();
  const go = (by: number) => () => setYears(t!, state.y0 + by, state.y1 + by);
  mount(
    $('range'),
    t && [
      h('small', {}, d.title, h('span', { class: 'long' }, d.title2)),
      h(
        'div',
        {},
        h('button', { type: 'button', 'aria-label': d.prev, title: d.prev, disabled: state.y0 <= t.y0, onclick: go(-1) }, '‹'),
        h('button', { type: 'button', class: 'span', 'aria-label': `${d.years(n)}. ${d.span}`, title: max > 1 ? d.span : d.crowded, disabled: max < 2, onclick: () => setSpan(t, (n % max) + 1) }, d.years(n)),
        h('button', { type: 'button', 'aria-label': d.next, title: d.next, disabled: state.y1 >= t.y1, onclick: go(1) }, '›'),
      ),
    ],
  );
}
