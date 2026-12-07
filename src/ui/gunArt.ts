// THE GUN in the neon-soot style (style mock B): a side view, muzzle along +x, drawn with Canvas2D in a 700x420
// box of "gun units". Every form is ink stroked twice + a flat base + one hard shade crescent + one crisp highlight
// (b/kit.ts `cel`). The pistol is eight slot regions on a body; each of the 40 parts has its own drawing (LOOKS),
// used on the gun and, cropped to its box, on its card. Empty slots that can take a part wear a marching dotted
// outline. createGunArt is the live, animated view (the smithy); drawGun / drawPart / drawGunStill / drawPartThumb
// make one-off pictures (bench, HUD, death, cards). UI only: allocation is fine here, it never runs in a room's frame.
import { SLOTS, type PartId, type Slot } from "../core/types";
import { PART_BY_ID } from "../sim/gun/parts";
import { fire } from "./b/fx";
import { P, TAU, bolt, cel, ellipsePts, oval, pg, poly, rng, star, taper, text, type Cel, type Ctx, type Pt } from "./b/kit";

export type GunParts = Partial<Record<Slot, PartId | null>>;
export type GhostStyle = "live" | "faint";
/** the barrel's mouth: where the muzzle sits, and how tall the bore is there */
export interface Mouth { ex: number; ey: number; bh: number }
type Box = [number, number, number, number];

/** what a drawing is handed */
interface K { c: Ctx; t: number; L: number; rim: Partial<Cel>; m: Mouth; fx: boolean; detail: boolean }
interface Art {
  /** the part's own extent, gun units (cards and thumbs crop to it) */
  box: Box;
  draw(k: K): void;
  /** barrels: where the muzzle goes */
  mouth?: Mouth;
  /** barrels: keep the plain brass crown at the mouth when no muzzle is fitted */
  crown?: boolean;
}

const PLAIN_MOUTH: Mouth = { ex: 676, ey: 121, bh: 50 };
/** the view every gun fits in (gun units) */
export const GUN_BOX: Box = [-96, -48, 916, 584];

// ───────────────────────── tones and small helpers ─────────────────────────

const TONE = {
  brass: [P.brass, P.brassShade, P.brassHi],
  steel: ["#6d69e0", "#342a90", "#c4ccff"],
  dark: ["#342a86", "#1a0f4a", "#7f86d8"],
  copper: ["#ff8f2e", "#b23a1c", "#ffe2a0"],
  pink: ["#c81e74", "#6a1058", P.pink],
  magenta: [P.magenta, "#a01060", P.pink],
  glass: ["#1f9ab8", "#14507e", P.ice],
  cyan: [P.cyan, "#0c8fc4", P.white],
  white: [P.white, "#b9a2ff", P.white],
  acid: [P.acid, "#a8b414", P.white],
  soot: ["#1c0d38", "#0a0416", "#44208a"],
  ice: [P.ice, "#5ab4e0", P.white],
  fire: [P.furnace, "#b23a1c", P.acid],
} as const;
type Tone = keyof typeof TONE;

/** one cel-shaded form */
function q(k: K, p: Path2D, tone: Tone, sd = 10, inner?: (c: Ctx) => void, lw = 1): void {
  const t = TONE[tone];
  cel(k.c, p, { base: t[0], shade: t[1], sd, hi: t[2], hw: Math.max(1.6, Math.min(5, sd * 0.3)), lw: k.L * lw, ...k.rim }, inner);
}
/** a ring (a stroked circle) in cel: ink, shade, a lit band up-left */
function ring(k: K, x: number, y: number, r: number, w: number, tone: Tone): void {
  const c = k.c, t = TONE[tone], p = oval(x, y, r, r, 0, 12);
  c.lineJoin = "round";
  c.strokeStyle = P.ink; c.lineWidth = w + k.L * 2; c.stroke(p);
  c.strokeStyle = t[1]; c.lineWidth = w; c.stroke(p);
  c.save(); c.translate(-w * 0.14, -w * 0.2); c.strokeStyle = t[0]; c.lineWidth = w * 0.62; c.stroke(p); c.restore();
}
/** an inked flat shape */
function flat(k: K, p: Path2D, color: string, lw = 0.7): void {
  const c = k.c;
  c.lineJoin = "round"; c.strokeStyle = P.ink; c.lineWidth = k.L * 2 * lw; c.stroke(p);
  c.fillStyle = color; c.fill(p);
}
function dot(c: Ctx, x: number, y: number, r: number, color: string): void { c.fillStyle = color; c.fill(oval(x, y, r, r, 0, 8)); }
/** a rivet: ink dot with a lit centre */
function rivet(c: Ctx, x: number, y: number, r = 5, hi: string = P.brassHi): void { dot(c, x, y, r, P.ink); dot(c, x - r * 0.18, y - r * 0.22, r * 0.55, hi); }
/** an inked tube line (hoses, wires, rods) */
function hose(k: K, pts: Pt[], w: number, color: string): void {
  taper(k.c, pts, w + k.L * 2, P.ink, 0, 0);
  taper(k.c, pts, w, color, 0, 0);
}
const rect = (x: number, y: number, w: number, h: number): Path2D => pg(x, y, x + w, y, x + w, y + h, x, y + h);
function rrect(x: number, y: number, w: number, h: number, r: number): Path2D { const p = new Path2D(); p.roundRect(x, y, w, h, r); return p; }
/** points rotated about (ox, oy) */
function rot(pts: Pt[], a: number, ox: number, oy: number): Pt[] {
  const ca = Math.cos(a), sa = Math.sin(a);
  return pts.map(([x, y]) => [ox + (x - ox) * ca - (y - oy) * sa, oy + (x - ox) * sa + (y - oy) * ca]);
}
/** a small flame pointing along `ang` (0 = up) */
function flame(k: K, x: number, y: number, s: number, ang = 0, ph = 0): void {
  const c = k.c;
  c.save(); c.translate(x, y); c.rotate(ang); fire(c, 0, 0, s, k.t + ph); c.restore();
}
/** short arcs of lightning round a point: re-seeded several times a second so they snap */
function arcs(k: K, x: number, y: number, n: number, d0: number, d1: number, w: number, a0 = 0, a1 = TAU, color: string = P.cyan): void {
  const r = rng(11 + Math.floor(k.t * 10) + Math.round(x));
  for (let i = 0; i < n; i++) {
    const a = a0 + ((i + r() * 0.7) / n) * (a1 - a0), d = d0 + r() * (d1 - d0);
    bolt(k.c, [x, y], [x + Math.cos(a) * d, y + Math.sin(a) * d], r, w, color, 0.26, 5);
  }
}

// ───────────────────────── the body and the plain parts ─────────────────────────

function plainBarrel(k: K): void {
  q(k, pg(540, 94, 654, 97, 654, 147, 540, 150), "dark", 12, (c) => { c.fillStyle = "#7f86d8"; c.fillRect(540, 104, 120, 5); });
}
/** the brass crown at the mouth */
function crown(k: K): void {
  const { ex, ey, bh } = k.m, h = bh / 2 + 9;
  q(k, pg(ex - 30, ey - h, ex - 2, ey - h + 2, ex, ey + h - 2, ex - 30, ey + h), "brass", 14);
  if (k.detail) { k.c.fillStyle = P.ink; k.c.fill(oval(ex - 8, ey, 4, Math.min(15, bh * 0.3))); }
}
function plainAction(k: K): void { q(k, pg(46, 106, 18, 88, 24, 62, 50, 66, 62, 92), "steel", 10); }
function guard(k: K): void {
  const c = k.c, L = k.L;
  const tg = new Path2D(); tg.moveTo(250, 190); tg.bezierCurveTo(246, 272, 344, 276, 360, 194);
  c.lineCap = "butt"; c.strokeStyle = P.ink; c.lineWidth = 15 + L * 2; c.stroke(tg);
  c.strokeStyle = "#2a1f6e"; c.lineWidth = 15; c.stroke(tg);
  c.save(); c.translate(-2, -3); c.strokeStyle = "#5350b4"; c.lineWidth = 8; c.stroke(tg); c.restore();
  taper(c, [[308, 192], [296, 222], [306, 246]], 15 + L, P.ink, 0.05, 0.5);
  taper(c, [[308, 192], [296, 222], [306, 244]], 9, P.brass, 0.05, 0.5);
}
function plainMag(k: K): void {
  q(k, pg(386, 190, 478, 190, 470, 292, 394, 296), "dark", 12, (c) => {
    if (k.detail) for (let i = 0; i < 3; i++) taper(c, [[398, 222 + i * 22], [466, 220 + i * 22]], 4, P.ink, 0.15, 0.15);
  });
  q(k, pg(384, 290, 482, 286, 484, 306, 386, 310), "brass", 6);
}
function frame(k: K): void {
  q(k, pg(70, 136, 554, 136, 562, 160, 514, 198, 250, 198, 236, 176, 80, 172), "steel", 16, (c) => {
    if (!k.detail) return;
    taper(c, [[250, 168], [400, 166], [540, 160]], 4, P.ink, 0.2, 0.3);
    for (const sx of [282, 508]) { rivet(c, sx, 180, 8, "#aab4ff"); taper(c, [[sx - 4, 183], [sx + 3, 176]], 2, P.ink, 0.1, 0.1); }
  });
}
const GRIP = (): Path2D => pg(92, 166, 238, 172, 216, 298, 206, 382, 98, 396, 64, 378, 84, 290);
const GRIP_CAP = (): Path2D => pg(60, 372, 208, 358, 212, 392, 94, 406, 58, 394);
function gripBody(k: K, tone: Tone, inner?: (c: Ctx) => void): void { q(k, GRIP(), tone, 22, inner); }
function plainGrip(k: K): void {
  gripBody(k, "pink", (c) => {
    if (!k.detail) return;
    for (let i = 0; i < 7; i++) taper(c, [[70, 210 + i * 26], [150, 196 + i * 26], [236, 204 + i * 26]], 5, "#4a0a44", 0.12, 0.25);
    for (let i = 0; i < 6; i++) taper(c, [[96, 216 + i * 26], [150, 208 + i * 26]], 2.4, P.pink, 0.3, 0.6);
  });
  q(k, GRIP_CAP(), "brass", 8);
}
function lanyard(k: K): void {
  const c = k.c, p = oval(62, 410, 14, 14, 0, 8);
  c.strokeStyle = P.ink; c.lineWidth = 6 + k.L * 1.6; c.stroke(p);
  c.strokeStyle = P.brass; c.lineWidth = 6; c.stroke(p);
}
function slide(k: K): void {
  q(k, pg(40, 106, 58, 74, 150, 70, 520, 72, 558, 86, 562, 140, 44, 140), "brass", 20, (c) => {
    c.fillStyle = P.brassShade; c.fillRect(30, 126, 540, 16);
    c.fillStyle = "#8a3a1c"; c.fillRect(30, 135, 540, 8);
    if (!k.detail) return;
    for (let i = 0; i < 6; i++) taper(c, [[76 + i * 15, 82], [66 + i * 15, 122]], 6, P.ink, 0.12, 0.3);
    taper(c, [[176, 121], [360, 119], [548, 121]], 3.4, P.ink, 0.3, 0.3);
    c.strokeStyle = P.ink; c.lineWidth = 3; c.stroke(oval(222, 98, 15, 15, 0, 10));
    c.fillStyle = P.ink; c.fill(star(222, 98, 11, 4.5, 5, -1.57));
    for (let i = 0; i < 4; i++) {
      c.fillStyle = P.ink; c.fill(pg(440 + i * 24, 84, 452 + i * 24, 84, 444 + i * 24, 112, 432 + i * 24, 112));
      c.fillStyle = P.cyan; c.fill(pg(443 + i * 24, 88, 449 + i * 24, 88, 443 + i * 24, 108, 437 + i * 24, 108));
    }
    c.fillStyle = P.brassHi; c.fillRect(150, 70, 380, 7);
    for (const sx of [170, 276, 420]) dot(c, sx, 129, 5, P.ink);
    c.fillStyle = P.white; c.fill(pg(396, 60, 418, 60, 390, 126, 368, 126)); c.fill(pg(428, 60, 436, 60, 408, 126, 400, 126));
  });
}
/** the ejection port, with the round in the breech */
function port(k: K, tip: (k: K) => void, wide = false): void {
  const p = wide ? pg(282, 82, 418, 82, 410, 124, 290, 124) : pg(292, 86, 408, 86, 400, 120, 300, 120);
  cel(k.c, p, { base: "#1a0f4a", lw: k.L * 0.8 }, () => tip(k));
}
const brassCase = (k: K, x1 = 352): void => cel(k.c, pg(302, 95, x1, 95, x1, 114, 302, 114), { base: P.brass, shade: P.brassShade, sd: 5, hi: P.brassHi, hw: 2, lw: 2 });
function plainRound(k: K): void {
  port(k, () => cel(k.c, pg(306, 96, 372, 96, 384, 104, 372, 113, 306, 113), { base: "#ff9a3c", shade: "#b23a1c", sd: 5, hi: P.brassHi, hw: 2, lw: 2 }));
}
function plainSight(k: K): void {
  q(k, pg(60, 74, 84, 54, 106, 54, 112, 72), "dark", 8);
  q(k, pg(498, 72, 510, 52, 528, 52, 536, 76), "dark", 8);
}

// ───────────────────────── barrels: the form a shot takes ─────────────────────────

const BARRELS: Record<string, Art> = {
  // a blunderbuss bell full of teeth
  "buckmaw": {
    box: [530, 44, 736, 198], mouth: { ex: 720, ey: 121, bh: 104 }, crown: false,
    draw(k) {
      q(k, pg(540, 92, 612, 90, 612, 152, 540, 150), "dark", 12);
      q(k, pg(600, 88, 648, 82, 702, 54, 720, 54, 720, 188, 702, 188, 648, 160, 600, 154), "brass", 20, (c) => {
        c.fillStyle = P.brassShade; c.fillRect(616, 60, 8, 130); c.fillRect(640, 60, 8, 130);
      });
      cel(k.c, oval(718, 121, 11, 62, 0, 12), { base: "#1a0f4a", lw: k.L * 0.8 });
      for (let i = 0; i < 5; i++) flat(k, pg(708, 66 + i * 23, 728, 76 + i * 23, 708, 87 + i * 23), P.white, 0.45);
    },
  },
  // a ring blade held in a fork
  "hookbore": {
    box: [530, 50, 742, 192], mouth: { ex: 728, ey: 121, bh: 44 }, crown: false,
    draw(k) {
      q(k, pg(540, 96, 604, 96, 604, 146, 540, 146), "dark", 12);
      q(k, pg(596, 86, 676, 58, 690, 70, 618, 104), "steel", 8);
      q(k, pg(596, 156, 676, 184, 690, 172, 618, 138), "steel", 8);
      const a = k.fx ? k.t * 1.4 : 0.3;
      for (let i = 0; i < 8; i++) {
        const b = a + (i / 8) * TAU, x = 676 + Math.cos(b) * 56, y = 121 + Math.sin(b) * 56;
        flat(k, poly(rot([[x - 10, y - 2], [x + 10, y - 9], [x + 6, y + 9]], b, x, y)), P.ice, 0.5);
      }
      ring(k, 676, 121, 44, 16, "white");
      k.c.strokeStyle = P.cyan; k.c.lineWidth = 3; k.c.stroke(oval(676, 121, 33, 33, 0, 12));
      q(k, oval(676, 66, 10, 10), "brass", 4); q(k, oval(676, 176, 10, 10), "brass", 4);
    },
  },
  // a circular saw sunk into the barrel's back
  "saw-launcher": {
    box: [530, 20, 700, 166], mouth: { ex: 690, ey: 123, bh: 46 }, crown: true,
    draw(k) {
      q(k, star(628, 88, 64, 50, 14, k.fx ? k.t * 2.4 : 0.2), "white", 10);
      q(k, oval(628, 88, 34, 34), "steel", 8);
      q(k, oval(628, 88, 12, 12), "brass", 4);
      q(k, pg(540, 98, 662, 98, 662, 150, 540, 152), "dark", 12, (c) => { c.fillStyle = "#7f86d8"; c.fillRect(540, 108, 130, 5); });
      q(k, pg(552, 92, 700, 90, 700, 106, 552, 108), "brass", 5, (c) => { for (const x of [566, 628, 688]) dot(c, x, 99, 4, P.ink); });
      q(k, pg(560, 60, 590, 30, 606, 40, 584, 66, 582, 94, 560, 94), "brass", 6);
    },
  },
  // three tubes strapped together, a rocket nosing out
  "rocket-rack": {
    box: [530, 50, 736, 190], mouth: { ex: 704, ey: 121, bh: 60 }, crown: false,
    draw(k) {
      for (let i = 0; i < 3; i++) {
        const y = 62 + i * 40;
        q(k, pg(540, y, 692, y - 1, 692, y + 33, 540, y + 34), "steel", 9);
        k.c.fillStyle = P.ink; k.c.fill(oval(692, y + 16, 6, 14, 0, 8));
      }
      for (const x of [562, 640]) q(k, pg(x, 54, x + 18, 54, x + 18, 186, x, 186), "brass", 6);
      const rx = 694 + (k.fx ? (k.t * 30) % 10 : 4);
      q(k, pg(rx, 66, rx + 22, 66, rx + 36, 78, rx + 22, 90, rx, 90), "white", 5, (c) => { c.fillStyle = P.magenta; c.fill(pg(rx + 20, 62, rx + 40, 78, rx + 20, 94)); });
      q(k, pg(694, 150, 712, 150, 722, 158, 712, 166, 694, 166), "white", 4, (c) => { c.fillStyle = P.magenta; c.fill(pg(710, 146, 726, 158, 710, 170)); });
    },
  },
  // two cyan rails in brass clamps, a bolt running between
  "thunder-rail": {
    box: [530, 70, 800, 172], mouth: { ex: 786, ey: 121, bh: 44 }, crown: false,
    draw(k) {
      const c = k.c;
      c.save(); c.globalAlpha = 0.28; c.fillStyle = P.cyan; c.fill(pg(540, 111, 780, 113, 780, 129, 540, 131)); c.restore();
      q(k, pg(540, 89, 760, 92, 786, 86, 786, 104, 762, 110, 540, 109), "glass", 6);
      q(k, pg(540, 133, 762, 132, 786, 138, 786, 156, 760, 150, 540, 153), "glass", 6);
      for (const x of [556, 632, 708]) q(k, pg(x, 80, x + 18, 80, x + 18, 162, x, 162), "brass", 6);
      const r = rng(3 + Math.floor(k.t * 9));
      bolt(c, [584, 121], [790, 121 + (r() - 0.5) * 8], r, 3, P.cyan, 0.09, 8);
      c.fillStyle = P.white; c.fill(star(790, 121, 20, 5, 4, k.t * 3));
    },
  },
};

// ───────────────────────── actions: when the gun fires ─────────────────────────

const ACTIONS: Record<string, Art> = {
  // a crank wheel on a gear case
  "gatling": {
    box: [-8, 18, 150, 150],
    draw(k) {
      const c = k.c;
      q(k, pg(22, 58, 132, 54, 138, 116, 30, 120), "steel", 10);
      q(k, oval(72, 86, 46, 46, 0, 14), "brass", 12, (g) => {
        g.strokeStyle = P.ink; g.lineWidth = k.L; g.stroke(oval(72, 86, 34, 34, 0, 12));
        for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; dot(g, 72 + Math.cos(a) * 40, 86 + Math.sin(a) * 40, 3.4, P.ink); }
      });
      const a = k.fx ? k.t * 3 : -0.7, ex = 72 + Math.cos(a) * 38, ey = 86 + Math.sin(a) * 38;
      hose(k, [[72, 86], [ex, ey]], 10, "#c4ccff");
      q(k, oval(72, 86, 11, 11), "dark", 4);
      q(k, oval(ex, ey, 13, 13), "magenta", 5);
      void c;
    },
  },
  // a ratchet wheel and three white claws
  "ripper": {
    box: [-6, 0, 132, 146],
    draw(k) {
      for (const a of [-0.62, 0, 0.62]) q(k, poly(rot([[48, 60], [34, 22], [50, 2], [72, 26], [68, 60]], a, 58, 92)), "white", 6);
      q(k, star(58, 92, 46, 35, 9, 0.2), "steel", 10);
      q(k, oval(58, 92, 22, 22), "brass", 7);
      dot(k.c, 58, 92, 6, P.ink);
    },
  },
  // three charged jars on a copper-wound base
  "capacitor": {
    box: [14, -34, 184, 92],
    draw(k) {
      const c = k.c;
      q(k, pg(26, 54, 170, 50, 172, 78, 28, 82), "copper", 6, (g) => { for (let x = 40; x < 170; x += 14) taper(g, [[x, 50], [x - 5, 84]], 3, "#7a1f10", 0, 0); });
      for (let i = 0; i < 3; i++) {
        const x = 38 + i * 44, lvl = k.fx ? 0.35 + 0.6 * ((k.t * 0.9 + i * 0.3) % 1) : 0.75 - i * 0.15;
        q(k, pg(x, -4, x + 32, -6, x + 32, 54, x, 56), "glass", 8, (g) => {
          g.fillStyle = P.cyan; g.fillRect(x - 2, 56 - lvl * 58, 40, 60);
          g.fillStyle = P.white; g.fillRect(x + 5, 2, 5, 44);
        });
        q(k, pg(x - 4, -12, x + 36, -14, x + 36, -2, x - 4, 0), "brass", 3);
        q(k, oval(x + 16, -20, 7, 7), "brass", 3);
      }
      if (k.fx) { const r = rng(5 + Math.floor(k.t * 10)); bolt(c, [54, -22], [98, -24], r, 2.2, P.ice, 0.4, 4); bolt(c, [98, -24], [142, -26], r, 2.2, P.ice, 0.4, 4); }
    },
  },
  // a marching drum with two beaters
  "drumfire": {
    box: [6, -30, 170, 128],
    draw(k) {
      const c = k.c;
      q(k, pg(28, 40, 140, 36, 142, 106, 30, 110), "magenta", 14, (g) => {
        for (let i = 0; i < 5; i++) { taper(g, [[34 + i * 22, 44], [45 + i * 22, 104]], 3.4, P.white, 0, 0); taper(g, [[56 + i * 22, 44], [45 + i * 22, 104]], 3.4, P.white, 0, 0); }
      });
      q(k, pg(22, 32, 146, 28, 146, 46, 22, 50), "brass", 5);
      q(k, pg(24, 100, 148, 96, 148, 114, 24, 118), "brass", 5);
      const b = k.fx ? Math.max(0, Math.sin(k.t * 9)) * 0.25 : 0;
      for (const [x0, y0, x1, y1, s] of [[20, -22, 70, 22, 1], [156, -18, 108, 20, -1]] as [number, number, number, number, number][]) {
        const pts = rot([[x0, y0], [x1, y1]], -b * s, x1, y1 + 30);
        hose(k, pts, 7, P.brassHi);
        q(k, oval(pts[1]![0], pts[1]![1], 10, 10), "white", 4);
      }
      void c;
    },
  },
  // a copper boiler: gauge, valve, a smoking stack
  "overdrive": {
    box: [4, -46, 172, 126],
    draw(k) {
      const c = k.c;
      q(k, pg(40, 0, 66, -2, 68, 36, 38, 36), "dark", 6);
      q(k, pg(34, -10, 72, -12, 72, 0, 34, 2), "brass", 3);
      flame(k, 53, -10, 0.55);
      q(k, rrect(16, 28, 142, 88, 40), "copper", 18, (g) => {
        for (const x of [46, 128]) taper(g, [[x, 26], [x - 3, 118]], 4, P.ink, 0, 0);
        for (let i = 0; i < 5; i++) rivet(g, 58 + i * 15, 38, 3.4, "#ffe2a0");
      });
      q(k, oval(88, 76, 24, 24, 0, 12), "brass", 6, (g) => {
        g.fillStyle = P.white; g.fill(oval(88, 76, 17, 17, 0, 12));
        g.fillStyle = P.magenta; g.fill(pg(88, 76, 102, 62, 106, 76));
        const a = k.fx ? -2.4 + ((Math.sin(k.t * 2.2) + 1) / 2) * 2.2 + Math.sin(k.t * 31) * 0.06 : -0.6;
        taper(g, [[88, 76], [88 + Math.cos(a) * 15, 76 + Math.sin(a) * 15]], 4, P.ink, 0, 0.6);
      });
      q(k, star(140, 104, 15, 9, 6, k.fx ? k.t : 0.3), "magenta", 4);
      void c;
    },
  },
};

// ───────────────────────── magazines: what a reload does ─────────────────────────

const MAGS: Record<string, Art> = {
  // a pineapple grenade for a magazine
  "thrown-mag": {
    box: [366, 184, 506, 344],
    draw(k) {
      q(k, pg(404, 190, 462, 190, 460, 216, 406, 216), "dark", 6);
      q(k, oval(432, 276, 50, 60, 0, 12), "pink", 18, (c) => {
        for (let i = -1; i <= 1; i++) taper(c, [[378, 276 + i * 30], [432, 272 + i * 30], [486, 276 + i * 30]], 5, P.ink, 0, 0);
        for (const x of [412, 452]) taper(c, [[x, 214], [x + (x - 432) * 0.3, 276], [x, 340]], 5, P.ink, 0, 0);
      });
      q(k, pg(408, 206, 456, 206, 462, 226, 402, 226), "brass", 5);
      q(k, pg(456, 208, 490, 218, 498, 270, 484, 272, 478, 230, 454, 222), "steel", 5);
      ring(k, 392, 216, 12, 5, "brass");
    },
  },
  // the Kettle Drum: a copper drum with a winding key
  "nova-mag": {
    box: [366, 184, 556, 396],
    draw(k) {
      const c = k.c, L = k.L, cx = 462, cy = 300, R = 84;
      q(k, pg(424, 190, 500, 190, 496, 236, 428, 236), "dark", 8);
      q(k, oval(cx, cy, R, R, 0, 14), "copper", 24, (g) => {
        g.strokeStyle = P.ink; g.lineWidth = L * 0.9; g.stroke(oval(cx, cy, R * 0.78, R * 0.78, 0, 14));
        g.fillStyle = "#b23a1c"; g.fill(oval(cx, cy, R * 0.74, R * 0.74, 0, 14));
        g.fillStyle = "#e86a22"; g.fill(oval(cx - 5, cy - 7, R * 0.7, R * 0.7, 0, 14));
        for (let i = 0; i < 7; i++) {
          const a = -2.5 + i * 0.36, x = cx + Math.cos(a) * R * 0.5, y = cy + Math.sin(a) * R * 0.5;
          dot(g, x, y, 11, P.ink); dot(g, x, y, 7.5, i < 5 ? P.brass : "#5a1f3a");
          if (i < 5) dot(g, x - 2, y - 2.5, 2.6, P.brassHi);
        }
      });
      for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + 0.2; rivet(c, cx + Math.cos(a) * R * 0.88, cy + Math.sin(a) * R * 0.88, 6); }
      q(k, oval(cx, cy, 24, 24, 0, 10), "brass", 8);
      q(k, poly(rot([[cx - 9, cy - 44], [cx + 9, cy - 44], [cx + 7, cy + 44], [cx - 7, cy + 44]], -0.5 + (k.fx ? Math.sin(k.t * 1.2) * 0.1 : 0), cx, cy)), "brass", 6);
      q(k, oval(cx, cy, 9, 9, 0, 8), "dark", 3);
    },
  },
  // a glass jar of charge: foil band, a ball terminal, arcs
  "leyden-jar": {
    box: [366, 184, 500, 384],
    draw(k) {
      q(k, pg(396, 208, 468, 208, 476, 324, 388, 328), "glass", 12, (c) => {
        c.fillStyle = P.cyan; c.fillRect(380, 252 + (k.fx ? Math.sin(k.t * 5) * 4 : 0), 110, 90);
        c.fillStyle = P.brass; c.fillRect(380, 290, 110, 26); c.fillStyle = P.brassShade; c.fillRect(380, 308, 110, 8);
        taper(c, [[432, 208], [432, 268]], 6, P.ink, 0, 0); dot(c, 432, 270, 10, P.ink); dot(c, 431, 269, 6.5, P.brassHi);
        c.fillStyle = P.white; c.fill(pg(402, 216, 411, 216, 407, 284, 399, 284));
      });
      q(k, pg(390, 190, 474, 190, 476, 212, 388, 212), "brass", 6);
      q(k, oval(432, 342, 14, 14), "brass", 5);
      if (k.fx) arcs(k, 432, 354, 3, 22, 44, 2.2, 0.3, Math.PI - 0.3);
      else { const r = rng(4); bolt(k.c, [432, 354], [404, 380], r, 2.2, P.cyan, 0.3, 4); bolt(k.c, [432, 354], [462, 378], r, 2.2, P.cyan, 0.3, 4); }
    },
  },
  // a frosted canister: vents, icicles, a coolant hose
  "frost-purge": {
    box: [366, 184, 520, 364],
    draw(k) {
      hose(k, [[472, 214], [504, 226], [508, 270], [478, 292]], 8, P.cyan);
      q(k, pg(390, 190, 474, 190, 478, 300, 386, 304), "ice", 14, (c) => {
        c.fillStyle = P.white; c.fill(pg(380, 214, 396, 226, 410, 214, 424, 228, 440, 214, 456, 228, 470, 214, 486, 226, 486, 190, 380, 190));
        c.fillStyle = "#14507e"; c.fill(star(432, 262, 22, 5, 6, 0.52)); c.fill(oval(432, 262, 7, 7, 0, 6));
      });
      q(k, pg(380, 296, 484, 292, 486, 316, 382, 320), "steel", 5, (c) => { for (let x = 394; x < 480; x += 16) c.fillStyle = P.ink, c.fillRect(x, 300, 8, 12); });
      for (const [x, l] of [[392, 22], [416, 36], [442, 18], [464, 30]] as Pt[]) flat(k, pg(x, 318, x + 14, 318, x + 7, 318 + l), P.ice, 0.5);
      if (k.fx) for (let i = 0; i < 4; i++) {
        const ph = (k.t * 0.5 + i / 4) % 1;
        k.c.globalAlpha = 0.7 * (1 - ph); dot(k.c, 400 + i * 20 + Math.sin(ph * 6 + i) * 6, 330 + ph * 40, 4 + ph * 8, P.white);
      }
      k.c.globalAlpha = 1;
    },
  },
  // a rack of rockets, noses out
  "salvo-mag": {
    box: [360, 184, 512, 340],
    draw(k) {
      q(k, pg(380, 190, 484, 190, 492, 322, 372, 326), "dark", 12);
      for (let i = 0; i < 4; i++) {
        const y = 204 + i * 28;
        q(k, pg(388, y, 462, y, 462, y + 18, 388, y + 18), "white", 4, undefined, 0.7);
        flat(k, pg(462, y - 3, 490, y + 9, 462, y + 21), P.magenta, 0.5);
        flat(k, pg(388, y - 4, 400, y + 2, 388, y + 4), P.magenta, 0.4);
      }
      q(k, pg(370, 310, 494, 306, 496, 330, 372, 334), "brass", 6);
      q(k, pg(408, 196, 422, 196, 424, 316, 410, 316), "brass", 5);
    },
  },
};

// ───────────────────────── rounds: what a hit does (in the breech) ─────────────────────────

const ROUND_BOX: Box = [270, 52, 430, 136];
const ROUNDS: Record<string, Art> = {
  // an ember tip; the breech smokes flame
  "cinder-rounds": {
    box: ROUND_BOX,
    draw(k) {
      for (const [x, s, ph] of [[318, 0.42, 0], [352, 0.6, 1.3], [386, 0.46, 2.4]] as [number, number, number][]) flame(k, x, 86, s, 0, ph);
      port(k, () => {
        brassCase(k);
        cel(k.c, pg(352, 93, 384, 96, 402, 104, 384, 113, 352, 116), { base: P.furnace, shade: "#b23a1c", sd: 5, hi: P.acid, hw: 3, lw: 2 });
      }, true);
    },
  },
  // an ice-crystal tip; frost grows on the port
  "rime-rounds": {
    box: ROUND_BOX,
    draw(k) {
      port(k, () => {
        brassCase(k);
        cel(k.c, pg(352, 94, 374, 88, 404, 104, 374, 121, 352, 115), { base: P.ice, shade: "#5ab4e0", sd: 5, hi: P.white, hw: 3, lw: 2 });
      }, true);
      for (const [x, h] of [[294, 22], [316, 32], [340, 18], [392, 28], [410, 16]] as Pt[]) flat(k, pg(x - 9, 84, x, 84 - h, x + 9, 84), P.ice, 0.5);
      for (const [x, h] of [[306, 14], [366, 20], [398, 12]] as Pt[]) flat(k, pg(x - 7, 123, x, 123 + h, x + 7, 123), P.white, 0.5);
    },
  },
  // three seeds in one case
  "seedshot": {
    box: ROUND_BOX,
    draw(k) {
      port(k, () => {
        brassCase(k, 344);
        for (const d of [-1, 1, 0]) cel(k.c, pg(344, 100 + d * 8, 378, 99 + d * 13, 398, 104 + d * 15, 378, 109 + d * 13, 344, 108 + d * 8), { base: P.acid, shade: "#a8b414", sd: 3, hi: P.white, hw: 1.6, lw: 2 });
      }, true);
      for (const d of [-1, 0, 1]) { const y = 68 + d * 2; flat(k, pg(338 + d * 26, y + 12, 348 + d * 26 + d * 6, y - 8, 358 + d * 26, y + 12), P.acid, 0.5); }
    },
  },
  // a case of bomblets
  "cluster-rounds": {
    box: ROUND_BOX,
    draw(k) {
      port(k, () => {
        brassCase(k, 338);
        for (let i = 0; i < 4; i++) {
          const x = 350 + i * 15, y = 104 + (i % 2 ? 5 : -5);
          cel(k.c, oval(x, y, 9, 9, 0, 8), { base: P.magenta, shade: "#a01060", sd: 3, hi: P.pink, hw: 2, lw: 2 });
          dot(k.c, x + 2, y - 2, 2, P.acid);
        }
      }, true);
      for (const [x, y] of [[300, 70], [336, 62], [372, 66], [408, 72]] as Pt[]) { hose(k, [[x, y + 14], [x, y + 4]], 3, P.white); q(k, oval(x, y, 8, 8, 0, 8), "magenta", 3, undefined, 0.7); }
    },
  },
  // a black core in a ring of light
  "singularity-rounds": {
    box: ROUND_BOX,
    draw(k) {
      const c = k.c, pulse = k.fx ? Math.sin(k.t * 4) * 2 : 0;
      port(k, () => brassCase(k, 336), true);
      c.save(); c.translate(372, 102); c.rotate(-0.28);
      c.lineJoin = "round";
      const halo = new Path2D(); halo.ellipse(0, 0, 50 + pulse, 15, 0, 0, TAU);
      c.strokeStyle = P.ink; c.lineWidth = 11; c.stroke(halo);
      c.strokeStyle = P.magenta; c.lineWidth = 6.5; c.stroke(halo);
      c.strokeStyle = P.white; c.lineWidth = 2; c.stroke(halo);
      c.restore();
      dot(c, 372, 102, 23, P.ink); dot(c, 372, 102, 19, "#0a0416");
      c.strokeStyle = P.cyan; c.lineWidth = 2.6; c.stroke(oval(372, 102, 19, 19, 0, 10));
      c.fillStyle = P.white; c.fill(star(362, 92, 8, 2, 4, k.t));
    },
  },
};

// ───────────────────────── muzzles: drawn about the mouth (0,0), +x forward ─────────────────────────

const collar = (k: K): void => q(k, pg(-4, -39, 26, -35, 26, 35, -4, 39), "steel", 8);
/** a muzzle art in mouth space; `box` is given for the plain mouth */
const mz = (x0: number, y0: number, x1: number, y1: number): Box => [PLAIN_MOUTH.ex + x0, PLAIN_MOUTH.ey + y0, PLAIN_MOUTH.ex + x1, PLAIN_MOUTH.ey + y1];
const MUZZLES: Record<string, Art> = {
  // a great bell horn, the boom standing off it
  "concussion": {
    box: mz(-10, -92, 190, 92),
    draw(k) {
      const c = k.c;
      collar(k);
      q(k, pg(20, -30, 58, -42, 98, -82, 116, -82, 116, 82, 98, 82, 58, 42, 20, 30), "brass", 20, (g) => { g.fillStyle = P.brassShade; g.fillRect(38, -90, 8, 180); g.fillRect(62, -90, 8, 180); });
      cel(c, oval(114, 0, 10, 76, 0, 12), { base: "#1a0f4a", lw: k.L * 0.8 });
      for (let i = 0; i < 3; i++) {
        const ph = k.fx ? (k.t * 1.2 + i / 3) % 1 : 0.2 + i * 0.3, x = 128 + ph * 52, h = 30 + ph * 50;
        const p = new Path2D(); p.moveTo(x, -h); p.quadraticCurveTo(x + 22 + ph * 10, 0, x, h);
        c.globalAlpha = 1 - ph * 0.8; c.lineCap = "round";
        c.strokeStyle = P.ink; c.lineWidth = 9; c.stroke(p); c.strokeStyle = P.white; c.lineWidth = 4; c.stroke(p);
      }
      c.globalAlpha = 1;
    },
  },
  // a fat charge with a lit fuse
  "blast-cap": {
    box: mz(-10, -96, 140, 60),
    draw(k) {
      const c = k.c;
      collar(k);
      hose(k, [[64, -40], [70, -62], [92, -72]], 5, P.white);
      const f = k.fx ? 0.7 + 0.3 * Math.sin(k.t * 30) : 1;
      c.fillStyle = P.ink; c.fill(star(96, -74, 22 * f, 8, 6, k.t * 4));
      c.fillStyle = P.acid; c.fill(star(96, -74, 17 * f, 6, 6, k.t * 4)); c.fillStyle = P.white; c.fill(star(96, -74, 9 * f, 3, 4, 0.4));
      q(k, oval(66, 0, 50, 46, 0, 12), "magenta", 18, (g) => {
        g.fillStyle = P.ink; g.fill(star(66, 2, 27, 12, 8, 0.2)); g.fillStyle = P.acid; g.fill(star(66, 2, 21, 9, 8, 0.2));
        for (const a of [0.6, 2.2, 3.9, 5.4]) rivet(g, 66 + Math.cos(a) * 40, Math.sin(a) * 36, 4, P.pink);
      });
      q(k, pg(106, -18, 128, -12, 128, 12, 106, 18), "brass", 6);
    },
  },
  // a burner cone, its tank slung under, a pilot flame
  "flamer": {
    box: mz(-10, -74, 196, 92),
    draw(k) {
      collar(k);
      hose(k, [[40, 60], [70, 52], [84, 30]], 7, P.brass);
      q(k, rrect(6, 42, 82, 40, 18), "copper", 10, (c) => { taper(c, [[30, 40], [28, 84]], 4, P.ink, 0, 0); c.fillStyle = P.acid; c.fill(pg(52, 54, 62, 54, 60, 70, 50, 70)); });
      flame(k, 106, 0, 1.25, Math.PI / 2);
      q(k, pg(20, -24, 72, -30, 100, -48, 114, -48, 114, 48, 100, 48, 72, 30, 20, 24), "dark", 14, (c) => {
        for (let i = 0; i < 3; i++) { c.fillStyle = P.ink; c.fillRect(40 + i * 18, -14, 9, 28); c.fillStyle = P.furnace; c.fillRect(42 + i * 18, -10, 5, 20); }
      });
      q(k, pg(108, -54, 122, -54, 122, 54, 108, 54), "brass", 5);
    },
  },
  // a wound coil with a ball terminal, arcing
  "tesla-coil": {
    box: mz(-10, -86, 220, 86),
    draw(k) {
      const c = k.c, t = k.t, L = k.L;
      const fl = k.fx ? 0.75 + 0.25 * Math.sin(t * 23) * Math.sin(t * 7.3) : 1;
      if (k.fx) {
        c.save();
        c.globalAlpha = 0.16 * fl; c.fillStyle = P.cyan; c.fill(star(134, 0, 200, 124, 9, t * 0.6));
        c.globalAlpha = 0.22 * fl; c.fill(star(144, 0, 124, 76, 8, -t * 0.9));
        c.restore();
      }
      collar(k);
      cel(c, pg(24, -13, 130, -9, 130, 9, 24, 13), { base: "#1a0f4a", lw: L });
      for (let i = 0; i < 6; i++) cel(c, oval(40 + i * 15, 0, 6.5, 34 - i * 3.2, 0, 10), { base: "#ff8f2e", shade: "#b23a1c", sd: 5, hi: P.ice, hw: 2.4, lw: L * 0.8, rim: P.cyan, rimDir: [1, 0], rw: 2.5 });
      cel(c, oval(146, 0, 19, 19, 0, 10), { base: P.brass, shade: P.brassShade, sd: 8, hi: P.white, hw: 4, lw: L, rim: P.cyan, rimDir: [1, 0.3], rw: 4 });
      const r = rng(1 + Math.floor(t * 11));
      const n = k.fx ? 4 + Math.floor(r() * 2) : 3;
      for (let i = 0; i < n; i++) {
        const a = -1.35 + (i / n) * 2.7 + r() * 0.4, d = (k.fx ? 70 : 34) + r() * (k.fx ? 100 : 22);
        const end: Pt = [160 + Math.cos(a) * d, Math.sin(a) * d];
        bolt(c, [160, 0], end, r, k.fx ? 4.6 : 3, P.cyan, 0.24, 6);
        c.fillStyle = P.white; c.fill(star(end[0], end[1], k.fx ? 15 : 8, 4, 4, r() * 3));
      }
      c.fillStyle = P.cyan; c.fill(star(160, 0, 38 * fl, 10, 6, t * 2 + 0.4)); c.fillStyle = P.white; c.fill(star(160, 0, 26 * fl, 7, 6, t * 2));
    },
  },
  // a stub mortar tilted skyward, a shell in its mouth
  "mortar": {
    box: mz(-10, -150, 150, 80),
    draw(k) {
      const c = k.c;
      collar(k);
      hose(k, [[64, 16], [92, 44], [110, 70]], 7, "#7f86d8");
      q(k, pg(96, 66, 128, 66, 132, 78, 92, 78), "brass", 4);
      q(k, pg(18, -22, 66, -24, 78, 14, 18, 26), "dark", 8);
      c.save(); c.translate(44, -8); c.rotate(-0.95);
      q(k, pg(108, -22, 132, -18, 150, 0, 132, 18, 108, 22), "white", 6, (g) => { g.fillStyle = P.magenta; g.fill(pg(130, -22, 154, 0, 130, 22)); });
      q(k, pg(-18, -32, 108, -36, 108, 36, -18, 32), "steel", 16, (g) => { g.fillStyle = "#c4ccff"; g.fillRect(-18, -24, 130, 6); });
      q(k, pg(100, -42, 120, -42, 120, 42, 100, 42), "brass", 6);
      q(k, pg(18, -38, 36, -38, 36, 38, 18, 38), "brass", 6);
      c.restore();
    },
  },
};

// ───────────────────────── sights: which shots are special (on the slide's top) ─────────────────────────

const SIGHTS: Record<string, Art> = {
  // a big rose lens on a brass ring: it hunts
  "seeker-lens": {
    box: [274, -42, 396, 78],
    draw(k) {
      q(k, pg(312, 40, 352, 40, 358, 72, 306, 72), "dark", 6);
      q(k, oval(378, 8, 9, 9), "steel", 3);
      q(k, oval(332, 6, 42, 42, 0, 14), "brass", 12, (c) => {
        dot(c, 332, 6, 32, P.ink); dot(c, 332, 6, 28, "#b0146a");
        c.fillStyle = P.magenta; c.fill(oval(328, 2, 22, 22, 0, 10));
        c.fillStyle = P.pink; c.fill(oval(320, -6, 9, 7, -0.5, 6));
        c.strokeStyle = P.white; c.lineWidth = 3.4; c.lineJoin = "miter";
        for (const x of [322, 334]) { const p = new Path2D(); p.moveTo(x, -4); p.lineTo(x + 10, 6); p.lineTo(x, 16); c.stroke(p); }
      });
    },
  },
  // a reticle ring dripping soot
  "soot-mark": {
    box: [280, -42, 410, 78],
    draw(k) {
      const c = k.c;
      q(k, pg(322, 38, 342, 38, 348, 72, 316, 72), "dark", 6);
      q(k, pg(366, 46, 402, 44, 398, 72, 370, 72), "brass", 5);
      for (const [x, l] of [[372, 22], [384, 30], [395, 16]] as Pt[]) taper(c, [[x, 44], [x - 1, 44 + l * 0.6], [x, 44 + l]], 10, "#0a0416", 0.02, 0.6);
      c.fillStyle = "#0a0416"; c.fill(oval(384, 43, 20, 8, 0, 8));
      ring(k, 332, 2, 34, 9, "white");
      for (const a of [0, 1, 2, 3]) { const ca = Math.cos(a * Math.PI / 2), sa = Math.sin(a * Math.PI / 2); hose(k, [[332 + ca * 16, 2 + sa * 16], [332 + ca * 44, 2 + sa * 44]], 4, P.white); }
      dot(c, 332, 2, 8, P.ink); dot(c, 332, 2, 5, P.magenta);
      for (const [x, l] of [[312, 30], [328, 44], [346, 26]] as Pt[]) taper(c, [[x, 30], [x - 1, 30 + l * 0.5], [x, 30 + l]], 11, "#0a0416", 0.02, 0.6);
    },
  },
  // a radar dish and lock brackets
  "lock-on": {
    box: [270, -50, 432, 78],
    draw(k) {
      const c = k.c;
      q(k, pg(298, 50, 372, 48, 378, 72, 292, 72), "steel", 6);
      hose(k, [[334, 52], [332, 24]], 9, "#7f86d8");
      c.save(); c.translate(332, 12); c.rotate(-0.42 + (k.fx ? Math.sin(k.t * 1.4) * 0.14 : 0));
      const bowl = new Path2D(); bowl.moveTo(-48, -6); bowl.quadraticCurveTo(0, 46, 48, -6); bowl.quadraticCurveTo(0, 10, -48, -6); bowl.closePath();
      q(k, bowl, "white", 8);
      hose(k, [[0, 10], [0, -30]], 4, P.brass); q(k, oval(0, -32, 7, 7), "magenta", 3);
      c.restore();
      const on = !k.fx || Math.sin(k.t * 6) > -0.3;
      if (on) {
        c.lineJoin = "miter"; c.lineCap = "square";
        for (const s of [-1, 1]) {
          const p = new Path2D(); p.moveTo(404 + s * 8, -34); p.lineTo(404 + s * 20, -34); p.lineTo(404 + s * 20, 6); p.lineTo(404 + s * 8, 6);
          c.strokeStyle = P.ink; c.lineWidth = 9; c.stroke(p); c.strokeStyle = P.magenta; c.lineWidth = 4.5; c.stroke(p);
        }
        dot(c, 404, -14, 5, P.ink); dot(c, 404, -14, 3, P.acid);
      }
    },
  },
  // a signal lamp and its aerial
  "strike-caller": {
    box: [270, -52, 410, 78],
    draw(k) {
      const c = k.c, on = !k.fx || (k.t * 1.6) % 1 < 0.5;
      hose(k, [[312, 46], [306, -4], [300, -40]], 5, "#c4ccff");
      q(k, oval(300, -42, 7, 7), "brass", 3);
      for (let i = 0; i < 2; i++) {
        const r = 16 + i * 14 + (k.fx ? ((k.t * 20) % 14) : 0), p = new Path2D(); p.arc(300, -42, r, -0.9, 0.5);
        c.lineCap = "round"; c.strokeStyle = P.ink; c.lineWidth = 7; c.stroke(p); c.strokeStyle = P.cyan; c.lineWidth = 3.2; c.stroke(p);
      }
      if (on) { c.save(); c.globalAlpha = 0.3; c.fillStyle = P.acid; c.fill(star(356, 14, 46, 22, 8, k.t)); c.restore(); }
      q(k, oval(356, 18, 21, 26, 0, 10), on ? "acid" : "dark", 8, (g) => { g.fillStyle = P.white; g.fill(oval(349, 8, 6, 9, -0.4, 6)); });
      q(k, pg(338, -12, 374, -12, 370, -2, 342, -2), "brass", 3);
      q(k, pg(294, 42, 384, 40, 388, 72, 290, 72), "dark", 8, (g) => { dot(g, 316, 57, 6, P.magenta); dot(g, 336, 56, 6, P.cyan); });
    },
  },
  // a folding leaf sight ground into a headsman's blade
  "executioners-leaf": {
    box: [280, -52, 404, 78],
    draw(k) {
      q(k, pg(326, 54, 316, -20, 340, -44, 384, -26, 394, 14, 366, 4, 360, 54), "white", 10, (c) => {
        c.fillStyle = P.magenta; c.fill(pg(340, -46, 388, -28, 398, 18, 384, 12, 376, -18, 338, -36));
        c.fillStyle = P.ink; c.fill(pg(332, -28, 346, -40, 344, -18)); c.fill(star(342, 20, 10, 4, 5, -1.57));
      });
      q(k, pg(300, 50, 380, 48, 384, 72, 296, 72), "brass", 6, (c) => { for (const x of [312, 368]) dot(c, x, 61, 4, P.ink); });
    },
  },
};

// ───────────────────────── grips: what the gun does to you ─────────────────────────

const GRIP_BOX: Box = [36, 156, 256, 416];
const GRIPS: Record<string, Art> = {
  // an iron grip licked with flame, a jet at the heel
  "cinder-heels": {
    box: [-20, 156, 256, 430],
    draw(k) {
      flame(k, 30, 384, 1.1, -Math.PI / 2 - 0.35);
      q(k, pg(28, 356, 78, 346, 84, 384, 34, 402), "steel", 6);
      gripBody(k, "soot", (c) => {
        c.fillStyle = P.furnace; c.fill(pg(60, 400, 76, 300, 98, 340, 112, 250, 138, 330, 156, 228, 180, 320, 200, 262, 222, 400));
        c.fillStyle = P.acid; c.fill(pg(84, 400, 100, 344, 116, 372, 136, 300, 156, 366, 176, 318, 196, 400));
        c.fillStyle = P.white; c.fill(pg(116, 400, 136, 350, 158, 400));
      });
      q(k, GRIP_CAP(), "copper", 8);
    },
  },
  // a weighted grip with a hammer foot
  "thunder-stomp": {
    box: [16, 156, 262, 470],
    draw(k) {
      const c = k.c;
      gripBody(k, "steel", (g) => {
        g.lineJoin = "miter"; g.lineCap = "butt";
        for (let i = 0; i < 3; i++) {
          const y = 206 + i * 46, p = new Path2D(); p.moveTo(104 - i * 6, y); p.lineTo(152 - i * 5, y + 30); p.lineTo(208 - i * 6, y + 4);
          g.strokeStyle = P.ink; g.lineWidth = 20; g.stroke(p); g.strokeStyle = P.acid; g.lineWidth = 11; g.stroke(p);
        }
      });
      q(k, pg(38, 352, 228, 336, 244, 396, 234, 420, 46, 434, 30, 408), "dark", 14);
      q(k, pg(30, 412, 240, 396, 242, 420, 34, 436), "brass", 6);
      for (const [x, a] of [[70, -0.3], [136, 0], [204, 0.3]] as Pt[]) {
        const pts: Pt[] = [[x, 444], [x + a * 30, 468]];
        taper(c, pts, 11, P.ink, 0.1, 0.9); taper(c, pts, 5.5, P.white, 0.1, 0.9);
      }
    },
  },
  // a grip wound in copper, glowing between the turns
  "blink-coil": {
    box: GRIP_BOX,
    draw(k) {
      gripBody(k, "dark", (c) => { c.fillStyle = P.cyan; c.fillRect(40, 180, 220, 200); });
      for (let i = 0; i < 6; i++) {
        const y = 186 + i * 30;
        q(k, pg(84 - i * 3.4, y, 240 - i * 4.4, y + 8, 236 - i * 4.4, y + 28, 80 - i * 3.4, y + 20), "copper", 5, undefined, 0.8);
      }
      q(k, GRIP_CAP(), "glass", 8);
      q(k, pg(84, 160, 244, 166, 242, 186, 86, 180), "brass", 5);
      if (k.fx) arcs(k, 228, 280, 2, 20, 44, 2, -0.8, 0.8);
    },
  },
  // a rowel spur at the heel and a mine clipped to the grip
  "mine-spurs": {
    box: [-34, 156, 256, 420],
    draw(k) {
      plainGrip(k);
      q(k, pg(74, 356, 30, 366, 4, 362, 4, 380, 32, 388, 80, 382), "steel", 5);
      q(k, star(0, 371, 30, 12, 8, k.fx ? k.t * 2 : 0.2), "brass", 6);
      dot(k.c, 0, 371, 5, P.ink);
      q(k, oval(152, 272, 38, 38, 0, 12), "dark", 10, (c) => {
        c.strokeStyle = P.cyan; c.lineWidth = 3; c.stroke(oval(152, 272, 27, 27, 0, 12));
        const on = !k.fx || (k.t * 2) % 1 < 0.6;
        dot(c, 152, 272, 13, P.ink); dot(c, 152, 272, 9.5, on ? P.magenta : "#5a1f3a"); if (on) dot(c, 149, 269, 3.4, P.white);
      });
      for (const a of [0.8, 2.4, 3.9, 5.5]) q(k, oval(152 + Math.cos(a) * 40, 272 + Math.sin(a) * 40, 6, 6, 0, 6), "brass", 2, undefined, 0.6);
    },
  },
  // a winged grip with a bolt let into it
  "storm-step": {
    box: [-24, 150, 256, 416],
    draw(k) {
      for (let i = 0; i < 3; i++) q(k, pg(96, 196 + i * 34, 24 - i * 8, 168 + i * 40, -10 + i * 14, 196 + i * 40, 90, 232 + i * 34), i === 0 ? "white" : "ice", 6);
      gripBody(k, "glass", (c) => {
        c.fillStyle = P.ink; c.fill(pg(176, 186, 116, 280, 150, 284, 112, 372, 204, 258, 168, 254, 208, 190));
        c.fillStyle = P.acid; c.fill(pg(176, 196, 130, 272, 164, 276, 132, 346, 190, 264, 156, 260, 196, 198));
      });
      q(k, GRIP_CAP(), "brass", 8);
    },
  },
};

// ───────────────────────── charms: which rule is broken (hung from the butt) ─────────────────────────

function chain(k: K, n = 3): void {
  const c = k.c;
  for (let i = 0; i < n; i++) {
    const p = oval(56 - i * 9, 428 + i * 10, 4.5, 7, 0.6, 8);
    c.strokeStyle = P.ink; c.lineWidth = 5.5; c.stroke(p); c.strokeStyle = P.brass; c.lineWidth = 2.2; c.stroke(p);
  }
}
const CHARM_BOX: Box = [-50, 414, 84, 536];
const CHARMS: Record<string, Art> = {
  "orbit-saws": {
    box: [-54, 414, 96, 540],
    draw(k) {
      chain(k);
      const a = k.fx ? k.t * 4 : 0.3;
      q(k, star(48, 508, 24, 17, 9, -a), "white", 5); q(k, oval(48, 508, 8, 8), "brass", 3);
      q(k, star(8, 484, 36, 26, 11, a), "white", 7); q(k, oval(8, 484, 17, 17), "steel", 5); q(k, oval(8, 484, 6, 6), "brass", 2);
    },
  },
  "tesla-halo": {
    box: [-56, 414, 86, 540],
    draw(k) {
      chain(k);
      const c = k.c;
      c.save(); c.globalAlpha = 0.22; c.fillStyle = P.cyan; c.fill(oval(12, 488, 46, 46, 0, 10)); c.restore();
      ring(k, 12, 488, 32, 10, "cyan");
      q(k, pg(22, 446, 46, 452, 40, 468, 20, 462), "brass", 3);
      if (k.fx) arcs(k, 12, 488, 4, 24, 46, 2.2);
      else { const r = rng(9); for (const a of [0.4, 2.3, 4.2]) bolt(c, [12 + Math.cos(a) * 20, 488 + Math.sin(a) * 20], [12 + Math.cos(a + 0.5) * 44, 488 + Math.sin(a + 0.5) * 44], r, 2.2, P.ice, 0.3, 4); }
      c.fillStyle = P.white; c.fill(star(12, 488, 12, 3, 4, k.t * 2));
    },
  },
  "drone": {
    box: [-58, 420, 96, 540],
    draw(k) {
      chain(k, 2);
      const c = k.c, bob = k.fx ? Math.sin(k.t * 3) * 3 : 0;
      c.save(); c.translate(0, bob);
      hose(k, [[10, 478], [10, 456]], 4, "#c4ccff");
      const w = k.fx ? 16 + Math.abs(Math.cos(k.t * 22)) * 34 : 44;
      flat(k, oval(10, 454, w, 5, 0, 8), P.ice, 0.5);
      q(k, pg(34, 492, 64, 488, 64, 500, 34, 504), "dark", 4);
      q(k, oval(10, 498, 32, 24, 0, 12), "brass", 10, (g) => { dot(g, 22, 494, 13, P.ink); dot(g, 22, 494, 10, P.cyan); dot(g, 19, 491, 4, P.white); taper(g, [[-22, 502], [0, 508]], 3, P.ink, 0, 0); });
      for (const x of [-8, 20]) hose(k, [[x, 518], [x - 4, 530]], 4, P.brassShade);
      c.restore();
    },
  },
  "hive": {
    box: [-58, 414, 96, 540],
    draw(k) {
      chain(k, 2);
      const c = k.c, w = [15, 25, 31, 29, 20];
      for (let i = 4; i >= 0; i--) q(k, oval(12, 462 + i * 15, w[i]!, 11, 0, 10), "brass", 5, undefined, 0.8);
      dot(c, 12, 508, 9, P.ink);
      const bees: Pt[] = k.fx ? [[12 + Math.cos(k.t * 3) * 50, 486 + Math.sin(k.t * 3) * 26], [12 + Math.cos(k.t * 2.2 + 2) * 44, 478 + Math.sin(k.t * 4.4 + 1) * 30]] : [[62, 470], [-34, 498]];
      for (const [bx, by] of bees) {
        c.fillStyle = "rgba(236,230,255,0.85)"; c.fill(oval(bx - 3, by - 7, 6, 4, -0.5, 6)); c.fill(oval(bx + 5, by - 7, 6, 4, 0.5, 6));
        flat(k, oval(bx, by, 8, 6, 0, 8), P.acid, 0.5); c.fillStyle = P.ink; c.fillRect(bx - 2, by - 6, 3, 12); c.fillRect(bx + 3, by - 5, 2.4, 10);
      }
    },
  },
  "second-hand": {
    box: [-58, 414, 110, 540],
    draw(k) {
      chain(k, 2);
      const c = k.c;
      // the ghost: a pale echo of the pistol trailing off the watch
      c.save(); c.globalAlpha = 0.55 + (k.fx ? Math.sin(k.t * 3) * 0.15 : 0);
      c.translate(40 + (k.fx ? Math.sin(k.t * 2) * 4 : 0), 500); c.scale(0.085, 0.085);
      c.fillStyle = P.ice; c.fill(pg(40, 70, 560, 72, 676, 94, 676, 150, 560, 198, 250, 198, 216, 380, 98, 396, 84, 290, 44, 140));
      c.restore();
      q(k, pg(2, 448, 22, 448, 20, 460, 4, 460), "brass", 3);
      q(k, oval(12, 490, 30, 30, 0, 14), "brass", 9, (g) => {
        dot(g, 12, 490, 22, P.ink); dot(g, 12, 490, 19.5, P.white);
        for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; dot(g, 12 + Math.cos(a) * 15.5, 490 + Math.sin(a) * 15.5, 1.5, P.ink); }
        const a = k.fx ? k.t * 2.5 : -1;
        taper(g, [[12, 490], [12 + Math.cos(a) * 15, 490 + Math.sin(a) * 15]], 4, P.magenta, 0, 0.6);
        dot(g, 12, 490, 3, P.ink);
      });
    },
  },
};

// ───────────────────────── the roster ─────────────────────────

const BY_SLOT: Record<Slot, Record<string, Art>> = {
  barrel: BARRELS, action: ACTIONS, magazine: MAGS, round: ROUNDS, muzzle: MUZZLES, sight: SIGHTS, grip: GRIPS, charm: CHARMS,
};
/** Each part's drawing, by id. A part missing here falls back to a stable pick among its slot's drawings. */
export const LOOKS: Readonly<Record<PartId, Art>> = Object.assign({}, ...SLOTS.map((s) => BY_SLOT[s]));
/** true when the id has its own drawing */
export function hasArt(id: PartId): boolean { return !!LOOKS[id]; }

const PLAIN: Record<Slot, Art> = {
  barrel: { box: [530, 80, 690, 162], draw: plainBarrel },
  action: { box: [6, 52, 76, 116], draw: plainAction },
  magazine: { box: [374, 184, 494, 316], draw: plainMag },
  round: { box: [284, 78, 416, 128], draw: plainRound },
  muzzle: { box: [636, 76, 688, 166], draw: crown },
  sight: { box: [50, 44, 546, 82], draw: plainSight },
  grip: { box: GRIP_BOX, draw: plainGrip },
  charm: { box: [36, 388, 88, 432], draw: lanyard },
};
void CHARM_BOX;

function hash(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
function artOf(slot: Slot, id: PartId | null | undefined): Art {
  if (!id) return PLAIN[slot];
  const own = BY_SLOT[slot][id];
  if (own) return own;
  const part = PART_BY_ID[id];
  if (part && part.slot !== slot) return PLAIN[slot];
  const pool = Object.values(BY_SLOT[slot]);
  return pool[hash(id) % pool.length] ?? PLAIN[slot];
}
function mouthOf(parts: GunParts): Mouth { return (parts.barrel ? artOf("barrel", parts.barrel).mouth : undefined) ?? PLAIN_MOUTH; }
const muzzleScale = (m: Mouth): number => Math.max(0.9, Math.min(1.25, m.bh / 50));

// ───────────────────────── drawing a gun ─────────────────────────

export interface GunDrawOpts {
  /** seconds, for the moving bits */ t?: number;
  /** ink width in gun units (the default suits a gun drawn near full size) */ lw?: number;
  /** rim lights: right and left */ rimR?: string; rimL?: string;
  /** arcs, flames, spinning things (false: a still) */ fx?: boolean;
  /** fine detail (false for tiny guns) */ detail?: boolean;
  /** per-slot offset and alpha (fit and pop animations, a ghosted offer) */
  xf?: (slot: Slot) => { dx: number; dy: number; alpha: number } | null;
}

function kOf(c: Ctx, m: Mouth, o: GunDrawOpts): K {
  const rim: Partial<Cel> = {};
  if (o.rimR) { rim.rim = o.rimR; rim.rimDir = [0.45, 1]; rim.rw = 5; }
  if (o.rimL) { rim.rim2 = o.rimL; rim.rim2Dir = [-1, 0.1]; rim.rw = 5; }
  return { c, t: o.t ?? 0, L: o.lw ?? 4.6, rim, m, fx: o.fx ?? false, detail: o.detail ?? true };
}

/** one slot's part (or the plain piece for null), in gun space */
function drawSlot(k: K, slot: Slot, id: PartId | null | undefined): void {
  const art = artOf(slot, id), c = k.c;
  if (slot === "muzzle" && id) {
    const s = muzzleScale(k.m);
    c.save(); c.translate(k.m.ex, k.m.ey); c.scale(s, s); art.draw(k); c.restore();
  } else if (slot === "charm" && id) {
    c.save(); c.translate(CHARM_AT[0], CHARM_AT[1]); c.scale(CHARM_S, CHARM_S); c.translate(-CHARM_AT[0], -CHARM_AT[1]); art.draw(k); c.restore();
  } else art.draw(k);
}
/** charms hang a size up, about the lanyard ring */
const CHARM_AT: Pt = [50, 428], CHARM_S = 1.35;

/** back to front: fitted actions, sights and rounds sit on the slide; the plain hammer hides behind it */
type Step = Slot | "guard" | "frame" | "lanyard" | "slide" | "irons" | "action2";
const STEPS: readonly Step[] = ["barrel", "action", "guard", "magazine", "frame", "grip", "lanyard", "slide", "irons", "action2", "round", "sight", "muzzle", "charm"];

/** The whole gun in gun units (see GUN_BOX). */
export function drawGun(c: Ctx, parts: GunParts, o: GunDrawOpts = {}): void {
  const m = mouthOf(parts), k = kOf(c, m, o);
  for (const st of STEPS) {
    if (st === "guard") { guard(k); continue; }
    if (st === "frame") { frame(k); continue; }
    if (st === "lanyard") { lanyard(k); continue; }
    if (st === "slide") { slide(k); continue; }
    if (st === "irons") { plainSight(k); continue; }
    const slot: Slot = st === "action2" ? "action" : st;
    const id = parts[slot] ?? null;
    if (slot === "action" && (st === "action2") !== !!id) continue;
    if ((slot === "charm" || slot === "sight") && !id) continue; // the bare ring is the lanyard; the iron sights are always there
    if (slot === "muzzle" && !id) { const b = parts.barrel ? artOf("barrel", parts.barrel) : null; if (b && b.crown === false) continue; }
    const x = o.xf?.(slot);
    if (x) { c.save(); c.globalAlpha *= x.alpha; c.translate(x.dx, x.dy); drawSlot(k, slot, id); c.restore(); }
    else drawSlot(k, slot, id);
  }
}

/** One part alone, in gun space (for pop-off animations). */
export function drawPartOnGun(c: Ctx, slot: Slot, id: PartId, parts: GunParts, o: GunDrawOpts = {}): void {
  drawSlot(kOf(c, mouthOf(parts), o), slot, id);
}

/** the extent of one slot's art on this gun, gun units */
function artBox(slot: Slot, id: PartId | null | undefined, m: Mouth): Box {
  const b = artOf(slot, id).box;
  if (slot === "charm" && id) return [CHARM_AT[0] + (b[0] - CHARM_AT[0]) * CHARM_S, CHARM_AT[1] + (b[1] - CHARM_AT[1]) * CHARM_S, CHARM_AT[0] + (b[2] - CHARM_AT[0]) * CHARM_S, CHARM_AT[1] + (b[3] - CHARM_AT[1]) * CHARM_S];
  if (slot !== "muzzle") return b;
  if (!id) return [m.ex - 34, m.ey - m.bh / 2 - 12, m.ex + 6, m.ey + m.bh / 2 + 12];
  const s = muzzleScale(m), p = PLAIN_MOUTH;
  return [m.ex + (b[0] - p.ex) * s, m.ey + (b[1] - p.ey) * s, m.ex + (b[2] - p.ex) * s, m.ey + (b[3] - p.ey) * s];
}
/** the gun-unit box this gun fills */
export function gunBox(parts: GunParts): Box {
  const m = mouthOf(parts);
  let x0 = 8, y0 = 44, x1 = 690, y1 = 430;
  for (const slot of SLOTS) {
    if (!parts[slot]) continue;
    const b = artBox(slot, parts[slot], m);
    x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]);
  }
  return [x0, y0, x1, y1];
}

/** Draw a gun fitted into the rect (x, y, w, h) of the current space, centred. Returns the scale used. */
export function drawGunIn(c: Ctx, parts: GunParts, x: number, y: number, w: number, h: number, o: GunDrawOpts & { box?: Box; px?: number } = {}): { k: number; ox: number; oy: number } {
  const b = o.box ?? gunBox(parts), bw = b[2] - b[0], bh = b[3] - b[1];
  const k = Math.min(w / bw, h / bh), ox = x + w / 2 - (b[0] + bw / 2) * k, oy = y + h / 2 - (b[1] + bh / 2) * k;
  c.save(); c.translate(ox, oy); c.scale(k, k);
  drawGun(c, parts, { ...o, lw: o.lw ?? Math.max(3.4, (o.px ?? 3) / k) });
  c.restore();
  return { k, ox, oy };
}

/** One part alone (or a slot's plain piece), cropped to its own box and fitted into the rect, centred. `px`: ink width in the current space. */
export function drawPartIn(c: Ctx, slot: Slot, id: PartId | null, x: number, y: number, w: number, h: number, o: { t?: number; fx?: boolean; px?: number; max?: number } = {}): void {
  const art = artOf(slot, id), b = art.box, bw = b[2] - b[0], bh = b[3] - b[1];
  const s = Math.min(w / bw, h / bh, o.max ?? 9);
  c.save();
  c.translate(x + w / 2 - (b[0] + bw / 2) * s, y + h / 2 - (b[1] + bh / 2) * s); c.scale(s, s);
  const k = kOf(c, PLAIN_MOUTH, { t: o.t, fx: o.fx, lw: (o.px ?? 2.6) / s });
  if (slot === "muzzle" && id) { c.translate(PLAIN_MOUTH.ex, PLAIN_MOUTH.ey); art.draw(k); }
  else art.draw(k);
  c.restore();
}

// ───────────────────────── slots: where they are, their dotted outlines ─────────────────────────

const SLOT_PTS: Record<Slot, Pt[]> = {
  barrel: [[536, 62], [690, 66], [690, 172], [536, 176]],
  muzzle: [[694, 70], [800, 78], [800, 164], [694, 168]],
  sight: [[236, 4], [420, -2], [428, 60], [244, 62]],
  action: [[6, 50], [168, 44], [176, 146], [22, 152]],
  magazine: [[372, 204], [488, 204], [482, 320], [380, 324]],
  round: [[278, 78], [420, 78], [414, 130], [286, 130]],
  grip: [[50, 164], [250, 168], [226, 408], [44, 418]],
  charm: ellipsePts(6, 488, 44, 44, 12),
};
/** A slot's outline in gun units: the dotted region an empty slot shows, grown to hold a fitted part. */
export function slotPath(slot: Slot, parts: GunParts = {}): Path2D {
  const m = mouthOf(parts), id = parts[slot];
  if (id) {
    const b = artBox(slot, id, m), g = 6;
    return pg(b[0] - g + 4, b[1] - g, b[2] + g + 4, b[1] - g + 3, b[2] + g, b[3] + g, b[0] - g, b[3] + g + 3);
  }
  if (slot === "muzzle") { const dx = m.ex - PLAIN_MOUTH.ex; return poly(SLOT_PTS.muzzle.map(([x, y]) => [x + dx, y])); }
  if (slot === "barrel" && parts.barrel === undefined) return poly(SLOT_PTS.barrel);
  return poly(SLOT_PTS[slot]);
}
/** the middle of a slot, gun units */
export function slotPoint(slot: Slot, parts: GunParts = {}): Pt {
  const m = mouthOf(parts), id = parts[slot];
  if (id) { const b = artBox(slot, id, m); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; }
  const pts = SLOT_PTS[slot];
  let x = 0, y = 0;
  for (const p of pts) { x += p[0]; y += p[1]; }
  return [x / pts.length + (slot === "muzzle" ? m.ex - PLAIN_MOUTH.ex : 0), y / pts.length];
}
/** where a slot's name tag hangs, gun units, and which way it reads */
export function tagPoint(slot: Slot, parts: GunParts = {}): { at: Pt; align: "l" | "r" } {
  const m = mouthOf(parts), id = parts[slot], b = id ? artBox(slot, id, m) : null;
  switch (slot) {
    case "sight": return { at: [250, (b ? b[1] : -2) - 40], align: "l" };
    case "action": return b ? { at: [b[0] - 30, b[1] - 34], align: "l" } : { at: [-4, 10], align: "r" };
    case "grip": return { at: [34, 250], align: "r" };
    case "charm": return { at: [b ? b[2] - 10 : 66, b ? 520 : 506], align: "l" };
    case "round": return { at: [436, 30], align: "l" };
    case "magazine": return { at: [b ? Math.min(500, b[2] - 20) : 470, (b ? b[3] : 316) + 6], align: "l" };
    case "barrel": return { at: [(b ? b[0] : 540) + 20, (b ? b[1] : 62) - 44], align: "l" };
    case "muzzle": return { at: [m.ex + 30, (b ? b[3] : 168) + 12], align: "l" };
  }
}
/** spatial order, left to right, for arrow keys */
export const SLOT_ORDER: readonly Slot[] = ["grip", "charm", "action", "round", "sight", "magazine", "barrel", "muzzle"];

/** The marching dotted outline of a slot (style mock B). `active`: the open or hovered slot, in long magenta dashes. */
export function slotOutline(c: Ctx, p: Path2D, t: number, col: string, active: boolean, s = 1): void {
  c.save();
  c.fillStyle = col; c.globalAlpha *= active ? 0.16 + 0.08 * Math.sin(t * 6) : 0.07; c.fill(p); c.restore();
  c.save();
  c.lineJoin = "round"; c.lineCap = "round";
  c.setLineDash(active ? [16 * s, 10 * s] : [3 * s, 13 * s]); c.lineDashOffset = -t * (active ? 46 : 22) * s;
  c.strokeStyle = P.ink; c.lineWidth = (active ? 11 : 10) * s; c.stroke(p);
  c.strokeStyle = col; c.lineWidth = (active ? 5 : 5.5) * s; c.stroke(p);
  c.restore();
}

// ───────────────────────── one-off pictures ─────────────────────────

/** Draw a still gun into a canvas (CSS size x devicePixelRatio). `ghosts`: slots shown as dotted outlines. */
export function drawGunStill(canvas: HTMLCanvasElement, parts: GunParts, opts: { ghosts?: readonly Slot[]; dpr?: number; fill?: boolean; fx?: boolean } = {}): void {
  const dpr = opts.dpr ?? Math.min(devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  const c = canvas.getContext("2d")!;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const v = drawGunIn(c, parts, w * 0.04, h * 0.04, w * 0.92, h * 0.92, { box: opts.fill && !opts.ghosts ? gunBox(parts) : GUN_BOX, fx: opts.fx, t: 2.3 });
  if (opts.ghosts) {
    c.save(); c.translate(v.ox, v.oy); c.scale(v.k, v.k);
    for (const s of opts.ghosts) if (!parts[s]) slotOutline(c, slotPath(s, parts), 0, P.acid, false, 1.6);
    c.restore();
  }
}

/** One part alone, drawn to fit `canvas`. `sil`: a dark silhouette (not yet stamped). */
export function drawPartThumb(canvas: HTMLCanvasElement, slot: Slot, id: PartId | null, sil = false, dpr = Math.min(devicePixelRatio || 1, 2)): void {
  const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  const c = canvas.getContext("2d")!;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawPartIn(c, slot, id, w * 0.08, h * 0.08, w * 0.84, h * 0.84, { px: 2.2 });
  if (sil) silhouette(c, canvas.width, canvas.height);
}
/** turn what is drawn so far into a flat dark shape with a pale edge */
export function silhouette(c: Ctx, pw: number, ph: number, fill = "#2a1356"): void {
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = "source-in"; c.fillStyle = fill; c.fillRect(0, 0, pw, ph);
  c.restore();
}

// ───────────────────────── the live view ─────────────────────────

interface Frame { x: number; y: number; w: number; h: number }
export interface GunArt {
  /** what is fitted, by slot (missing or null = the plain part / an empty slot). Changes animate. */
  setGun(parts: GunParts): void;
  /** empty slots drawn as marching dotted outlines; "faint" for the nothing-stamped-yet look */
  setFittable(slots: readonly Slot[], style?: GhostStyle): void;
  /** a slot highlighted as if hovered (keyboard focus, an open picker) */
  setFocus(slot: Slot | null): void;
  onPick(cb: (slot: Slot) => void): void;
  /** right-click on a slot */
  onAlt(cb: (slot: Slot) => void): void;
  onHover(cb: (slot: Slot | null) => void): void;
  /** called once per animation frame, after drawing */
  onFrame(cb: () => void): void;
  /** where a slot is, CSS px from the canvas's top left */
  anchor(slot: Slot): { x: number; y: number };
  /** a gun-unit point in CSS px */
  toCss(p: Pt): Pt;
  /** CSS px per gun unit */
  scale(): number;
  /** the area of the canvas the gun box is fitted into (CSS px); default: all of it */
  setFrame(f: Frame | null, snap?: boolean): void;
  /** the foot of the frame, CSS px */
  groundY(): number;
  /** the slot under a point (CSS px), or null */
  slotAt(x: number, y: number): Slot | null;
  /** the slot under the pointer, or null */
  hovered(): Slot | null;
  parts(): GunParts;
  dispose(): void;
}
/** drawn inside the live view's frame: `before` under the gun, `after` over it. The context is in CSS px. */
export interface GunArtHooks { before?(c: Ctx, t: number, dt: number): void; after?(c: Ctx, t: number): void }

interface Anim { kind: "in" | "out"; t: number; id: PartId }
interface Spark { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; w: number }
interface Flash { x: number; y: number; t: number; word: string; big: boolean; seed: number }

const DROP = 0.26, POP = 0.36, FLASH = 0.5;
const WORDS = ["KLANK!", "CHAK!", "KRAK!", "TOK!"];

export function createGunArt(canvas: HTMLCanvasElement, hooks: GunArtHooks = {}): GunArt {
  const ctx = canvas.getContext("2d")!;
  const hit = document.createElement("canvas").getContext("2d")!;

  let parts: GunParts = {};
  let first = true;
  let fittable = new Set<Slot>();
  let style: GhostStyle = "live";
  let hover: Slot | null = null, focus: Slot | null = null;
  let pickCb: ((s: Slot) => void) | null = null, altCb: ((s: Slot) => void) | null = null;
  let hoverCb: ((s: Slot | null) => void) | null = null, frameCb: (() => void) | null = null;
  let frame: Frame | null = null;
  let cssW = 1, cssH = 1, dpr = 1;
  const view = { k: 1, ox: 0, oy: 0 };
  const anims: Partial<Record<Slot, Anim[]>> = {};
  const sparks: Spark[] = [];
  const flashes: Flash[] = [];
  let trauma = 0, time = 0, last = 0, raf = 0, disposed = false, words = 0;

  function target(): { k: number; ox: number; oy: number } {
    const f = frame ?? { x: 0, y: 0, w: cssW, h: cssH }, b = GUN_BOX, bw = b[2] - b[0], bh = b[3] - b[1];
    const k = Math.min(f.w / bw, f.h / bh);
    return { k, ox: f.x + f.w / 2 - (b[0] + bw / 2) * k, oy: f.y + f.h / 2 - (b[1] + bh / 2) * k };
  }
  function resize(): void {
    dpr = Math.min(devicePixelRatio || 1, 2);
    cssW = Math.max(1, canvas.clientWidth); cssH = Math.max(1, canvas.clientHeight);
    const W = Math.round(cssW * dpr), H = Math.round(cssH * dpr);
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
  }
  function ease(dt: number, snap = false): void {
    const tg = target(), a = snap ? 1 : 1 - Math.exp(-dt * 9);
    view.k += (tg.k - view.k) * a; view.ox += (tg.ox - view.ox) * a; view.oy += (tg.oy - view.oy) * a;
  }
  const ro = new ResizeObserver(() => { resize(); ease(0, true); });
  ro.observe(canvas);
  resize();
  ease(0, true);

  function slotAt(x: number, y: number): Slot | null {
    const gx = (x - view.ox) / view.k, gy = (y - view.oy) / view.k;
    hit.setTransform(1, 0, 0, 1, 0, 0);
    hit.lineWidth = 16;
    for (const slot of HIT_ORDER) {
      const p = slotPath(slot, parts);
      if (hit.isPointInPath(p, gx, gy) || hit.isPointInStroke(p, gx, gy)) return slot;
      if (parts[slot]) { const e = poly(slot === "muzzle" ? SLOT_PTS.muzzle.map(([px, py]) => [px + mouthOf(parts).ex - PLAIN_MOUTH.ex, py] as Pt) : SLOT_PTS[slot]); if (hit.isPointInPath(e, gx, gy)) return slot; }
    }
    return null;
  }
  const at = (e: PointerEvent | MouseEvent): Slot | null => { const r = canvas.getBoundingClientRect(); return slotAt(e.clientX - r.left, e.clientY - r.top); };
  function onMove(e: PointerEvent): void {
    const s = at(e);
    if (s !== hover) { hover = s; canvas.style.cursor = s ? "pointer" : ""; hoverCb?.(s); }
  }
  function onLeave(): void { if (hover) { hover = null; canvas.style.cursor = ""; hoverCb?.(null); } }
  function onDown(e: PointerEvent): void {
    if (e.button !== 0) return;
    const s = at(e);
    if (s) { e.stopPropagation(); pickCb?.(s); }
  }
  function onMenu(e: MouseEvent): void {
    const s = at(e);
    if (s) { e.preventDefault(); altCb?.(s); }
  }
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("contextmenu", onMenu);

  const toCss = (p: Pt): Pt => [view.ox + p[0] * view.k, view.oy + p[1] * view.k];
  function anchor(slot: Slot): { x: number; y: number } {
    const [x, y] = toCss(slotPoint(slot, parts));
    return { x, y };
  }

  function impact(slot: Slot, big: boolean): void {
    const a = anchor(slot);
    flashes.push({ x: a.x, y: a.y, t: 0, word: big ? WORDS[words++ % WORDS.length]! : "TINK", big, seed: words });
    trauma = Math.min(1, trauma + (big ? 0.8 : 0.3));
    const n = big ? 20 : 7;
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.7, sp = (big ? 260 : 90) + Math.random() * (big ? 460 : 160);
      sparks.push({
        x: a.x, y: a.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 0, max: 0.25 + Math.random() * 0.4,
        color: big ? (i % 3 === 0 ? P.white : i % 3 === 1 ? P.acid : P.furnace) : "#9a6cf0", w: big ? 3.4 + Math.random() * 2 : 2.6,
      });
    }
  }

  function partOffset(slot: Slot, a: Anim): { dx: number; dy: number; rot: number; alpha: number } {
    if (a.kind === "in") {
      const p = Math.min(1, a.t / DROP), e = (1 - p) * (1 - p);
      let bounce = 0;
      if (a.t > DROP) { const b = Math.min(1, (a.t - DROP) / 0.16); bounce = -9 * Math.sin(Math.PI * b); }
      const fromRight = slot === "barrel" || slot === "muzzle";
      const fromBelow = slot === "grip" || slot === "magazine" || slot === "charm";
      return { dx: fromRight ? 200 * e : 0, dy: (fromRight ? 0 : fromBelow ? 170 * e : -200 * e) + (fromRight ? 0 : bounce), rot: 0, alpha: Math.min(1, 0.25 + p * 2) };
    }
    const p = Math.min(1, a.t / POP);
    return { dx: 44 * p, dy: -130 * p + 170 * p * p, rot: 0.6 * p, alpha: 1 - p };
  }

  function gunTransform(c: Ctx): void {
    const sh = trauma * trauma * 9;
    c.setTransform(dpr, 0, 0, dpr, dpr * sh * Math.sin(time * 83.1), dpr * sh * Math.cos(time * 71.7));
    c.translate(view.ox, view.oy); c.scale(view.k, view.k);
  }

  function draw(dt: number): void {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    hooks.before?.(ctx, time, dt);

    gunTransform(ctx);
    const lw = Math.max(3.6, 4.2 / view.k);
    const o: GunDrawOpts = {
      t: time, fx: true, lw, rimR: P.cyan, rimL: P.furnace,
      xf: (slot) => { const a = anims[slot]?.find((x) => x.kind === "in"); if (!a) return null; return partOffset(slot, a); },
    };
    drawGun(ctx, parts, o);
    // parts popping off, over everything
    for (const slot of SLOTS) {
      for (const a of anims[slot] ?? []) {
        if (a.kind !== "out") continue;
        const off = partOffset(slot, a), [px, py] = slotPoint(slot, { ...parts, [slot]: a.id });
        ctx.save(); ctx.globalAlpha = off.alpha;
        ctx.translate(px + off.dx, py + off.dy); ctx.rotate(off.rot); ctx.translate(-px, -py);
        drawPartOnGun(ctx, slot, a.id, parts, { t: time, lw });
        ctx.restore();
      }
    }
    // dotted outlines: slots that can take a part, and the hovered or focused one
    for (const slot of SLOTS) {
      const hot = slot === hover || slot === focus;
      const empty = !parts[slot];
      if (hot) slotOutline(ctx, slotPath(slot, parts), time, slot === focus ? P.magenta : P.acid, true);
      else if (empty && fittable.has(slot)) {
        ctx.save(); if (style === "faint") ctx.globalAlpha = 0.5;
        slotOutline(ctx, slotPath(slot, parts), time, style === "faint" ? "#9a6cf0" : P.acid, false);
        ctx.restore();
      }
    }

    // hammer-strike impact frames, sound-effect lettering, sparks
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const u = view.k / 0.9;
    for (const f of flashes) {
      const p = f.t / FLASH, r = (f.big ? 80 : 36) * u * (0.6 + Math.min(1, p * 5) * 0.6);
      if (p < 0.34) {
        const rr = rng(f.seed * 7 + 1);
        ctx.fillStyle = P.ink; ctx.fill(star(f.x + 4, f.y + 5, r * 1.12, r * 0.42, 9, 0.2, rr));
        const r2 = rng(f.seed * 7 + 1);
        ctx.fillStyle = p < 0.12 ? P.white : P.acid; ctx.fill(star(f.x, f.y, r, r * 0.36, 9, 0.2, r2));
        ctx.fillStyle = P.white; ctx.fill(star(f.x, f.y, r * 0.5, r * 0.16, 7, 0.5));
      }
      if (f.big) {
        const pop = Math.min(1, p * 6), s = (30 + 10 * pop) * u;
        ctx.save(); ctx.globalAlpha = p > 0.75 ? (1 - p) * 4 : 1;
        text(ctx, f.word, f.x + 30 * u, f.y - (70 + p * 26) * u, s, { fill: P.white, shadow: P.magenta, so: 4 * u, weight: s * 0.24, rot: -0.14, bounce: 0.1, seed: f.seed, align: "c" });
        ctx.restore();
      }
    }
    for (const s of sparks) {
      ctx.globalAlpha = Math.min(1, (s.max - s.life) / 0.12);
      const x1 = s.x - s.vx * 0.045, y1 = s.y - s.vy * 0.045;
      taper(ctx, [[s.x, s.y], [x1, y1]], s.w, s.color, 0.1, 0.9);
    }
    ctx.globalAlpha = 1;
    hooks.after?.(ctx, time);
  }

  function step(dt: number): void {
    time += dt;
    ease(dt);
    trauma = Math.max(0, trauma - dt * 2.6);
    for (const slot of SLOTS) {
      const list = anims[slot];
      if (!list) continue;
      for (let i = list.length - 1; i >= 0; i--) {
        const a = list[i]!, before = a.t;
        a.t += dt;
        if (a.kind === "in" && before < DROP && a.t >= DROP) impact(slot, true);
        if ((a.kind === "in" && a.t > DROP + 0.18) || (a.kind === "out" && a.t > POP)) list.splice(i, 1);
      }
      if (!list.length) delete anims[slot];
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]!;
      s.life += dt; s.vy += 1100 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 1 - dt * 1.5;
      if (s.life > s.max) sparks.splice(i, 1);
    }
    for (let i = flashes.length - 1; i >= 0; i--) { flashes[i]!.t += dt; if (flashes[i]!.t > FLASH) flashes.splice(i, 1); }
  }

  function loop(now: number): void {
    if (disposed) return;
    if (!canvas.isConnected) { raf = 0; return; } // the screen closed: stop until reattached
    // window.__gunArtTimeScale: a dev hook to slow the animation for screenshots
    const dt = (last ? Math.min(0.05, (now - last) / 1000) : 1 / 60) * ((globalThis as { __gunArtTimeScale?: number }).__gunArtTimeScale ?? 1);
    last = now;
    step(dt);
    draw(dt);
    frameCb?.();
    raf = requestAnimationFrame(loop);
  }
  function kick(): void { if (!raf && !disposed) { last = 0; raf = requestAnimationFrame(loop); } }
  kick();

  return {
    setGun(next) {
      const n: GunParts = {};
      for (const s of SLOTS) if (next[s]) n[s] = next[s];
      if (!first) {
        for (const s of SLOTS) {
          const a = parts[s] ?? null, b = n[s] ?? null;
          if (a === b) continue;
          const list = (anims[s] ??= []);
          if (a) { list.push({ kind: "out", t: 0, id: a }); if (!b) impact(s, false); }
          if (b) list.push({ kind: "in", t: 0, id: b });
        }
      }
      parts = n;
      first = false;
      kick();
    },
    setFittable(slots, st = "live") { fittable = new Set(slots); style = st; },
    setFocus(s) { focus = s; },
    onPick(cb) { pickCb = cb; },
    onAlt(cb) { altCb = cb; },
    onHover(cb) { hoverCb = cb; },
    onFrame(cb) { frameCb = cb; },
    anchor,
    toCss,
    scale: () => view.k,
    setFrame(f, snap = false) { frame = f; resize(); if (snap) ease(0, true); },
    groundY: () => (frame ? frame.y + frame.h : cssH),
    slotAt,
    hovered: () => hover,
    parts: () => parts,
    dispose() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      ro.disconnect();
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("contextmenu", onMenu);
    },
  };
}
const HIT_ORDER: readonly Slot[] = ["charm", "muzzle", "sight", "round", "action", "magazine", "barrel", "grip"];
