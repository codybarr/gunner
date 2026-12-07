// The sprite sheet: every sprite drawn at boot with Canvas2D paths into one 2048² canvas.
// Ink & cel: flat base, one hard shade shape on the lower right (light from the upper left), an even ink outline.
// Things that rotate (gun, bullets, casings) are one flat tone. Tintable sprites are drawn white (base) and grey
// (shade) so the batch's tint multiplies them into brass or vermilion.
import { config } from "../config";

export const SHEET_SIZE = 2048;

/** Sprite ids. Order is the packing order. */
export const NAMES = [
  "solid",
  "player0", "player1", "player2", "pistol",
  "drudge0", "drudge1",
  "skitter0", "skitter1",
  "ramhorn0", "ramhorn1", "ramhornWindup", "ramhornAttack",
  "cinder0", "cinder1", "cinderWindup",
  "bRound", "bPellet", "bSlug", "bBell", "bShard", "bClot", "bMag",
  "brass", "pip", "shadow",
  "tellRing", "tellDisc", "tellLine", "blastStar", "muzzleStar", "ring",
  "splat0", "splat1", "splat2", "splat3",
  "droplet", "spark", "casing", "puff", "fire0", "fire1", "stun",
  "stairClosed", "stairOpen", "vent", "bench",
  // the loud parts
  "bSaw", "bMissile", "bFlame", "bRing", "bShell", "bBomblet", "bMine", "bBee", "bDrone", "bGhost",
  "reticle", "vortex", "cone", "smoke", "flameP", "orb",
] as const;
export type SpriteName = (typeof NAMES)[number];
export const S = Object.fromEntries(NAMES.map((n, i) => [n, i])) as { [K in SpriteName]: number };

/**
 * 8 floats per sprite: u0, v0, u1, v1 (sheet, v down), w, h (world tiles, padding included),
 * ax, ay (pivot in the quad, 0..1 from the left and from the bottom). Rewritten in place on redraw.
 */
export const SPR = new Float32Array(NAMES.length * 8);

/** The body radius each enemy sprite was drawn for; the renderer scales by `r / drawnR`. */
export const DRAWN_R = [0.42, 0.28, 0.6, 0.5];
/** The bullet radius bullet sprites were drawn for. */
export const DRAWN_BULLET_R = 0.14;
/** Per BulletLook: the radius that look's sprite was drawn for (the renderer scales by `r / drawn`). */
export const DRAWN_LOOK_R = [0.14, 0.14, 0.14, 0.14, 0.14, 0.14, 0.14, 0.3, 0.1, 0.32, 0.22, 0.22, 0.09, 0.3, 0.08, 0.2, 0.2];

type Ctx = CanvasRenderingContext2D;
type PathFn = (c: Ctx) => void;
type Pal = typeof config.render.palette;

let P = 96;          // px per tile
let LW = 5 / 96;     // ink width, tiles
let pal: Pal = config.render.palette;
const WHITE = "#ffffff", GREY = "#b4b4b4";

// ───────────── drawing helpers (tile units, origin at the sprite's pivot, +y down) ─────────────

function ink(c: Ctx, w = LW): void {
  c.lineWidth = w;
  c.strokeStyle = pal.ink;
  c.lineJoin = "round";
  c.lineCap = "round";
  c.stroke();
}

/** Outline first at twice the width, then the fill on top: an even outline outside the shape, none inside. */
function outline(c: Ctx, path: PathFn): void {
  c.beginPath(); path(c); ink(c, LW * 2);
}

/** Flat tone with ink. */
function flat(c: Ctx, path: PathFn, color: string, withInk = true): void {
  if (withInk) outline(c, path);
  c.beginPath(); path(c);
  c.fillStyle = color;
  c.fill();
}

/** Base + one hard shade crescent on the lower right + ink. `d` is how far the light shape sits up-left. */
function cel(c: Ctx, path: PathFn, base: string, shade: string, d = 0.08, withInk = true): void {
  if (withInk) outline(c, path);
  c.save();
  c.beginPath(); path(c);
  c.fillStyle = shade;
  c.fill();
  c.clip();
  c.translate(-d, -d * 0.9);
  c.beginPath(); path(c);
  c.fillStyle = base;
  c.fill();
  c.restore();
}

/** One hard highlight (metal). */
function glint(c: Ctx, x: number, y: number, rx: number, ry: number): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, -0.6, 0, Math.PI * 2);
  c.fillStyle = pal.brassLight;
  c.fill();
}

const E = (x: number, y: number, rx: number, ry: number, rot = 0): PathFn => (c) => c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
const R = (x: number, y: number, w: number, h: number, r: number): PathFn => (c) => c.roundRect(x, y, w, h, r);
const poly = (pts: number[]): PathFn => (c) => {
  c.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!);
  c.closePath();
};
function star(points: number, r0: number, r1: number, sx = 1, rot = 0): PathFn {
  return (c) => {
    for (let i = 0; i < points * 2; i++) {
      const a = rot + (i / (points * 2)) * Math.PI * 2, r = i & 1 ? r1 : r0;
      const x = Math.cos(a) * r * sx, y = Math.sin(a) * r;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.closePath();
  };
}
/** A small seeded generator so splats are the same every boot. */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

// ───────────── the sprites ─────────────

interface Def { b: [number, number, number, number]; draw: (c: Ctx) => void }

function legs(c: Ctx, xs: number[], top: number, w: number, lift: number[], color: string, shade: string): void {
  for (let i = 0; i < xs.length; i++) cel(c, R(xs[i]!, top - lift[i]!, w, -top, w * 0.4), color, shade, 0.04);
}

function player(frame: number): Def {
  return {
    b: [-0.36, -1.42, 0.36, 0.04],
    draw(c) {
      const l = frame === 0 ? [0, 0] : frame === 1 ? [0.06, 0] : [0, 0.06];
      const ox = frame === 0 ? [0, 0] : frame === 1 ? [-0.03, 0.04] : [0.04, -0.03];
      legs(c, [-0.17 + ox[0]!, 0.03 + ox[1]!], -0.3, 0.14, l, pal.hat, pal.hatShade);
      const coat: PathFn = (k) => {
        k.moveTo(-0.25, -0.24); k.lineTo(-0.29, -0.74); k.quadraticCurveTo(-0.28, -0.9, -0.1, -0.9);
        k.lineTo(0.12, -0.9); k.quadraticCurveTo(0.3, -0.9, 0.29, -0.74); k.lineTo(0.26, -0.24);
        k.quadraticCurveTo(0, -0.17, -0.25, -0.24); k.closePath();
      };
      cel(c, coat, pal.coat, pal.coatShade, 0.09);
      // belt and buckle: brass is yours
      c.fillStyle = pal.hat; c.fillRect(-0.27, -0.5, 0.55, 0.07);
      flat(c, R(0.02, -0.53, 0.1, 0.12, 0.02), pal.brass);
      // head
      cel(c, E(0.02, -1.0, 0.19, 0.17), pal.mark, pal.markShade, 0.05);
      flat(c, E(0.13, -1.0, 0.06, 0.05), pal.brass);   // goggle
      // hat
      cel(c, E(0, -1.11, 0.29, 0.07), pal.hat, pal.hatShade, 0.04);
      cel(c, R(-0.15, -1.37, 0.3, 0.27, 0.06), pal.hat, pal.hatShade, 0.05);
      c.fillStyle = pal.brass; c.fillRect(-0.15, -1.18, 0.3, 0.05);
    },
  };
}

function drudge(frame: number): Def {
  return {
    b: [-0.52, -1.06, 0.52, 0.04],
    draw(c) {
      legs(c, [-0.24, 0.08 + (frame ? 0.05 : 0)], -0.3, 0.16, frame ? [0.05, 0] : [0, 0.05], pal.soot, pal.sootShade);
      const body: PathFn = (k) => {
        k.moveTo(-0.43, -0.28);
        k.bezierCurveTo(-0.52, -0.82, -0.16, -1.04, 0.12, -0.98);
        k.bezierCurveTo(0.44, -0.9, 0.5, -0.55, 0.43, -0.28);
        k.quadraticCurveTo(0, -0.12, -0.43, -0.28);
        k.closePath();
      };
      cel(c, body, pal.soot, pal.sootShade, 0.1);
      cel(c, E(0.38, -0.44 + (frame ? -0.03 : 0), 0.1, 0.15, -0.3), pal.soot, pal.sootShade, 0.04); // arm
      // the mark: a pale mask with two slits
      cel(c, E(0.17, -0.7, 0.18, 0.15), pal.mark, pal.markShade, 0.05);
      c.fillStyle = pal.ink;
      c.beginPath(); c.ellipse(0.11, -0.71, 0.03, 0.05, 0, 0, Math.PI * 2); c.ellipse(0.25, -0.71, 0.03, 0.05, 0, 0, Math.PI * 2); c.fill();
    },
  };
}

function skitter(frame: number): Def {
  return {
    b: [-0.42, -0.6, 0.44, 0.04],
    draw(c) {
      // legs: thick ink strokes, alternating
      c.beginPath();
      const xs = [-0.22, -0.02, 0.18];
      for (let i = 0; i < 3; i++) {
        const sw = ((i + frame) & 1 ? 0.07 : -0.07);
        c.moveTo(xs[i]!, -0.26); c.lineTo(xs[i]! - 0.12 + sw, -0.13); c.lineTo(xs[i]! - 0.16 + sw, 0);
        c.moveTo(xs[i]! + 0.04, -0.26); c.lineTo(xs[i]! + 0.16 - sw, -0.12); c.lineTo(xs[i]! + 0.2 - sw, 0);
      }
      ink(c, LW * 1.5);
      cel(c, E(-0.03, -0.3, 0.3, 0.17), pal.soot, pal.sootShade, 0.06);
      cel(c, E(0.25, -0.31, 0.13, 0.11), pal.soot, pal.sootShade, 0.04);
      // the mark: a pale back plate
      cel(c, E(-0.05, -0.37, 0.15, 0.07), pal.mark, pal.markShade, 0.03);
      c.fillStyle = pal.mark;
      c.beginPath(); c.ellipse(0.3, -0.33, 0.035, 0.03, 0, 0, Math.PI * 2); c.fill();
    },
  };
}

function ramhorn(mode: 0 | 1 | 2 | 3): Def {
  return {
    b: [-0.76, -1.28, 0.8, 0.04],
    draw(c) {
      c.save();
      if (mode === 3) { c.translate(0.08, 0); c.rotate(0.12); }
      const lift = mode === 1 ? [0.05, 0, 0.05, 0] : mode === 0 ? [0, 0.05, 0, 0.05] : [0, 0, 0, 0];
      const lx = mode === 2 ? [-0.5, -0.24, 0.22, 0.42] : mode === 3 ? [-0.6, -0.36, 0.12, 0.34] : [-0.48, -0.24, 0.12, 0.36];
      legs(c, lx, -0.32, 0.18, lift, pal.soot, pal.sootShade);
      cel(c, E(-0.08, -0.62, 0.62, 0.44), pal.soot, pal.sootShade, 0.13);
      const hy = mode === 2 ? 0.14 : mode === 3 ? 0.06 : 0;
      cel(c, E(0.48, -0.56 + hy, 0.26, 0.23), pal.soot, pal.sootShade, 0.06);
      // the mark: pale horns
      const horn = (ox: number, oy: number): PathFn => (k) => {
        k.moveTo(0.36 + ox, -0.72 + hy + oy);
        k.quadraticCurveTo(0.3 + ox, -1.18 + hy + oy, -0.08 + ox, -1.06 + hy + oy);
        k.quadraticCurveTo(0.22 + ox, -1.02 + hy + oy, 0.56 + ox, -0.7 + hy + oy);
        k.closePath();
      };
      cel(c, horn(-0.14, 0.04), pal.markShade, pal.markShade, 0.02);
      cel(c, horn(0, 0), pal.mark, pal.markShade, 0.04);
      c.fillStyle = mode === 2 ? pal.ink : pal.ink;
      c.beginPath(); c.ellipse(0.6, -0.58 + hy, 0.035, 0.05, 0, 0, Math.PI * 2); c.fill();
      c.restore();
    },
  };
}

function cinder(mode: 0 | 1 | 2): Def {
  return {
    b: [-0.62, -1.2, 0.62, 0.04],
    draw(c) {
      legs(c, [-0.24, 0.1], -0.2, 0.14, mode === 1 ? [0.05, 0] : mode === 0 ? [0, 0.05] : [0, 0], pal.soot, pal.sootShade);
      c.save();
      if (mode === 2) { c.translate(0, -0.06); c.scale(1.12, 1.1); c.translate(0, 0.06); }
      const pot: PathFn = (k) => {
        k.moveTo(-0.2, -0.94); k.lineTo(0.2, -0.94);
        k.quadraticCurveTo(0.2, -0.78, 0.42, -0.62);
        k.bezierCurveTo(0.6, -0.36, 0.4, -0.1, 0, -0.1);
        k.bezierCurveTo(-0.4, -0.1, -0.6, -0.36, -0.42, -0.62);
        k.quadraticCurveTo(-0.2, -0.78, -0.2, -0.94);
        k.closePath();
      };
      cel(c, pot, pal.soot, pal.sootShade, 0.1);
      if (mode === 2) {
        // swelling: vermilion seams. This will hurt you.
        c.beginPath();
        c.moveTo(-0.32, -0.6); c.lineTo(-0.18, -0.48); c.lineTo(-0.24, -0.32); c.lineTo(-0.1, -0.2);
        c.moveTo(0.3, -0.62); c.lineTo(0.16, -0.46); c.lineTo(0.26, -0.3);
        c.moveTo(0.02, -0.76); c.lineTo(0.06, -0.56); c.lineTo(-0.02, -0.42);
        c.lineWidth = LW * 1.4; c.strokeStyle = pal.vermilion; c.lineJoin = "miter"; c.stroke();
      }
      const lid = mode === 2 ? pal.vermilion : pal.mark, lidShade = mode === 2 ? pal.vermilionShade : pal.markShade;
      cel(c, E(0, -0.96, 0.27, 0.09), lid, lidShade, 0.04);
      cel(c, E(0, -1.06, 0.07, 0.06), lid, lidShade, 0.02);
      c.restore();
    },
  };
}

function splat(seed: number): Def {
  return {
    b: [-0.7, -0.5, 0.7, 0.5],
    draw(c) {
      const rnd = lcg(seed * 7919 + 13);
      c.fillStyle = pal.splat;
      c.beginPath();
      c.ellipse(0, 0, 0.32 + rnd() * 0.08, 0.2 + rnd() * 0.06, rnd() * 0.5, 0, Math.PI * 2);
      c.fill();
      const n = 6 + Math.floor(rnd() * 4);
      for (let i = 0; i < n; i++) {
        const a = rnd() * Math.PI * 2, d = 0.2 + rnd() * 0.38, r = 0.04 + rnd() * 0.1;
        const x = Math.cos(a) * d, y = Math.sin(a) * d * 0.65;
        c.beginPath(); c.ellipse(x, y, r, r * 0.75, 0, 0, Math.PI * 2); c.fill();
        // a streak back toward the middle
        c.beginPath(); c.moveTo(x * 0.4, y * 0.4); c.lineTo(x, y); c.lineWidth = r * 1.1; c.strokeStyle = pal.splat; c.lineCap = "round"; c.stroke();
      }
    },
  };
}

function bullet(path: PathFn, b: [number, number, number, number]): Def {
  return { b, draw: (c) => flat(c, path, WHITE) };
}

const DEFS: Record<SpriteName, () => Def> = {
  solid: () => ({ b: [0, 0, 0.1, 0.1], draw: (c) => { c.fillStyle = WHITE; c.fillRect(-1, -1, 3, 3); } }),
  player0: () => player(0), player1: () => player(1), player2: () => player(2),
  pistol: () => ({
    b: [-0.14, -0.17, 0.64, 0.26],
    draw(c) {
      const gun: PathFn = (k) => {
        k.roundRect(0.0, -0.13, 0.6, 0.11, 0.03);
        k.roundRect(-0.11, -0.15, 0.32, 0.17, 0.04);
        poly([-0.09, 0.0, 0.08, 0.0, 0.04, 0.23, -0.12, 0.21])(k);
      };
      flat(c, gun, pal.brass);
      c.fillStyle = pal.brassShade; c.fillRect(0.0, -0.06, 0.58, 0.025);  // one flat groove line, not a shade
    },
  }),
  drudge0: () => drudge(0), drudge1: () => drudge(1),
  skitter0: () => skitter(0), skitter1: () => skitter(1),
  ramhorn0: () => ramhorn(0), ramhorn1: () => ramhorn(1), ramhornWindup: () => ramhorn(2), ramhornAttack: () => ramhorn(3),
  cinder0: () => cinder(0), cinder1: () => cinder(1), cinderWindup: () => cinder(2),
  bRound: () => bullet(E(0, 0, 0.16, 0.16), [-0.17, -0.17, 0.17, 0.17]),
  bPellet: () => bullet(E(0, 0, 0.11, 0.11), [-0.12, -0.12, 0.12, 0.12]),
  bSlug: () => bullet(R(-0.24, -0.09, 0.48, 0.18, 0.09), [-0.25, -0.1, 0.25, 0.1]),
  bBell: () => ({
    b: [-0.24, -0.24, 0.24, 0.24],
    draw(c) { flat(c, E(0, 0, 0.22, 0.22), WHITE); c.beginPath(); c.arc(0, 0, 0.1, 0, Math.PI * 2); ink(c); },
  }),
  bShard: () => bullet(poly([0.22, 0, -0.16, -0.09, -0.08, 0, -0.16, 0.09]), [-0.17, -0.1, 0.23, 0.1]),
  bClot: () => bullet((k) => { k.ellipse(0, 0, 0.18, 0.15, 0, 0, Math.PI * 2); k.ellipse(0.1, -0.08, 0.08, 0.07, 0, 0, Math.PI * 2); }, [-0.19, -0.16, 0.19, 0.16]),
  bMag: () => ({
    b: [-0.18, -0.12, 0.18, 0.12],
    draw(c) { flat(c, R(-0.17, -0.11, 0.34, 0.22, 0.03), WHITE); c.beginPath(); c.moveTo(-0.17, 0); c.lineTo(0.17, 0); ink(c); },
  }),
  brass: () => ({
    b: [-0.17, -0.16, 0.17, 0.16],
    draw(c) {
      cel(c, star(3, 0.15, 0.15, 1, Math.PI / 6), pal.brass, pal.brassShade, 0.04);   // a hex nut
      glint(c, -0.06, -0.07, 0.04, 0.02);
      c.beginPath(); c.arc(0, 0, 0.05, 0, Math.PI * 2); c.fillStyle = pal.ink; c.fill();
    },
  }),
  pip: () => ({
    b: [-0.2, -0.2, 0.2, 0.2],
    draw(c) {
      const d = star(2, 0.19, 0.19, 1, 0);
      outline(c, d);
      c.beginPath(); d(c); c.fillStyle = pal.brass; c.fill();
      cel(c, star(2, 0.12, 0.12, 1, 0), pal.coat, pal.coatShade, 0.03, false);
    },
  }),
  shadow: () => ({ b: [-0.5, -0.18, 0.5, 0.18], draw: (c) => flat(c, E(0, 0, 0.5, 0.18), pal.shadow, false) }),
  tellRing: () => ({
    b: [-2.02, -2.02, 2.02, 2.02],
    draw(c) {
      const ring: PathFn = (k) => { k.arc(0, 0, 1.96, 0, Math.PI * 2); k.moveTo(1.74, 0); k.arc(0, 0, 1.74, 0, Math.PI * 2, true); };
      c.beginPath(); ring(c); c.fillStyle = WHITE; c.fill("evenodd");
      c.beginPath(); c.arc(0, 0, 1.96, 0, Math.PI * 2); ink(c);
      c.beginPath(); c.arc(0, 0, 1.74, 0, Math.PI * 2); ink(c);
    },
  }),
  tellDisc: () => ({ b: [-2, -2, 2, 2], draw: (c) => flat(c, E(0, 0, 1.98, 1.98), GREY, false) }),
  tellLine: () => ({
    b: [-0.5, -0.5, 0.5, 0.5],
    draw(c) {
      c.fillStyle = WHITE; c.fillRect(-0.6, -0.46, 1.2, 0.92);
      c.fillStyle = pal.ink; c.fillRect(-0.6, -0.5, 1.2, LW * 1.2); c.fillRect(-0.6, 0.5 - LW * 1.2, 1.2, LW * 1.2);
      c.fillStyle = GREY; c.fillRect(-0.6, -0.08, 1.2, 0.16);
    },
  }),
  blastStar: () => ({ b: [-1.02, -1.02, 1.02, 1.02], draw: (c) => cel(c, star(9, 0.98, 0.55, 1, 0.2), WHITE, GREY, 0.12) }),
  muzzleStar: () => ({ b: [-0.34, -0.34, 0.34, 0.34], draw: (c) => flat(c, star(5, 0.32, 0.12, 1, 0), WHITE) }),
  ring: () => ({
    b: [-1.02, -1.02, 1.02, 1.02],
    draw(c) {
      c.beginPath(); c.arc(0, 0, 0.92, 0, Math.PI * 2); ink(c, 0.1 + LW * 2);
      c.beginPath(); c.arc(0, 0, 0.92, 0, Math.PI * 2); c.lineWidth = 0.1; c.strokeStyle = WHITE; c.stroke();
    },
  }),
  splat0: () => splat(0), splat1: () => splat(1), splat2: () => splat(2), splat3: () => splat(3),
  droplet: () => ({ b: [-0.1, -0.1, 0.1, 0.1], draw: (c) => flat(c, E(0, 0, 0.1, 0.1), WHITE, false) }),
  spark: () => ({ b: [-0.16, -0.05, 0.16, 0.05], draw: (c) => flat(c, poly([0.16, 0, 0, -0.045, -0.16, 0, 0, 0.045]), WHITE, false) }),
  casing: () => ({ b: [-0.09, -0.05, 0.09, 0.05], draw: (c) => flat(c, R(-0.07, -0.035, 0.14, 0.07, 0.015), WHITE) }),
  puff: () => ({
    b: [-0.6, -0.5, 0.6, 0.1],
    draw(c) {
      const cloud: PathFn = (k) => {
        k.ellipse(-0.28, -0.1, 0.26, 0.18, 0, 0, Math.PI * 2);
        k.ellipse(0.26, -0.1, 0.28, 0.17, 0, 0, Math.PI * 2);
        k.ellipse(0, -0.24, 0.3, 0.22, 0, 0, Math.PI * 2);
      };
      cel(c, cloud, pal.soot, pal.sootShade, 0.07);
    },
  }),
  fire0: () => fire(0), fire1: () => fire(1),
  stun: () => ({
    b: [-0.4, -0.14, 0.4, 0.14],
    draw(c) { for (let i = 0; i < 3; i++) flat(c, (k) => { k.save(); k.translate(-0.26 + i * 0.26, i === 1 ? -0.04 : 0.03); star(4, 0.1, 0.04)(k); k.restore(); }, pal.mark); },
  }),
  stairClosed: () => stair(false), stairOpen: () => stair(true),
  bSaw: sawDef, bMissile: missileDef, bFlame: flameDef, bRing: ringDef, bShell: shellDef, bBomblet: bombletDef,
  bMine: mineDef, bBee: beeDef, bDrone: droneDef, bGhost: ghostDef,
  reticle: reticleDef, vortex: vortexDef, cone: coneDef,
  smoke: () => ({ b: [-0.3, -0.3, 0.3, 0.3], draw: (c) => cel(c, (k) => { k.ellipse(-0.08, 0.02, 0.17, 0.15, 0, 0, Math.PI * 2); k.ellipse(0.1, -0.04, 0.16, 0.15, 0, 0, Math.PI * 2); k.ellipse(0.02, 0.1, 0.15, 0.12, 0, 0, Math.PI * 2); }, WHITE, GREY, 0.05) }),
  flameP: () => ({ b: [-0.14, -0.3, 0.14, 0.06], draw: (c) => cel(c, (k) => { k.moveTo(-0.11, 0); k.quadraticCurveTo(-0.12, -0.15, 0.02, -0.28); k.quadraticCurveTo(0.12, -0.14, 0.11, 0); k.quadraticCurveTo(0, 0.05, -0.11, 0); k.closePath(); }, WHITE, GREY, 0.03) }),
  orb: () => ({ b: [-0.3, -0.3, 0.3, 0.3], draw(c) { flat(c, E(0, 0, 0.27, 0.27), WHITE); flat(c, E(-0.05, -0.05, 0.12, 0.12), "#ffffff", false); c.beginPath(); c.arc(0, 0, 0.19, 0.3, 1.9); c.lineWidth = 0.04; c.strokeStyle = GREY; c.stroke(); } }),
  vent: () => ({
    b: [-0.5, -0.5, 0.5, 0.5],
    draw(c) {
      cel(c, R(-0.4, -0.4, 0.8, 0.8, 0.12), pal.vent, pal.void, 0.06);
      c.beginPath();
      for (let i = 0; i < 4; i++) { const y = -0.24 + i * 0.16; c.moveTo(-0.28, y); c.lineTo(0.28, y); }
      ink(c, LW * 1.3);
    },
  }),
  bench: () => ({
    b: [-0.85, -1.0, 0.85, 0.06],
    draw(c) {
      legs(c, [-0.7, 0.52], -0.5, 0.16, [0, 0], pal.door, pal.doorShade);
      cel(c, R(-0.8, -0.78, 1.6, 0.34, 0.04), pal.door, pal.doorShade, 0.06);
      flat(c, R(-0.8, -0.82, 1.6, 0.09, 0.02), pal.brass);              // brass top edge
      cel(c, R(0.22, -0.98, 0.34, 0.2, 0.03), pal.brass, pal.brassShade, 0.04); // vise
      glint(c, 0.28, -0.94, 0.05, 0.02);
      flat(c, R(-0.5, -0.92, 0.12, 0.12, 0.03), pal.brass);              // a part waiting
    },
  }),
};

// ───────────── the loud parts' sprites ─────────────
// Tintable ones are drawn white (base) and grey (shade) so the batch's tint makes them brass, volt, flame or frost.

/** A sawblade: a toothed disc, a hub, two holes. Spins, so one flat tone with a grey hub. */
function sawDef(): Def {
  return {
    b: [-0.36, -0.36, 0.36, 0.36],
    draw(c) {
      const teeth = 12, r0 = 0.34, r1 = 0.25;
      const blade: PathFn = (k) => {
        for (let i = 0; i < teeth; i++) {
          const a0 = (i / teeth) * Math.PI * 2, a1 = a0 + (0.62 / teeth) * Math.PI * 2, a2 = ((i + 1) / teeth) * Math.PI * 2;
          if (i === 0) k.moveTo(Math.cos(a0) * r1, Math.sin(a0) * r1);
          k.lineTo(Math.cos(a1) * r0, Math.sin(a1) * r0);
          k.lineTo(Math.cos(a2) * r1, Math.sin(a2) * r1);
        }
        k.closePath();
      };
      flat(c, blade, WHITE);
      flat(c, E(0, 0, 0.12, 0.12), GREY);
      c.beginPath(); c.arc(0, 0, 0.12, 0, Math.PI * 2); ink(c, LW * 0.8);
      c.fillStyle = pal.ink;
      c.beginPath(); c.arc(0, 0, 0.035, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(0.18, 0, 0.03, 0, Math.PI * 2); c.arc(-0.18, 0, 0.03, 0, Math.PI * 2); c.fill();
    },
  };
}

function missileDef(): Def {
  return {
    b: [-0.34, -0.17, 0.32, 0.17],
    draw(c) {
      // fins, body, nose, a band
      flat(c, poly([-0.3, -0.16, -0.12, -0.05, -0.12, 0.05, -0.3, 0.16, -0.24, 0]), GREY);
      flat(c, (k) => { k.moveTo(-0.24, -0.075); k.lineTo(0.12, -0.075); k.quadraticCurveTo(0.31, 0, 0.12, 0.075); k.lineTo(-0.24, 0.075); k.closePath(); }, WHITE);
      c.fillStyle = GREY; c.fillRect(0.02, -0.075, 0.05, 0.15);
      c.beginPath(); c.moveTo(-0.24, -0.075); c.lineTo(-0.24, 0.075); ink(c, LW * 0.8);
    },
  };
}

function flameDef(): Def {
  return {
    b: [-0.36, -0.3, 0.38, 0.3],
    draw(c) {
      // a flame licking forward (+x): a tongue with a hot core
      const tongue: PathFn = (k) => {
        k.moveTo(0.36, 0); k.quadraticCurveTo(0.1, -0.3, -0.24, -0.2); k.quadraticCurveTo(-0.36, 0, -0.24, 0.2);
        k.quadraticCurveTo(0.1, 0.3, 0.36, 0); k.closePath();
      };
      cel(c, tongue, WHITE, GREY, 0.06);
      flat(c, (k) => { k.moveTo(0.22, 0); k.quadraticCurveTo(0, -0.13, -0.16, -0.08); k.quadraticCurveTo(-0.22, 0, -0.16, 0.08); k.quadraticCurveTo(0, 0.13, 0.22, 0); k.closePath(); }, "#fff6e0", false);
    },
  };
}

function ringDef(): Def {
  return {
    b: [-0.3, -0.3, 0.3, 0.3],
    draw(c) {
      // a chakram: a ring with six hooked blades
      const blades: PathFn = (k) => {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(a + 0.55), sb = Math.sin(a + 0.55);
          k.moveTo(ca * 0.19, sa * 0.19); k.lineTo(cb * 0.29, sb * 0.29); k.lineTo(Math.cos(a + 0.75) * 0.19, Math.sin(a + 0.75) * 0.19); k.closePath();
        }
      };
      flat(c, blades, WHITE);
      const ring: PathFn = (k) => { k.arc(0, 0, 0.21, 0, Math.PI * 2); k.moveTo(0.12, 0); k.arc(0, 0, 0.12, 0, Math.PI * 2, true); };
      outline(c, ring);
      c.beginPath(); ring(c); c.fillStyle = WHITE; c.fill("evenodd");
      c.beginPath(); c.arc(0, 0, 0.165, 0, Math.PI * 2); c.lineWidth = 0.025; c.strokeStyle = GREY; c.stroke();
    },
  };
}

function shellDef(): Def {
  return {
    b: [-0.25, -0.25, 0.25, 0.25],
    draw(c) {
      flat(c, E(0, 0, 0.22, 0.22), WHITE);
      c.fillStyle = GREY; c.fillRect(-0.22, -0.04, 0.44, 0.08);
      c.beginPath(); c.arc(0, 0, 0.22, 0, Math.PI * 2); ink(c, LW * 0.8);
      flat(c, R(-0.05, -0.3, 0.1, 0.1, 0.02), GREY);
    },
  };
}

function bombletDef(): Def {
  return {
    b: [-0.14, -0.18, 0.14, 0.14],
    draw(c) {
      flat(c, E(0, 0, 0.12, 0.12), WHITE);
      c.beginPath(); c.moveTo(0.04, -0.1); c.quadraticCurveTo(0.1, -0.18, 0.04, -0.17); ink(c, LW * 0.9);
    },
  };
}

function mineDef(): Def {
  return {
    b: [-0.38, -0.38, 0.38, 0.38],
    draw(c) {
      flat(c, star(6, 0.36, 0.22, 1, 0), GREY);
      flat(c, E(0, 0, 0.24, 0.24), WHITE);
      c.beginPath(); c.arc(0, 0, 0.17, 0, Math.PI * 2); ink(c, LW * 0.6);
      flat(c, E(0, 0, 0.08, 0.08), pal.voltCore);
    },
  };
}

function beeDef(): Def {
  return {
    b: [-0.2, -0.2, 0.22, 0.2],
    draw(c) {
      // wings (pale), striped brass body, a sting (+x is forward)
      flat(c, (k) => { k.ellipse(-0.02, -0.11, 0.1, 0.06, -0.5, 0, Math.PI * 2); k.moveTo(0.06, 0.11); k.ellipse(-0.02, 0.11, 0.1, 0.06, 0.5, 0, Math.PI * 2); }, pal.voltCore);
      cel(c, E(0, 0, 0.15, 0.09), pal.brass, pal.brassShade, 0.03);
      c.fillStyle = pal.ink; c.fillRect(-0.06, -0.085, 0.035, 0.17); c.fillRect(0.03, -0.085, 0.035, 0.17);
      c.beginPath(); c.moveTo(-0.15, 0); c.lineTo(-0.21, 0); ink(c, LW * 0.8);
      flat(c, E(0.15, 0, 0.05, 0.05), pal.ink, false);
    },
  };
}

function droneDef(): Def {
  return {
    b: [-0.42, -0.36, 0.42, 0.3],
    draw(c) {
      // a brass clockwork drone: two rotor arms, a body with a lens
      c.beginPath(); c.moveTo(-0.32, -0.12); c.lineTo(0.32, -0.12); ink(c, LW * 1.6);
      for (const x of [-0.32, 0.32]) {
        flat(c, E(x, -0.2, 0.1, 0.03), pal.steel);
        flat(c, R(x - 0.03, -0.17, 0.06, 0.08, 0.02), pal.brassShade);
      }
      cel(c, E(0, 0.02, 0.2, 0.16), pal.brass, pal.brassShade, 0.05);
      glint(c, -0.07, -0.05, 0.05, 0.025);
      flat(c, E(0.04, 0.06, 0.07, 0.07), pal.ink);
      flat(c, E(0.04, 0.06, 0.035, 0.035), pal.voltCore, false);
      c.beginPath(); c.moveTo(-0.08, 0.17); c.lineTo(-0.11, 0.26); c.moveTo(0.08, 0.17); c.lineTo(0.11, 0.26); ink(c, LW);
    },
  };
}

function ghostDef(): Def {
  return {
    b: [-0.14, -0.17, 0.64, 0.26],
    draw(c) {
      // the pistol's outline, hollow: the ghost of your gun
      const gun: PathFn = (k) => {
        k.roundRect(0.0, -0.13, 0.6, 0.11, 0.03);
        k.roundRect(-0.11, -0.15, 0.32, 0.17, 0.04);
        poly([-0.09, 0.0, 0.08, 0.0, 0.04, 0.23, -0.12, 0.21])(k);
      };
      flat(c, gun, GREY);
      c.save(); c.translate(0.02, 0.0); c.scale(0.92, 0.82);
      c.beginPath(); gun(c); c.fillStyle = WHITE; c.fill();
      c.restore();
    },
  };
}

function reticleDef(): Def {
  return {
    b: [-0.5, -0.5, 0.5, 0.5],
    draw(c) {
      const corner = (sx: number, sy: number): PathFn => (k) => {
        k.moveTo(sx * 0.44, sy * 0.18); k.lineTo(sx * 0.44, sy * 0.44); k.lineTo(sx * 0.18, sy * 0.44);
      };
      for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
        c.beginPath(); corner(sx, sy)(c); ink(c, 0.09 + LW * 2);
        c.beginPath(); corner(sx, sy)(c); c.lineWidth = 0.09; c.strokeStyle = WHITE; c.lineCap = "square"; c.stroke();
      }
      flat(c, E(0, 0, 0.06, 0.06), WHITE);
    },
  };
}

function vortexDef(): Def {
  return {
    b: [-1.02, -1.02, 1.02, 1.02],
    draw(c) {
      // a dark eye and four spiral arms
      for (let arm = 0; arm < 4; arm++) {
        const a0 = (arm / 4) * Math.PI * 2;
        const path: PathFn = (k) => {
          for (let i = 0; i <= 16; i++) {
            const t = i / 16, a = a0 + t * 2.6, r = 0.18 + t * 0.78, w = 0.03 + (1 - t) * 0.1;
            const x = Math.cos(a) * (r + w), y = Math.sin(a) * (r + w);
            if (i === 0) k.moveTo(x, y); else k.lineTo(x, y);
          }
          for (let i = 16; i >= 0; i--) {
            const t = i / 16, a = a0 + t * 2.6, r = 0.18 + t * 0.78, w = 0.03 + (1 - t) * 0.1;
            k.lineTo(Math.cos(a) * (r - w), Math.sin(a) * (r - w));
          }
          k.closePath();
        };
        cel(c, path, WHITE, GREY, 0.04);
      }
      flat(c, E(0, 0, 0.2, 0.2), pal.ink);
      c.beginPath(); c.arc(0, 0, 0.13, 0, Math.PI * 2); c.lineWidth = 0.03; c.strokeStyle = WHITE; c.stroke();
    },
  };
}

function coneDef(): Def {
  return {
    b: [-0.05, -0.75, 1.02, 0.75],
    draw(c) {
      // a shockwave front: a thick arc band, the apex at the origin, opening along +x
      const half = 0.62;
      const band: PathFn = (k) => {
        k.arc(0, 0, 0.98, -half, half);
        k.arc(0, 0, 0.78, half, -half, true);
        k.closePath();
      };
      cel(c, band, WHITE, GREY, 0.05);
      c.beginPath(); c.arc(0, 0, 0.6, -half * 0.8, half * 0.8); ink(c, LW * 1.2);
    },
  };
}

function fire(frame: number): Def {
  return {
    b: [-1.02, -1.02, 1.02, 1.02],
    draw(c) {
      // burning ground: a dark patch, flame tongues standing on it (back to front)
      const rnd = lcg(101);
      const patch: PathFn = (k) => {
        for (let i = 0; i <= 12; i++) {
          const a = (i / 12) * Math.PI * 2, r = 0.82 + (i % 12 === 0 ? 0 : (rnd() - 0.5) * 0.22);
          const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.78;
          if (i === 0) k.moveTo(x, y); else k.lineTo(x, y);
        }
        k.closePath();
      };
      flat(c, patch, "#7a7a7a");
      const pts: number[] = [];
      for (let i = 0; i < 9; i++) {
        const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * 0.58;
        pts.push(Math.cos(a) * d, Math.sin(a) * d * 0.7);
      }
      const order = [0, 1, 2, 3, 4, 5, 6, 7, 8].sort((p, q) => pts[p * 2 + 1]! - pts[q * 2 + 1]!);
      for (const i of order) {
        const x = pts[i * 2]!, y = pts[i * 2 + 1]! + 0.12, h = 0.26 + ((i * 37) % 10) * 0.016, w = 0.1 + ((i * 13) % 5) * 0.008;
        const lean = ((i + frame) & 1 ? 0.06 : -0.06);
        cel(c, (k) => {
          k.moveTo(x - w, y); k.quadraticCurveTo(x - w * 1.1, y - h * 0.55, x + lean, y - h);
          k.quadraticCurveTo(x + w * 1.1, y - h * 0.55, x + w, y); k.quadraticCurveTo(x, y + 0.06, x - w, y); k.closePath();
        }, WHITE, GREY, 0.035);
      }
    },
  };
}

function stair(open: boolean): Def {
  return {
    b: [-0.5, -0.5, 0.5, 0.5],
    draw(c) {
      const steps = [pal.wallFace, pal.wallFaceShade, pal.vent, pal.void];
      flat(c, R(-0.46, -0.46, 0.92, 0.92, 0.04), pal.void);
      for (let i = 0; i < 4; i++) {
        c.fillStyle = steps[i]!; c.fillRect(-0.4, -0.4 + i * 0.2, 0.8, 0.2);
        if (open) { c.fillStyle = pal.brass; c.fillRect(-0.4, -0.4 + i * 0.2, 0.8, 0.035); }
      }
      if (open) {
        flat(c, R(-0.48, -0.48, 0.1, 0.96, 0.03), pal.brass);
        flat(c, R(0.38, -0.48, 0.1, 0.96, 0.03), pal.brass);
      } else {
        c.beginPath();
        for (let i = 0; i < 5; i++) { const x = -0.36 + i * 0.18; c.moveTo(x, -0.42); c.lineTo(x, 0.42); }
        ink(c, LW * 1.6);
      }
    },
  };
}

// ───────────── packing and drawing ─────────────

let canvas: HTMLCanvasElement | null = null;

/** Draw (or redraw) the whole sheet from config.render. Returns the canvas; SPR is rewritten. */
export function drawSheet(): HTMLCanvasElement {
  P = config.render.pxPerTile;
  LW = config.render.inkPx / P;
  pal = config.render.palette;
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.width = SHEET_SIZE;
    canvas.height = SHEET_SIZE;
  }
  const c = canvas.getContext("2d")!;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, SHEET_SIZE, SHEET_SIZE);
  const pad = Math.ceil(config.render.inkPx * 1.2) + 3;
  let x = 0, y = 0, rowH = 0;
  for (let i = 0; i < NAMES.length; i++) {
    const def = DEFS[NAMES[i]!]();
    const [x0, y0, x1, y1] = def.b;
    const pw = Math.ceil((x1 - x0) * P) + pad * 2, ph = Math.ceil((y1 - y0) * P) + pad * 2;
    if (x + pw > SHEET_SIZE) { x = 0; y += rowH + 2; rowH = 0; }
    if (y + ph > SHEET_SIZE) throw new Error("sprite sheet full: lower render.pxPerTile");
    const ox = x + pad - x0 * P, oy = y + pad - y0 * P;   // the pivot, in sheet px
    c.save();
    c.beginPath(); c.rect(x, y, pw, ph); c.clip();
    c.setTransform(P, 0, 0, P, ox, oy);
    def.draw(c);
    c.restore();
    const o = i * 8;
    if (NAMES[i] === "solid") {
      // sample the very middle so filtering never reaches an edge
      const cx = (x + pw / 2) / SHEET_SIZE, cy = (y + ph / 2) / SHEET_SIZE, e = 0.5 / SHEET_SIZE;
      SPR[o] = cx - e; SPR[o + 1] = cy - e; SPR[o + 2] = cx + e; SPR[o + 3] = cy + e;
    } else {
      SPR[o] = x / SHEET_SIZE; SPR[o + 1] = y / SHEET_SIZE; SPR[o + 2] = (x + pw) / SHEET_SIZE; SPR[o + 3] = (y + ph) / SHEET_SIZE;
    }
    SPR[o + 4] = pw / P; SPR[o + 5] = ph / P;
    SPR[o + 6] = (ox - x) / pw; SPR[o + 7] = (y + ph - oy) / ph;
    x += pw + 2;
    rowH = Math.max(rowH, ph);
  }
  return canvas;
}

const lastKey: (string | number)[] = [];
let keyI = 0, keyChanged = false;
function check(v: string | number): void {
  if (lastKey[keyI] !== v) { lastKey[keyI] = v; keyChanged = true; }
  keyI++;
}

/** True when anything the sheet is drawn from changed since the last call. Allocates nothing. */
export function sheetChanged(): boolean {
  const r = config.render, p = r.palette as Record<string, string>;
  keyI = 0; keyChanged = false;
  check(r.pxPerTile); check(r.inkPx);
  for (const n in p) check(p[n]!);
  return keyChanged;
}
