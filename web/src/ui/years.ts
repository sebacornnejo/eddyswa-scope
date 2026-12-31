/** Marco que se arrastra sobre los años. */
import type { Tally } from '../data/load';
import type { Tracks } from '../contract';
import { drawHistory, place, slot, yearAt, type Box } from '../rings/history';
import { chooseYears, limit, setYears, state } from '../state';

export class Years {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private box: Box = { w: 1, h: 1, vertical: true };
  private drag: null | { mode: 'move' | 'a' | 'b'; grab: number; y0: number; y1: number; px: number; moved: boolean } = null;
  private over: number | null = null;
  private raf = 0;
  t: Tracks | null = null;
  tally: Tally | null = null;
  onHover: (h: { x: number; y: number; year: number } | null) => void = () => {};

  constructor(private host: HTMLElement) {
    this.canvas = host.querySelector('canvas')!;
    this.ctx = this.canvas.getContext('2d')!;
    new ResizeObserver(() => this.resize()).observe(host);
    const c = this.canvas;
    const at = (e: PointerEvent) => {
      const b = c.getBoundingClientRect();
      return this.box.vertical ? e.clientY - b.top : e.clientX - b.left;
    };
    c.addEventListener('pointerdown', (e) => {
      if (!this.t || e.button) return;
      const px = at(e);
      const N = this.t.y1 - this.t.y0 + 1;
      const [a, b] = [place(this.box, N, state.y0 - this.t.y0), place(this.box, N, state.y1 - this.t.y0 + 1)];
      const y = this.t.y0 + Math.max(0, Math.min(N - 1, Math.floor(yearAt(this.box, N, px))));
      const da = Math.abs(px - a);
      const db = Math.abs(px - b);
      let mode: 'move' | 'a' | 'b' = 'move';
      // el borde se agarra de su manija; en el resto, solo muy cerca, para poder tocar el año de al lado o correr un marco angosto.
      // con el dedo el marco solo se corre, y el largo se cambia con el botón
      const b0 = c.getBoundingClientRect();
      const mid = (38 + b0.width) / 2;
      const reach = Math.abs(e.clientX - b0.left - mid) < 14 && b - a > 18 ? 6 : Math.min(6, 0.25 * slot(this.box, N));
      if (e.pointerType === 'mouse' && Math.min(da, db) < reach) mode = da < db ? 'a' : 'b';
      else if (px < a || px > b) this.go(y);
      this.drag = { mode, grab: yearAt(this.box, N, px), y0: state.y0, y1: state.y1, px, moved: false };
      this.over = null;
      this.onHover(null);
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove', (e) => {
      if (!this.t) return;
      const N = this.t.y1 - this.t.y0 + 1;
      const q = yearAt(this.box, N, at(e));
      const d = this.drag;
      if (!d) {
        if (e.pointerType !== 'mouse') return;
        const i = Math.max(0, Math.min(N - 1, Math.floor(q)));
        this.over = i;
        const r = host.closest('main')!.getBoundingClientRect();
        this.onHover({ x: e.clientX - r.left, y: e.clientY - r.top, year: this.t.y0 + i });
        this.draw();
        return;
      }
      // un toque sin arrastre no es un arrastre de medio año
      if (!d.moved && Math.abs(at(e) - d.px) < 3) return;
      d.moved = true;
      if (d.mode === 'move') {
        const by = Math.round(q - d.grab);
        const len = d.y1 - d.y0;
        const from = Math.max(this.t.y0, Math.min(this.t.y1 - len, d.y0 + by));
        setYears(this.t, from, from + len);
      } else if (d.mode === 'a') chooseYears(this.t, Math.max(d.y1 - limit() + 1, Math.min(d.y1, this.t.y0 + Math.round(q))), d.y1);
      else chooseYears(this.t, d.y0, Math.min(d.y0 + limit() - 1, Math.max(d.y0, this.t.y0 + Math.round(q) - 1)));
    });
    const end = () => (this.drag = null);
    c.addEventListener('pointerup', (e) => {
      const d = this.drag;
      if (this.t && d && !d.moved && d.mode !== 'move') {
        const y = this.t.y0 + Math.floor(yearAt(this.box, this.t.y1 - this.t.y0 + 1, at(e)));
        if (y < state.y0 || y > state.y1) this.go(y);
      }
      end();
    });
    c.addEventListener('pointercancel', end);
    c.addEventListener('pointerleave', () => {
      this.over = null;
      this.onHover(null);
      this.draw();
    });
    this.resize();
  }

  /** Lleva el marco, del mismo largo, centrado en ese año. */
  private go(y: number): void {
    const t = this.t!;
    const len = state.y1 - state.y0;
    const from = Math.max(t.y0, Math.min(t.y1 - len, y - Math.floor(len / 2)));
    setYears(t, from, from + len);
  }

  private resize(): void {
    const s = getComputedStyle(this.host);
    const w = this.host.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
    const h = this.host.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom);
    if (w < 1 || h < 1) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.box = { w, h, vertical: h > w };
    this.draw();
  }

  draw(): void {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      if (this.t && this.tally) drawHistory(this.ctx, this.box, this.tally, this.t.y0, state.y0, state.y1, this.over);
    });
  }
}
