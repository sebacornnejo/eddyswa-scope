import { COLORS, type Kind, type Tracks } from './contract';
import { fetchBytes, formed, load, select, tally } from './data/load';
import { browserLang, dict } from './i18n';
import { dateLabel, num, position, yearOf, yearStart } from './lib/time';
import { loadBasemap } from './map/basemap';
import { Stage, type Hover } from './map/stage';
import { fitYears, fromHash, HOME, middle, set, setLimit, chooseYears, state, subscribe, toHash } from './state';
import { renderBridge } from './ui/bridge';
import { renderCard } from './ui/card';
import { autoFold, renderDock, renderTab } from './ui/dock';
import { $, h, mount } from './ui/dom';
import { renderDate, renderPlayer } from './ui/player';
import type { Front, Fronts } from './data/front';
import { renderRange } from './ui/range';
import { renderSheet } from './ui/sheet';
import { Years } from './ui/years';

const LANG = 'eddyswa.lang';
const remembered = (() => {
  try {
    return localStorage.getItem(LANG);
  } catch {
    return null;
  }
})();
const wanted = fromHash(location.hash);
// en el teléfono, tres años: con más, los arcos quedan demasiado finos para el dedo
if (wanted.y0 === undefined && Math.min(innerWidth, innerHeight) < 560) state.y0 = state.y1 - 2;
Object.assign(state, wanted, { lang: remembered === 'es' || remembered === 'en' ? remembered : browserLang() });

let tracks: Tracks | null = null;
let front: Front = {};
const stage = new Stage($('stage'), () => {
  const d = dict(state.lang);
  return {
    west: d.west,
    title: d.short.bmc,
    frontNames: [d.short.saf, d.short.stf],
    places: [
      [-57.55, -38, 'Mar del Plata', 'l'],
      [-56.2, -34.9, 'Montevideo', 'l'],
      [-52.1, -32.05, 'Rio Grande', 'l'],
      [-67.5, -45.87, 'Comodoro Rivadavia', 'l'],
      [18.4, -33.9, d.places.cape, 'r'],
      [-59.3, -52.6, d.places.falk],
      [-36.7, -55.4, d.places.georgia],
      [-49.2, -36.1, d.places.brazil],
      [-57.2, -47.2, d.places.malvinas],
    ],
  };
}, () => {
  const [side, card] = [$('years'), $('card')];
  const over = getComputedStyle(side).position === 'absolute';
  // en el teléfono la ficha sube desde abajo: el mapa se acomoda en lo que queda libre
  const [page, low] = [$('stage'), !over && !card.hidden];
  return { left: over && !card.hidden ? card.offsetLeft + card.offsetWidth : 0, right: over ? side.offsetWidth : 0, bottom: low ? Math.max(0, page.offsetTop + page.offsetHeight - card.offsetTop) : 0 };
}, () => tracks && setLimit(tracks, stage.most()));
const years = new Years($('years').querySelector('.bars')!);

// ------------------------------------------------ carga

function wait(part: number | null): void {
  const d = dict(state.lang);
  if (part === null) return mount($('wait'));
  mount($('wait'), h('p', {}, d.loading), h('div', { class: 'bar' }, h('i', { style: `width:${Math.round(part * 100)}%` })), h('small', {}, d.tagline));
}
function failed(): void {
  const d = dict(state.lang);
  mount($('wait'), h('p', {}, d.failed), h('button', { type: 'button', class: 'act', style: 'flex:none', onclick: () => void open() }, d.retry));
}

async function open(): Promise<void> {
  const id = state.source;
  wait(0);
  try {
    const t = await load(id, (p) => id === state.source && wait(p));
    if (id !== state.source) return;
    const first = !tracks;
    tracks = stage.tracks = years.t = t;
    // los años pedidos pueden no existir en esta fuente
    const [a, b] = fitYears(t, state.y0, state.y1);
    if (first && state.t) state.t = Math.max(t.first, Math.min(t.last, state.t));
    state.y0 = a;
    state.y1 = b;
    const y = yearOf(state.t);
    if (!state.t || y < a || y > b) state.t = Math.min(t.last, middle(b));
    const i = state.pick ? t.id.indexOf(state.pick) : -1;
    if (i < 0) state.pick = null;
    else if (state.t < t.day0[i]! || state.t >= t.day0[i]! + t.n[i]!) state.t = t.day0[i]!;
    wait(null);
    refresh();
  } catch {
    if (id === state.source) failed();
  }
}

// ------------------------------------------------ acciones

const picked = () => stage.picked();

function replay(i: number): void {
  if (state.playing) return set({ playing: false });
  const t = tracks!;
  set({ t: t.day0[i]!, playing: true });
}
function toggle(): void {
  const t = tracks;
  if (!t) return;
  if (state.playing) return set({ playing: false });
  const i = picked();
  const end = i >= 0 ? t.day0[i]! + t.n[i]! - 1 : Math.min(t.last, yearStart(state.y1 + 1) - 1);
  const from = i >= 0 ? t.day0[i]! : Math.max(t.first, yearStart(state.y0));
  // si ya terminó, o si nadie movió la fecha, corre desde el principio
  const still = i < 0 && state.t === middle(state.y1);
  set({ playing: true, ...(still || state.t >= end - 0.5 || state.t < from ? { t: from } : {}) });
}
function center(i: number): void {
  const t = tracks!;
  const [p, n] = [t.start[i]!, t.n[i]!];
  let [x0, x1, y0, y1] = [99, -99, 99, -99];
  for (let k = p; k < p + n; k++) {
    x0 = Math.min(x0, t.lon[k]!);
    x1 = Math.max(x1, t.lon[k]!);
    y0 = Math.min(y0, t.lat[k]!);
    y1 = Math.max(y1, t.lat[k]!);
  }
  const lat = (y0 + y1) / 2;
  const km = Math.hypot((x1 - x0) * 111 * Math.cos((lat * Math.PI) / 180), (y1 - y0) * 111) / 2;
  stage.look((x0 + x1) / 2, lat, Math.max(450, Math.min(3500, km * 1.35 + 150)));
}
const home = () => set({ view: { ...HOME } });

// ------------------------------------------------ dibujo

/** todos los formados en el período, de los dos tipos: los números de arriba no cambian al mirar uno solo. El mapa y los anillos llevan solo los que salen */
let every: number[] = [];
function refresh(): void {
  const t = tracks;
  if (!t) return;
  every = select(t, { ...state.filter, kind: 'all' }, state.y0, state.y1, state.window, formed);
  stage.list = select(t, state.filter, state.y0, state.y1, state.window);
  years.tally = tally(t, state.filter);
  setLimit(t, stage.most());
  paint();
  stage.mark();
  years.draw();
}
function paint(): void {
  const d = dict(state.lang);
  document.documentElement.lang = state.lang;
  document.title = `eddySWA Scope · ${d.tagline}`;
  renderBridge(tracks, every);
  renderTab(tracks);
  renderDock(tracks);
  renderRange(tracks);
  renderPlayer(!!tracks, { toggle, zoom: (by) => stage.zoom(by), home });
  document.body.classList.toggle('card-open', picked() >= 0);
  document.body.classList.toggle('menu-open', state.panel === 'filters');
  renderCard(tracks, picked(), { center, replay });
  renderSheet(tracks, front);
  stage.layout();
}

let hash = 0;
subscribe((c) => {
  if (c.has('lang')) {
    try {
      localStorage.setItem(LANG, state.lang);
    } catch {
      /* navegación privada: se recuerda solo mientras la página está abierta */
    }
  }
  if (c.has('source')) return void open();
  const only = (...k: Parameters<typeof c.has>[0][]) => [...c].every((x) => k.includes(x));
  if (c.has('filter') || c.has('y0') || c.has('y1') || c.has('window')) {
    refresh();
    // la ficha no sobrevive a su período ni a su tipo: mostraría un remolino que ya no está en el mapa
    const i = picked();
    if (i >= 0 && !stage.list.includes(i)) set({ pick: null, playing: false });
  }
  else if (only('t')) {
    renderDate();
    // la ficha tiene su propia raya de tiempo: con 8 veces por segundo alcanza
    if (state.pick && performance.now() - lastCard > 120) {
      lastCard = performance.now();
      renderCard(tracks, picked(), { center, replay });
    }
    stage.mark('live');
  } else {
    paint();
    if (only('view')) stage.mark('base', 'tracks', 'live');
    else stage.mark();
  }
  clearTimeout(hash);
  if (tracks && !state.playing) hash = window.setTimeout(() => history.replaceState(null, '', toHash()), 250);
});
let lastCard = 0;

addEventListener('hashchange', () => {
  const w = fromHash(location.hash);
  const t = tracks;
  const same = w.source === state.source;
  set({ ...w, pick: w.pick ?? null, playing: false });
  if (t && w.y0 !== undefined && same) chooseYears(t, w.y0, w.y1!);
});

// ------------------------------------------------ lo que hay bajo el cursor

function tip(x: number, y: number, ...body: (Node | string)[]): void {
  const el = $('tip');
  el.hidden = false;
  mount(el, ...body);
  const main = el.parentElement!;
  const left = x + 14 + el.offsetWidth > main.clientWidth ? x - 14 - el.offsetWidth : x + 14;
  el.style.transform = `translate(${Math.max(2, left)}px, ${Math.max(2, Math.min(main.clientHeight - el.offsetHeight - 2, y + 14))}px)`;
}
const chip = (k: Kind) => h('i', { style: `background:${COLORS[k]}` });

stage.onHover = (q: Hover | null) => {
  const t = tracks;
  if (!q || !t) return void ($('tip').hidden = true);
  const [L, at] = [state.lang, $('stage')];
  const [x, y] = [q.x + at.offsetLeft, q.y + at.offsetTop];
  if (q.eddy) {
    const { i, at: p } = q.eddy;
    tip(x, y, chip(t.kind[i] as Kind), t.id[i]!, h('small', {}, dateLabel(t.day0[i]! + p - t.start[i]!, L)), h('small', {}, `${num(t.amp[p]!, L)} cm · ${num(t.rad[p]!, L)} km`), h('small', {}, position(t.lon[p]!, t.lat[p]!, L)));
  } else if (q.day !== undefined) {
    const d = dict(L).read;
    tip(x, y, dateLabel(q.day, L), ...stage.count(q.day).filter((c) => state.filter.kind === 'all' || state.filter.kind === c.kind).map((c) => h('small', {}, chip(c.kind), `${num(c.inside + c.outside, L)} ${d.alive.toLowerCase()}`)));
  }
};
years.onHover = (q) => {
  const [t, r] = [tracks, years.tally];
  if (!q || !t || !r) return void ($('tip').hidden = true);
  const i = q.year - t.y0;
  const d = dict(state.lang).read;
  tip(q.x, q.y, String(q.year), ...([0, 1] as Kind[]).filter((k) => state.filter.kind === 'all' || state.filter.kind === k).map((k) => h('small', {}, chip(k), `${num(r.born[k][i]!, state.lang)} ${(k === 0 ? d.anti : d.cyc).toLowerCase()}, ${d.gone(num(r.left[k][i]!, state.lang))}`)));
};

addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLSelectElement || e.ctrlKey || e.metaKey || e.altKey) return;
  const onButton = e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement;
  if (e.key === 'Escape') {
    if (state.panel !== 'none') set({ panel: 'none' });
    else set({ pick: null });
  } else if (state.panel === 'history' || state.panel === 'about') {
    // con una hoja abierta, las teclas son para leerla
  } else if (e.key === ' ' && !onButton) {
    e.preventDefault();
    toggle();
  } else if (tracks && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    const by = (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 30 : 1);
    const i = picked();
    const [a, b] = i >= 0 ? [tracks.day0[i]!, tracks.day0[i]! + tracks.n[i]! - 1] : [Math.max(tracks.first, yearStart(state.y0)), Math.min(tracks.last, yearStart(state.y1 + 1) - 1)];
    set({ playing: false, t: Math.max(a, Math.min(b, Math.floor(state.t) + by)) });
  }
});

// tras un clic, el foco no se queda en el botón: la barra espaciadora sigue siendo reproducir. Con el teclado no cambia nada
addEventListener('click', (e) => {
  const at = document.activeElement;
  if (e.detail && at instanceof HTMLButtonElement) at.blur();
});

paint();
autoFold();
void open();
loadBasemap()
  .then((m) => {
    stage.map = m;
    stage.mark('base');
  })
  .catch(() => {
    /* sin costa el resto funciona igual */
  });
fetchBytes('./data/frentes.json')
  .then((b) => {
    stage.fronts = JSON.parse(new TextDecoder().decode(b)) as Fronts;
    stage.mark('base');
  })
  .catch(() => {
    /* sin los frentes el resto funciona igual */
  });
fetchBytes('./data/confluencia.json')
  .then((b) => {
    front = JSON.parse(new TextDecoder().decode(b)) as Front;
    if (state.panel === 'history') paint();
  })
  .catch(() => {
    /* el gráfico de la latitud no se muestra */
  });
