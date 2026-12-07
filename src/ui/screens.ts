// The screens over the game: the title, the bench, the death screen and the smithy. Each is a custom element with
// one canvas (drawn in style mock B) and transparent buttons over the drawn ones; the HTML here is rebuilt only when
// what the screen shows changes. Buttons carry data-action (and data-i / data-slot / data-id); index.ts handles
// every click in one place.
import { SLOTS, type Game, type Offer, type Part } from "../core/types";
import { config } from "../config";
import { rerollCost as runRerollCost } from "../meta/offers";
import { PART_BY_ID } from "../sim/gun/parts";
import { CARD_H, CARD_W, RARITY_COL, bigButton, drawCard, keyCap, ordinal, proofMark, smallButton, tag } from "./card";
import { drawGunIn, gunBox, slotOutline, slotPath, type GunParts } from "./gunArt";
import { Scene, define, setSceneGame, type Rect } from "./scene";
import { smithyHtml } from "./smithy";
import { titleHtml } from "./title";
import { P, body, cel, hatch, oval, panel, pg, rng, speedLines, star, taper, text, textW, type Ctx } from "./b/kit";

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ESC[c] ?? c);

export function rerollCost(game: Game): number {
  return runRerollCost(game.s.run, game.s.gun);
}

/** A key for what the open screen shows: rebuilt only when it changes. "" = no screen. */
export function screenKey(game: Game, title = false): string {
  const run = game.s.run;
  if (game.screen === "smith") return title ? "title" : "smith"; // constant: these elements follow the save themselves
  if (run.phase === "bench") {
    return `bench|${run.seed}|${run.benches}|${run.rerolls}|${run.offers.map((o) => o.part.id + o.part.rarity + (o.proof ? "!" : "")).join(",")}|${run.brass >= rerollCost(game) ? 1 : 0}`;
  }
  if (run.phase === "dead") return `dead|${run.seed}|${run.depth}|${run.benches}`;
  return "";
}

export function buildScreen(game: Game, title = false): string {
  if (game.screen === "smith") return title ? titleHtml(game) : smithyHtml(game);
  const ph = game.s.run.phase;
  if (ph === "bench") return bench(game);
  if (ph === "dead") return death(game);
  return "";
}

function gunParts(game: Game): GunParts {
  const out: GunParts = {};
  for (const s of SLOTS) out[s] = game.s.gun.parts[s]?.id ?? null;
  return out;
}

// ───────────────────────── the bench ─────────────────────────

type BenchKind = "proof" | "master" | "plain";
function benchKind(game: Game): BenchKind {
  const run = game.s.run;
  return run.offers.some((o) => o.proof) ? "proof" : run.proof ? "master" : "plain";
}
function benchLede(game: Game, kind: BenchKind): string {
  const run = game.s.run;
  if (kind === "proof") return "The part you take here is stamped: kept for good, even if you fall on the next floor.";
  if (kind === "master") return "Every part on the rack is already stamped. Nothing to stamp this time.";
  const left = config.meta.proofEvery - (run.benches % config.meta.proofEvery);
  return `Take one part, or patch up. ${left === 1 ? "The next bench is a proof." : `A proof in ${left} benches.`}`;
}
const benchTitle = (kind: BenchKind): string => (kind === "proof" ? "Proof bench" : kind === "master" ? "Master's bench" : "Bench");

function bench(game: Game): string {
  setSceneGame(game);
  define("bench-scene", BenchScene);
  const run = game.s.run, kind = benchKind(game);
  let cards = "";
  run.offers.forEach((o, i) => {
    const p = o.part;
    cards += `<button class="zone card r-${p.rarity}${o.proof ? " proof" : ""}" data-action="take" data-i="${i}"><span class="sr"><span class="card-name">${esc(p.name)}</span> ${p.rarity} ${p.slot}. ${esc(p.does)} ${esc(p.cost)} ${o.replaces ? `Replaces ${esc(o.replaces.name)}.` : "Fills an empty slot."}</span></button>`;
  });
  for (let i = run.offers.length; i < 3; i++) cards += `<button class="zone card gap" data-action="patch" data-i="${i}"><span class="sr">Nothing more on the rack. Patch up (+${config.meta.patchUpPips})</span></button>`;
  const rc = rerollCost(game), short = run.brass < rc;
  return `<bench-scene class="sheet bench ${kind}">
<header class="bench-head sr"><h1>${benchTitle(kind)} ${run.benches}</h1><p>${esc(benchLede(game, kind))}</p></header>
<div class="cards">${cards}</div>
<footer class="bench-foot">
  <button class="zone" data-action="patch" data-i="3"><span class="sr">Patch up +${config.meta.patchUpPips}</span></button>
  <button class="zone" data-action="reroll" data-i="4"${short ? " disabled" : ""}><span class="sr">Reroll ${rc} brass</span></button>
</footer>
</bench-scene>`;
}

const BS = 1.2; // the bench's card scale
class BenchScene extends Scene {
  private hot = -1;
  private rects: Rect[] = [];

  protected override setup(): void {
    for (const el of this.querySelectorAll<HTMLElement>(".zone")) {
      const i = Number(el.dataset.i);
      el.addEventListener("pointerenter", () => { this.hot = i; this.invalidate(); });
      el.addEventListener("pointerleave", () => { if (this.hot === i) { this.hot = -1; this.invalidate(); } });
      el.addEventListener("focus", () => { this.hot = i; this.invalidate(); });
      el.addEventListener("blur", () => { if (this.hot === i) { this.hot = -1; this.invalidate(); } });
    }
  }

  protected layout(): void {
    const cx = this.W / 2, cw = CARD_W * BS, ch = CARD_H * BS, gap = 40;
    const x0 = cx - (3 * cw + 2 * gap) / 2;
    this.rects = [0, 1, 2].map((i) => ({ x: x0 + i * (cw + gap), y: 132 + (i === 1 ? -6 : 0), w: cw, h: ch }));
    this.rects.push({ x: cx + 110, y: 560, w: 300, h: 54 }, { x: cx + 110, y: 638, w: 300, h: 54 });
    this.querySelectorAll<HTMLElement>(".zone").forEach((el) => this.place(el, this.rects[Number(el.dataset.i)]!));
  }

  protected draw(c: Ctx): void {
    const g = this.game, run = g.s.run, W = this.W, H = this.H, cx = W / 2, hot = this.hot;
    const kind = benchKind(g), offers = run.offers;
    const accent = kind === "proof" ? P.brass : kind === "master" ? P.cyan : P.magenta;
    // the plate over the room, a slanted band behind the cards
    c.fillStyle = "rgba(18,8,34,0.82)"; c.fillRect(0, 0, W, H);
    const band = pg(-10, 160, W + 10, 106, W + 10, 462, -10, 516);
    c.fillStyle = "#1c0d38"; c.fill(band);
    hatch(c, band, [0, 100, W, 420], 14, "rgba(68,32,138,0.5)", 2);
    taper(c, [[-10, 160], [W / 2, 133], [W + 10, 106]], 5, accent, 0, 0);
    taper(c, [[-10, 516], [W / 2, 489], [W + 10, 462]], 3, P.cyan, 0, 0);

    // header
    const title = `${benchTitle(kind).toUpperCase()} ${run.benches}`;
    const tw = textW(title, 30) + 80;
    panel(c, cx - 420, 20, tw, 66, { skew: -0.22, fill: P.ink, slab: accent, edge: "#44208a", tilt: -3 });
    text(c, title, cx - 420 + (kind === "proof" ? 62 : 26), 66, 30, { fill: P.white, hi: kind === "proof" ? P.brassHi : P.ice, shadow: "#44208a", ink: null, weight: 6.5 });
    if (kind === "proof") { c.fillStyle = P.brass; c.fill(star(cx - 390, 52, 30, 20, 10, 0.1)); proofMark(c, cx - 390, 52, 13, P.ink, -0.2); }
    body(c, benchLede(g, kind), cx - 420 + tw + 30, 48, 15, kind === "proof" ? P.brassHi : P.ice, 800 - tw, "left", 1.3);

    // the cards (the hot one last, over its neighbours)
    const one = (i: number): void => {
      const r = this.rects[i]!, o: Offer | undefined = offers[i], h = hot === i;
      if (o) {
        drawCard(c, r.x, r.y, o.part, {
          scale: BS, hot: h, tilt: (i - 1) * 0.03, key: String(i + 1), proof: o.proof, tab: o.proof ? "STAMP IT" : "TAKE IT", t: 2.3,
          foot: o.replaces ? `replaces ${o.replaces.name}` : "fills an empty slot", footCol: o.replaces ? P.pink : P.ice,
        });
      } else {
        c.save(); c.translate(r.x + r.w / 2, r.y + r.h / 2); c.rotate((i - 1) * 0.03); c.translate(-r.w / 2, -r.h / 2);
        const fr = pg(7, 0, r.w, 4, r.w - 7, r.h, 0, r.h - 5);
        c.fillStyle = "rgba(18,8,34,0.7)"; c.fill(fr);
        c.setLineDash([10, 9]); c.strokeStyle = h ? P.acid : "#6a37c4"; c.lineWidth = 3.4; c.stroke(fr); c.setLineDash([]);
        text(c, "NOTHING MORE", r.w / 2, r.h / 2 - 22, 14, { fill: "#9a6cf0", ink: null, weight: 3.2, align: "c" });
        text(c, "ON THE RACK", r.w / 2, r.h / 2 + 2, 14, { fill: "#9a6cf0", ink: null, weight: 3.2, align: "c" });
        text(c, `PATCH UP +${config.meta.patchUpPips}`, r.w / 2, r.h / 2 + 44, 15, { fill: h ? P.acid : P.pink, ink: null, weight: 3.6, align: "c" });
        keyCap(c, -8, -12, String(i + 1), h);
        c.restore();
      }
    };
    for (let i = 0; i < 3; i++) if (i !== hot) one(i);

    // your gun, the hot card's part ghosted into its slot
    const gx = cx - 420, gy = 540, gw = 470, gh = 250;
    panel(c, gx, gy, gw, gh, { skew: -0.06, fill: "rgba(18,8,34,0.9)", slab: "#44208a", tilt: 3, so: 6 });
    const offer = hot >= 0 && hot < 3 ? offers[hot] : undefined;
    const now = gunParts(g), parts: GunParts = offer ? { ...now, [offer.part.slot]: offer.part.id } : now;
    const v = drawGunIn(c, parts, gx + 16, gy + 44, gw - 60, gh - 62, {
      box: union(gunBox(now), offer ? gunBox(parts) : gunBox(now)), px: 2.6,
      xf: offer ? (s) => (s === offer.part.slot ? { dx: 0, dy: 0, alpha: 0.72 } : null) : undefined,
    });
    if (offer) {
      c.save(); c.translate(v.ox, v.oy); c.scale(v.k, v.k);
      slotOutline(c, slotPath(offer.part.slot, parts), 2.3, P.acid, true, 0.7 / v.k);
      c.restore();
      tag(c, gx + 18, gy + 12, `WITH ${offer.part.name.toUpperCase()}`, "empty", "l", 11);
      if (offer.replaces) body(c, `IN PLACE OF ${offer.replaces.name.toUpperCase()}`, gx + gw - 30, gy + gh - 12, 12, P.pink, 0, "right");
    } else tag(c, gx + 18, gy + 12, "YOUR GUN", "fit", "l", 11);

    // patch up, reroll, the purse
    const rc = rerollCost(g), short = run.brass < rc, r3 = this.rects[3]!, r4 = this.rects[4]!;
    smallButton(c, r3.x, r3.y, r3.w, r3.h, "PATCH UP", { hot: hot === 3, slab: P.magenta, key: "4", note: `+${config.meta.patchUpPips}`, noteCol: P.pink });
    smallButton(c, r4.x, r4.y, r4.w, r4.h, "REROLL", { hot: hot === 4 && !short, off: short, slab: P.brass, key: "5", note: `${rc} BRASS` });
    brassNut(c, cx + 136, 742, 15);
    const bw = text(c, String(run.brass), cx + 162, 754, 26, { fill: P.brass, hi: P.brassHi, ink: P.ink, weight: 5.8, lw: 2.4 });
    body(c, short ? "BRASS  ·  NOT ENOUGH TO REROLL" : "BRASS", cx + 174 + bw, 752, 13, P.brassHi);
    body(c, kind === "proof" ? "1  2  3  TAKE A PART AND STAMP IT   ·   4  PATCH UP AND FORFEIT THE STAMP   ·   5  REROLL" : "1  2  3  TAKE A PART   ·   4  PATCH UP   ·   5  REROLL", cx, H - 20, 13, "#b9a2ff", 0, "center");

    if (hot >= 0 && hot < 3) one(hot);
  }
}

type Box = [number, number, number, number];
const union = (a: Box, b: Box): Box => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];

/** a hex nut of brass: the currency */
export function brassNut(c: Ctx, x: number, y: number, r: number): void {
  cel(c, star(x, y, r, r * 0.87, 3, 0.4), { base: P.brass, shade: P.brassShade, sd: r * 0.3, hi: P.brassHi, hw: 2, lw: 2.6 });
  c.fillStyle = P.ink; c.fill(oval(x, y, r * 0.38, r * 0.38, 0, 8));
}

// ───────────────────────── death ─────────────────────────

function death(game: Game): string {
  setSceneGame(game);
  define("death-scene", DeathScene);
  const run = game.s.run;
  return `<death-scene class="sheet death">
<header class="sr"><h1>Fallen on floor ${run.depth}</h1><p>The soot takes the gun. The smithy keeps what was stamped.</p></header>
<button class="zone" data-action="smith"><span class="sr">To the smithy</span></button>
</death-scene>`;
}

class DeathScene extends Scene {
  private hot = false;

  protected override setup(): void {
    this.animated = true;
    const b = this.querySelector<HTMLElement>(".zone")!;
    b.addEventListener("pointerenter", () => { this.hot = true; });
    b.addEventListener("pointerleave", () => { this.hot = false; });
  }

  protected layout(): void {
    this.place(this.querySelector<HTMLElement>(".zone"), { x: this.W - 540, y: this.H - 130, w: 510, h: 104 });
  }

  protected draw(c: Ctx): void {
    const g = this.game, s = g.s, run = s.run, W = this.W, H = this.H, cx = W / 2, t = this.t;
    c.fillStyle = "rgba(18,8,34,0.88)"; c.fillRect(0, 0, W, H);
    // an impact burst behind the word
    const r = rng(8), bx = cx - 330, by = 150;
    c.save(); c.translate(bx, by); c.rotate(-0.05);
    const burst = new Path2D(); burst.addPath(star(0, 0, 330, 200, 15, 0.1, r), new DOMMatrix().scale(1.3, 0.7));
    c.save(); c.translate(10, 12); c.fillStyle = P.ink; c.fill(burst); c.restore();
    c.fillStyle = P.magenta; c.fill(burst);
    c.save(); c.clip(burst); speedLines(c, 0, 0, 120, 600, 46, r, "#ff6aa8", 30); speedLines(c, 0, 0, 200, 600, 22, r, P.ink, 8); c.restore();
    c.lineJoin = "miter"; c.strokeStyle = P.ink; c.lineWidth = 8; c.stroke(burst);
    text(c, "FALLEN", -268, 44, 110, { fill: "#1c0d38", hi: "#44208a", shadow: P.cyan, so: 9, ink: P.white, lw: 6, weight: 27, skew: 0.2 });
    for (const [dx, dl] of [[-222, 30], [-96, 46], [70, 24], [196, 38]] as [number, number][]) taper(c, [[dx, 50], [dx - 2, 50 + dl * 0.6], [dx - 3, 50 + dl]], 12, "#1c0d38", 0.02, 0.5);
    c.restore();
    const fl = `ON FLOOR ${run.depth}`;
    panel(c, cx + 60, 92, textW(fl, 34) + 70, 70, { skew: 0.3, fill: P.ink, slab: P.brass, so: 7, tilt: -4 });
    text(c, fl, cx + 104, 144, 34, { fill: P.brass, hi: P.brassHi, ink: null, weight: 7.6 });
    body(c, "The soot takes the gun. The smithy keeps what was stamped.", cx + 84, 196, 16, P.ice, 520);

    // the figures
    const mins = Math.floor(run.time / 60), secs = Math.floor(run.time % 60);
    const figs: [string, string, string][] = [["FLOOR", String(run.depth), P.white], ["KILLS", String(run.kills), P.acid], ["BENCHES", String(run.benches), P.cyan], ["BRASS", String(run.brass), P.brass]];
    if (run.time > 0) figs.push(["TIME", `${mins}:${secs < 10 ? "0" : ""}${secs}`, P.pink]);
    const fw = 170, fx0 = cx - (figs.length * (fw + 18) - 18) / 2;
    figs.forEach(([label, val, col], i) => {
      const x = fx0 + i * (fw + 18), y = 300 - i * 3;
      panel(c, x, y, fw, 86, { skew: 0.16, fill: P.ink, slab: i % 2 ? "#44208a" : P.magenta, so: 5, tilt: -2 });
      text(c, label, x + 26, y + 26, 11, { fill: "#9a6cf0", ink: null, weight: 2.6 });
      text(c, val, x + 26, y + 70, Math.min(34, (34 * (fw - 44)) / Math.max(1, textW(val, 34))), { fill: col, ink: null, weight: 7.4 });
    });

    // the gun you carried, and its parts
    const gx = cx - 590, gy = 430, gw = 560, gh = 330;
    panel(c, gx, gy, gw, gh, { skew: -0.05, fill: "rgba(28,13,56,0.92)", slab: "#44208a", tilt: 3, so: 6 });
    tag(c, gx + 20, gy + 14, "THE GUN YOU CARRIED", "active", "l", 11);
    const parts = gunParts(g);
    drawGunIn(c, parts, gx + 30, gy + 50, gw - 90, 190, { px: 2.8, t, fx: true });
    let tx = gx + 14, ty = gy + 256, any = false;
    for (const slot of SLOTS) {
      const p = s.gun.parts[slot];
      if (!p) continue;
      any = true;
      const w = textW(p.name.toUpperCase(), 10) + 24;
      if (tx + w > gx + gw - 30) { tx = gx + 8; ty += 30; }
      chip(c, tx, ty, p.name.toUpperCase(), RARITY_COL[p.rarity]);
      tx += w + 10;
    }
    if (!any) body(c, "THE PLAIN PISTOL", gx + 24, gy + 276, 14, "#9a6cf0");

    // stamped this run
    const sx = cx + 30, sy = 430;
    panel(c, sx, sy, 560, 250, { skew: 0.05, fill: "rgba(28,13,56,0.92)", slab: run.stamped.length ? P.brass : "#44208a", tilt: -3, so: 6 });
    tag(c, sx + 26, sy + 12, "STAMPED THIS RUN", "fit", "l", 11);
    const stamped = run.stamped.map((id) => PART_BY_ID[id]).filter((p): p is Part => !!p);
    if (stamped.length) {
      const n = stamped.length, sc = Math.min(0.64, 500 / (n * (CARD_W + 14)));
      stamped.forEach((p, i) => drawCard(c, sx + 36 + i * (CARD_W + 14) * sc, sy + 48 + (i % 2) * 4, p, { scale: sc, tilt: (i - (n - 1) / 2) * 0.03, proof: true, t, fx: true }));
    } else {
      text(c, "NOTHING STAMPED", sx + 40, sy + 110, 22, { fill: "#9a6cf0", ink: null, weight: 5 });
      body(c, `Every ${ordinal(config.meta.proofEvery)} bench of a climb is a proof bench: the part you take there is stamped for good.`, sx + 40, sy + 142, 14, P.ice, 470, "left", 1.3);
    }

    bigButton(c, W - 524, H - 112, 480, 78, "TO THE SMITHY", t, { hot: this.hot, size: 28, chevrons: 2 });
    body(c, "ENTER", W - 40, H - 14, 13, P.ice, 0, "right");
  }
}

function chip(c: Ctx, x: number, y: number, label: string, col: string): void {
  const w = textW(label, 10) + 24;
  panel(c, x, y, w, 22, { skew: 0.3, fill: P.ink, slab: col, so: 3, lw: 2.2 });
  text(c, label, x + 14, y + 16, 10, { fill: col, ink: null, weight: 2.4 });
}
