/** Marco que se arrastra sobre los años. */
import type { Tally } from '../data/load';
import { MAX_YEARS, type Tracks } from '../contract';
import { drawHistory, place, yearAt, type Box } from '../rings/history';
import { setYears, state } from '../state';

export class Years {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private box: Box = { w: 1, h: 1, vertical: true };
  private drag: null | { mode: 'move' | 'a' | 'b'; grab: number; y0: number; y1: number } = null;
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
      const reach = e.pointerType === 'mouse' ? 6 : 14;
      const y = this.t.y0 + Math.max(0, Math.min(N - 1, Math.floor(yearAt(this.box, N, px))));
      const da = Math.abs(px - a);
      const db = Math.abs(px - b);
      let mode: 'move' | 'a' | 'b' = 'move';
      if (Math.min(da, db) < reach) mode = da < db ? 'a' : 'b';
      else if (px < a || px > b) {
        // fuera del marco: lo lleva centrado en el año tocado, del mismo largo
        const len = state.y1 - state.y0;
        const from = Math.max(this.t.y0, Math.min(this.t.y1 - len, y - Math.floor(len / 2)));
        setYears(this.t, from, from + len);
      }
      this.drag = { mode, grab: yearAt(this.box, N, px), y0: state.y0, y1: state.y1 };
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
      if (d.mode === 'move') {
        const by = Math.round(q - d.grab);
        const len = d.y1 - d.y0;
        const from = Math.max(this.t.y0, Math.min(this.t.y1 - len, d.y0 + by));
        setYears(this.t, from, from + len);
      } else if (d.mode === 'a') setYears(this.t, Math.max(d.y1 - MAX_YEARS + 1, Math.min(d.y1, this.t.y0 + Math.round(q))), d.y1);
      else setYears(this.t, d.y0, Math.min(d.y0 + MAX_YEARS - 1, Math.max(d.y0, this.t.y0 + Math.round(q) - 1)));
    });
    const end = () => (this.drag = null);
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('pointerleave', () => {
      this.over = null;
      this.onHover(null);
      this.draw();
    });
    this.resize();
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
