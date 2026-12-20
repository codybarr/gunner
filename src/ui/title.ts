// The title screen (style mock B's third view): the painted undercity and its tower, the horde massing, the
// gunsmith, the "Brass & Soot" logo on its impact burst, and two slanted menu frames: CLIMB (data-action="climb",
// straight into a run with whatever is fitted) and SMITHY (data-action="title-smith": on to the smithy).
// Shown once, when the game opens at the smithy; index.ts takes it down on either choice.
// With data-card on the element (scripts/og.ts) it is the share card instead: one still frame, no menu, the tagline
// set large where the menu was.
import type { Game } from "../core/types";
import { PARTS } from "../sim/gun/parts";
import { Scene, define, setSceneGame } from "./scene";
import { drudge, hero, skitter } from "./b/actors";
import { P, body, panel, pg, poly, rng, text, type Ctx } from "./b/kit";
import { bake, logo } from "./b/titleArt";

export function titleHtml(game: Game): string {
  setSceneGame(game);
  define("title-scene", TitleScene);
  return `<title-scene class="sheet title">
<h1 class="sr">Brass &amp; Soot</h1>
<button class="zone" data-action="climb" data-i="0"><span class="sr">Climb</span></button>
<button class="zone" data-action="title-smith" data-i="1"><span class="sr">Smithy</span></button>
</title-scene>`;
}

const ITEMS = ["CLIMB", "SMITHY"];
/** the moment of the animation the share card freezes on */
const CARD_T = 2.4;

class TitleScene extends Scene {
  private hot = 0;
  private baked: HTMLCanvasElement | null = null;
  private readonly onKey = (e: KeyboardEvent) => this.key(e);

  protected override setup(): void {
    this.animated = true;
    for (const el of this.querySelectorAll<HTMLElement>(".zone")) el.addEventListener("pointerenter", () => { this.hot = Number(el.dataset.i); });
    window.addEventListener("keydown", this.onKey, true);
  }
  protected override teardown(): void { window.removeEventListener("keydown", this.onKey, true); }

  private key(e: KeyboardEvent): void {
    if (!this.isConnected || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.target as HTMLElement | null)?.closest?.("input, textarea, select, .lil-gui")) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.code === "ArrowDown" || e.code === "ArrowUp" || e.code === "KeyS" || e.code === "KeyW") { stop(); this.hot = (this.hot + 1) % ITEMS.length; }
    else if (e.code === "Enter" || e.code === "NumpadEnter" || e.code === "Space") { stop(); this.querySelector<HTMLElement>(`.zone[data-i="${this.hot}"]`)?.click(); }
  }

  private item(i: number): { x: number; y: number; w: number; h: number } {
    return { x: 56 + i * 16, y: this.H - 262 + i * 66, w: i === this.hot ? 340 : 260, h: 56 };
  }

  protected layout(): void {
    this.baked = this.bakeLayer(bake);
    this.querySelectorAll<HTMLElement>(".zone").forEach((el, i) => this.place(el, { ...this.item(i), w: 350 }));
  }

  protected draw(c: Ctx): void {
    const card = this.dataset.card !== undefined;
    const W = this.W, H = this.H, t = card ? CARD_T : this.t, m = this.game.meta;
    if (this.baked) c.drawImage(this.baked, 0, 0, W, H);
    const gy = H * 0.8;
    // the horde massing, half in the dark
    const mobs: [number, number, number, number][] = [[W * 0.33, gy + 20, 1.1, 1], [W * 0.5, gy + 30, 1.2, 4], [W * 0.41, gy + 56, 1.5, 2], [W * 0.57, gy + 84, 1.6, 5], [W * 0.34, gy + 120, 2, 3], [W * 0.47, gy + 150, 2.3, 6]];
    for (const [mx, my, s, seed] of mobs) drudge(c, mx, my, 1, t, seed * 1.9, s);
    skitter(c, W * 0.6, gy + 150, 1, t, 2, 1.8); skitter(c, W * 0.27, gy + 96, 1, t, 5, 1.5);
    c.fillStyle = "rgba(13,5,28,0.18)"; c.fill(poly([[W * 0.2, gy - 140], [W * 0.66, gy - 100], [W * 0.66, H], [W * 0.2, H]]));

    logo(c, W * 0.5 - 590, 250, Math.min(1, W / 1440), t);
    hero(c, W * 0.8, H + 190, -1.05, t * 0.6, 3.4, 0);

    // embers and soot
    const r = rng(2);
    for (let i = 0; i < 70; i++) {
      const bx = r() * W, by = r() * H, sp = 20 + r() * 60, sz = 2 + r() * 5, em = r() < 0.45;
      const x = (bx + Math.sin(t * 0.6 + i) * 30 + t * 14) % W, y = (((by - t * sp) % H) + H) % H;
      c.fillStyle = em ? (i % 2 ? P.furnace : P.acid) : "#0a0416";
      c.fill(pg(x - sz, y, x, y - sz * 1.4, x + sz, y, x, y + sz));
    }

    const mx = 56, my = H - 262;
    if (card) {
      text(c, "ONE GUN.", mx, H - 104, 32, { fill: P.white, shadow: P.magenta, so: 3.4, weight: 5.4, lw: 3 });
      text(c, "REBUILT EVERY RUN.", mx, H - 60, 32, { fill: P.acid, shadow: P.magenta, so: 3.4, weight: 5.4, lw: 3 });
      body(c, "A HORDE GUN ROGUE-LITE", mx + 4, H - 28, 15, P.ice);
      return;
    }
    // the menu: slanted frames, the chosen one hot
    text(c, "ONE GUN. REBUILT EVERY RUN.", mx + 4, my - 26, 15, { fill: P.white, shadow: P.magenta, so: 2.4, weight: 3.6, lw: 2.2 });
    ITEMS.forEach((s, i) => {
      const hot = i === this.hot, it = this.item(i), x = it.x + (hot ? 10 + Math.sin(t * 4) * 3 : 0), y = it.y;
      panel(c, x, y, hot ? 330 : 250, 52, { skew: 0.3, fill: hot ? P.acid : P.ink, slab: hot ? P.magenta : "#44208a", so: hot ? 8 : 5, lw: 3.4, tilt: -3 });
      text(c, s, x + 36, y + 40, hot ? 30 : 22, { fill: hot ? P.ink : P.white, ink: null, weight: hot ? 7.4 : 5 });
      if (hot) for (let k = 0; k < 2; k++) { const ax = x + 244 + k * 24, ay = y + 9; c.fillStyle = P.ink; c.fill(pg(ax, ay, ax + 11, ay, ax + 27, ay + 17, ax + 11, ay + 34, ax, ay + 34, ax + 16, ay + 17)); }
    });
    c.globalAlpha = 0.6 + 0.4 * Math.sin(t * 5);
    body(c, this.hot === 0 ? "PRESS ENTER TO CLIMB" : "PRESS ENTER FOR THE SMITHY", mx + 8, H - 108, 15, P.ice);
    c.globalAlpha = 1;
    const st = m.stats;
    body(c, `STAMPED ${m.stamped.length} / ${PARTS.length}${st.runs ? `   ·   BEST: FLOOR ${st.bestDepth}   ·   ${st.runs} ${st.runs === 1 ? "CLIMB" : "CLIMBS"}` : ""}`, mx + 8, H - 22, 12, "#9a6cf0");
    body(c, "A HORDE GUN ROGUE-LITE", W - 30, H - 22, 12, "#9a6cf0", 0, "right");
  }
}
