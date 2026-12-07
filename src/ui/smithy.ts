// The smithy (style mock B's second view): the forge room painted once, THE GUN on its stand over a blueprint mat,
// marching dotted outlines on the slots that can take a part, and a tray of trading cards for the open slot. One
// canvas, drawn by gunArt's live view with this file's scene under and over the gun; a few transparent buttons sit
// over the cards and CLIMB so clicks still go through index.ts's data-action handler ("fit" with data-slot +
// data-id, "clear" with data-slot, "climb"). The screen is a custom element, <smithy-scene>, so the canvas lives
// across fits: index.ts builds it once (screens.ts gives it a constant key) and it follows game.meta itself.
import { SLOTS, type Game, type Part, type Slot } from "../core/types";
import { config } from "../config";
import { canFit, fitLimit, fittedCount } from "../meta/smith";
import { HALLMARKS, PARTS } from "../sim/gun/parts";
import { CARD_H, CARD_W, RARITY_COL, bigButton, drawCard, ordinal, smallButton, tag } from "./card";
import { GUN_BOX, createGunArt, drawGunStill, drawPartIn, hasArt, silhouette, SLOT_ORDER, slotPoint, tagPoint, type GunArt, type GunParts } from "./gunArt";
import { BT, bakeForge } from "./b/forge";
import { fire, neon, neonText, steam } from "./b/fx";
import { P, body, cel, oval, panel, pg, poly, rng, star, text, textW, units, type Ctx, type Pt } from "./b/kit";

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ESC[c] ?? c);
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

let current: Game | null = null;

/** The smithy's HTML for screens.ts: one element that builds and runs itself. */
export function smithyHtml(game: Game): string {
  current = game;
  if (typeof customElements !== "undefined" && !customElements.get("smithy-scene")) customElements.define("smithy-scene", SmithyScene);
  return `<smithy-scene class="sheet smith sm"></smithy-scene>`;
}

const GS = 0.9, GY = 292, BIG = 0.87;          // the gun's scale and top, design units
const gunX = (W: number): number => W / 2 - 494;
const BY_SLOT = new Map<Slot, Part[]>();
for (const p of PARTS) { const l = BY_SLOT.get(p.slot); if (l) l.push(p); else BY_SLOT.set(p.slot, [p]); }

const KEY_SLOT: Record<string, number> = {};
for (let i = 1; i <= 8; i++) { KEY_SLOT[`Digit${i}`] = i - 1; KEY_SLOT[`Numpad${i}`] = i - 1; }
const SLOT_SAYS: Record<Slot, string> = {
  barrel: "the form a shot takes", action: "when the gun fires", magazine: "what a reload does", round: "what a hit does",
  muzzle: "what leaves with the shot", sight: "which shots are special", grip: "what your dash does", charm: "what fights beside you",
};

interface Rect { x: number; y: number; w: number; h: number }
interface Tray { slot: Slot; stamped: Part[]; locked: Part[]; cards: (Rect & { s: number })[]; off: Rect | null; blocked: boolean }

/** HTMLElement where there is a DOM (bun test imports nothing from here, but stay importable without one) */
const Base = (typeof HTMLElement !== "undefined" ? HTMLElement : class {}) as typeof HTMLElement;

class SmithyScene extends Base {
  private game: Game | null = null;
  private art: GunArt | null = null;
  private cv!: HTMLCanvasElement;
  private zones!: HTMLElement;
  private fitEl!: HTMLElement;
  private climbEl!: HTMLElement;
  private baked: HTMLCanvasElement | null = null;
  private u = 1; private W = 1440; private H = 900;
  private sig = "";
  private open: Slot | null = null;
  private sel = 0;
  private tray: Tray | null = null;
  private climbHot = false;
  private ro: ResizeObserver | null = null;
  private readonly onKey = (e: KeyboardEvent) => this.key(e);

  connectedCallback(): void {
    this.game = current;
    if (new URLSearchParams(location.search).get("gunsheet") === "1") { this.contactSheet(); return; }
    this.innerHTML = `<canvas class="sm-cv"></canvas><div class="sm-zones"></div>
<p class="fitcount sr"></p>
<button class="zone climb" data-action="climb" aria-label="Climb"><span class="sr">Climb</span></button>`;
    const q = <T extends HTMLElement>(s: string) => this.querySelector(s) as T;
    this.cv = q(".sm-cv"); this.zones = q(".sm-zones"); this.fitEl = q(".fitcount"); this.climbEl = q(".climb");
    const art = createGunArt(this.cv, { before: (c, t) => this.under(c, t), after: (c, t) => this.over(c, t) });
    this.art = art;
    art.onPick((slot) => { if (this.open === slot) this.closePicker(); else this.openPicker(slot); });
    art.onAlt((slot) => { if (this.game?.meta.fitted[slot]) { this.game.fit(slot, null); this.closePicker(); } });
    art.onFrame(() => this.sync());
    this.cv.addEventListener("pointerdown", (e) => { if (e.button === 0 && this.open && !art.hovered()) this.closePicker(); });
    this.climbEl.addEventListener("pointerenter", () => { this.climbHot = true; });
    this.climbEl.addEventListener("pointerleave", () => { this.climbHot = false; });
    this.ro = new ResizeObserver(() => this.layout());
    this.ro.observe(this);
    this.layout();
    this.sig = "";
    this.sync();
    window.addEventListener("keydown", this.onKey, true);
    this.addEventListener("click", (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>("[data-action=fit], [data-action=clear]");
      if (t && !(t as HTMLButtonElement).disabled) queueMicrotask(() => this.closePicker());
    });
  }

  disconnectedCallback(): void {
    this.art?.dispose(); this.art = null;
    this.ro?.disconnect(); this.ro = null;
    window.removeEventListener("keydown", this.onKey, true);
  }

  // ───────────── layout: design units, the baked room ─────────────

  private layout(): void {
    if (!this.art) return;
    const w = this.clientWidth, h = this.clientHeight;
    if (w < 2 || h < 2) return;
    const { u, W, H } = units(w, h);
    this.u = u; this.W = W; this.H = H;
    const gx = gunX(W);
    this.art.setFrame({ x: (gx + GUN_BOX[0] * GS) * u, y: (GY + GUN_BOX[1] * GS) * u, w: (GUN_BOX[2] - GUN_BOX[0]) * GS * u, h: (GUN_BOX[3] - GUN_BOX[1]) * GS * u }, true);
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const b = this.baked ?? (this.baked = document.createElement("canvas"));
    b.width = Math.round(w * dpr); b.height = Math.round(h * dpr);
    const c = b.getContext("2d")!;
    c.setTransform(dpr * u, 0, 0, dpr * u, 0, 0);
    bakeForge(c, W, H);
    this.place(this.climbEl, { x: W - 380, y: H - 124, w: 350, h: 100 });
    if (this.open) this.buildTray();
  }

  private place(el: HTMLElement, r: Rect): void {
    const u = this.u;
    el.style.left = `${Math.round(r.x * u)}px`; el.style.top = `${Math.round(r.y * u)}px`;
    el.style.width = `${Math.round(r.w * u)}px`; el.style.height = `${Math.round(r.h * u)}px`;
  }

  // ───────────── keeping in step with the save ─────────────

  private stampedFor(slot: Slot): Part[] {
    const m = this.game!.meta;
    return (BY_SLOT.get(slot) ?? []).filter((p) => m.stamped.includes(p.id));
  }

  private sync(): void {
    const g = this.game, art = this.art;
    if (!g || !art) return;
    const m = g.meta;
    const sig = `${m.stamped.join(",")}|${SLOTS.map((s) => m.fitted[s] ?? "").join(",")}|${m.fitCap}|${m.stats.runs}|${m.hallmarks.length}`;
    if (sig === this.sig) return;
    this.sig = sig;
    const parts: GunParts = {};
    for (const s of SLOTS) parts[s] = m.fitted[s] ?? null;
    art.setGun(parts);
    const limit = fitLimit(m), count = fittedCount(m), full = count >= limit;
    if (m.stamped.length === 0) art.setFittable(SLOTS, "faint");
    else art.setFittable(SLOTS.filter((s) => !m.fitted[s] && !full && this.stampedFor(s).length > 0), "live");
    this.fitEl.className = `fitcount sr${full ? " full" : ""}`;
    this.fitEl.textContent = `${count} of ${limit} fitted · ${m.stamped.length} of ${PARTS.length} stamped`;
    if (this.open) this.buildTray();
  }

  // ───────────── the picker: a tray of cards for the open slot ─────────────

  private openPicker(slot: Slot): void {
    this.open = slot;
    const m = this.game!.meta;
    const on = this.stampedFor(slot).findIndex((p) => p.id === m.fitted[slot]);
    this.sel = on >= 0 ? on : 0;
    this.art?.setFocus(slot);
    this.buildTray();
  }

  private closePicker(): void {
    if (!this.open) return;
    this.open = null; this.tray = null;
    this.zones.innerHTML = "";
    this.art?.setFocus(null);
  }

  private buildTray(): void {
    const slot = this.open, g = this.game;
    if (!slot || !g) return;
    const m = g.meta, W = this.W;
    const all = BY_SLOT.get(slot) ?? [];
    const stamped = all.filter((p) => m.stamped.includes(p.id));
    const locked = all.filter((p) => !m.stamped.includes(p.id));
    const fittedId = m.fitted[slot];
    const blocked = !fittedId && fittedCount(m) >= fitLimit(m);
    const n = stamped.length, right = W - 34;
    const off: Rect | null = fittedId ? { x: right - 232, y: 66 + CARD_H * BIG + 34, w: 226, h: 40 } : null;
    this.tray = { slot, stamped, locked, cards: [], off, blocked };
    this.sel = Math.max(0, Math.min(this.sel, n + (off ? 1 : 0) - 1));

    let html = "";
    stamped.forEach((p, i) => {
      const on = fittedId === p.id, ok = on || canFit(m, slot, p.id);
      html += `<button class="zone chip pk-card" data-i="${i}" data-action="${on ? "clear" : "fit"}" data-slot="${slot}" data-id="${esc(p.id)}"${ok ? "" : " disabled"} title="${esc(p.does)} ${esc(p.cost)}"><span class="sr">${esc(p.name)}${on ? " (fitted)" : ""}</span></button>`;
    });
    if (off) html += `<button class="zone chip pk-card pk-plain" data-i="${n}" data-action="clear" data-slot="${slot}"><span class="sr">Take it off</span></button>`;
    this.zones.innerHTML = html;
    this.zones.querySelectorAll<HTMLElement>(".pk-card").forEach((el, i) => el.addEventListener("pointerenter", () => this.select(i)));
    this.layTray();
  }

  private select(i: number): void {
    if (i === this.sel) return;
    this.sel = i;
    this.layTray();
  }

  /** the cards in a row at the top right: the chosen one at full size, the rest as large as the row allows */
  private layTray(): void {
    const tr = this.tray;
    if (!tr) return;
    const n = tr.stamped.length, gap = 12, right = this.W - 34;
    const room = n <= 3 ? 580 : Math.min(this.W * 0.56, 880);
    const big = Math.min(Math.max(0, this.sel), n - 1);
    const small = n > 1 ? Math.min(BIG, (room - gap * (n - 1) - CARD_W * BIG) / ((n - 1) * CARD_W)) : BIG;
    let x = right - (CARD_W * BIG + (n - 1) * CARD_W * small + gap * (n - 1));
    tr.cards = tr.stamped.map((_, i) => {
      const s = i === big ? BIG : small, r = { x, y: 66 + (i === big ? 0 : (CARD_H * (BIG - small)) / 2), w: CARD_W * s, h: CARD_H * s, s };
      x += r.w + gap;
      return r;
    });
    this.zones.querySelectorAll<HTMLElement>(".pk-card").forEach((el, i) => this.place(el, i < n ? tr.cards[i]! : tr.off!));
  }

  // ───────────── keys: 1–8 / arrows pick a slot; in the picker arrows move, Enter takes, Escape closes ─────────────

  private key(e: KeyboardEvent): void {
    if (!this.isConnected || !this.art || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.target as HTMLElement | null)?.closest?.("input, textarea, select, .lil-gui")) return;
    const n = KEY_SLOT[e.code];
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (n !== undefined) { stop(); const s = SLOTS[n]!; if (this.open === s) this.closePicker(); else this.openPicker(s); return; }
    if (!this.open && (e.code === "ArrowLeft" || e.code === "ArrowRight")) {
      stop();
      this.openPicker(SLOT_ORDER[e.code === "ArrowRight" ? 0 : SLOT_ORDER.length - 1]!);
      return;
    }
    if (!this.open) return;
    const cards = [...this.zones.querySelectorAll<HTMLButtonElement>(".pk-card")];
    if (e.code === "ArrowDown" || e.code === "ArrowUp") {
      // up and down walk the slots, left to right along the gun
      stop();
      const i = SLOT_ORDER.indexOf(this.open), d = e.code === "ArrowUp" ? -1 : 1;
      this.openPicker(SLOT_ORDER[(i + d + SLOT_ORDER.length) % SLOT_ORDER.length]!);
    } else if (e.code === "ArrowLeft" || e.code === "ArrowRight") {
      stop();
      if (cards.length) this.select((this.sel + (e.code === "ArrowRight" ? 1 : -1) + cards.length) % cards.length);
    } else if (e.code === "Enter" || e.code === "NumpadEnter" || e.code === "Space") {
      stop();
      const c = cards[this.sel];
      if (c && !c.disabled) c.click(); else this.closePicker();
    } else if (e.code === "Escape") {
      stop();
      this.closePicker();
    }
  }

  // ───────────── the scene under the gun ─────────────

  private under(c: Ctx, t: number): void {
    const u = this.u, W = this.W, cx = W / 2, art = this.art!;
    if (this.baked) c.drawImage(this.baked, 0, 0, this.clientWidth, this.clientHeight);
    c.save(); c.scale(u, u);
    // forge fire, coals, sparks, steam and the sign
    fire(c, 150, BT - 34, 2.1, t);
    c.fillStyle = "#170b28"; for (let i = 0; i < 6; i++) c.fill(oval(84 + i * 26, BT - 30 + (i % 2) * 5, 18, 12, i, 7));
    for (let i = 0; i < 6; i++) { c.fillStyle = P.furnace; c.fill(oval(90 + i * 25, BT - 34 + (i % 2) * 5, 6, 3, i, 6)); }
    const rs = rng(4);
    for (let i = 0; i < 26; i++) {
      const ph = (t * (0.25 + rs() * 0.4) + rs()) % 1, sx = 110 + rs() * 90 + ph * (80 + rs() * 240), sy = BT - 80 - ph * (160 + rs() * 380) + Math.sin(ph * 9 + i) * 14, sz = (1 - ph) * (2 + rs() * 3.5);
      c.fillStyle = i % 3 ? P.furnace : P.acid; c.fill(pg(sx - sz, sy, sx, sy - sz * 1.4, sx + sz, sy, sx, sy + sz));
    }
    steam(c, cx + 520, 420, t, 0.2, 4, 90);
    const fl = Math.sin(t * 29) * Math.sin(t * 6.1) > 0.8 ? 0.3 : 1;
    neonText(c, "PROOF HOUSE", W - 170, 610, 19, P.magenta, fl);
    neon(c, poly([[W - 310, 622], [W - 30, 620]], false), P.cyan, 2, 1);
    // the stand post behind the gun, and the gun's shadow on the bench
    const G = (x: number, y: number): Pt => { const p = art.toCss([x, y]); return [p[0] / u, p[1] / u]; };
    const post = G(600, 150), gx = G(0, 0)[0];
    cel(c, pg(post[0] - 13, post[1], post[0] + 13, post[1], post[0] + 16, BT + 40, post[0] - 16, BT + 40), { base: "#5350b4", shade: "#2a1f6e", sd: 9, hi: "#aab4ff", hw: 3, lw: 3.4 });
    cel(c, pg(post[0] - 42, BT + 30, post[0] + 42, BT + 30, post[0] + 50, BT + 52, post[0] - 50, BT + 52), { base: P.brass, shade: P.brassShade, sd: 6, hi: P.brassHi, hw: 3, lw: 3.4 });
    cel(c, pg(post[0] - 30, post[1] - 8, post[0] + 30, post[1] - 20, post[0] + 30, post[1] + 6, post[0] - 30, post[1] + 14), { base: P.brass, shade: P.brassShade, sd: 6, hi: P.brassHi, hw: 3, lw: 3.4 });
    c.fillStyle = "rgba(13,5,34,0.5)"; c.fill(oval(gx + 300, BT + 44, 330, 20, 0, 12));
    c.restore();
  }

  // ───────────── everything over the gun: tags, the tray, the panels ─────────────

  private over(c: Ctx, t: number): void {
    const g = this.game, art = this.art;
    if (!g || !art) return;
    const u = this.u, W = this.W, H = this.H, m = g.meta;
    const parts = art.parts(), hover = art.hovered();
    const limit = fitLimit(m), count = fittedCount(m), full = count >= limit, none = m.stamped.length === 0;
    c.save(); c.scale(u, u);
    const G = (p: Pt): Pt => { const q = art.toCss(p); return [q[0] / u, q[1] / u]; };

    // slot tags
    for (const slot of SLOTS) {
      const id = m.fitted[slot], part = id ? PARTS.find((p) => p.id === id) : undefined;
      const tp = tagPoint(slot, parts), at = G(tp.at);
      const n = this.stampedFor(slot).length, isOpen = this.open === slot, hot = hover === slot;
      if (isOpen) { if (!this.tray?.cards.length || at[0] < this.tray.cards[0]!.x - 150 || at[1] > 350) tag(c, at[0], at[1], slot.toUpperCase(), "active", tp.align); }
      else if (part && parts[slot]) tag(c, at[0], at[1], part.name.toUpperCase(), "fit", tp.align);
      else if (n > 0 && !full) tag(c, at[0], at[1], "+ " + slot.toUpperCase(), "empty", tp.align);
      else if (hot || none) tag(c, at[0], at[1], slot.toUpperCase(), "off", tp.align);
      if (hot && !isOpen) {
        const note = part ? "CLICK TO CHANGE  ·  RIGHT-CLICK TO TAKE OFF" : n === 0 ? "NOTHING STAMPED YET" : full ? "LIMIT REACHED" : `${n} TO FIT`;
        const nw = textW(note, 9) + 20, nx = tp.align === "r" ? at[0] - nw : at[0];
        c.fillStyle = "rgba(18,8,34,0.9)"; c.fill(pg(nx + 4, at[1] + 28, nx + nw + 4, at[1] + 28, nx + nw, at[1] + 46, nx, at[1] + 46));
        text(c, note, nx + 11, at[1] + 41, 9, { fill: P.ice, ink: null, weight: 2.1 });
      }
    }

    if (this.tray) this.drawTray(c, t, this.tray, G);

    // header
    panel(c, 22, 18, 330, 66, { skew: -0.22, fill: P.ink, slab: P.furnace, edge: "#44208a", tilt: -3 });
    text(c, "THE SMITHY", 46, 64, 30, { fill: P.white, hi: P.brassHi, shadow: "#44208a", ink: null, weight: 6.5 });
    panel(c, 22, 100, 286, 86, { skew: -0.14, fill: "rgba(18,8,34,0.88)", slab: "#44208a", so: 4, tilt: -2 });
    const st = m.stats;
    body(c, st.runs ? `${st.runs} ${st.runs === 1 ? "CLIMB" : "CLIMBS"}  ·  BEST FLOOR ${st.bestDepth}  ·  ${st.kills} KILLS` : "BEFORE THE FIRST CLIMB", 38, 124, 13, P.ice);
    body(c, "STAMPED", 38, 148, 13, P.brassHi);
    const sw = text(c, `${m.stamped.length}/${PARTS.length}`, 106, 150, 15, { fill: P.brass, ink: null, weight: 3.6 });
    const ticks = 10, lit = Math.ceil((m.stamped.length / PARTS.length) * ticks);
    for (let i = 0; i < ticks; i++) { c.fillStyle = i < lit ? P.brass : "#44208a"; c.fill(pg(118 + sw + i * 10, 150, 121 + sw + i * 10, 136, 127 + sw + i * 10, 136, 124 + sw + i * 10, 150)); }
    body(c, "FITTED", 38, 174, 13, full ? P.acid : P.brassHi);
    const fw = text(c, `${count}/${limit}`, 106, 176, 15, { fill: full ? P.acid : P.brass, ink: null, weight: 3.6 });
    for (let i = 0; i < limit; i++) {
      const x = 120 + fw + i * 24, p = pg(x + 5, 160, x + 22, 160, x + 17, 177, x, 177);
      c.strokeStyle = P.ink; c.lineWidth = 4; c.stroke(p); c.fillStyle = i < count ? (full ? P.acid : P.brass) : "#2a1356"; c.fill(p);
    }

    // climb
    bigButton(c, W - 372, H - 112, 330, 78, "CLIMB", t, { hot: this.climbHot, size: 42 });
    body(c, `ENTER  ·  START CLIMB ${st.runs + 1}`, W - 40, H - 14, 13, P.ice, 0, "right");
    const marks = m.hallmarks.map((h) => HALLMARKS.find((x) => x.id === h)?.name ?? h);
    const hint = none
      ? `NOTHING STAMPED YET  ·  A PROOF BENCH, EVERY ${ordinal(config.meta.proofEvery).toUpperCase()} BENCH OF A CLIMB, STAMPS THE PART YOU TAKE THERE FOR GOOD`
      : full ? `THE LIMIT IS REACHED: ${count} OF ${limit} FITTED  ·  TAKE A PART OFF TO FIT ANOTHER`
        : "CLICK A DOTTED SLOT TO FIT A STAMPED PART   ·   RIGHT-CLICK A FITTED PART TO TAKE IT OFF";
    body(c, hint, 34, H - 14, 13, "#b9a2ff");
    if (marks.length) body(c, `HALLMARKS STRUCK: ${marks.join(", ").toUpperCase()}`, 34, H - 36, 13, P.brassHi);
    c.restore();
  }

  private drawTray(c: Ctx, t: number, tr: Tray, G: (p: Pt) => Pt): void {
    const g = this.game!, m = g.meta, W = this.W, parts = this.art!.parts();
    const slot = tr.slot, n = tr.stamped.length, right = W - 34;
    const left = Math.min(n ? tr.cards[0]!.x : right, right - 560);
    // the lead from the slot to the tray
    const sp = G(slotPoint(slot, parts));
    if (sp[0] > left - 260) {
      const top = Math.min(sp[1] - 40, 430), tx = Math.max(left - 14, Math.min(sp[0], right - 40)), ty = 46;
      const lead = poly([[sp[0], top], [sp[0], ty + 40], [sp[0] + (tx > sp[0] ? 30 : -30), ty], [tx, ty]], false);
      c.lineJoin = "miter"; c.strokeStyle = P.ink; c.lineWidth = 10; c.stroke(lead); c.strokeStyle = P.magenta; c.lineWidth = 4.5; c.stroke(lead);
      c.fillStyle = P.ink; c.fill(star(sp[0], top, 12, 12, 2, 0)); c.fillStyle = P.white; c.fill(star(sp[0], top, 7, 7, 2, 0));
    }

    // title
    const title = `FIT ${/^[aeiou]/.test(slot) ? "AN" : "A"} ${slot.toUpperCase()}`;
    const tw = text(c, title, left + 8, 42, 17, { fill: P.white, shadow: P.magenta, so: 2.4, weight: 4.2, lw: 2.4 });
    body(c, `${n} stamped  ·  ${SLOT_SAYS[slot]}`, left + tw + 26, 42, 13, P.ice);

    const fittedId = m.fitted[slot];
    if (!n) {
      panel(c, right - 470, 66, 460, 92, { skew: 0.12, fill: "rgba(18,8,34,0.92)", slab: P.magenta, so: 5, tilt: 2 });
      text(c, `NOTHING STAMPED FOR THE ${slot.toUpperCase()}`, right - 446, 100, 13, { fill: P.white, ink: null, weight: 3.1 });
      body(c, `Take one at a proof bench: every ${ordinal(config.meta.proofEvery)} bench of a climb stamps the part you take there for good.`, right - 446, 122, 13, P.ice, 420);
    }
    tr.cards.forEach((r, i) => {
      if (i === this.sel) return;
      const p = tr.stamped[i]!, on = fittedId === p.id;
      drawCard(c, r.x, r.y, p, { t, scale: r.s, tilt: (i - (n - 1) / 2) * 0.02, mark: on ? "FITTED" : undefined, dim: !on && tr.blocked });
    });
    // unstamped parts: dark shapes, so you see how much is out there, not what
    let ly = n ? 66 + CARD_H * BIG + 34 : 190;
    if (tr.off) {
      const r = tr.off;
      smallButton(c, r.x, r.y, r.w, r.h, "TAKE IT OFF", { hot: this.sel === n, slab: P.magenta });
    }
    if (tr.locked.length) {
      const lx = right - (tr.off ? 250 : 0) - tr.locked.length * 62 - 4;
      body(c, `${tr.locked.length} UNSTAMPED`, lx - 12, ly + 26, 12, "#9a6cf0", 0, "right");
      tr.locked.forEach((p, i) => {
        const x = lx + i * 62;
        const chip = pg(x + 6, ly, x + 56, ly + 1, x + 50, ly + 40, x, ly + 39);
        c.fillStyle = "rgba(18,8,34,0.85)"; c.fill(chip);
        c.save(); c.setLineDash([4, 5]); c.strokeStyle = "#6a37c4"; c.lineWidth = 2; c.stroke(chip); c.restore();
        this.sil(c, p, x + 6, ly + 5, 44, 30);
      });
    } else if (n) body(c, `EVERY ${slot.toUpperCase()} PART IS STAMPED`, right - (tr.off ? 250 : 0), ly + 26, 12, P.brassHi, 0, "right");
    ly += 52;
    if (tr.blocked && n) {
      const note = `LIMIT REACHED (${fitLimit(m)} FITTED)  ·  TAKE A PART OFF FIRST`;
      const nw = textW(note, 11) + 30;
      panel(c, right - nw, ly, nw, 26, { skew: 0.3, fill: P.ink, slab: P.acid, so: 4, lw: 2.4 });
      text(c, note, right - nw + 16, ly + 19, 11, { fill: P.acid, ink: null, weight: 2.6 });
    }
    // the chosen card, lifted, over the rest
    const r = tr.cards[this.sel];
    if (r) {
      const p = tr.stamped[this.sel]!, on = fittedId === p.id, ok = on || canFit(m, slot, p.id);
      drawCard(c, r.x, r.y + 4, p, { t, fx: true, scale: r.s, hot: true, tab: on ? "TAKE OFF" : ok ? "FIT IT" : "FULL", mark: on ? "FITTED" : undefined, dim: !ok });
    }
  }

  /** a part's dark silhouette, cached per part */
  private sils = new Map<string, HTMLCanvasElement>();
  private sil(c: Ctx, p: Part, x: number, y: number, w: number, h: number): void {
    let cv = this.sils.get(p.id);
    if (!cv) {
      cv = document.createElement("canvas"); cv.width = w * 3; cv.height = h * 3;
      const k = cv.getContext("2d")!;
      k.scale(3, 3);
      drawPartIn(k, p.slot, p.id, 1, 1, w - 2, h - 2, { px: 1.6 });
      silhouette(k, cv.width, cv.height, "#3a1d7a");
      this.sils.set(p.id, cv);
    }
    c.drawImage(cv, x, y, w, h);
  }

  // ───────────── ?gunsheet=1: every part on the gun and on its card, to check they all read apart ─────────────

  private contactSheet(): void {
    let html = `<div class="gs"><h1>Gun sheet: every part, on the gun and on its card</h1>`;
    const missing = PARTS.filter((p) => !hasArt(p.id)).map((p) => p.id);
    if (missing.length) html += `<p class="gs-miss">No art: ${missing.map(esc).join(", ")}</p>`;
    html += `<div class="gs-grid">`;
    html += `<figure><canvas class="gs-gun" data-g=""></canvas><figcaption>plain pistol</figcaption></figure>`;
    html += `<figure><canvas class="gs-gun" data-g="" data-ghost="1"></canvas><figcaption>all slots dotted</figcaption></figure>`;
    for (const slot of SLOTS) {
      for (const p of BY_SLOT.get(slot) ?? []) html += `<figure><canvas class="gs-gun" data-g="${esc(p.id)}" data-slot="${slot}"></canvas><canvas class="gs-card" data-card="${esc(p.id)}"></canvas><figcaption><b>${cap(slot)}</b> ${esc(p.name)} <i>${p.rarity}</i></figcaption></figure>`;
    }
    html += `</div></div>`;
    this.innerHTML = html;
    // drawn a frame later: the screen layer is not shown yet, so nothing has a size
    requestAnimationFrame(() => {
      for (const cv of this.querySelectorAll<HTMLCanvasElement>("canvas[data-g]")) {
        const slot = cv.dataset.slot as Slot | undefined;
        const parts: GunParts = {};
        if (slot && cv.dataset.g) parts[slot] = cv.dataset.g;
        drawGunStill(cv, parts, cv.dataset.ghost ? { ghosts: SLOTS } : { fill: true });
      }
      for (const cv of this.querySelectorAll<HTMLCanvasElement>("canvas[data-card]")) {
        const p = PARTS.find((x) => x.id === cv.dataset.card)!;
        const w = cv.clientWidth, h = cv.clientHeight, dpr = 2, s = (w - 14) / CARD_W;
        cv.width = w * dpr; cv.height = h * dpr;
        const c = cv.getContext("2d")!;
        c.scale(dpr, dpr);
        drawCard(c, 3, 3, p, { scale: s, t: 2.3 });
      }
    });
    void RARITY_COL;
  }
}
