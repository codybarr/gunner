// A screen drawn on one canvas in design units (b/kit.ts `units`), with transparent buttons (.zone) laid over the
// drawn ones. The base of the bench, death and title screens: it sizes the canvas, redraws when asked (or every
// frame for an animated scene), and stops when the element leaves the page.
import type { Game } from "../core/types";
import { fit, units, type Ctx } from "./b/kit";

export interface Rect { x: number; y: number; w: number; h: number }

let current: Game | null = null;
/** the game the next scene element reads (set by whoever writes the element's HTML) */
export function setSceneGame(g: Game): void { current = g; }

/** HTMLElement where there is a DOM (bun test imports nothing from here, but stay importable without one) */
const Base = (typeof HTMLElement !== "undefined" ? HTMLElement : class {}) as typeof HTMLElement;

export abstract class Scene extends Base {
  protected game!: Game;
  protected cv!: HTMLCanvasElement;
  protected u = 1; protected W = 1440; protected H = 900;
  protected t = 0;
  /** redraw every frame */
  protected animated = false;
  private raf = 0; private last = 0;
  private ro: ResizeObserver | null = null;

  connectedCallback(): void {
    this.game = current!;
    this.cv = document.createElement("canvas");
    this.prepend(this.cv);
    this.setup();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this);
  }

  disconnectedCallback(): void {
    this.ro?.disconnect(); this.ro = null;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.teardown();
  }

  /** wire the buttons that came with the HTML */
  protected setup(): void {}
  protected teardown(): void {}
  /** the size changed: place the buttons, bake what is static */
  protected abstract layout(): void;
  protected abstract draw(c: Ctx): void;

  private resize(): void {
    const w = this.clientWidth, h = this.clientHeight;
    if (w < 2 || h < 2) return;
    ({ u: this.u, W: this.W, H: this.H } = units(w, h));
    this.layout();
    this.invalidate();
  }

  /** ask for a redraw (coalesced to the next frame) */
  protected invalidate(): void {
    if (this.raf || !this.isConnected) return;
    this.raf = requestAnimationFrame((now) => {
      this.raf = 0;
      const w = this.clientWidth, h = this.clientHeight;
      if (w < 2 || h < 2) return;
      this.t += this.last ? Math.min(0.05, (now - this.last) / 1000) : 0;
      this.last = this.animated ? now : 0;
      const c = fit(this.cv, w, h, this.u);
      c.clearRect(0, 0, this.W, this.H);
      this.draw(c);
      if (this.animated) this.invalidate();
    });
  }

  /** put a button over a rect given in design units */
  protected place(el: HTMLElement | null, r: Rect): void {
    if (!el) return;
    const u = this.u, s = el.style;
    s.left = `${Math.round(r.x * u)}px`; s.top = `${Math.round(r.y * u)}px`;
    s.width = `${Math.round(r.w * u)}px`; s.height = `${Math.round(r.h * u)}px`;
  }

  /** a canvas the size of the screen, for a backdrop painted once */
  protected bakeLayer(paint: (c: Ctx, W: number, H: number) => void): HTMLCanvasElement {
    const cv = document.createElement("canvas");
    const c = fit(cv, this.clientWidth, this.clientHeight, this.u);
    paint(c, this.W, this.H);
    return cv;
  }
}

export function define(name: string, cls: CustomElementConstructor): void {
  if (typeof customElements !== "undefined" && !customElements.get(name)) customElements.define(name, cls);
}
