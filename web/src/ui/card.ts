import { COLORS, NEVER, type Kind, type Tracks } from '../contract';
import { dict } from '../i18n';
import { bearing } from '../lib/geo';
import { dateLabel, num, position } from '../lib/time';
import { set, state, toHash } from '../state';
import { $, h, mount } from './dom';
import { s } from './svg';

interface Hooks {
  center: (i: number) => void;
  replay: (i: number) => void;
}
let copied = 0;

/** Cuántas veces más rápido gira de lo que avanza (Chelton et al. 2011): por encima de 1 el remolino se lleva su agua. */
function hold(t: Tracks, i: number): number {
  const p = t.start[i]!;
  let v = 0;
  for (let k = 0; k < t.n[i]!; k++) v += t.vel[p + k]!;
  const steps = Math.floor((t.n[i]! - 1) / 5) * 5;
  const c = (t.path[i]! * 1000) / Math.max(1, steps * 86400);
  return v / t.n[i]! / Math.max(1e-4, c);
}

function lifeChart(t: Tracks, i: number): SVGElement {
  const [W, H] = [270, 86];
  const p = t.start[i]!;
  const n = t.n[i]!;
  let top = 5;
  for (let k = 0; k < n; k++) top = Math.max(top, t.amp[p + k]!);
  const x = (k: number) => (k / Math.max(1, n - 1)) * W;
  const y = (v: number) => H - 16 - (v / top) * (H - 28);
  let d = `M0 ${H - 16}`;
  for (let k = 0; k < n; k++) d += `L${x(k).toFixed(1)} ${y(t.amp[p + k]!).toFixed(1)}`;
  d += `L${W} ${H - 16}Z`;
  const color = COLORS[t.kind[i] as Kind];
  const now = Math.max(0, Math.min(n - 1, state.t - t.day0[i]!));
  const out = t.out[i]!;
  const label = (tx: number, ty: number, a: string, text: string) => s('text', { x: tx, y: ty, 'text-anchor': a, fill: '#b4b4be', 'font-size': 10 }, text);
  return s(
    'svg',
    { class: 'life', viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' },
    s('path', { d, fill: color, 'fill-opacity': 0.3, stroke: color, 'stroke-width': 1.5 }),
    out !== NEVER && s('line', { x1: x(out), x2: x(out), y1: 8, y2: H - 16, stroke: '#a8ff00', 'stroke-dasharray': '4 3' }),
    s('line', { x1: x(now), x2: x(now), y1: 0, y2: H - 16, stroke: '#fff', 'stroke-width': 1.5 }),
    label(0, H - 3, 'start', dateLabel(t.day0[i]!, state.lang, false)),
    label(W, H - 3, 'end', dateLabel(t.day0[i]! + n - 1, state.lang, false)),
    label(W, 9, 'end', `${dict(state.lang).card.amp}, ${dict(state.lang).card.max} ${num(top, state.lang)} cm`),
  );
}

export function renderCard(t: Tracks | null, i: number, hooks: Hooks): void {
  const el = $('card');
  el.hidden = !t || i < 0;
  if (!t || i < 0) return;
  const L = state.lang;
  const D = dict(L);
  const d = D.card;
  const p = t.start[i]!;
  const n = t.n[i]!;
  const e = p + n - 1;
  const k = t.kind[i] as Kind;
  let [amp, vel, rad] = [0, 0, 0];
  for (let q = p; q <= e; q++) {
    amp = Math.max(amp, t.amp[q]!);
    vel = Math.max(vel, t.vel[q]!);
    rad += t.rad[q]! / n;
  }
  const way = d.compass[Math.round(bearing(t.lon[p]!, t.lat[p]!, t.lon[e]!, t.lat[e]!) / 45) % 8]!;
  const r = hold(t, i);
  const fact = (name: string, value: (Node | string)[], wide = false) => h('div', { class: wide ? 'w' : '' }, h('dt', {}, name), h('dd', {}, value));
  mount(
    el,
    h('div', { class: 'phead' }, h('h2', {}, t.id[i]!, h('span', { class: 'mobonly' }, dateLabel(state.t, L))), h('button', { type: 'button', 'aria-label': D.close, onclick: () => set({ pick: null, playing: false }) }, '×')),
    h(
      'div',
      { class: 'pbody' },
      h('div', { class: 'kind' }, h('i', { style: `background:${COLORS[k]}` }), h('div', {}, h('b', {}, d.kinds[k]), h('small', {}, `${d.life} ${num(n, L)} ${d.days}`))),
      lifeChart(t, i),
      h('p', { class: 'note zone' }, t.out[i] === NEVER ? d.edge : d.edgeOut),
      h(
        'dl',
        { class: 'facts' },
        fact(d.born, [dateLabel(t.day0[i]!, L), h('small', {}, position(t.lon[p]!, t.lat[p]!, L))]),
        fact(d.died, [t.marks[i]! & 2 ? d.still : dateLabel(t.day0[i]! + n - 1, L), h('small', {}, position(t.lon[e]!, t.lat[e]!, L))]),
        fact(t.out[i] === NEVER ? d.never : d.left, [t.out[i] === NEVER ? '–' : d.onDay(num(t.out[i]!, L))]),
        fact(d.net, [`${num(t.net[i]!, L)} km`, h('small', {}, d.toward(way))]),
        fact(d.far, [`${num(t.far[i]!, L)} km`]),
        fact(d.path, [`${num(t.path[i]!, L)} km`]),
        fact(d.amp, [`${num(amp, L)} cm`, h('small', {}, d.max)]),
        fact(d.vel, [`${num(vel * 100, L)} cm/s`, h('small', {}, d.max)]),
        fact(d.rad, [`${num(rad, L)} km`]),
        fact(d.keep, [h('small', {}, r > 1 ? d.keepYes(num(r, L, r < 10 ? 1 : 0)) : d.keepNo)], true),
      ),
      t.marks[i]! & 1 ? h('p', { class: 'note' }, d.split) : null,
      h(
        'div',
        { class: 'actions' },
        h('button', { type: 'button', class: 'act solid', onclick: () => hooks.replay(i) }, state.playing ? d.pause : `▶ ${d.replay}`),
        h('button', { type: 'button', class: 'act', onclick: () => hooks.center(i) }, d.center),
        h(
          'button',
          {
            type: 'button',
            class: 'act',
            onclick: async () => {
              try {
                await navigator.clipboard.writeText(location.href.split('#')[0] + toHash());
                // si en el medio se cerró o se eligió otro, no hay nada que redibujar
                const again = () => state.pick === t.id[i] && renderCard(t, i, hooks);
                clearTimeout(copied);
                copied = window.setTimeout(() => ((copied = 0), again()), 1500);
                again();
              } catch {
                /* sin permiso para copiar: la dirección ya está en la barra del navegador */
              }
            },
          },
          copied ? d.copied : d.copy,
        ),
      ),
    ),
  );
}
