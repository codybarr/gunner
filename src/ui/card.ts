// A part as a trading card (style mock B): a slanted ink frame on an offset slab in its rarity's colour, an art
// window with the part bursting out of it, the name in drawn caps, what it does and what it costs. Used by the
// bench (take one of three) and the smithy's picker. Also the small shared furniture: tags, key caps, buttons.
import type { Part, Rarity, Slot } from "../core/types";
import { drawPartIn } from "./gunArt";
import { BODY, P, body, oval, panel, pg, poly, rng, speedLines, star, text, textW, wrapBody, type Ctx } from "./b/kit";

export const CARD_W = 200, CARD_H = 300;
export const RARITY_COL: Record<Rarity, string> = { stock: P.cyan, tooled: P.magenta, signed: P.brass };
export const SLOT_ABBR: Record<Slot, string> = { barrel: "BRL", action: "ACT", magazine: "MAG", round: "RND", muzzle: "MUZ", sight: "SGT", grip: "GRP", charm: "CHM" };

export interface CardOpts {
  t?: number;
  /** under the pointer or the keyboard: lifted, acid slab, the action tab */ hot?: boolean;
  /** radians */ tilt?: number;
  scale?: number;
  /** moving art */ fx?: boolean;
  /** the hot tab's words ("TAKE IT", "FIT IT") */ tab?: string;
  /** a small last line ("replaces Buckmaw") */ foot?: string; footCol?: string;
  /** a key cap on the corner */ key?: string;
  /** taking it stamps it: the proof mark is struck large */ proof?: boolean;
  /** can't be taken now */ dim?: boolean;
  /** a banner across the corner ("FITTED") */ mark?: string;
}

/** split a name over at most two lines so it sits as large as it can */
function nameLines(name: string, maxW: number): { lines: string[]; size: number } {
  const up = name.toUpperCase();
  const one = Math.min(22, (22 * maxW) / Math.max(1, textW(up, 22)));
  const words = up.split(" ");
  if (one >= 17 || words.length < 2) return { lines: [up], size: Math.max(10, one) };
  let best = { lines: [up], size: one };
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(" "), b = words.slice(i).join(" ");
    const sz = Math.min(19, (19 * maxW) / Math.max(1, textW(a, 19), textW(b, 19)));
    if (sz > best.size) best = { lines: [a, b], size: sz };
  }
  return best;
}

/** The proof mark: a ring and a five-point star, struck at an angle. */
export function proofMark(c: Ctx, x: number, y: number, r = 17, col: string = P.brassHi, rot = 0.3): void {
  c.save(); c.translate(x, y); c.rotate(rot);
  c.strokeStyle = P.ink; c.lineWidth = r * 0.36; c.stroke(oval(0, 0, r, r, 0, 10)); c.strokeStyle = col; c.lineWidth = r * 0.15; c.stroke(oval(0, 0, r, r, 0, 10));
  c.fillStyle = P.ink; c.fill(star(0, 0, r * 0.82, r * 0.35, 5, -1.57)); c.fillStyle = col; c.fill(star(0, 0, r * 0.62, r * 0.25, 5, -1.57));
  c.restore();
}

/** Draw a part's card with its top left at (x, y). */
export function drawCard(c: Ctx, x: number, y: number, p: Part, o: CardOpts = {}): void {
  const w = CARD_W, h = CARD_H, t = o.t ?? 0, hot = !!o.hot, s = o.scale ?? 1, col = RARITY_COL[p.rarity];
  const seed = p.id.length * 7 + p.id.charCodeAt(0);
  c.save();
  c.translate(x + (w * s) / 2, y + (h * s) / 2 - (hot ? 10 * s : 0)); c.rotate(o.tilt ?? 0); c.scale(s, s); c.translate(-w / 2, -h / 2);
  const frame = poly([[6, 0], [w, 4], [w - 6, h], [0, h - 5]]);
  c.save(); c.translate(hot ? 10 : 6, hot ? 12 : 7); c.fillStyle = hot ? P.acid : col; c.fill(frame); c.restore();
  c.lineJoin = "miter"; c.strokeStyle = P.ink; c.lineWidth = 8; c.stroke(frame);
  c.fillStyle = "#1a0b40"; c.fill(frame);
  c.save(); c.clip(frame);
  // the art window, a burst behind the part
  const win = poly([[0, 30], [w, 34], [w, 132], [0, 124]]);
  c.fillStyle = col; c.fill(win);
  c.save(); c.clip(win);
  speedLines(c, w / 2, 82, 30, 220, 26, rng(seed), "rgba(18,8,34,0.3)", 16);
  c.fillStyle = "rgba(255,251,238,0.5)"; c.fill(star(w / 2, 82, 76, 46, 10, seed));
  c.restore();
  c.strokeStyle = P.ink; c.lineWidth = 4; c.stroke(win);
  drawPartIn(c, p.slot, p.id, 14, 38, w - 44, 86, { t, fx: o.fx ?? false, px: 2.6, max: 1.15 });
  // header
  const rw = text(c, p.rarity.toUpperCase(), 14, 22, 11, { fill: col, ink: null, weight: 2.8 });
  if (o.proof) text(c, p.slot.toUpperCase(), 26 + rw, 22, 9, { fill: "#9a6cf0", ink: null, weight: 2.2 });
  else text(c, p.slot.toUpperCase(), w - 12, 23, 9, { fill: "#9a6cf0", ink: null, weight: 2.2, align: "r" });
  // name
  const nm = nameLines(p.name, w - 30);
  let ny = 139 + nm.size + 2;
  for (const line of nm.lines) {
    text(c, line, 14, ny, nm.size, { fill: P.white, hi: p.rarity === "signed" ? P.brassHi : P.white, shadow: col, so: 2.5, ink: null, weight: nm.size * 0.21 });
    ny += nm.size * 1.42;
  }
  // what it does, what it costs: the largest size at which both fit
  const room = h - (o.foot ? 30 : 12) - ny;
  let size = 13;
  for (; size > 9; size -= 0.5) {
    const n = wrapBody(c, p.does, size, w - 26).length + wrapBody(c, p.cost, size - 1, w - 26).length;
    if (n * size * 1.2 + 6 <= room) break;
  }
  ny += size + 1;
  ny += body(c, p.does, 14, ny, size, "#e6dcff", w - 26, "left", 1.2);
  body(c, p.cost, 14, ny + 4, size - 1, P.pink, w - 26, "left", 1.2);
  if (o.foot) {
    c.fillStyle = "rgba(18,8,34,0.7)"; c.fillRect(0, h - 27, w, 30);
    body(c, o.foot, 14, h - 10, 11.5, o.footCol ?? P.ice, 0, "left");
  }
  c.restore();
  if (p.rarity === "signed") { c.strokeStyle = P.brass; c.lineWidth = 2.4; c.stroke(poly([[11, 6], [w - 5, 9], [w - 11, h - 5], [5, h - 10]])); }
  if (o.dim) { c.save(); c.globalAlpha = 0.55; c.fillStyle = P.ink; c.fill(frame); c.restore(); }
  if (hot) { c.strokeStyle = P.acid; c.lineWidth = 4; c.stroke(frame); }
  // the stamp
  if (o.proof) {
    c.save(); c.translate(w - 32, 44); c.rotate(-0.2);
    c.fillStyle = P.ink; c.fill(star(3, 4, 44, 30, 12, 0.1)); c.fillStyle = P.brass; c.fill(star(0, 0, 42, 29, 12, 0.1));
    proofMark(c, 0, -3, 15, P.ink, 0);
    c.restore();
    text(c, "STAMPS", w - 32, 69, 8.5, { fill: P.ink, ink: null, weight: 2.4, align: "c", rot: -0.2 });
  } else proofMark(c, w - 26, 54, 15);
  if (o.mark) {
    const mw = textW(o.mark, 12) + 28;
    panel(c, w - mw - 2, 118, mw, 24, { skew: 0.3, fill: P.brass, slab: P.ink, so: 3.5, lw: 2.4 });
    text(c, o.mark, w - mw + 12, 136, 12, { fill: P.ink, ink: null, weight: 3 });
  }
  if (hot && o.tab) {
    const tw = textW(o.tab, 15) + 34;
    panel(c, w - tw + 4, h - 16, tw, 30, { skew: 0.3, fill: P.acid, slab: P.ink, so: 4 });
    text(c, o.tab, w - tw + 22, h + 7, 15, { fill: P.ink, ink: null, weight: 3.6 });
  }
  if (o.key) keyCap(c, -18, -26, o.key, hot);
  c.restore();
}

/** A slanted key cap. */
export function keyCap(c: Ctx, x: number, y: number, label: string, hot = false, size = 13): number {
  const w = Math.max(30, textW(label, size) + 22);
  panel(c, x, y, w, size + 13, { skew: 0.25, fill: hot ? P.acid : P.white, slab: P.ink, so: 3, lw: 2.2 });
  text(c, label, x + w / 2 + 2, y + size + 6, size, { fill: P.ink, ink: null, weight: size * 0.23, align: "c" });
  return w;
}

/** A slot's name tag (style mock B): ink on acid for an empty slot, brass for a fitted part, magenta for the open one. */
export function tag(c: Ctx, x: number, y: number, label: string, kind: "empty" | "fit" | "active" | "off", align: "l" | "r" = "l", size = 12): number {
  const w = textW(label, size) + 26, x0 = align === "r" ? x - w : x;
  const fill = kind === "fit" ? P.brass : kind === "active" ? P.magenta : P.ink;
  panel(c, x0, y, w, size * 2, { skew: 0.3, fill, slab: kind === "empty" ? P.acid : kind === "off" ? "#44208a" : P.ink, so: 3.5, lw: 2.4 });
  text(c, label, x0 + 15, y + size * 1.5, size, { fill: kind === "empty" ? P.acid : kind === "fit" ? P.ink : kind === "off" ? "#9a6cf0" : P.white, ink: null, weight: size * 0.25 });
  return w;
}

/** A big slanted action button (CLIMB): acid on a magenta slab, chevrons running. Returns its rough rect. */
export function bigButton(c: Ctx, x: number, y: number, w: number, h: number, label: string, t: number, o: { hot?: boolean; size?: number; fill?: string; slab?: string; chevrons?: number } = {}): void {
  const pulse = (Math.sin(t * 3) + 1) / 2, size = o.size ?? h * 0.54, n = o.chevrons ?? 3;
  panel(c, x, y, w, h, { skew: 0.3, fill: o.fill ?? P.acid, slab: o.slab ?? P.magenta, so: (o.hot ? 11 : 8) + pulse * 3, lw: 4, tilt: -h * 0.064 });
  text(c, label, x + h * 0.62, y + h * 0.5 + size * 0.5, size, { fill: P.ink, ink: null, weight: size * 0.24 });
  const cw = h * 0.33, x0 = x + w - n * cw - h * 0.2;
  for (let i = 0; i < n; i++) {
    const ax = x0 + i * cw + ((t * 30) % 8), ay = y + h * 0.2 - i * 1.2, k = h / 78;
    c.globalAlpha = 0.4 + (i / Math.max(1, n - 1)) * 0.6; c.fillStyle = P.ink;
    c.fill(pg(ax, ay, ax + 13 * k, ay, ax + 31 * k, ay + 21 * k, ax + 13 * k, ay + 42 * k, ax, ay + 42 * k, ax + 18 * k, ay + 21 * k));
  }
  c.globalAlpha = 1;
}

/** A smaller slanted button: ink with a coloured slab, or acid when hot. */
export function smallButton(c: Ctx, x: number, y: number, w: number, h: number, label: string, o: { hot?: boolean; off?: boolean; slab?: string; key?: string; note?: string; noteCol?: string } = {}): void {
  const full = textW(label, 100) + (o.note ? textW(o.note, 100) + 60 : 0);
  const size = Math.min(h * 0.42, ((w - h * 1.3) * 100) / full);
  panel(c, x, y, w, h, { skew: 0.3, fill: o.off ? "#1c0d38" : o.hot ? P.acid : P.ink, slab: o.off ? "#2a1356" : o.slab ?? "#44208a", so: o.hot ? 7 : 5, lw: 3.2, tilt: -2 });
  const col = o.off ? "#6a37c4" : o.hot ? P.ink : P.white;
  const tw = text(c, label, x + h * 0.6, y + h * 0.5 + size * 0.5, size, { fill: col, ink: null, weight: size * 0.23 });
  if (o.note) text(c, o.note, x + h * 0.6 + tw + 14, y + h * 0.5 + size * 0.5, size, { fill: o.off ? "#6a37c4" : o.hot ? P.ink : o.noteCol ?? P.brass, ink: null, weight: size * 0.23 });
  if (o.key) keyCap(c, x + w - 24, y - 14, o.key, o.hot, 11);
}

/** ordinal: 3 → "3rd" */
export function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${s}`;
}
void BODY;
