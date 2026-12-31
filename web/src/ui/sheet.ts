import { COLORS, type Kind, type Tracks } from '../contract';
import { group, lastFull, type Group } from '../data/yearly';
import { dict } from '../i18n';
import { trend } from '../lib/stats';
import { num } from '../lib/time';
import { gapBetween, type Front } from '../data/front';
import { fitYears, set, setYears, state } from '../state';
import { acronyms } from './dock';
import { $, h, mount } from './dom';
import { s } from './svg';

const [W, H, L, B] = [420, 170, 38, 18];

function nice(lo: number, hi: number): number[] {
  const raw = (hi - lo) / 3 || 1;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((v) => v >= raw)!;
  const r: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) r.push(Number(v.toFixed(6)));
  return r;
}

interface Line {
  color: string;
  y: number[];
  name?: string;
}
function chart(title: string, x: number[], lines: Line[], digits: number, zero: boolean, t: Tracks, note?: string): HTMLElement {
  const d = dict(state.lang).history;
  const all = lines.flatMap((l) => l.y).filter(Number.isFinite);
  let [lo, hi] = [zero ? 0 : Math.min(...all), Math.max(...all)];
  if (!all.length) [lo, hi] = [0, 1];
  const pad = (hi - lo || 1) * 0.08;
  hi += pad;
  if (!zero) lo -= pad;
  const [x0, x1] = [x[0]!, x[x.length - 1]!];
  const px = (v: number) => L + ((v - x0 + 0.5) / (x1 - x0 + 1)) * (W - L - 4);
  const py = (v: number) => H - B - ((v - lo) / (hi - lo)) * (H - B - 8);
  const trends = lines.map((l) => trend(x, l.y));
  const [a, b] = [Math.max(x0, state.y0), Math.min(x1, state.y1)];
  const unitw = (W - L - 4) / (x1 - x0 + 1);
  const svg = s(
    'svg',
    { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': title },
    a <= b && s('rect', { x: px(a) - unitw / 2, y: 4, width: (b - a + 1) * unitw, height: H - B - 4, fill: '#a8ff00', 'fill-opacity': 0.13 }),
    nice(lo, hi).flatMap((v) => [s('line', { x1: L, x2: W, y1: py(v), y2: py(v), stroke: '#26262e' }), s('text', { x: L - 5, y: py(v) + 3.5, 'text-anchor': 'end' }, num(v, state.lang, Number.isInteger(v) ? 0 : 1))]),
    x.filter((y) => y % 10 === 0).map((y) => s('text', { x: px(y), y: H - 4, 'text-anchor': 'middle' }, String(y))),
    lines.flatMap((l, i): Node[] => {
      const tr = trends[i];
      const ok = x.map((_, j) => j).filter((j) => Number.isFinite(l.y[j]!));
      return [
        s('path', { d: ok.map((j, q) => `${q ? 'L' : 'M'}${px(x[j]!).toFixed(1)} ${py(l.y[j]!).toFixed(1)}`).join(''), fill: 'none', stroke: l.color, 'stroke-opacity': 0.35 }),
        ...ok.map((j) => s('circle', { cx: px(x[j]!), cy: py(l.y[j]!), r: 2.4, fill: l.color })),
        ...(tr ? [s('line', { x1: px(x[ok[0]!]!), x2: px(x[ok[ok.length - 1]!]!), y1: py(tr.from), y2: py(tr.to), stroke: tr.p < 0.05 ? '#fff' : l.color, 'stroke-width': 2, 'stroke-dasharray': tr.p < 0.05 ? undefined : '3 5' })] : []),
      ];
    }),
  );
  return h(
    'div',
    { class: 'chart', 'data-k': title },
    h('h3', {}, title),
    h(
      'p',
      {},
      lines.map((l, i) => {
        const tr = trends[i];
        return tr && h('span', {}, h('i', { style: `background:${l.color}` }), `${tr.slope > 0 ? '+' : ''}${num(tr.slope, state.lang, digits)} ${d.perDecade}`, h('small', {}, ` ${tr.p < 0.05 ? d.clear : d.unclear}`));
      }),
    ),
    h(
      'div',
      {
        onclick: (e: MouseEvent) => {
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
          const q = ((e.clientX - r.left) / r.width) * W;
          const y = Math.max(x0, Math.min(x1, Math.floor(x0 + (q - L) / unitw)));
          // el año tocado, en el medio de un período del mismo largo
          const len = state.y1 - state.y0;
          setYears(t, ...fitYears(t, y - Math.floor(len / 2), y - Math.floor(len / 2) + len));
          set({ panel: 'none' });
        },
      },
      svg,
    ),
    note && h('p', { class: 'note' }, note),
  );
}

export function renderHistory(t: Tracks, front: Front): (Node | null)[] {
  const d = dict(state.lang).history;
  const f = state.filter;
  const end = lastFull(t, f);
  const x = Array.from({ length: end - t.y0 + 1 }, (_, i) => t.y0 + i);
  const g = group(t, f, state.window, (y) => (y <= end ? y : null));
  const kinds = ([0, 1] as Kind[]).filter((k) => f.kind === 'all' || f.kind === k);
  const lines = (key: keyof Group): Line[] => kinds.map((k) => ({ color: COLORS[k], y: x.map((y) => g.get(y)?.[k][key] ?? (key === 'born' || key === 'left' ? 0 : NaN)) }));
  const fr = front[state.source];
  const by = group(t, f, state.window, (y) => (y <= end ? Math.floor(y / 10) * 10 : null));
  const span = (dec: number) => Math.min(end, dec + 9) - Math.max(t.y0, dec) + 1;
  const L_ = state.lang;
  const bias = gapBetween(front);
  const n = (v: number | undefined, dig = 0) => (v === undefined || !Number.isFinite(v) ? '–' : num(v, L_, dig));
  return [
    h('p', {}, d.lead(t.y0, end) + (end < t.y1 ? d.open(end + 1, t.y1) : '')),
    h(
      'div',
      { class: 'charts' },
      chart(d.births, x, lines('born'), 2, true, t),
      chart(d.left, x, lines('left'), 2, true, t),
      chart(d.share, x, lines('share'), 1, true, t),
      chart(d.far, x, lines('far'), 0, true, t),
      chart(d.life, x, lines('life'), 1, true, t),
      chart(d.lat, x, lines('lat'), 2, false, t),
      fr ? chart(d.front, x, [{ color: '#fff', y: x.map((y) => fr.lat[y - fr.y0] ?? NaN) }], 2, false, t, d.frontNote + (bias === null ? '' : d.frontBias(num(Math.abs(bias), L_, 1), bias < 0))) : null,
    ),
    h('p', { class: 'note' }, `${d.test} ${state.source === 'modelo' ? d.note : ''}`),
    h('h3', {}, d.table),
    h(
      'div',
      { class: 'scroll' },
      h(
        'table',
        {},
        h('thead', {}, h('tr', {}, h('th', {}, d.decade), h('th', {}, d.births), h('th', {}, d.left), h('th', {}, d.share), h('th', {}, d.life), h('th', {}, d.far))),
        h(
          'tbody',
          {},
          [...by.keys()].sort().flatMap((dec) =>
            kinds.map((k, i) => {
              const q = by.get(dec)![k];
              const label = span(dec) === 10 ? `${dec}–${dec + 9}` : `${Math.max(t.y0, dec)}–${Math.min(end, dec + 9)}`;
              return h('tr', {}, h('th', {}, i ? '' : label), h('td', {}, h('i', { style: `background:${COLORS[k]}` }), n(q.born / span(dec), 1)), h('td', {}, n(q.left / span(dec), 1)), h('td', {}, n(q.share)), h('td', {}, n(q.life)), h('td', {}, n(q.far)));
            }),
          ),
        ),
      ),
    ),
  ];
}

const link = (href: string, text: string) => h('a', { href, target: '_blank', rel: 'noopener' }, text);

export function renderAbout(): Node[] {
  const d = dict(state.lang).about;
  const list = (items: (string | Node)[]) => h('ul', { class: 'list' }, items.map((x) => h('li', {}, x)));
  return [
    h('p', {}, d.what),
    h('div', { class: 'key' }, acronyms().flatMap(([k, name]) => [h('b', {}, k), name])),
    h('h3', {}, d.how),
    list(d.steps),
    h('h3', {}, d.limits),
    list(d.limit),
    h('h3', {}, d.data),
    list([
      link('https://doi.org/10.25914/608097cb3433f', 'ACCESS-OM2-01 IAF, 1958–2023 (COSIMA)'),
      link('https://doi.org/10.5194/gmd-13-401-2020', 'Kiss et al. 2020'),
      link('https://doi.org/10.48670/moi-00148', 'Copernicus Marine, DUACS L4 0.125°, 1993–2026'),
      link('https://www.gebco.net', 'GEBCO 2026'),
      link('https://www.naturalearthdata.com', 'Natural Earth'),
    ]),
    h('h3', {}, d.tools),
    list([
      link('https://github.com/AntSimi/py-eddy-tracker', 'py-eddy-tracker (Mason et al. 2014)'),
      link('https://doi.org/10.5194/essd-14-1087-2022', 'META3.x (Pegliasco et al. 2022)'),
      link('https://doi.org/10.1002/2017JC013600', 'Artana et al. 2018'),
      link('https://doi.org/10.1029/2019JC015289', 'Artana et al. 2019'),
      link('https://doi.org/10.1029/2003JC002127', 'Saraceno et al. 2004'),
      link('https://doi.org/10.5194/os-11-629-2015', 'Pilo et al. 2015'),
      link('https://doi.org/10.1029/2005JC002988', 'Lentini et al. 2006'),
      link('https://doi.org/10.1002/2016JC012611', 'Mason et al. 2017'),
    ]),
    h('h3', {}, d.thanks),
    h('p', {}, d.thank.cosima),
    h(
      'p',
      { class: 'quote', lang: 'en' },
      'The authors thank the Consortium for Ocean-Sea Ice Modelling in Australia (COSIMA; www.cosima.org.au) for making the ACCESS-OM2 suite of models available at github.com/COSIMA/access-om2. Model runs were undertaken with the assistance of resources from the National Computational Infrastructure (NCI), which is supported by the Australian Government.',
    ),
    h('p', { class: 'note' }, link('https://creativecommons.org/licenses/by-nc-nd/4.0/', d.thank.licence)),
    list([
      link('https://marine.copernicus.eu', d.thank.copernicus),
      link('https://github.com/AntSimi/py-eddy-tracker', d.thank.tracker),
      d.thank.maps,
      link('https://visquill.com/gallery/atlantic-hurricanes', d.thank.idea),
    ]),
    h('h3', {}, d.people),
    h('p', {}, link('https://sebacornnejo.github.io/', d.author)),
    h('p', { class: 'note' }, d.independent),
    h('h3', {}, d.sisters),
    list([link('https://sebacornnejo.github.io/dyswa-scope/', 'dySWA Scope'), link('https://sebacornnejo.github.io/driftswa-scope/', 'driftSWA Scope')]),
  ];
}

export function renderSheet(t: Tracks | null, front: Front): void {
  const el = $('sheet');
  const d = dict(state.lang);
  const p = state.panel;
  const was = el.hidden;
  el.hidden = !t || (p !== 'history' && p !== 'about');
  if (el.hidden || !t) return mount(el);
  el.classList.toggle('narrow', p === 'about');
  mount(
    el,
    h('div', { class: 'phead' }, h('h2', {}, p === 'history' ? d.history.title : d.about.title), h('button', { type: 'button', 'aria-label': d.close, onclick: () => set({ panel: 'none' }) }, '×')),
    h('div', { class: 'pbody', 'data-k': p }, p === 'history' ? renderHistory(t, front) : renderAbout()),
  );
  if (was) el.focus();
}
