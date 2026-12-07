// THE GUN, drawn large in ink & cel with Canvas2D: a side view composed from eight slot regions on a pistol body.
// Flat base, one hard shade shape lower right (light from the upper left), an even ink outline, one hard glint on
// metal. Fitted (stamped) parts are brass, plain parts blued steel, the body darker steel with brass trim.
// Empty slots that can take a part draw as a marching-ants outline of the plain part. Reusable: the smithy uses it
// now; the bench and the HUD could later (createGunArt for a live, animated view; drawGunStill / drawPartThumb
// for one-off pictures). UI only: allocation here is fine, it never runs in the game's frame.
import { SLOTS, type PartId, type Slot } from "../core/types";
import { config } from "../config";
import { PART_BY_ID } from "../sim/gun/parts";

type Ctx = CanvasRenderingContext2D;
type PathFn = (c: CanvasPath) => void;
type Tone =
  | "metal" | "trim" | "steel" | "body" | "brass" | "flame" | "wood" | "leather" | "bone" | "dark"
  | "ice" | "glass" | "ember" | "lead" | "copper";
interface Shape { p: PathFn; t: Tone; w?: number; d?: number }
/** the barrel's mouth: where the muzzle sits, and how tall the bore is there */
interface Mouth { ex: number; ey: number; bh: number }
interface Look { brass: boolean; sil: boolean; accent?: Tone }
interface Art {
  shapes(m: Mouth): Shape[];
  deco?(c: Ctx, m: Mouth, k: Look): void;
  mouth?: Mouth;
  /** where a signed part wears its maker's star */
  star?: (m: Mouth) => [number, number];
}

export type GunParts = Partial<Record<Slot, PartId | null>>;
export type GhostStyle = "live" | "faint";

const TAU = Math.PI * 2;
const LW = 1.15;          // ink width, gun units
const D = 1.6;            // how far the lit shape sits up-left of the shade
/** the view box every gun fits in (gun units, y down): the kicker stock reaches back, the longbore forward */
const VX0 = -50, VX1 = 238, VY0 = 10, VY1 = 146;
const VW = VX1 - VX0, VH = VY1 - VY0;

const pal = () => config.render.palette;
const INK = () => pal().ink;

// ───────────────────────── path helpers ─────────────────────────

const rr = (x: number, y: number, w: number, h: number, r = 1.5): PathFn => (c) => c.roundRect(x, y, w, h, r);
const el = (x: number, y: number, rx: number, ry = rx): PathFn => (c) => { c.moveTo(x + rx, y); c.ellipse(x, y, rx, ry, 0, 0, TAU); };
const pl = (...p: number[]): PathFn => (c) => {
  c.moveTo(p[0]!, p[1]!);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!);
  c.closePath();
};
const S = (p: PathFn, t: Tone, w?: number, d?: number): Shape => ({ p, t, w, d });
/** a gear: teeth around a hub */
const gear = (x: number, y: number, r: number, n: number): PathFn => (c) => {
  for (let i = 0; i < n * 4; i++) {
    const a = (i / (n * 4)) * TAU, rad = (i % 4 < 2) ? r : r * 0.74;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.closePath();
};

function tone(t: Tone, k: Look): [string, string] {
  const P = pal();
  if (k.sil) return ["#3b3833", "#3b3833"];
  switch (t) {
    case "metal": return k.brass ? [P.brass, P.brassShade] : ["#727b8a", "#4f5664"];
    case "trim": return k.accent && k.accent !== "trim" ? tone(k.accent, { ...k, accent: undefined }) : k.brass ? ["#5b6371", "#414855"] : [P.brass, P.brassShade];
    case "steel": return ["#727b8a", "#4f5664"];
    case "body": return ["#4b5262", "#353b47"];
    case "brass": return [P.brass, P.brassShade];
    case "flame": return [P.brassLight, P.brass];
    case "wood": return ["#74522f", "#4e371f"];
    case "leather": return ["#55402d", "#3a2b1d"];
    case "bone": return [P.mark, P.markShade];
    case "dark": return ["#18181d", "#18181d"];
    case "ice": return [P.ice, "#86a8bf"];
    case "glass": return ["#d3e6e8", "#93b5bc"];
    case "ember": return ["#9a4823", "#6d3016"];
    case "lead": return ["#8f949e", "#666b76"];
    case "copper": return ["#c27142", "#8d4d28"];
  }
}
function lightOf(k: Look): string { return k.brass ? pal().brassLight : "#b6bec9"; }

/** ink outline (outside the shape only, the fill covers the inner half), then base + one hard shade shape */
function celShape(c: Ctx, s: Shape, k: Look): void {
  const [base, shade] = tone(s.t, k);
  c.lineJoin = "round"; c.lineCap = "round";
  c.beginPath(); s.p(c);
  c.strokeStyle = k.sil ? "#24221f" : INK();
  if (s.w) {
    c.lineWidth = s.w + LW * 2; c.stroke();
    c.lineWidth = s.w; c.strokeStyle = base; c.stroke();
    return;
  }
  c.lineWidth = LW * 2; c.stroke();
  if (k.sil || s.t === "dark") { c.fillStyle = base; c.fill(); return; }
  c.fillStyle = shade; c.fill();
  c.save(); c.clip();
  const d = s.d ?? D;
  c.translate(-d, -d * 0.9);
  c.beginPath(); s.p(c); c.fillStyle = base; c.fill();
  c.restore();
}

// deco: ink detail lines, rivets, glints (skipped for silhouettes and ghosts)
function ln(c: Ctx, w: number, color: string, ...p: number[]): void {
  c.beginPath(); c.moveTo(p[0]!, p[1]!);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!);
  c.lineWidth = w; c.strokeStyle = color; c.lineCap = "round"; c.lineJoin = "round"; c.stroke();
}
function dot(c: Ctx, x: number, y: number, r: number, color: string, inked = true): void {
  c.beginPath(); c.ellipse(x, y, r, r, 0, 0, TAU);
  if (inked) { c.lineWidth = LW * 1.4; c.strokeStyle = INK(); c.stroke(); }
  c.fillStyle = color; c.fill();
}
function glint(c: Ctx, x: number, y: number, rx: number, ry: number, k: Look, color?: string): void {
  c.beginPath(); c.ellipse(x, y, rx, ry, -0.5, 0, TAU); c.fillStyle = color ?? lightOf(k); c.fill();
}
/** the maker's star stamped on signed parts */
function makerStar(c: Ctx, x: number, y: number, r = 2.6): void {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * TAU, rad = i & 1 ? r * 0.45 : r;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.closePath();
  c.lineWidth = LW * 1.3; c.strokeStyle = INK(); c.lineJoin = "round"; c.stroke();
  c.fillStyle = pal().brassLight; c.fill();
}
function spark(c: Ctx, x: number, y: number, r: number): void {
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU, rad = i & 1 ? r * 0.35 : r;
    if (i === 0) c.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); else c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  c.closePath(); c.lineWidth = LW; c.strokeStyle = INK(); c.stroke(); c.fillStyle = pal().brassLight; c.fill();
}
const shadeOf = (k: Look) => (k.brass ? pal().brassShade : "#4f5664");

// ───────────────────────── the body (always drawn) ─────────────────────────

const RECEIVER = rr(38, 38, 74, 24, 4);
const RAIL = rr(36, 35.5, 78, 3.5, 1.2);
const GUARD: PathFn = (c) => { c.moveTo(68, 61); c.quadraticCurveTo(66, 78, 80, 78); c.lineTo(88, 78); c.quadraticCurveTo(99, 78, 98, 61); };
const BODY_SHAPES: Shape[] = [S(RECEIVER, "body", undefined, 2.2), S(RAIL, "brass", undefined, 1), S(GUARD, "body", 3)];
function drawBody(c: Ctx, k: Look): void {
  for (const s of BODY_SHAPES) celShape(c, s, k);
  if (k.sil) return;
  ln(c, 0.8, "#2b303a", 42, 57, 108, 57);
  dot(c, 43.5, 43, 1.4, pal().brass);
  dot(c, 107, 43, 1.4, pal().brass);
  dot(c, 92, 58.5, 1.2, pal().brass);
  glint(c, 52, 39.2, 6, 0.7, { brass: false, sil: false }, "#8790a0");
}

// ───────────────────────── the parts ─────────────────────────

const PLAIN_MOUTH: Mouth = { ex: 164, ey: 47.75, bh: 10.5 };
const tube = (x0: number, x1: number, y0: number, h: number): PathFn => rr(x0, y0, x1 - x0, h, Math.min(2, h / 2));

const WINDOW = S(rr(55, 41.5, 34, 14, 3), "dark");
const CASE = [S(rr(58, 44.5, 18, 8, 1), "brass", undefined, 1), S(rr(57, 43.5, 2.5, 10, 0.8), "brass", undefined, 0.6)];
const OGIVE: PathFn = (c) => { c.moveTo(76, 44.5); c.quadraticCurveTo(84, 44.5, 86.5, 48.5); c.quadraticCurveTo(84, 52.5, 76, 52.5); c.closePath(); };
function caseDeco(c: Ctx): void { ln(c, 0.7, pal().brassShade, 62, 48.5, 74, 48.5); glint(c, 64, 46, 3, 0.6, { brass: true, sil: false }); }

const GRIP: PathFn = pl(44, 60, 74, 60, 66, 106, 62, 111, 38, 111, 33, 106);
const GRIP_CAP = rr(33, 107.5, 31, 5, 2);
function gripDeco(c: Ctx, _m: Mouth, k: Look): void {
  for (let i = 0; i < 4; i++) ln(c, 0.8, "#4e371f", 46 - i * 2, 70 + i * 9, 68 - i * 2, 70 + i * 9);
  dot(c, 54, 84, 1.6, k.brass ? pal().brass : "#9aa2ae");
}
const RING = S(el(32, 113.5, 3), "metal", 1.5);
const CHAIN = S((c) => { c.moveTo(32, 116.5); c.lineTo(32, 121.5); }, "dark", 1.1);
const muzzleScale = (m: Mouth) => Math.max(0.85, Math.min(2, m.bh / 10.5));
const band = (m: Mouth, s: number): PathFn => rr(m.ex - 4 * s, m.ey - m.bh / 2 - 1.5 * s, 5.5 * s, m.bh + 3 * s, 1.5);

/** hammer spur points relative to the hub, rotated */
function spur(ang: number, scale = 1): PathFn {
  const pts = [2, 0, -5, -10, -11, -15, -13.5, -12.5, -9, -7, -4, 1];
  const ca = Math.cos(ang), sa = Math.sin(ang), out: number[] = [];
  for (let i = 0; i < pts.length; i += 2) {
    const x = pts[i]! * scale, y = pts[i + 1]! * scale;
    out.push(41 + x * ca - y * sa, 41 + x * sa + y * ca);
  }
  return pl(...out);
}
const TRIGGER: PathFn = (c) => { c.moveTo(80, 62); c.quadraticCurveTo(84, 68, 79, 75); c.lineTo(77, 74); c.quadraticCurveTo(80, 68, 77, 62); c.closePath(); };

const PLAIN: Record<Slot, Art> = {
  barrel: {
    mouth: PLAIN_MOUTH,
    shapes: () => [S(rr(111, 40, 53, 3.5, 1), "metal"), S(tube(111, 164, 42.5, 10.5), "metal")],
    deco(c, _m, k) { ln(c, 0.8, shadeOf(k), 115, 49, 159, 49); glint(c, 128, 45, 9, 0.8, k); },
  },
  action: {
    shapes: () => [S(spur(0), "metal"), S(el(41, 41, 3.2), "metal"), S(TRIGGER, "metal")],
  },
  magazine: {
    shapes: () => [S(pl(100, 58, 110, 58, 112, 92, 102, 92), "metal"), S(rr(100, 90.5, 14, 4, 1.5), "metal")],
    deco(c, _m, k) { ln(c, 0.8, shadeOf(k), 102.5, 66, 109.8, 66); ln(c, 0.8, shadeOf(k), 103, 80, 110.6, 80); },
  },
  round: {
    shapes: () => [WINDOW, ...CASE, S(OGIVE, "lead", undefined, 1)],
    deco: caseDeco,
  },
  muzzle: {
    shapes: (m) => [S(band(m, muzzleScale(m)), "metal", undefined, 1)],
  },
  sight: {
    shapes: () => [S(pl(90, 37, 90, 31, 94, 31, 95, 34, 98, 34, 99, 31, 103, 31, 103, 37), "metal", undefined, 1)],
  },
  grip: {
    shapes: () => [S(GRIP, "wood", undefined, 2.4), S(GRIP_CAP, "metal", undefined, 1)],
    deco: gripDeco,
  },
  charm: {
    shapes: () => [RING],
  },
};

function bowPoint(t: number): [number, number, number, number] {
  // quadratic (97,63) → ctrl (108,104) → (64,110); returns point and outward normal
  const x0 = 97, y0 = 63, cx = 108, cy = 104, x1 = 64, y1 = 110, u = 1 - t;
  const x = u * u * x0 + 2 * u * t * cx + t * t * x1, y = u * u * y0 + 2 * u * t * cy + t * t * y1;
  const dx = 2 * u * (cx - x0) + 2 * t * (x1 - cx), dy = 2 * u * (cy - y0) + 2 * t * (y1 - cy);
  const l = Math.hypot(dx, dy);
  return [x, y, dy / l, -dx / l];
}
function knuckleSpike(t: number): PathFn {
  const [x, y, nx, ny] = bowPoint(t), tx = -ny, ty = nx;
  return pl(x + tx * 3, y + ty * 3, x + nx * 7, y + ny * 7, x - tx * 3, y - ty * 3);
}
function gripBand(f: number, h = 0.08): PathFn {
  const L = (g: number) => [44 - 11 * g, 60 + 46 * g], R = (g: number) => [74 - 8 * g, 60 + 46 * g];
  const a = L(f), b = R(f), cc = R(f + h), d = L(f + h);
  return pl(a[0]! - 0.8, a[1]!, b[0]! + 0.8, b[1]!, cc[0]! + 0.8, cc[1]!, d[0]! - 0.8, d[1]!);
}

/** the drawn archetypes: one look each, placed for the slot it belongs to (KIND_SLOT). */
const KIND_ART: Record<string, Art> = {
  // ── barrels: the shape a shot takes
  "flare-barrel": {
    mouth: { ex: 166, ey: 47.75, bh: 33 },
    shapes: () => [
      S(tube(111, 147, 42.5, 10.5), "metal"),
      S(pl(145, 42.5, 157, 35, 162, 32.5, 162, 63, 157, 60.5, 145, 53), "metal"),
      S(rr(159.5, 30.5, 6.5, 34.5, 2), "metal", undefined, 1.2),
      S(rr(122, 41, 4.5, 13.5, 1), "trim", undefined, 1),
    ],
    deco(c, _m, k) {
      ln(c, 0.8, shadeOf(k), 128, 49, 144, 49, 156, 54);
      glint(c, 152, 39.5, 4.5, 0.8, k); glint(c, 135, 45, 5, 0.7, k);
    },
    star: () => [134, 51],
  },
  "long-barrel": {
    mouth: { ex: 205, ey: 47.75, bh: 8.5 },
    shapes: () => [
      S(rr(111, 41.5, 94, 2.5, 1), "metal"),
      S(tube(111, 205, 43.5, 8.5), "metal"),
      S(rr(150, 40.5, 5.5, 14, 1.2), "trim", undefined, 1),
      S(rr(116, 40.5, 4.5, 14, 1.2), "trim", undefined, 1),
    ],
    deco(c, _m, k) { ln(c, 0.8, shadeOf(k), 123, 49, 147, 49); ln(c, 0.8, shadeOf(k), 158, 49, 200, 49); glint(c, 172, 45.5, 14, 0.7, k); },
  },
  "twin-barrel": {
    mouth: { ex: 164, ey: 47.5, bh: 20 },
    shapes: () => [
      S(tube(111, 164, 37.5, 9), "metal"),
      S(tube(111, 164, 48.5, 9), "metal"),
      S(rr(137, 35.5, 6.5, 24, 1.5), "trim", undefined, 1.2),
    ],
    deco(c, _m, k) {
      ln(c, 0.8, shadeOf(k), 115, 43, 134, 43); ln(c, 0.8, shadeOf(k), 146, 43, 160, 43);
      ln(c, 0.8, shadeOf(k), 115, 54, 134, 54); ln(c, 0.8, shadeOf(k), 146, 54, 160, 54);
      glint(c, 122, 40, 6, 0.7, k); glint(c, 122, 51, 6, 0.7, k);
    },
  },
  "sickle-barrel": {
    mouth: PLAIN_MOUTH,
    shapes: () => [
      S((c) => { c.moveTo(124, 52); c.quadraticCurveTo(150, 76, 174, 58); c.lineTo(170.5, 55.5); c.quadraticCurveTo(150, 67, 133, 52); c.closePath(); }, "metal", undefined, 1.2),
      S(tube(111, 166, 42.5, 10.5), "metal"),
    ],
    deco(c) {
      for (let x = 116; x < 160; x += 8) ln(c, 1, INK(), x, 42.8, x + 5, 52.7);
      glint(c, 150, 61.5, 5, 0.8, { brass: true, sil: false });
    },
  },
  "pipe-cluster": {
    mouth: { ex: 172, ey: 47.4, bh: 10.5 },
    shapes: () => {
      const out: Shape[] = [];
      const L = [44, 53, 61, 53, 44];
      for (let i = 0; i < 5; i++) out.push(S(tube(111, 111 + L[i]!, 35.6 + i * 4.6, 4.6), "metal", undefined, 0.9));
      out.push(S(rr(118, 33.5, 5, 28, 1.5), "trim", undefined, 1));
      return out;
    },
    deco(c) {
      const L = [44, 53, 61, 53, 44];
      for (let i = 0; i < 5; i++) {
        const y = 35.6 + i * 4.6;
        c.beginPath(); c.moveTo(130, y + 1.1); c.lineTo(134.5, y + 2.3); c.lineTo(130, y + 3.5); c.closePath(); c.fillStyle = INK(); c.fill();
        glint(c, 111 + L[i]! - 9, y + 1.3, 4, 0.45, { brass: true, sil: false });
      }
    },
    star: () => [124, 64.5],
  },

  // ── actions: when the gun fires (hammer at the back, trigger in the guard)
  "fan-hammer": {
    shapes: () => [
      S((c) => { c.moveTo(44, 41); c.arc(44, 41, 18, -2.95, -1.6); c.closePath(); }, "metal", undefined, 1.4),
      S(el(44, 41, 4.2), "trim", undefined, 1),
      S((c) => { c.moveTo(80, 62); c.quadraticCurveTo(87, 70, 78, 79); c.lineTo(75.5, 77.5); c.quadraticCurveTo(82, 70, 77, 62); c.closePath(); }, "metal"),
    ],
    deco(c, _m, k) {
      for (let a = -2.8; a < -1.7; a += 0.22) ln(c, 0.9, INK(), 44 + Math.cos(a) * 6, 41 + Math.sin(a) * 6, 44 + Math.cos(a) * 16.5, 41 + Math.sin(a) * 16.5);
      glint(c, 34, 30, 2.5, 0.8, k);
    },
  },
  "spur-trio": {
    shapes: () => [
      S(spur(-0.42, 0.85), "metal", undefined, 1), S(spur(0, 0.95), "metal", undefined, 1), S(spur(0.42, 0.85), "metal", undefined, 1),
      S(el(41, 41, 3.6), "trim", undefined, 1),
      ...[74.5, 79.5, 84.5].map((x) => S((c: CanvasPath) => { c.moveTo(x, 62); c.quadraticCurveTo(x + 3, 67, x - 0.5, 73); c.lineTo(x - 2, 72.3); c.quadraticCurveTo(x + 0.5, 67, x - 2, 62); c.closePath(); }, "metal", undefined, 0.8)),
    ],
    deco(c) { dot(c, 41, 41, 1.1, INK(), false); },
  },
  "spring-housing": {
    shapes: () => [
      S(rr(19, 26, 24, 9.5, 4.75), "metal", undefined, 1.2),
      S(spur(0.1, 1.15), "metal"),
      S(el(41, 41, 3.6), "trim", undefined, 1),
      S((c) => { c.moveTo(80, 62); c.quadraticCurveTo(91, 75, 83, 88); c.lineTo(80, 87); c.quadraticCurveTo(86, 75, 77, 62); c.closePath(); }, "metal"),
      S(el(82, 88.5, 2.6), "trim", undefined, 0.8),
    ],
    deco(c) {
      for (let x = 22; x < 40; x += 3) ln(c, 0.9, INK(), x, 26.6, x + 2, 34.9);
      glint(c, 27, 28, 4, 0.6, { brass: true, sil: false });
    },
  },
  "flywheel": {
    shapes: () => [S(spur(0), "metal"), S(el(41, 41, 3.2), "metal"), S(TRIGGER, "metal"), S(el(47, 51.5, 7), "metal", undefined, 1.4), S(el(47, 51.5, 2), "trim", undefined, 0.6)],
    deco(c) {
      c.beginPath(); c.moveTo(47, 49.7);
      c.bezierCurveTo(45.5, 46.6, 41.8, 48.2, 43.1, 51.2); c.lineTo(47, 55.6); c.lineTo(50.9, 51.2);
      c.bezierCurveTo(52.2, 48.2, 48.5, 46.6, 47, 49.7); c.closePath();
      c.fillStyle = INK(); c.fill();
      ln(c, 0.9, pal().brassLight, 57, 59.5, 60, 59.5, 61.5, 57, 63, 61, 64.5, 59.5, 68, 59.5);
    },
  },
  "gear-train": {
    shapes: () => [
      S(gear(32, 29, 8, 8), "metal", undefined, 1.2), S(gear(44.5, 33, 5.5, 6), "metal", undefined, 1),
      S(pl(80, 62, 84.5, 68, 80, 73.5, 83, 78, 79.5, 78.5, 76.5, 73.5, 80.5, 68, 77, 62), "metal", undefined, 0.8),
    ],
    deco(c) { dot(c, 32, 29, 2.4, INK(), false); dot(c, 44.5, 33, 1.6, INK(), false); dot(c, 32, 29, 1, pal().brassLight, false); },
    star: () => [32, 29],
  },

  // ── magazines: how long you fire, and what a reload does
  "drum-mag": {
    shapes: () => [S(rr(100, 57, 12, 11, 1), "metal", undefined, 1), S(el(107, 82, 16.5), "metal", undefined, 2.4), S(el(107, 82, 5.5), "trim", undefined, 1)],
    deco(c, _m, k) {
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; dot(c, 107 + Math.cos(a) * 11.5, 82 + Math.sin(a) * 11.5, 1, shadeOf(k), false); }
      dot(c, 107, 82, 1.4, INK(), false);
      glint(c, 99, 73, 4, 1.2, k);
    },
  },
  "bomb-mag": {
    shapes: () => [
      S(pl(100, 58, 110, 58, 111.5, 92, 102.5, 92), "metal"),
      S(rr(100.5, 70, 12, 4, 1), "trim", undefined, 0.8),
      S(el(107, 99, 6.5), "metal", undefined, 1.5),
      S(el(116.5, 104, 3), "trim", 1.3),
    ],
    deco(c, _m, k) {
      c.beginPath(); c.moveTo(112, 96); c.quadraticCurveTo(118, 90, 121, 94); c.quadraticCurveTo(124, 98, 127, 93);
      c.lineWidth = 1; c.strokeStyle = INK(); c.stroke();
      spark(c, 127.5, 92.5, 3.6);
      glint(c, 104, 96, 2, 0.8, k);
    },
  },
  "window-mag": {
    shapes: () => [
      S(pl(100, 58, 110, 58, 112, 92, 102, 92), "metal"),
      S(rr(103.3, 63, 5.6, 24, 2.4), "dark"),
      S(rr(103.8, 63.8, 4.6, 6.5, 2.3), "flame", undefined, 0.8),
      S(rr(99.5, 90, 15, 4.5, 1.5), "trim", undefined, 1),
    ],
    deco(c) { for (let y = 73; y < 86; y += 4) ln(c, 0.7, "#2d2d34", 104.6, y, 107.6, y); },
  },
  "fin-block": {
    shapes: () => {
      const out: Shape[] = [S(rr(99.5, 57, 15, 26, 2), "metal")];
      for (let i = 0; i < 5; i++) out.push(S(rr(95.5, 62 + i * 4.3, 23, 2.4, 1), "metal", undefined, 0.6));
      out.push(S(rr(101, 84, 12, 6, 2), "ember", undefined, 1));
      return out;
    },
    deco(c) {
      ln(c, 0.9, pal().brassLight, 103, 86, 105, 87.5, 107, 85.8, 109, 87.5, 111, 86);
      for (const x of [100, 107, 114]) { c.beginPath(); c.moveTo(x, 98); c.quadraticCurveTo(x - 2, 101, x, 104); c.quadraticCurveTo(x + 2, 107, x, 110); c.lineWidth = 0.8; c.strokeStyle = "#5b5148"; c.stroke(); }
    },
  },
  "feather-clip": {
    shapes: () => [
      S((c) => { c.moveTo(116, 95); c.quadraticCurveTo(132, 99, 141, 112); c.quadraticCurveTo(127, 110, 116, 96); c.closePath(); }, "bone", undefined, 1),
      S((c) => { c.moveTo(115, 96); c.quadraticCurveTo(127, 105, 129, 119); c.quadraticCurveTo(118, 110, 115, 96); c.closePath(); }, "dark"),
      S((c) => { c.moveTo(100, 58); c.lineTo(110.5, 58); c.quadraticCurveTo(113.5, 79, 124, 92); c.lineTo(116, 98); c.quadraticCurveTo(103.5, 83, 100, 58); c.closePath(); }, "metal"),
    ],
    deco(c, _m, k) {
      for (let i = 0; i < 4; i++) ln(c, 0.6, "#8b8371", 121 + i * 4, 98.5 + i * 2.2, 119 + i * 4, 102 + i * 2.5);
      ln(c, 0.8, shadeOf(k), 104, 66, 111, 66); ln(c, 0.8, shadeOf(k), 106.5, 78, 114, 76);
      glint(c, 104.5, 70, 0.9, 4, k);
    },
    star: () => [109, 85],
  },

  // ── rounds: what a hit does (the cartridge in the breech window)
  "flame-tip": {
    shapes: () => [
      WINDOW, ...CASE,
      S((c) => { c.moveTo(77, 45); c.quadraticCurveTo(75, 39.5, 79, 35.5); c.quadraticCurveTo(79.5, 39, 81.5, 38.5); c.quadraticCurveTo(81.5, 35, 84, 33); c.quadraticCurveTo(86, 40, 84.5, 46); c.closePath(); }, "flame", undefined, 1),
      S(OGIVE, "ember", undefined, 1),
    ],
    deco(c) { caseDeco(c); ln(c, 1, pal().brassLight, 78.5, 45.5, 78.5, 51.5); },
  },
  "crystal-tip": {
    shapes: () => [
      WINDOW, ...CASE,
      S(pl(65, 44.5, 67.5, 37, 70, 44.5), "ice", undefined, 0.6),
      S(pl(76, 44.5, 80, 41.5, 84, 45, 88.5, 43.5, 86.5, 48.5, 88.5, 53.5, 84, 52, 80, 55.5, 76, 52.5), "ice", undefined, 1),
    ],
    deco(c) {
      caseDeco(c);
      ln(c, 0.8, "#86a8bf", 80, 44, 82, 48.5, 80, 53); ln(c, 0.8, "#86a8bf", 84, 46, 82, 48.5, 84.5, 51);
      ln(c, 0.8, "#f4fbff", 61, 45.5, 61, 51.5); ln(c, 0.8, "#f4fbff", 72, 45.5, 72, 51.5);
    },
  },
  "bolt-tip": {
    shapes: () => [
      WINDOW, ...CASE,
      S(OGIVE, "copper", undefined, 1),
      S(pl(80, 39.5, 84, 39.5, 82, 42.5, 85.5, 42.5, 79, 48, 81, 43.8, 78, 43.8), "flame", undefined, 0.6),
    ],
    deco(c) {
      caseDeco(c);
      for (let x = 61; x < 75; x += 3.2) ln(c, 1.2, "#8d4d28", x, 44.6, x + 1.8, 52.4);
    },
  },
  "seed-tip": {
    shapes: () => [
      WINDOW, ...CASE,
      S(rr(75.5, 44, 4, 9, 1), "metal", undefined, 0.6),
      S(el(82, 45.5, 2.8), "lead", undefined, 0.8), S(el(82, 51.5, 2.8), "lead", undefined, 0.8), S(el(86.3, 48.5, 2.8), "lead", undefined, 0.8),
    ],
    deco: caseDeco,
  },
  "glass-tip": {
    shapes: () => [
      WINDOW, ...CASE,
      S(pl(76, 44, 81, 43, 91, 48.5, 81, 54, 76, 53), "glass", undefined, 1),
    ],
    deco(c) {
      caseDeco(c);
      c.beginPath(); c.ellipse(80.5, 48.5, 2.6, 1.8, 0, 0, TAU); c.fillStyle = "#2a3b40"; c.fill();
      ln(c, 0.7, "#93b5bc", 81, 43.5, 84, 48.5, 81, 53.5); ln(c, 0.8, "#ffffff", 83, 45.5, 87, 47.5);
    },
    star: () => [66, 48.5],
  },

  // ── muzzles: what a bullet does in flight (parametric on the barrel's mouth)
  "crown": {
    shapes: (m) => {
      const s = muzzleScale(m), t = m.ey - m.bh / 2, b = m.ey + m.bh / 2, x = m.ex;
      return [
        S(pl(x, t - 2 * s, x + 6 * s, t - 2 * s, x + 11 * s, t - 7.5 * s, x + 9 * s, m.ey - m.bh / 4, x + 13 * s, m.ey,
          x + 9 * s, m.ey + m.bh / 4, x + 11 * s, b + 7.5 * s, x + 6 * s, b + 2 * s, x, b + 2 * s), "metal"),
        S(band(m, s), "trim", undefined, 1),
      ];
    },
    deco(c, m, k) { const s = muzzleScale(m); glint(c, m.ex + 5 * s, m.ey - m.bh / 2 - 0.5 * s, 2.4 * s, 0.6, k); },
  },
  "bellows": {
    shapes: (m) => {
      const s = muzzleScale(m), x = m.ex, top: number[] = [], bot: number[] = [];
      for (let i = 0; i <= 6; i++) {
        const px = x + i * 3.6 * s, o = (i % 2 ? 2.6 : 0) * s + i * 1.0 * s;
        top.push(px, m.ey - m.bh / 2 - o);
        bot.unshift(px, m.ey + m.bh / 2 + o);
      }
      return [
        S(pl(...top, ...bot), "leather", undefined, 1.2),
        S(rr(x + 20.5 * s, m.ey - m.bh / 2 - 8 * s, 4.5 * s, m.bh + 16 * s, 1.5), "metal", undefined, 1),
        S(band(m, s), "trim", undefined, 1),
      ];
    },
    deco(c, m) {
      const s = muzzleScale(m);
      for (let i = 1; i < 6; i++) { const px = m.ex + i * 3.6 * s; ln(c, 0.8, i % 2 ? INK() : "#7a5d42", px, m.ey - m.bh / 2 - (i % 2 ? 2 : 0) * s - i * s * 0.8, px, m.ey + m.bh / 2 + (i % 2 ? 2 : 0) * s + i * s * 0.8); }
    },
  },
  "flute": {
    shapes: (m) => {
      const s = muzzleScale(m), x = m.ex;
      return [
        S(pl(x - 1, m.ey - m.bh / 2 - 1, x + 8 * s, m.ey - 3 * s, x + 8 * s, m.ey + 3 * s, x - 1, m.ey + m.bh / 2 + 1), "metal", undefined, 1),
        S(rr(x + 7 * s, m.ey - 3 * s, 25 * s, 6 * s, 3 * s), "metal", undefined, 1),
      ];
    },
    deco(c, m, k) {
      const s = muzzleScale(m);
      c.beginPath(); c.moveTo(m.ex + 10 * s, m.ey - 3 * s); c.lineTo(m.ex + 14 * s, m.ey - 3 * s); c.lineTo(m.ex + 10 * s, m.ey); c.closePath(); c.fillStyle = INK(); c.fill();
      for (const o of [17.5, 22, 26.5]) dot(c, m.ex + o * s, m.ey + 0.3, 1.1 * s, INK(), false);
      glint(c, m.ex + 20 * s, m.ey - 2 * s, 5 * s, 0.5, k);
    },
  },
  "bulb": {
    shapes: (m) => {
      const s = muzzleScale(m), x = m.ex;
      return [
        S((c) => { c.moveTo(x + 10 * s, m.ey - 8.5 * s); c.quadraticCurveTo(x + 11 * s, m.ey - 15 * s, x + 17 * s, m.ey - 15.5 * s); }, "dark", 1.4),
        S(el(x + 10.5 * s, m.ey, 9.5 * s), "metal", undefined, 2),
        S(band(m, s), "trim", undefined, 1),
        S(el(x + 20.5 * s, m.ey, 2.6 * s), "trim", undefined, 0.6),
      ];
    },
    deco(c, m, k) {
      const s = muzzleScale(m);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.5; dot(c, m.ex + 10.5 * s + Math.cos(a) * 6.3 * s, m.ey + Math.sin(a) * 6.3 * s, 0.8, shadeOf(k), false); }
      spark(c, m.ex + 18 * s, m.ey - 15.5 * s, 3.6);
      glint(c, m.ex + 7 * s, m.ey - 4.5 * s, 2.4 * s, 1.2, k);
    },
  },
  "prongs": {
    shapes: (m) => {
      const s = muzzleScale(m), x = m.ex, t = m.ey - m.bh / 2, b = m.ey + m.bh / 2;
      return [
        S((c) => { c.moveTo(x, t + 1); c.quadraticCurveTo(x + 12 * s, t - 9 * s, x + 21 * s, m.ey - 2.5 * s); }, "metal", 2.2),
        S((c) => { c.moveTo(x, b - 1); c.quadraticCurveTo(x + 12 * s, b + 9 * s, x + 21 * s, m.ey + 2.5 * s); }, "metal", 2.2),
        S(band(m, s), "trim", undefined, 1),
        S(el(x + 27 * s, m.ey, 3 * s), "bone", undefined, 0.8),
      ];
    },
    deco(c, m) {
      const s = muzzleScale(m), x = m.ex + 27 * s;
      ln(c, 0.8, "#8b8371", x - 7 * s, m.ey - 6 * s, x - 5 * s, m.ey - 4.5 * s);
      ln(c, 0.8, "#8b8371", x + 5 * s, m.ey - 6 * s, x + 4 * s, m.ey - 4.5 * s);
      ln(c, 0.8, "#8b8371", x, m.ey + 5 * s, x, m.ey + 7 * s);
    },
    star: (m) => [m.ex + 1, m.ey],
  },

  // ── sights: which shots are special (on the rail)
  "bead": {
    shapes: () => [S(rr(88, 33, 14, 4, 1), "metal", undefined, 0.8), S(rr(93.5, 22, 3, 12, 1), "metal", undefined, 0.8), S(el(95, 20.5, 4.8), "bone", undefined, 1.3)],
    deco(c) { glint(c, 93.5, 18.8, 1.5, 0.9, { brass: false, sil: false }, "#fffaf0"); },
  },
  "lens-trio": {
    shapes: () => [
      S(rr(79, 32.5, 30, 4, 1), "metal", undefined, 0.8),
      ...[84, 94, 104].map((x) => S(rr(x - 1, 26, 2, 7, 0.6), "metal", undefined, 0.5)),
      ...[84, 94, 104].map((x) => S(el(x, 25, 3.8), "glass", undefined, 1)),
    ],
    deco(c) { for (const x of [84, 94, 104]) { dot(c, x + 0.6, 25.4, 1.5, INK(), false); dot(c, x - 1.2, 23.8, 0.6, "#ffffff", false); } },
  },
  "lantern": {
    shapes: () => [
      S(rr(84, 25, 18, 12, 2), "metal", undefined, 1.2),
      S(pl(81.5, 25.5, 104.5, 25.5, 101, 21.5, 85, 21.5), "metal", undefined, 0.8),
      S(el(93, 31, 4.6), "dark"),
      S(el(93, 31, 2.1), "bone", undefined, 0.5),
    ],
    deco(c, _m, k) { glint(c, 88, 27, 1.2, 2.4, k); },
  },
  "scope": {
    shapes: () => [
      S(rr(80, 31, 4, 6, 1), "metal", undefined, 0.6), S(rr(100, 31, 4, 6, 1), "metal", undefined, 0.6),
      S(rr(70, 23.5, 40, 8, 4), "metal", undefined, 1.2),
      S(pl(108, 23, 117, 19.5, 117, 35.5, 108, 32), "metal", undefined, 1),
      S(rr(64, 22, 7, 11, 2), "metal", undefined, 1),
      S(rr(115.5, 20.5, 2.6, 14, 1), "glass", undefined, 0.5),
    ],
    deco(c, _m, k) { for (const x of [78, 88, 98]) ln(c, 0.9, INK(), x, 23.8, x, 31.2); glint(c, 86, 25.5, 8, 0.7, k); },
  },
  "leaf": {
    shapes: () => [
      S(rr(86, 33, 18, 4, 1), "metal", undefined, 0.8),
      S((c) => { c.moveTo(90, 34); c.quadraticCurveTo(82, 21, 93, 10); c.quadraticCurveTo(106, 17, 102, 34); c.closePath(); }, "metal", undefined, 2),
    ],
    deco(c, _m, k) {
      ln(c, 0.9, shadeOf(k), 96, 33, 94, 22, 93, 13);
      for (let i = 0; i < 3; i++) { ln(c, 0.7, shadeOf(k), 95.5 - i * 0.6, 29 - i * 5, 90 - i * 0.5, 25 - i * 5); ln(c, 0.7, shadeOf(k), 95.5 - i * 0.6, 29 - i * 5, 100 - i, 25 - i * 5); }
      glint(c, 89, 18, 1, 3, k);
    },
    star: () => [97.5, 35],
  },

  // ── grips: what the gun does to you
  "backstrap": {
    shapes: () => [
      S(GRIP, "wood", undefined, 2.4),
      S((c) => { c.moveTo(42, 59); c.quadraticCurveTo(30, 52, 23, 57); c.lineTo(25, 61); c.quadraticCurveTo(33, 58.5, 42, 63); c.closePath(); }, "metal", undefined, 1),
      S(pl(40.5, 59, 46, 59, 35.5, 107, 30.5, 105), "metal", undefined, 1),
      S(GRIP_CAP, "metal", undefined, 1),
    ],
    deco(c, _m, k) { gripDeco(c, _m, k); dot(c, 41, 72, 1.3, INK(), false); dot(c, 37, 92, 1.3, INK(), false); },
  },
  "stock": {
    shapes: () => [
      S(pl(44, 62, 6, 64, -34, 65, -40, 68, -40, 96, -34, 98, 0, 86, 34, 100, 38, 90), "wood", undefined, 2.4),
      S(pl(4, 70, -30, 71.5, -30, 87, -2, 79.5), "dark"),
      S(rr(-45.5, 62, 7, 38, 2), "metal", undefined, 1.2),
      S(GRIP, "wood", undefined, 2.4), S(GRIP_CAP, "metal", undefined, 1),
    ],
    deco(c, _m, k) {
      gripDeco(c, _m, k);
      dot(c, 20, 67, 1.4, k.brass ? pal().brass : "#9aa2ae"); dot(c, -36, 92, 1.4, k.brass ? pal().brass : "#9aa2ae");
      ln(c, 0.8, "#4e371f", 10, 90, -28, 93);
    },
  },
  "knuckle-bow": {
    shapes: () => [
      S(GRIP, "wood", undefined, 2.4), S(GRIP_CAP, "metal", undefined, 1),
      S((c) => { c.moveTo(97, 63); c.quadraticCurveTo(108, 104, 64, 110); }, "metal", 3.4),
      S(knuckleSpike(0.38), "metal", undefined, 0.8), S(knuckleSpike(0.62), "metal", undefined, 0.8), S(knuckleSpike(0.84), "metal", undefined, 0.8),
    ],
    deco: gripDeco,
  },
  "anchor": {
    shapes: () => [
      S(pl(43, 60, 77, 60, 70, 104, 65, 110, 36, 110, 30, 104), "wood", undefined, 2.4),
      S(rr(52, 106, 6, 16, 1.5), "metal", undefined, 1),
      S(rr(45, 109.5, 20, 3.8, 1), "metal", undefined, 0.8),
      S((c) => { c.moveTo(41, 118); c.quadraticCurveTo(55, 135, 69, 118); c.lineTo(72, 121); c.lineTo(66, 120.5); c.quadraticCurveTo(55, 130, 44, 120.5); c.lineTo(38, 121); c.closePath(); }, "metal", undefined, 1.2),
      S(el(55, 104.5, 3.2), "trim", 1.4),
    ],
    deco(c, _m, k) { for (let i = 0; i < 4; i++) ln(c, 0.8, "#4e371f", 45 - i * 2, 70 + i * 9, 71 - i * 2, 70 + i * 9); glint(c, 47, 121, 2, 0.8, k); },
  },
  "wrapped": {
    shapes: () => [
      S((c) => { c.moveTo(36, 98); c.quadraticCurveTo(12, 98, 20, 114); c.quadraticCurveTo(26, 120, 35, 108); }, "leather", 2.6),
      S(GRIP, "leather", undefined, 2.4),
      S(gripBand(0.18), "metal", undefined, 0.8), S(gripBand(0.47), "metal", undefined, 0.8), S(gripBand(0.76), "metal", undefined, 0.8),
      S(GRIP_CAP, "metal", undefined, 1),
    ],
    deco(c) {
      for (const f of [0.32, 0.61]) for (let i = 0; i < 4; i++) ln(c, 0.6, "#2a1f15", 44 - 11 * f + 4 + i * 6, 60 + 46 * f + 1, 44 - 11 * f + 6 + i * 6, 60 + 46 * f + 4);
      dot(c, 48, 72.3, 0.9, pal().brassLight, false); dot(c, 66, 72.3, 0.9, pal().brassLight, false);
    },
    star: () => [56, 86],
  },

  // ── charms: which rule is broken (hung from the butt)
  "bell": {
    shapes: () => [RING, CHAIN,
      S(el(32, 137.3, 2.2), "metal", undefined, 0.6),
      S((c) => { c.moveTo(32, 121); c.quadraticCurveTo(24, 122, 25, 132); c.lineTo(22.5, 135.5); c.lineTo(41.5, 135.5); c.lineTo(39, 132); c.quadraticCurveTo(40, 122, 32, 121); c.closePath(); }, "metal", undefined, 1.6)],
    deco(c, _m, k) { ln(c, 0.8, shadeOf(k), 25.5, 131, 38.5, 131); glint(c, 28, 125.5, 0.9, 2.6, k); },
  },
  "watch": {
    shapes: () => [RING, CHAIN, S(rr(30.5, 120, 3, 3, 0.8), "metal", undefined, 0.5), S(el(32, 130, 7.8), "metal", undefined, 1.4), S(el(32, 130, 5.6), "bone", undefined, 0.8)],
    deco(c) {
      ln(c, 0.9, INK(), 32, 130, 32, 126); ln(c, 0.9, INK(), 32, 130, 35, 131.5);
      for (let i = 0; i < 12; i += 3) { const a = (i / 12) * TAU; dot(c, 32 + Math.cos(a) * 4.5, 130 + Math.sin(a) * 4.5, 0.45, INK(), false); }
    },
    star: () => [32, 140],
  },
  "teardrop": {
    shapes: () => [RING, CHAIN, S((c) => { c.moveTo(32, 120); c.quadraticCurveTo(41, 130, 36.5, 136.5); c.quadraticCurveTo(32, 140.5, 27.5, 136.5); c.quadraticCurveTo(23, 130, 32, 120); c.closePath(); }, "glass", undefined, 1.4)],
    deco(c) { ln(c, 1, "#ffffff", 29, 128, 28.5, 132.5); ln(c, 0.7, "#93b5bc", 33, 125, 35.5, 131); },
    star: () => [32, 133],
  },
  "coin": {
    shapes: () => [RING, CHAIN, S(el(32, 129, 7.5), "metal", undefined, 1.4), S(el(32, 129, 5.2), "trim", undefined, 0.8)],
    deco(c) {
      ln(c, 1, INK(), 28.5, 126, 31, 127.6); ln(c, 1, INK(), 35.5, 126, 33, 127.6);
      ln(c, 1, INK(), 29, 132.5, 32, 131, 35, 132.5);
    },
  },
  "horseshoe": {
    shapes: () => [RING, CHAIN,
      S((c) => { c.moveTo(25, 123); c.lineTo(25, 130); c.arc(32, 130, 7, Math.PI, 0, true); c.lineTo(39, 123); }, "metal", 4.4),
      S(rr(22.5, 120, 5, 4, 0.8), "steel", undefined, 0.5), S(rr(36.5, 120, 5, 4, 0.8), "steel", undefined, 0.5)],
    deco(c) {
      ln(c, 0.8, pal().brassLight, 19, 117, 17, 114); ln(c, 0.8, pal().brassLight, 45, 117, 47, 114); ln(c, 0.8, pal().brassLight, 32, 141, 32, 144);
    },
  },
};


// ── bold archetypes, parametric (q), for louder parts: coils, pods, saws, belts, flamers, rails, drones, cores
type Q = { len?: number; n?: number; glow?: Tone };
const KIND_MAKE: Record<string, (q: Q) => Art> = {
  /** a bare core wound with copper, insulators at both ends, a spark at the mouth */
  "coil-barrel": (q) => {
    const len = q.len ?? 56, turns = q.n ?? 9, ex = 111 + len;
    return {
      mouth: { ex, ey: 47.5, bh: 7 },
      shapes: () => {
        const out: Shape[] = [S(tube(111, ex, 44, 7), "metal")];
        const span = len - 18;
        for (let i = 0; i < turns; i++) out.push(S(rr(121 + (i * span) / Math.max(1, turns - 1) - 1.3, 41, 2.6, 13, 1.3), "copper", undefined, 0.6));
        out.push(S(rr(113, 39, 5, 17, 1.5), "bone", undefined, 1), S(rr(ex - 7, 39.5, 5, 16, 1.5), "bone", undefined, 1));
        return out;
      },
      deco(c) { ln(c, 1.1, pal().brassLight, ex - 1, 42, ex + 3, 45, ex, 47.5, ex + 4, 50, ex + 1, 53); },
    };
  },
  /** a plain bore with a rocket pod strapped over it, noses showing */
  "rocket-pod": (q) => {
    const n = q.n ?? 3, h = 4.6 * n + 2, top = 37 - h;
    return {
      mouth: PLAIN_MOUTH,
      shapes: () => {
        const out: Shape[] = [S(rr(111, 40, 53, 3.5, 1), "metal"), S(tube(111, 164, 42.5, 10.5), "metal")];
        for (let i = 0; i < n; i++) {
          const y = top + 1 + i * 4.6;
          out.push(S((c) => { c.moveTo(150, y); c.lineTo(158, y); c.quadraticCurveTo(164, y + 2.3, 158, y + 4.6); c.lineTo(150, y + 4.6); c.closePath(); }, "bone", undefined, 0.6));
        }
        out.push(S(rr(117, top, 37, h, 2), "metal", undefined, 1.4));
        out.push(S(rr(124, top + h - 1, 4, 5, 1), "trim", undefined, 0.6), S(rr(143, top + h - 1, 4, 5, 1), "trim", undefined, 0.6));
        out.push(S(pl(117, top + 1, 111, top - 2, 111, top + h + 1, 117, top + h - 1), "trim", undefined, 0.8));
        return out;
      },
      deco(c, _m, k) {
        for (let i = 0; i < n; i++) dot(c, 152, top + 3.3 + i * 4.6, 0.8, INK(), false);
        glint(c, 130, top + 2.5, 8, 0.7, k);
      },
    };
  },
  /** two rails with the bore open between them, a capacitor bank on top, an arc at the front */
  "capacitor-bank": (q) => {
    const len = q.len ?? 62, ex = 111 + len, n = q.n ?? 3;
    return {
      mouth: { ex, ey: 47.75, bh: 18 },
      shapes: () => {
        const out: Shape[] = [S(rr(111, 43.5, len - 3, 8.5, 1), "dark"), S(rr(111, 38.5, len, 5, 1.2), "metal"), S(rr(111, 52, len, 5, 1.2), "metal")];
        for (let i = 0; i < n; i++) {
          const x = 117 + i * 14;
          out.push(S(rr(x + 1, 26, 8, 3, 1), "steel", undefined, 0.5), S(rr(x, 28.5, 10, 10.5, 2), "copper", undefined, 1));
        }
        out.push(S(rr(ex - 9, 36, 5, 23, 1.5), "trim", undefined, 1));
        return out;
      },
      deco(c) {
        for (let i = 0; i < n; i++) { const x = 117 + i * 14; ln(c, 0.8, "#8d4d28", x + 2, 33.5, x + 8, 33.5); }
        ln(c, 1.2, pal().brassLight, ex - 3, 44, ex - 6, 46.5, ex - 2, 48.5, ex - 5, 51);
      },
    };
  },
  /** a toothed blade spinning at the mouth */
  "saw-disc": () => ({
    shapes: (m) => {
      const s = muzzleScale(m), x = m.ex + 14 * s;
      return [S(band(m, s), "trim", undefined, 1), S(rr(m.ex, m.ey - 2 * s, 14 * s, 4 * s, 1), "metal", undefined, 0.6),
        S(gear(x, m.ey, 13 * s, 16), "steel", undefined, 2), S(el(x, m.ey, 5 * s), "metal", undefined, 1)];
    },
    deco(c, m) {
      const s = muzzleScale(m), x = m.ex + 14 * s;
      dot(c, x, m.ey, 1.4 * s, INK(), false);
      c.beginPath(); c.arc(x, m.ey, 8.5 * s, -2.4, -1.2); c.lineWidth = 0.9; c.strokeStyle = "#b6bec9"; c.stroke();
      c.beginPath(); c.arc(x, m.ey, 8.5 * s, 0.7, 1.9); c.stroke();
    },
  }),
  /** a widening nozzle with a pilot light burning under its lip */
  flamer: () => ({
    shapes: (m) => {
      const s = muzzleScale(m), x = m.ex, h = m.bh;
      return [
        S(rr(x + 3 * s, m.ey + h / 2 + 1.5 * s, 13 * s, 3.2 * s, 1.5), "steel", undefined, 0.6),
        S((c) => { c.moveTo(x + 16 * s, m.ey + h / 2 + 3 * s); c.quadraticCurveTo(x + 23 * s, m.ey + h / 2 + 1 * s, x + 21 * s, m.ey + h / 2 - 3 * s); c.quadraticCurveTo(x + 20 * s, m.ey + h / 2 + 1 * s, x + 16 * s, m.ey + h / 2 + 1.5 * s); c.closePath(); }, "flame", undefined, 0.6),
        S(pl(x - 1, m.ey - h / 2 - 1, x + 16 * s, m.ey - 7.5 * s, x + 16 * s, m.ey + 7.5 * s, x - 1, m.ey + h / 2 + 1), "metal", undefined, 1.2),
        S(rr(x + 15 * s, m.ey - 8.5 * s, 4 * s, 17 * s, 1.5), "trim", undefined, 0.8),
      ];
    },
    deco(c, m, k) {
      const s = muzzleScale(m);
      for (const o of [5, 9, 13]) ln(c, 0.8, shadeOf(k), m.ex + o * s, m.ey - (2 + o * 0.35) * s, m.ex + o * s, m.ey + (2 + o * 0.35) * s);
    },
  }),
  /** a tesla tip: copper windings running out to a ball that throws sparks */
  "coil-tip": (q) => ({
    shapes: (m) => {
      const s = muzzleScale(m), x = m.ex, out: Shape[] = [S(band(m, s), "trim", undefined, 1), S(rr(x, m.ey - 2 * s, 16 * s, 4 * s, 1), "metal", undefined, 0.6)];
      for (let i = 0; i < (q.n ?? 5); i++) out.push(S(rr(x + (2 + i * 3) * s, m.ey - 4.5 * s, 2 * s, 9 * s, 1), "copper", undefined, 0.5));
      out.push(S(el(x + 21 * s, m.ey, 6 * s), "metal", undefined, 1.5));
      return out;
    },
    deco(c, m, k) {
      const s = muzzleScale(m), x = m.ex + 21 * s;
      glint(c, x - 2 * s, m.ey - 2.5 * s, 1.8 * s, 1, k);
      ln(c, 1, pal().brassLight, x + 5 * s, m.ey - 3 * s, x + 9 * s, m.ey - 6 * s, x + 8 * s, m.ey - 2 * s, x + 12 * s, m.ey - 4 * s);
      ln(c, 1, pal().brassLight, x + 4 * s, m.ey + 4 * s, x + 7 * s, m.ey + 8 * s, x + 10 * s, m.ey + 6 * s);
    },
  }),
  /** a feed box with a cartridge belt looping out of it */
  "belt-feed": (q) => {
    const B = (t: number): [number, number] => { const u = 1 - t; return [u * u * 104 + 2 * u * t * 108 + t * t * 128, u * u * 70 + 2 * u * t * 116 + t * t * 92]; };
    return {
      shapes: () => [
        S((c) => { c.moveTo(104, 70); c.quadraticCurveTo(108, 116, 128, 92); }, "leather", 5),
        S(rr(98.5, 57, 17, 15, 2), "metal", undefined, 1.2),
      ],
      deco(c) {
        const n = q.n ?? 9;
        for (let i = 1; i < n; i++) {
          const [x, y] = B(i / n), [x2, y2] = B(i / n + 0.01), a = Math.atan2(y2 - y, x2 - x);
          c.save(); c.translate(x, y); c.rotate(a + Math.PI / 2);
          c.fillStyle = INK(); c.fillRect(-1.6, -4.4, 3.2, 8.8);
          c.fillStyle = pal().brass; c.fillRect(-1, -3.8, 2, 6); c.fillStyle = "#8f949e"; c.fillRect(-1, 2.2, 2, 1.4);
          c.restore();
        }
        ln(c, 0.8, "#2b303a", 101, 64, 113, 64);
      },
    };
  },
  /** a caged glass canister with a glowing core: a magazine */
  "core-canister": (q) => ({
    shapes: () => [
      S(rr(100.5, 60, 13, 33, 3), "glass", undefined, 1),
      S(el(107, 76.5, 4.4, 9.5), q.glow ?? "flame", undefined, 1),
      S((c) => { c.moveTo(101, 61); c.lineTo(101, 92); }, "metal", 1.6), S((c) => { c.moveTo(113, 61); c.lineTo(113, 92); }, "metal", 1.6),
      S(rr(98.5, 57, 17, 5, 1.5), "metal", undefined, 0.8), S(rr(98.5, 91, 17, 5, 1.5), "metal", undefined, 0.8),
    ],
    deco(c) { ln(c, 0.9, "#ffffff", 103.5, 64, 103.5, 70); ln(c, 0.8, "#ffffff", 105.5, 73, 106, 80); },
  }),
  /** the same, small, hung as a charm */
  "core-vial": (q) => ({
    shapes: () => [RING, CHAIN, S(rr(27.5, 123.5, 9, 13.5, 2.5), "glass", undefined, 0.8), S(el(32, 130.2, 2.4, 4.4), q.glow ?? "ice", undefined, 0.6),
      S(rr(28, 121, 8, 3, 1), "metal", undefined, 0.4), S(rr(28, 136.5, 8, 3, 1), "metal", undefined, 0.4)],
    deco(c) { ln(c, 0.7, "#ffffff", 29.3, 126, 29.3, 129); },
  }),
  /** a little drone perched on the rail: skids, a body with one eye, two rotors */
  drone: () => ({
    shapes: () => [
      S(pl(87, 35, 89, 35, 91, 30, 99, 30, 101, 35, 103, 35, 100, 28.5, 90, 28.5), "steel", undefined, 0.5),
      S(rr(94, 13.5, 2, 6, 0.8), "steel", undefined, 0.4),
      S(rr(80, 13, 30, 2.2, 1), "steel", undefined, 0.5),
      S(el(81.5, 12.2, 6.5, 1.3), "dark"), S(el(108.5, 12.2, 6.5, 1.3), "dark"),
      S(el(95, 23.5, 9, 5.5), "metal", undefined, 1.5),
      S(el(100, 23.5, 2.8), "glass", undefined, 0.6),
    ],
    deco(c, _m, k) { dot(c, 100.6, 23.8, 1.2, INK(), false); glint(c, 90.5, 20.5, 2.5, 0.9, k); ln(c, 0.8, shadeOf(k), 87, 25.5, 96, 25.5); },
  }),
};

/** the slot each archetype is drawn for */
const KIND_SLOT: Record<string, Slot> = {
  "flare-barrel": "barrel",
  "long-barrel": "barrel",
  "twin-barrel": "barrel",
  "sickle-barrel": "barrel",
  "pipe-cluster": "barrel",
  "fan-hammer": "action",
  "spur-trio": "action",
  "spring-housing": "action",
  "flywheel": "action",
  "gear-train": "action",
  "drum-mag": "magazine",
  "bomb-mag": "magazine",
  "window-mag": "magazine",
  "fin-block": "magazine",
  "feather-clip": "magazine",
  "flame-tip": "round",
  "crystal-tip": "round",
  "bolt-tip": "round",
  "seed-tip": "round",
  "glass-tip": "round",
  "crown": "muzzle",
  "bellows": "muzzle",
  "flute": "muzzle",
  "bulb": "muzzle",
  "prongs": "muzzle",
  "bead": "sight",
  "lens-trio": "sight",
  "lantern": "sight",
  "scope": "sight",
  "leaf": "sight",
  "backstrap": "grip",
  "stock": "grip",
  "knuckle-bow": "grip",
  "anchor": "grip",
  "wrapped": "grip",
  "bell": "charm",
  "watch": "charm",
  "teardrop": "charm",
  "coin": "charm",
  "horseshoe": "charm",
  "coil-barrel": "barrel", "rocket-pod": "barrel", "capacitor-bank": "barrel",
  "saw-disc": "muzzle", flamer: "muzzle", "coil-tip": "muzzle",
  "belt-feed": "magazine", "core-canister": "magazine", "core-vial": "charm", drone: "sight",
};
/** how far an archetype reaches past the plain pistol: TOP/BOT (gun units), x0/x1 (absolute), muzzle len and span */
interface Ext { top?: number; bot?: number; x0?: number; x1?: number; len?: number; span?: (m: Mouth, s: number) => number }
const KIND_EXT: Record<string, Ext> = {
  "fan-hammer": { top: 21.5 }, "spring-housing": { top: 22.5 }, "gear-train": { top: 19.5 }, bead: { top: 14 }, "lens-trio": { top: 19.5 },
  lantern: { top: 20 }, scope: { top: 18 }, leaf: { top: 8.5 }, drone: { top: 9.5 },
  bell: { bot: 141 }, watch: { bot: 143 }, teardrop: { bot: 142 }, coin: { bot: 138 }, horseshoe: { bot: 145 }, "core-vial": { bot: 141 },
  anchor: { bot: 136.5 }, wrapped: { bot: 121, x0: 14 }, stock: { x0: -47 }, "drum-mag": { bot: 100 }, "feather-clip": { bot: 121, x1: 143 },
  "sickle-barrel": { x1: 176 }, "rocket-pod": { top: 20 }, "capacitor-bank": { top: 24 }, "belt-feed": { bot: 112, x1: 133 },
  crown: { len: 13, span: (m, s) => m.bh / 2 + 8.5 * s }, bellows: { len: 25, span: (m, s) => m.bh / 2 + 9 * s }, flute: { len: 32 },
  bulb: { len: 23, span: (m, s) => Math.max(m.bh / 2 + 2.5 * s, 15.5 * s + 4.5) }, prongs: { len: 30, span: (m, s) => m.bh / 2 + 6 * s },
  "saw-disc": { len: 28, span: (_m, s) => 14 * s + 1 }, flamer: { len: 20, span: (m, s) => Math.max(8.5 * s, m.bh / 2 + 5 * s) },
  "coil-tip": { len: 28, span: (m, s) => Math.max(m.bh / 2 + 2.5 * s, 8 * s) },
};

/**
 * Each part's look: an archetype (kind), its params and an accent tone for its trim. Re-skinning the roster is an
 * edit here. Ids missing from this table still draw: a slot's archetype is picked from the id's hash.
 */
export const LOOKS: Record<string, { kind: string; q?: Q; accent?: Tone }> = {
  "scattermouth": { kind: "flare-barrel" },
  "longbore": { kind: "long-barrel" },
  "twinned-barrel": { kind: "twin-barrel" },
  "hookbore": { kind: "sickle-barrel" },
  "organ-pipes": { kind: "pipe-cluster" },
  "fan-hammer": { kind: "fan-hammer" },
  "three-tap": { kind: "spur-trio" },
  "slow-hand": { kind: "spring-housing" },
  "heartbeat-action": { kind: "flywheel" },
  "walking-sear": { kind: "gear-train" },
  "drum": { kind: "drum-mag" },
  "thrown-mag": { kind: "bomb-mag" },
  "last-word": { kind: "window-mag" },
  "slag-feeder": { kind: "fin-block" },
  "magpie-clip": { kind: "feather-clip" },
  "cinder-rounds": { kind: "flame-tip" },
  "rime-rounds": { kind: "crystal-tip" },
  "galvanic-rounds": { kind: "bolt-tip" },
  "seedshot": { kind: "seed-tip" },
  "hollow-glass": { kind: "glass-tip" },
  "ricochet-crown": { kind: "crown" },
  "bellows": { kind: "bellows" },
  "whistler": { kind: "flute" },
  "blast-cap": { kind: "bulb" },
  "lingerer": { kind: "prongs" },
  "bead-of-calm": { kind: "bead" },
  "crowd-reader": { kind: "lens-trio" },
  "soot-mark": { kind: "lantern" },
  "notch-sight": { kind: "scope" },
  "executioners-leaf": { kind: "leaf" },
  "slide-grip": { kind: "backstrap" },
  "kicker-stock": { kind: "stock" },
  "knuckle-guard": { kind: "knuckle-bow" },
  "anchor-grip": { kind: "anchor" },
  "smiths-glove": { kind: "wrapped" },
  "bell-charm": { kind: "bell" },
  "second-hand": { kind: "watch" },
  "glass-charm": { kind: "teardrop" },
  "grudge-token": { kind: "coin" },
  "lodestone": { kind: "horseshoe" },
};
/** every archetype, with its slot (the gun sheet draws them all) */
export const ARCHETYPES: readonly { kind: string; slot: Slot }[] = Object.entries(KIND_SLOT).map(([kind, slot]) => ({ kind, slot }));

function hash(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
const artCache = new Map<string, Art>();
/** the kind drawn for an id in a slot: its look, or for an unknown id a stable pick among the slot's archetypes */
function kindOf(slot: Slot, id: string): { kind: string; q: Q; accent?: Tone } | null {
  if (id.startsWith("kind:")) { const kind = id.slice(5); return KIND_SLOT[kind] === slot ? { kind, q: {} } : null; }
  const look = LOOKS[id];
  if (look && KIND_SLOT[look.kind] === slot) return { kind: look.kind, q: look.q ?? {}, accent: look.accent };
  const part = PART_BY_ID[id];
  if (part && part.slot !== slot) return null;
  const pool = ARCHETYPES.filter((a) => a.slot === slot);
  return pool.length ? { kind: pool[hash(id) % pool.length]!.kind, q: {} } : null;
}
function makeArt(kind: string, q: Q): Art | undefined {
  const key = `${kind}|${JSON.stringify(q)}`;
  let art = artCache.get(key);
  if (!art) {
    art = KIND_ART[kind] ?? KIND_MAKE[kind]?.(q);
    if (art) artCache.set(key, art);
  }
  return art;
}
function extOf(slot: Slot, id: PartId | null | undefined): Ext {
  const k = id ? kindOf(slot, id) : null;
  return (k && KIND_EXT[k.kind]) || {};
}
function accentOf(slot: Slot, id: PartId | null | undefined): Tone | undefined { return id ? kindOf(slot, id)?.accent : undefined; }

/** the art for what sits in `slot` (a part id, "kind:<archetype>", or the plain part for null) */
function artOf(slot: Slot, id: PartId | null | undefined): Art {
  if (!id) return PLAIN[slot];
  const k = kindOf(slot, id);
  return (k && makeArt(k.kind, k.q)) || PLAIN[slot];
}
/** true when the id has its own entry in LOOKS (false: it is drawn from a hashed fallback) */
export function hasArt(id: PartId): boolean { const l = LOOKS[id]; return !!l && !!(KIND_ART[l.kind] ?? KIND_MAKE[l.kind]); }

function mouthOf(parts: GunParts): Mouth { return artOf("barrel", parts.barrel).mouth ?? PLAIN_MOUTH; }

/** slots drawn scaled about a point (the cartridge window reads better a size up) */
const SLOT_XF: Partial<Record<Slot, [number, number, number]>> = { round: [54, 48.5, 1.25] };
function slotXf(c: CanvasTransform, slot: Slot): void {
  const xf = SLOT_XF[slot];
  if (xf) { c.translate(xf[0], xf[1]); c.scale(xf[2], xf[2]); c.translate(-xf[0], -xf[1]); }
}
function slotMatrix(slot: Slot): DOMMatrix | undefined {
  const xf = SLOT_XF[slot];
  return xf ? new DOMMatrix().translate(xf[0], xf[1]).scale(xf[2]).translate(-xf[0], -xf[1]) : undefined;
}

function drawPart(c: Ctx, slot: Slot, id: PartId | null | undefined, m: Mouth, k: Look): void {
  c.save();
  slotXf(c, slot);
  drawPartRaw(c, slot, id, m, k);
  c.restore();
}
function drawPartRaw(c: Ctx, slot: Slot, id: PartId | null | undefined, m: Mouth, k0: Look): void {
  const art = artOf(slot, id);
  const accent = accentOf(slot, id);
  const k = accent ? { ...k0, accent } : k0;
  for (const s of art.shapes(m)) celShape(c, s, k);
  if (k.sil || !art.deco) { /* nothing */ } else art.deco(c, m, k);
  if (!k.sil && id && art.star && PART_BY_ID[id]?.rarity === "signed") { const [x, y] = art.star(m); makerStar(c, x, y); }
}

/** back to front */
const ORDER: readonly Slot[] = ["grip", "magazine", "barrel", "action", "round", "sight", "muzzle", "charm"];
const UNDER_BODY: ReadonlySet<Slot> = new Set(["grip", "magazine", "barrel"]);

/** where each slot is, in gun units (labels, pickers, sparks) */
function slotPoint(slot: Slot, m: Mouth): [number, number] {
  switch (slot) {
    case "barrel": return [(111 + m.ex) / 2, m.ey];
    case "muzzle": return [m.ex + 4, m.ey];
    case "action": return [36, 33];
    case "magazine": return [106, 78];
    case "round": return [76, 48.5];
    case "sight": return [96, 31];
    case "grip": return [53, 86];
    case "charm": return [32, 124];
  }
}
/** spatial order, left to right, for arrow keys */
export const SLOT_ORDER: readonly Slot[] = ["grip", "charm", "action", "round", "sight", "magazine", "barrel", "muzzle"];

// ───────────────────────── one-off pictures ─────────────────────────

interface Frame { x: number; y: number; w: number; h: number }
type Box = [number, number, number, number];
const FULL_BOX: Box = [VX0, VY0, VX1, VY1];
/** the gun-unit box this gun fills (so a short pistol is drawn as big as a long one) */
function gunBox(parts: GunParts): Box {
  const m = mouthOf(parts), s = muzzleScale(m);
  let x0 = 20, x1 = m.ex + 4, y0 = 24, y1 = 118;
  for (const slot of SLOTS) {
    const id = parts[slot];
    if (!id) continue;
    const e = extOf(slot, id);
    if (e.x0 !== undefined) x0 = Math.min(x0, e.x0);
    if (e.x1 !== undefined) x1 = Math.max(x1, e.x1);
    if (e.top !== undefined) y0 = Math.min(y0, e.top);
    if (e.bot !== undefined) y1 = Math.max(y1, e.bot);
  }
  const me = extOf("muzzle", parts.muzzle);
  x1 = Math.max(x1, m.ex + (me.len ?? 2) * s + 2);
  const ms = me.span ? me.span(m, s) : m.bh / 2 + 2.5 * s;
  y0 = Math.min(y0, m.ey - ms - 1); y1 = Math.max(y1, m.ey + ms + 1);
  return [x0, y0, x1, y1];
}
/** fit box b into frame f; "ground": the box's foot sits on the frame's foot (the bench), else centred */
function fitView(f: Frame, pad = 0.04, b: Box = FULL_BOX, ground = false): { k: number; ox: number; oy: number } {
  const bw = b[2] - b[0], bh = b[3] - b[1];
  const k = Math.min((f.w * (1 - pad * 2)) / bw, (f.h * (1 - pad * 2)) / bh);
  const oy = ground ? f.y + f.h - f.h * pad * 0.6 - b[3] * k : f.y + f.h / 2 - (b[1] + bh / 2) * k;
  return { k, ox: f.x + f.w / 2 - (b[0] + bw / 2) * k, oy };
}

function drawWholeGun(c: Ctx, parts: GunParts, ghosts: ReadonlySet<Slot>, opts: { faint?: boolean } = {}): void {
  const m = mouthOf(parts);
  for (const slot of ORDER) {
    if (slot === "action") drawBody(c, { brass: false, sil: false });
    if (ghosts.has(slot) && !parts[slot]) continue;
    const id = parts[slot] ?? null;
    drawPart(c, slot, id, m, { brass: !!id, sil: false });
  }
  if (ghosts.size) {
    for (const slot of ghosts) if (!parts[slot]) ghostOutline(c, slot, m, opts.faint ? 0.35 : 0.7, false, 0);
  }
}

/** a dashed outline of the plain part's shape, straight onto c (still pictures; the live view uses a layer) */
function ghostOutline(c: Ctx, slot: Slot, m: Mouth, alpha: number, hot: boolean, phase: number): void {
  const shapes = artOf(slot, null).shapes(m);
  c.save();
  slotXf(c, slot);
  c.globalAlpha = alpha;
  c.setLineDash([2.6, 2.2]); c.lineDashOffset = phase;
  c.lineWidth = LW * 1.1; c.strokeStyle = hot ? pal().brassLight : pal().mark;
  for (const s of shapes) {
    c.beginPath(); s.p(c);
    if (s.w) { c.lineWidth = s.w + LW; }
    c.stroke();
  }
  c.restore();
}

/** Draw a still gun into a canvas (CSS size × devicePixelRatio). For contact sheets and future screens. */
export function drawGunStill(canvas: HTMLCanvasElement, parts: GunParts, opts: { ghosts?: readonly Slot[]; dpr?: number; fill?: boolean } = {}): void {
  const dpr = opts.dpr ?? Math.min(devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  const c = canvas.getContext("2d")!;
  const v = fitView({ x: 0, y: 0, w, h }, 0.03, opts.fill ? gunBox(parts) : FULL_BOX);
  c.setTransform(dpr * v.k, 0, 0, dpr * v.k, dpr * v.ox, dpr * v.oy);
  drawWholeGun(c, parts, new Set(opts.ghosts ?? []));
}

const thumbCache = new Map<string, HTMLCanvasElement>();
/** One part alone, cropped to its own shape and drawn to fit `canvas`. `sil`: a dim silhouette (not yet stamped). */
export function drawPartThumb(canvas: HTMLCanvasElement, slot: Slot, id: PartId | null, sil = false, dpr = Math.min(devicePixelRatio || 1, 2)): void {
  const key = `${slot}:${id ?? ""}:${sil ? 1 : 0}`;
  let src = thumbCache.get(key);
  if (!src) {
    const K = 4;
    const tmp = document.createElement("canvas");
    tmp.width = VW * K; tmp.height = VH * K;
    const t = tmp.getContext("2d", { willReadFrequently: true })!;
    t.setTransform(K, 0, 0, K, -VX0 * K, -VY0 * K);
    drawPart(t, slot, id, PLAIN_MOUTH, { brass: !!id, sil });
    const data = t.getImageData(0, 0, tmp.width, tmp.height).data;
    let x0 = tmp.width, y0 = tmp.height, x1 = 0, y1 = 0;
    for (let y = 0; y < tmp.height; y++) for (let x = 0; x < tmp.width; x++) {
      if (data[(y * tmp.width + x) * 4 + 3]! > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    src = document.createElement("canvas");
    src.width = Math.max(1, x1 - x0 + 1); src.height = Math.max(1, y1 - y0 + 1);
    src.getContext("2d")!.drawImage(tmp, -x0, -y0);
    thumbCache.set(key, src);
  }
  const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  const c = canvas.getContext("2d")!;
  const s = Math.min((canvas.width * 0.86) / src.width, (canvas.height * 0.86) / src.height, dpr * 0.9);
  const dw = src.width * s, dh = src.height * s;
  c.imageSmoothingQuality = "high";
  c.drawImage(src, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
}

// ───────────────────────── the live view ─────────────────────────

export interface GunArt {
  /** what is fitted, by slot (missing or null = the plain part / an empty slot). Changes animate. */
  setGun(parts: GunParts): void;
  /** empty slots drawn as marching-ants outlines; "faint" for the nothing-stamped-yet look */
  setFittable(slots: readonly Slot[], style?: GhostStyle): void;
  /** a slot highlighted as if hovered (keyboard focus, an open picker) */
  setFocus(slot: Slot | null): void;
  onPick(cb: (slot: Slot) => void): void;
  onHover(cb: (slot: Slot | null) => void): void;
  /** called once per animation frame, after drawing */
  onFrame(cb: () => void): void;
  /** where a slot is, CSS px from the canvas's top left */
  anchor(slot: Slot): { x: number; y: number };
  /** the area of the canvas the gun is fitted into (CSS px); default: all of it */
  setFrame(f: Frame | null, snap?: boolean): void;
  /** the bench line under the gun, CSS px */
  groundY(): number;
  /** the slot under a point (CSS px), or null */
  slotAt(x: number, y: number): Slot | null;
  dispose(): void;
}

interface Anim { kind: "in" | "out"; t: number; id: PartId }
interface Spark { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; w: number }
interface Mote { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; ember: boolean; ph: number }

const DROP = 0.3, POP = 0.34, FLASH = 0.16;

export function createGunArt(canvas: HTMLCanvasElement): GunArt {
  const ctx = canvas.getContext("2d")!;
  const layer = document.createElement("canvas"), L = layer.getContext("2d")!;
  const ghost = document.createElement("canvas"), G = ghost.getContext("2d")!;
  const hit = document.createElement("canvas").getContext("2d")!;

  let parts: GunParts = {};
  let first = true;
  let fittable = new Set<Slot>();
  let style: GhostStyle = "live";
  let hover: Slot | null = null, focus: Slot | null = null;
  let pickCb: ((s: Slot) => void) | null = null, hoverCb: ((s: Slot | null) => void) | null = null, frameCb: (() => void) | null = null;
  let frame: Frame | null = null;
  let cssW = 1, cssH = 1, dpr = 1;
  let view = { k: 1, ox: 0, oy: 0 }, target = view;
  const anims: Partial<Record<Slot, Anim[]>> = {};
  const sparks: Spark[] = [];
  const motes: Mote[] = [];
  const flashes: { x: number; y: number; t: number }[] = [];
  let trauma = 0, time = 0, last = 0, raf = 0, disposed = false;
  let gleamAt = 1.4;

  function resize(): void {
    dpr = Math.min(devicePixelRatio || 1, 2);
    cssW = Math.max(1, canvas.clientWidth); cssH = Math.max(1, canvas.clientHeight);
    const W = Math.round(cssW * dpr), H = Math.round(cssH * dpr);
    for (const cv of [canvas, layer, ghost]) { if (cv.width !== W) cv.width = W; if (cv.height !== H) cv.height = H; }
    target = fitView(frame ?? { x: 0, y: 0, w: cssW, h: cssH }, 0.09, gunBox(parts), true);
  }
  /** ease the view toward the target (the gun re-centres when it grows, or when the frame moves) */
  function ease(dt: number, snap = false): void {
    target = fitView(frame ?? { x: 0, y: 0, w: cssW, h: cssH }, 0.09, gunBox(parts), true);
    const a = snap ? 1 : 1 - Math.exp(-dt * 7);
    view.k += (target.k - view.k) * a; view.ox += (target.ox - view.ox) * a; view.oy += (target.oy - view.oy) * a;
  }
  const ro = new ResizeObserver(() => { resize(); ease(0, true); });
  ro.observe(canvas);
  resize();
  ease(0, true);

  const toGun = (x: number, y: number): [number, number] => [(x - view.ox) / view.k, (y - view.oy) / view.k];

  const pathCache = new Map<string, { p: Path2D; w?: number }[]>();
  function hitPaths(slot: Slot, m: Mouth): { p: Path2D; w?: number }[] {
    const id = parts[slot] ?? null;
    const key = `${slot}:${id ?? ""}:${m.ex},${m.ey},${m.bh}`;
    let list = pathCache.get(key);
    if (!list) {
      const mx = slotMatrix(slot);
      list = artOf(slot, id).shapes(m).map((s) => {
        const raw = new Path2D(); s.p(raw);
        if (!mx) return { p: raw, w: s.w };
        const p = new Path2D(); p.addPath(raw, mx);
        return { p, w: s.w ? s.w * mx.a : undefined };
      });
      pathCache.set(key, list);
    }
    return list;
  }
  const HIT_ORDER: readonly Slot[] = ["charm", "muzzle", "sight", "round", "action", "magazine", "barrel", "grip"];
  function slotAt(x: number, y: number): Slot | null {
    const [gx, gy] = toGun(x, y), m = mouthOf(parts);
    hit.setTransform(1, 0, 0, 1, 0, 0);
    for (const slot of HIT_ORDER) {
      for (const h of hitPaths(slot, m)) {
        hit.lineWidth = (h.w ?? 0) + 4;
        if (h.w ? hit.isPointInStroke(h.p, gx, gy) : (hit.isPointInPath(h.p, gx, gy) || hit.isPointInStroke(h.p, gx, gy))) return slot;
      }
    }
    // generous fallback for small regions: the nearest slot point within reach
    let best: Slot | null = null, bd = 9 * 9;
    for (const slot of SLOTS) {
      const [px, py] = slotPoint(slot, m), d = (px - gx) ** 2 + (py - gy) ** 2;
      if (d < bd) { bd = d; best = slot; }
    }
    return best;
  }

  function onMove(e: PointerEvent): void {
    const r = canvas.getBoundingClientRect();
    const s = slotAt(e.clientX - r.left, e.clientY - r.top);
    if (s !== hover) { hover = s; canvas.style.cursor = s ? "pointer" : ""; hoverCb?.(s); }
  }
  function onLeave(): void { if (hover) { hover = null; canvas.style.cursor = ""; hoverCb?.(null); } }
  function onDown(e: PointerEvent): void {
    if (e.button !== 0) return;
    const r = canvas.getBoundingClientRect();
    const s = slotAt(e.clientX - r.left, e.clientY - r.top);
    if (s) { e.stopPropagation(); pickCb?.(s); }
  }
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("pointerdown", onDown);

  function anchor(slot: Slot): { x: number; y: number } {
    const [x, y] = slotPoint(slot, mouthOf(parts));
    return { x: view.ox + x * view.k, y: view.oy + y * view.k };
  }

  function impact(slot: Slot, big: boolean): void {
    const a = anchor(slot);
    flashes.push({ x: a.x, y: a.y, t: 0 });
    trauma = Math.min(1, trauma + (big ? 0.85 : 0.35));
    const n = big ? 22 : 8;
    const P = pal();
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.6, sp = (big ? 260 : 90) + Math.random() * (big ? 460 : 160);
      sparks.push({
        x: a.x, y: a.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 0, max: 0.25 + Math.random() * 0.4,
        color: big ? (i % 3 === 0 ? "#fff6dc" : i % 3 === 1 ? P.brassLight : P.brass) : "#8a8478", w: big ? 3 + Math.random() * 2 : 2.5,
      });
    }
  }

  function spawnMote(initial: boolean): void {
    const ember = Math.random() < 0.6;
    const f = frame ?? { x: 0, y: 0, w: cssW, h: cssH };
    motes.push({
      x: Math.random() * cssW,
      y: ember ? (initial ? Math.random() * cssH : f.y + f.h + Math.random() * 40) : (initial ? Math.random() * cssH : -10),
      vx: (Math.random() - 0.5) * 10, vy: ember ? -(14 + Math.random() * 30) : 8 + Math.random() * 14,
      life: initial ? Math.random() * 6 : 0, max: 6 + Math.random() * 6, size: ember ? 1.4 + Math.random() * 1.8 : 1.6 + Math.random() * 2.4,
      ember, ph: Math.random() * TAU,
    });
  }
  for (let i = 0; i < 46; i++) spawnMote(true);

  function partOffset(slot: Slot, a: Anim): { dx: number; dy: number; rot: number; alpha: number } {
    if (a.kind === "in") {
      const p = Math.min(1, a.t / DROP), q = (1 - p) * (1 - p);
      let bounce = 0;
      if (a.t > DROP) { const b = Math.min(1, (a.t - DROP) / 0.16); bounce = -2.2 * Math.sin(Math.PI * b); }
      const fromRight = slot === "barrel" || slot === "muzzle";
      const fromBelow = slot === "grip" || slot === "magazine" || slot === "charm";
      return {
        dx: fromRight ? 46 * q : 0,
        dy: (fromRight ? 0 : fromBelow ? 40 * q : -46 * q) + (fromRight ? 0 : bounce),
        rot: 0, alpha: Math.min(1, 0.25 + p * 2),
      };
    }
    const p = Math.min(1, a.t / POP);
    return { dx: 10 * p, dy: -30 * p + 40 * p * p, rot: 0.6 * p, alpha: 1 - p };
  }

  function gunTransform(c: Ctx): void {
    const sway = Math.sin(time * 0.8) * 0.010 + Math.sin(time * 0.37) * 0.006;
    const bob = Math.sin(time * 1.3) * 1.1;
    const breath = 1 + Math.sin(time * 1.3 + 0.6) * 0.004;
    const sh = trauma * trauma * 9;
    const sx = sh * Math.sin(time * 83.1), sy = sh * Math.cos(time * 71.7);
    c.setTransform(dpr, 0, 0, dpr, dpr * sx, dpr * sy);
    c.translate(view.ox, view.oy); c.scale(view.k, view.k);
    const px = 90, py = 70;
    c.translate(px, py + bob); c.rotate(sway); c.scale(breath, breath); c.translate(-px, -py);
  }

  function drawGhostLayer(m: Mouth, phase: number): boolean {
    let any = false;
    G.setTransform(1, 0, 0, 1, 0, 0);
    G.clearRect(0, 0, ghost.width, ghost.height);
    gunTransform(G);
    const P = pal();
    const pass = (under: boolean) => {
      for (const slot of ORDER) {
        if (UNDER_BODY.has(slot) !== under) continue;
        const hot = slot === hover || slot === focus;
        const isGhost = fittable.has(slot) && !parts[slot];
        if (!isGhost && !hot) continue;
        any = true;
        const shapes = artOf(slot, isGhost ? null : parts[slot]).shapes(m);
        const anims_ = anims[slot];
        const inAnim = anims_?.find((a) => a.kind === "in");
        G.save();
        if (inAnim && !isGhost) { const o = partOffset(slot, inAnim); G.translate(o.dx, o.dy); }
        slotXf(G, slot);
        if (isGhost) {
          const faint = style === "faint" && !hot;
          G.setLineDash([2.8, 2.2]); G.lineDashOffset = -phase;
          G.strokeStyle = hot ? P.brassLight : P.mark;
          G.globalAlpha = faint ? 0.42 : hot ? 1 : 0.85;
          for (const s of shapes) { G.beginPath(); s.p(G); G.lineWidth = (s.w ?? 0) + LW * 3; G.stroke(); }
          G.setLineDash([]);
          G.globalAlpha = 1;
          G.globalCompositeOperation = "destination-out";
          for (const s of shapes) { G.beginPath(); s.p(G); if (s.w) { G.lineWidth = s.w; G.stroke(); } else G.fill(); }
          G.globalCompositeOperation = "source-over";
          G.fillStyle = hot ? "rgba(216,169,58,0.28)" : faint ? "rgba(217,210,191,0.04)" : "rgba(217,210,191,0.09)";
          G.strokeStyle = G.fillStyle;
          for (const s of shapes) { G.beginPath(); s.p(G); if (s.w) { G.lineWidth = s.w; G.stroke(); } else G.fill(); }
        } else {
          // a fitted (or plain) part under the pointer: a brass halo outside its ink
          G.strokeStyle = P.brassLight; G.lineJoin = "round";
          for (const s of shapes) { G.beginPath(); s.p(G); G.lineWidth = (s.w ?? 0) + LW * 2 + 3.2; G.stroke(); }
          G.globalCompositeOperation = "destination-out";
          for (const s of shapes) { G.beginPath(); s.p(G); G.lineWidth = (s.w ?? 0) + LW * 2; G.stroke(); if (!s.w) G.fill(); }
          G.globalCompositeOperation = "source-over";
        }
        G.restore();
      }
    };
    pass(true);
    // the body covers the bits of under-body ghosts that tuck into it
    G.globalCompositeOperation = "destination-out";
    G.beginPath(); RECEIVER(G); RAIL(G); G.fill();
    G.globalCompositeOperation = "source-over";
    pass(false);
    return any;
  }

  function draw(): void {
    const P = pal();
    const m = mouthOf(parts);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // soot and embers in the forge light, behind the gun
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const mo of motes) {
      const a = Math.min(1, mo.life / 1.2, (mo.max - mo.life) / 1.5);
      if (a <= 0) continue;
      const flick = mo.ember ? 0.65 + 0.35 * Math.sin(time * 9 + mo.ph) : 1;
      ctx.globalAlpha = a * flick * (mo.ember ? 0.9 : 0.55);
      ctx.fillStyle = mo.ember ? (mo.size > 2.4 ? P.brass : P.brassLight) : "#0e0d0c";
      ctx.save(); ctx.translate(mo.x, mo.y); ctx.rotate(mo.ph + time * 0.7);
      ctx.fillRect(-mo.size / 2, -mo.size / 2, mo.size, mo.size);
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // the flat hard shadow on the bench
    const box = gunBox(parts);
    const fr = frame ?? { x: 0, y: 0, w: cssW, h: cssH };
    const gy = fr.y + fr.h - 3, cx = view.ox + ((box[0] + box[2]) / 2) * view.k;
    ctx.fillStyle = "rgba(8,6,4,0.55)";
    ctx.beginPath(); ctx.ellipse(cx, gy, (box[2] - box[0]) * 0.42 * view.k * (1 - Math.sin(time * 1.3) * 0.01), 3.2 * view.k, 0, 0, TAU); ctx.fill();

    // the gun, on its own layer so the gleam stays on the metal
    L.setTransform(1, 0, 0, 1, 0, 0);
    L.clearRect(0, 0, layer.width, layer.height);
    gunTransform(L);
    for (const slot of ORDER) {
      if (slot === "action") drawBody(L, { brass: false, sil: false });
      const id = parts[slot] ?? null;
      const list = anims[slot];
      const inA = list?.find((a) => a.kind === "in");
      const isGhost = fittable.has(slot) && !id;
      if (id) {
        L.save();
        if (inA) { const o = partOffset(slot, inA); L.globalAlpha = o.alpha; L.translate(o.dx, o.dy); }
        drawPart(L, slot, id, m, { brass: true, sil: false });
        L.restore();
      } else if (!isGhost) {
        drawPart(L, slot, null, m, { brass: false, sil: false });
      }
    }
    // gleam: a hard pale band sweeping the metal now and then
    const g = (time - gleamAt) / 0.9;
    if (g > 0 && g < 1) {
      const x = VX0 - 30 + g * (VW + 80);
      L.globalCompositeOperation = "source-atop";
      L.fillStyle = "rgba(255,246,220,0.30)";
      L.beginPath(); L.moveTo(x, VY0); L.lineTo(x + 9, VY0); L.lineTo(x - 21, VY1); L.lineTo(x - 30, VY1); L.closePath(); L.fill();
      L.beginPath(); L.moveTo(x + 14, VY0); L.lineTo(x + 17, VY0); L.lineTo(x - 13, VY1); L.lineTo(x - 16, VY1); L.closePath(); L.fill();
      L.globalCompositeOperation = "source-over";
    } else if (g >= 1) gleamAt = time + 4 + Math.random() * 3;

    // parts popping off, over everything
    for (const slot of ORDER) {
      for (const a of anims[slot] ?? []) {
        if (a.kind !== "out") continue;
        const o = partOffset(slot, a), [px, py] = slotPoint(slot, m);
        L.save(); L.globalAlpha = o.alpha;
        L.translate(px + o.dx, py + o.dy); L.rotate(o.rot); L.translate(-px, -py);
        drawPart(L, slot, a.id, m, { brass: true, sil: false });
        L.restore();
      }
    }
    if (drawGhostLayer(m, time * 7)) { L.setTransform(1, 0, 0, 1, 0, 0); L.drawImage(ghost, 0, 0); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(layer, 0, 0);

    // hammer-strike flashes and sparks
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const f of flashes) {
      const p = f.t / FLASH, r = (34 + 40 * p) * (view.k / 3.4);
      ctx.fillStyle = p < 0.4 ? "#fff8e4" : P.brassLight;
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU + 0.2, rad = i & 1 ? r * 0.3 : r * (i % 4 === 0 ? 1 : 0.65);
        if (i === 0) ctx.moveTo(f.x + Math.cos(a) * rad, f.y + Math.sin(a) * rad); else ctx.lineTo(f.x + Math.cos(a) * rad, f.y + Math.sin(a) * rad);
      }
      ctx.closePath(); ctx.lineWidth = 3; ctx.strokeStyle = P.ink; ctx.stroke(); ctx.fill();
      ctx.beginPath(); ctx.ellipse(f.x, f.y, r * 1.6 * (0.6 + p), r * 1.6 * (0.6 + p), 0, 0, TAU);
      ctx.lineWidth = 3 * (1 - p); ctx.strokeStyle = P.brassLight; ctx.stroke();
    }
    ctx.lineCap = "round";
    for (const s of sparks) {
      ctx.globalAlpha = Math.min(1, (s.max - s.life) / 0.12);
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.04, s.y - s.vy * 0.04);
      ctx.lineWidth = s.w; ctx.strokeStyle = s.color; ctx.stroke();
    }
    ctx.globalAlpha = 1;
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
    for (let i = motes.length - 1; i >= 0; i--) {
      const mo = motes[i]!;
      mo.life += dt; mo.x += (mo.vx + Math.sin(time * 0.9 + mo.ph) * 8) * dt; mo.y += mo.vy * dt;
      if (mo.life > mo.max || mo.y < -20 || mo.y > cssH + 60) { motes.splice(i, 1); spawnMote(false); }
    }
  }

  function loop(now: number): void {
    if (disposed) return;
    if (!canvas.isConnected) { raf = 0; return; } // the screen closed: stop until reattached
    // window.__gunArtTimeScale: a dev hook to slow the animation for screenshots
    const dt = (last ? Math.min(0.05, (now - last) / 1000) : 1 / 60) * ((globalThis as { __gunArtTimeScale?: number }).__gunArtTimeScale ?? 1);
    last = now;
    step(dt);
    draw();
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
      if (first) ease(0, true);
      first = false;
      kick();
    },
    setFittable(slots, st = "live") { fittable = new Set(slots); style = st; },
    setFocus(s) { focus = s; },
    onPick(cb) { pickCb = cb; },
    onHover(cb) { hoverCb = cb; },
    onFrame(cb) { frameCb = cb; },
    anchor,
    setFrame(f, snap = false) { frame = f; resize(); if (snap) ease(0, true); },
    groundY: () => (frame ? frame.y + frame.h : cssH),
    slotAt,
    dispose() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      ro.disconnect();
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("pointerdown", onDown);
    },
  };
}
