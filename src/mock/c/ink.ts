// Style mock C, "Pop-print cel": the drawing kit. Everything is procedural Canvas2D.
// Rules live here: wobbly hand-built paths, a heavy ink line on the shadow side, a colour plate
// printed slightly out of register, an overprinted shadow crescent (flat or halftone) and a rim.

export const PAL = {
  paper: "#f8eeda",
  paper2: "#efdfbf",
  kraft: "#d9b98a",
  ink: "#1a1530",
  soot: "#2b2350",
  red: "#e8322a",
  cobalt: "#2348d9",
  sky: "#8fb4ff",
  sun: "#ffc41f",
  orange: "#f5871f",
  pink: "#ff4d97",
  blush: "#ffb3cf",
  mint: "#35d3a4",
  mintPale: "#b9efdc",
  white: "#fffdf6",
  skin: "#ffd8b5",
};

export let g: CanvasRenderingContext2D;
export let T = 0;
/** Line-boil frame: jitter is re-rolled a few times a second, not every frame. */
export let BOIL = 0;
/** Device pixels per virtual unit. */
export let SCALE = 1;
/** Colour-plate misregistration, in virtual units. */
export const MIS = { x: -1.7, y: 1.3 };

export function setCtx(c: CanvasRenderingContext2D, scale: number): void {
  g = c;
  SCALE = scale;
}
export function setTime(t: number): void {
  T = t;
  BOIL = Math.floor(t * 6) % 3;
}

/** Draw into an offscreen layer once (no boil); the frame loop then blits it. */
export function bake(w: number, h: number, fn: () => void): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.ceil(w * SCALE);
  c.height = Math.ceil(h * SCALE);
  const prev = g;
  const pb = BOIL;
  g = c.getContext("2d")!;
  g.scale(SCALE, SCALE);
  BOIL = 0;
  fn();
  g = prev;
  BOIL = pb;
  return c;
}

export function h(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}
const jit = (seed: number, i: number, amp: number): number => (h(seed * 13.7 + i * 31.3 + BOIL * 977.1) - 0.5) * 2 * amp;

export type ShapeOpt = { seed?: number; amp?: number; sharp?: boolean; open?: boolean };

/** A closed (or open) path through flat [x,y,...] points: a smooth spline, or `sharp` straight edges; jittered. */
export function blob(p: number[], o: ShapeOpt = {}): Path2D {
  const seed = o.seed ?? p[0]! * 3.1 + p[1]! * 7.7 + p.length;
  const amp = o.amp ?? 1.2;
  const n = p.length / 2;
  const q: number[] = [];
  for (let i = 0; i < n; i++) q.push(p[i * 2]! + jit(seed, i * 2, amp), p[i * 2 + 1]! + jit(seed, i * 2 + 1, amp));
  const path = new Path2D();
  const X = (i: number): number => (o.open ? q[Math.max(0, Math.min(n - 1, i)) * 2]! : q[(((i % n) + n) % n) * 2]!);
  const Y = (i: number): number => (o.open ? q[Math.max(0, Math.min(n - 1, i)) * 2 + 1]! : q[(((i % n) + n) % n) * 2 + 1]!);
  path.moveTo(q[0]!, q[1]!);
  const segs = o.open ? n - 1 : n;
  for (let i = 0; i < segs; i++) {
    if (o.sharp) path.lineTo(X(i + 1), Y(i + 1));
    else
      path.bezierCurveTo(
        X(i) + (X(i + 1) - X(i - 1)) / 6, Y(i) + (Y(i + 1) - Y(i - 1)) / 6,
        X(i + 1) - (X(i + 2) - X(i)) / 6, Y(i + 1) - (Y(i + 2) - Y(i)) / 6,
        X(i + 1), Y(i + 1),
      );
  }
  if (!o.open) path.closePath();
  return path;
}

export function oval(x: number, y: number, rx: number, ry: number, o: ShapeOpt & { rot?: number; n?: number } = {}): Path2D {
  const n = o.n ?? 8;
  const p: number[] = [];
  const c = Math.cos(o.rot ?? 0);
  const s = Math.sin(o.rot ?? 0);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const px = Math.cos(a) * rx;
    const py = Math.sin(a) * ry;
    p.push(x + px * c - py * s, y + px * s + py * c);
  }
  return blob(p, { seed: o.seed ?? x * 1.3 + y * 2.9 + rx, amp: o.amp ?? Math.min(1.4, Math.min(rx, ry) * 0.08) });
}

/** A hand-cut rectangle: straight-ish edges that bow a little, optional chamfered corners. */
export function box(x: number, y: number, w: number, hh: number, o: ShapeOpt & { r?: number } = {}): Path2D {
  const r = Math.min(o.r ?? 0, w / 2, hh / 2);
  const p = r > 0
    ? [x + r, y, x + w / 2, y, x + w - r, y, x + w, y + r, x + w, y + hh / 2, x + w, y + hh - r, x + w - r, y + hh, x + w / 2, y + hh, x + r, y + hh, x, y + hh - r, x, y + hh / 2, x, y + r]
    : [x, y, x + w / 2, y, x + w, y, x + w, y + hh / 2, x + w, y + hh, x + w / 2, y + hh, x, y + hh, x, y + hh / 2];
  return blob(p, { sharp: true, seed: o.seed ?? x * 1.7 + y * 3.3 + w, amp: o.amp ?? 0.9 });
}

/** A star / impact burst. */
export function star(x: number, y: number, r1: number, r2: number, n: number, o: ShapeOpt & { rot?: number } = {}): Path2D {
  const p: number[] = [];
  const seed = o.seed ?? x + y * 3 + r1;
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 + (o.rot ?? 0);
    const r = (i % 2 ? r2 : r1) * (0.82 + h(seed + i * 5.1) * 0.36);
    p.push(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  return blob(p, { sharp: true, seed, amp: o.amp ?? 1 });
}

/** A paint splat: lumpy body plus satellite drops. */
export function splat(x: number, y: number, r: number, col: string, seed: number, o: { ink?: boolean; alpha?: number } = {}): void {
  const p: number[] = [];
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (0.55 + h(seed + i * 3.7) * 0.7 + (i % 3 === 0 ? 0.35 : 0));
    p.push(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.8);
  }
  g.save();
  g.globalAlpha = o.alpha ?? 1;
  const b = blob(p, { seed, amp: 0 });
  if (o.ink) cel(b, col, { lw: 2.2, d: r * 0.18, hv: 1.5 });
  else {
    g.fillStyle = col;
    g.fill(b);
  }
  for (let i = 0; i < 7; i++) {
    const a = h(seed + i * 9.1) * Math.PI * 2;
    const d = r * (1.3 + h(seed + i * 4.3) * 1.1);
    const rr = r * (0.07 + h(seed + i * 2.1) * 0.13);
    const dp = oval(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, rr * 1.3, rr, { rot: a, amp: 0 });
    g.fillStyle = col;
    g.fill(dp);
    if (o.ink) {
      g.strokeStyle = PAL.ink;
      g.lineWidth = 1.6;
      g.stroke(dp);
    }
  }
  g.restore();
}

// --- screentones -------------------------------------------------------------------------------

const pats = new Map<string, CanvasPattern>();
/** Halftone dots on a 45° grid. `r` is the dot radius as a share of the cell. */
export function dots(col: string, size = 6, r = 0.3): CanvasPattern {
  const key = `d${col}${size}${r}`;
  let p = pats.get(key);
  if (!p) {
    const k = 4;
    const c = document.createElement("canvas");
    c.width = c.height = size * k;
    const x = c.getContext("2d")!;
    x.fillStyle = col;
    for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]] as const) {
      x.beginPath();
      x.arc(cx * size * k, cy * size * k, r * size * k, 0, 7);
      x.fill();
    }
    p = g.createPattern(c, "repeat")!;
    p.setTransform(new DOMMatrix().scale(1 / k));
    pats.set(key, p);
  }
  return p;
}
/** Diagonal line screentone. */
export function hatch(col: string, size = 6, w = 0.3): CanvasPattern {
  const key = `h${col}${size}${w}`;
  let p = pats.get(key);
  if (!p) {
    const k = 4;
    const c = document.createElement("canvas");
    c.width = c.height = size * k;
    const x = c.getContext("2d")!;
    x.strokeStyle = col;
    x.lineWidth = w * size * k;
    for (const o of [-1, 0, 1]) {
      x.beginPath();
      x.moveTo(o * size * k - 2, size * k + 2);
      x.lineTo((o + 1) * size * k + 2, -2);
      x.stroke();
    }
    p = g.createPattern(c, "repeat")!;
    p.setTransform(new DOMMatrix().scale(1 / k));
    pats.set(key, p);
  }
  return p;
}

/** A graded halftone field: dot radius follows `f(x,y)` in 0..1. For baked backgrounds only. */
export function tone(x0: number, y0: number, w: number, hh: number, col: string, size: number, f: (x: number, y: number) => number): void {
  g.fillStyle = col;
  g.beginPath();
  let row = 0;
  for (let y = y0; y < y0 + hh + size; y += size / 2, row++) {
    for (let x = x0 + (row % 2 ? size / 2 : 0); x < x0 + w + size; x += size) {
      const v = f(x, y);
      if (v <= 0.03) continue;
      const r = Math.min(0.72, Math.sqrt(v) * 0.6) * size * 0.5 * 1.35;
      g.moveTo(x + r, y);
      g.arc(x, y, r, 0, 7);
    }
  }
  g.fill();
}

// --- the cel fill ------------------------------------------------------------------------------

export type CelOpt = {
  /** ink line width; 0 for no line */
  lw?: number;
  /** shadow crescent depth (0 = none) */
  d?: number;
  /** shadow ink (overprinted with multiply) */
  sh?: string;
  shA?: number;
  /** halftone the shadow instead of a flat overprint */
  ht?: boolean | number;
  /** rim-light colour and width on the lit side */
  rim?: string;
  rimW?: number;
  /** extra ink weight on the shadow side */
  hv?: number;
  ink?: string;
  /** skip misregistration */
  reg?: boolean;
};

const BIG = 9000;
const mixed = new Map<string, string>();
/** `base` overprinted with `inkCol` at `a`: a multiply, computed once per pair. */
export function over(base: string, inkCol: string, a: number): string {
  const key = base + inkCol + a;
  let c = mixed.get(key);
  if (!c) {
    const ch = (hex: string, i: number): number => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
    c = "#";
    for (let i = 0; i < 3; i++) {
      const b = ch(base, i);
      const v = Math.round(b + ((b * ch(inkCol, i)) / 255 - b) * a);
      c += v.toString(16).padStart(2, "0");
    }
    mixed.set(key, c);
  }
  return c;
}
function minus(p: Path2D, dx: number, dy: number): Path2D {
  const q = new Path2D();
  q.rect(-BIG, -BIG, BIG * 2, BIG * 2);
  q.addPath(p, new DOMMatrix().translate(dx, dy));
  return q;
}

export function cel(p: Path2D, fill: string | CanvasPattern | null, o: CelOpt = {}): void {
  const lw = o.lw ?? 3;
  const ink = o.ink ?? PAL.ink;
  if (fill) {
    g.save();
    if (!o.reg) g.translate(MIS.x, MIS.y);
    g.fillStyle = fill;
    g.fill(p);
    const d = o.d ?? 0;
    if (d > 0 || o.rim) {
      g.clip(p);
      if (d > 0) {
        // the shadow plate "overprints": its colour is base × shadow ink, worked out here, not blended
        const sh = o.sh ?? PAL.cobalt;
        const col = typeof fill === "string" ? over(fill, sh, o.shA ?? (o.ht ? 0.9 : 0.5)) : sh;
        g.fillStyle = o.ht ? dots(col, typeof o.ht === "number" ? o.ht : 5, 0.34) : col;
        g.fill(minus(p, -d * 0.75, -d), "evenodd");
      }
      if (o.rim) {
        const r = o.rimW ?? 3;
        g.fillStyle = o.rim;
        g.fill(minus(p, r, r * 1.2), "evenodd");
      }
    }
    g.restore();
  }
  if (lw > 0) {
    const hv = o.hv ?? lw * 0.7;
    if (hv > 0) {
      g.save();
      const out = new Path2D();
      out.rect(-BIG, -BIG, BIG * 2, BIG * 2);
      out.addPath(p);
      g.clip(out, "evenodd");
      g.translate(hv * 0.8, hv);
      g.fillStyle = ink;
      g.fill(p);
      g.restore();
    }
    g.strokeStyle = ink;
    g.lineWidth = lw;
    g.lineJoin = "round";
    g.lineCap = "round";
    g.stroke(p);
  }
}

/** Run `fn` clipped to a path (on the colour plate, so it shares the misregistration). */
export function inside(p: Path2D, fn: () => void, reg = false): void {
  g.save();
  if (!reg) g.translate(MIS.x, MIS.y);
  g.clip(p);
  fn();
  g.restore();
}

// --- the tapered ink stroke --------------------------------------------------------------------

export type StrokeOpt = { col?: string; taper?: "both" | "end" | "start" | "none"; seed?: number; amp?: number; min?: number };

/** A brush stroke through flat [x,y,...] points: smooth, tapered, a little wobbly, filled as a polygon. */
export function ink(p: number[], w: number, o: StrokeOpt = {}): void {
  const n = p.length / 2;
  if (n < 2) return;
  const seed = o.seed ?? p[0]! * 5.3 + p[1]! * 1.9 + p[2]!;
  const amp = o.amp ?? 0.7;
  const X = (i: number): number => p[Math.max(0, Math.min(n - 1, i)) * 2]! + jit(seed, i * 2, amp);
  const Y = (i: number): number => p[Math.max(0, Math.min(n - 1, i)) * 2 + 1]! + jit(seed, i * 2 + 1, amp);
  const pts: number[] = [];
  const K = 7;
  for (let i = 0; i < n - 1; i++) {
    for (let k = 0; k < K; k++) {
      const t = k / K;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number): number =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      pts.push(f(X(i - 1), X(i), X(i + 1), X(i + 2)), f(Y(i - 1), Y(i), Y(i + 1), Y(i + 2)));
    }
  }
  pts.push(X(n - 1), Y(n - 1));
  const m = pts.length / 2;
  const L: number[] = [];
  const R: number[] = [];
  const taper = o.taper ?? "both";
  const min = o.min ?? 0.12;
  for (let i = 0; i < m; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(m - 1, i + 1);
    let nx = -(pts[b * 2 + 1]! - pts[a * 2 + 1]!);
    let ny = pts[b * 2]! - pts[a * 2]!;
    const len = Math.hypot(nx, ny) || 1;
    nx /= len;
    ny /= len;
    const t = i / (m - 1);
    let k = 1;
    if (taper === "both") k = Math.pow(Math.sin(Math.PI * t), 0.55);
    else if (taper === "end") k = Math.pow(1 - t, 0.6);
    else if (taper === "start") k = Math.pow(t, 0.6);
    k = (min + (1 - min) * k) * (0.88 + h(seed + i * 0.37) * 0.24);
    const hw = (w * k) / 2;
    L.push(pts[i * 2]! + nx * hw, pts[i * 2 + 1]! + ny * hw);
    R.push(pts[i * 2]! - nx * hw, pts[i * 2 + 1]! - ny * hw);
  }
  g.beginPath();
  g.moveTo(L[0]!, L[1]!);
  for (let i = 1; i < m; i++) g.lineTo(L[i * 2]!, L[i * 2 + 1]!);
  for (let i = m - 1; i >= 0; i--) g.lineTo(R[i * 2]!, R[i * 2 + 1]!);
  g.closePath();
  g.fillStyle = o.col ?? PAL.ink;
  g.fill();
}

/** The crisp highlight: a short white tapered dash plus a dot. */
export function glint(x: number, y: number, len: number, rot = -0.6, col = PAL.white): void {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  ink([x - c * len * 0.5, y - s * len * 0.5, x, y - 1, x + c * len * 0.5, y + s * len * 0.5], Math.max(2, len * 0.28), { col, amp: 0.2 });
  g.fillStyle = col;
  g.beginPath();
  g.arc(x + c * len * 0.85, y + s * len * 0.85, Math.max(1, len * 0.11), 0, 7);
  g.fill();
}

// --- hand lettering: a stroke alphabet drawn with a fat round marker ----------------------------

// Glyphs on a 4×6 grid (y down). `|` separates strokes, a leading `~` makes a stroke a smooth curve.
const GLYPHS: Record<string, string> = {
  A: "0,6 2,0 4,6|0.9,4 3.1,4",
  B: "0,0 0,6|~0,0 2.4,0 3.5,1.4 2.4,2.9 0,3|~0,3 2.8,3.1 4,4.5 2.8,6 0,6",
  C: "~4,1.2 2.8,0 1.2,0 0,1.8 0,4.2 1.2,6 2.8,6 4,4.8",
  D: "0,0 0,6|~0,0 2.4,0 4,1.8 4,4.2 2.4,6 0,6",
  E: "4,0 0,0 0,6 4,6|0,3 3,3",
  F: "4,0 0,0 0,6|0,3 3,3",
  G: "~4,1.2 2.8,0 1.2,0 0,1.8 0,4.2 1.2,6 2.8,6 4,4.8|4,4.8 4,3.2 2.2,3.2",
  H: "0,0 0,6|4,0 4,6|0,3 4,3",
  I: "0.5,0 0.5,6",
  J: "~3,0 3,4.5 2.2,6 0.8,6 0,4.6",
  K: "0,0 0,6|4,0 0,3.4|1.4,2.4 4,6",
  L: "0,0 0,6 3.6,6",
  M: "0,6 0,0 2.5,3.6 5,0 5,6",
  N: "0,6 0,0 4,6 4,0",
  O: "~2,0 0.6,0.8 0,3 0.6,5.2 2,6 3.4,5.2 4,3 3.4,0.8 2,0",
  P: "0,6 0,0|~0,0 2.6,0 3.8,1.6 2.6,3.3 0,3.3",
  Q: "~2,0 0.6,0.8 0,3 0.6,5.2 2,6 3.4,5.2 4,3 3.4,0.8 2,0|2.6,4.4 4.2,6.4",
  R: "0,6 0,0|~0,0 2.6,0 3.8,1.6 2.6,3.3 0,3.3|1.8,3.3 4,6",
  S: "~3.8,1 2.6,0 1,0.2 0.3,1.5 1.2,2.7 2.8,3.3 3.8,4.5 3,5.8 1.4,6 0.1,5",
  T: "0,0 4,0|2,0 2,6",
  U: "~0,0 0,4.4 1,6 3,6 4,4.4 4,0",
  V: "0,0 2,6 4,0",
  W: "0,0 1.2,6 2.5,2.2 3.8,6 5,0",
  X: "0,0 4,6|4,0 0,6",
  Y: "0,0 2,3 4,0|2,3 2,6",
  Z: "0,0 4,0 0,6 4,6",
  "0": "~2,0 0.5,1 0,3 0.5,5 2,6 3.5,5 4,3 3.5,1 2,0",
  "1": "0.4,1.5 1.8,0 1.8,6|0.4,6 3.2,6",
  "2": "~0.2,1.4 1.2,0.1 2.8,0.1 3.8,1.5 2.8,3.2 0,6|0,6 4,6",
  "3": "~0.2,1 1.4,0 3,0.2 3.6,1.5 2,2.9|~2,2.9 3.8,3.6 3.8,5 2.6,6 1,6 0,5",
  "4": "3,6 3,0 0,4.2 4,4.2",
  "5": "3.8,0 0.6,0 0.3,2.6|~0.3,2.6 2,2.2 3.6,3 3.9,4.5 2.8,5.9 1.2,6 0,5",
  "6": "~3.6,0.6 2,0 0.5,1.5 0,3.8 0.8,5.6 2.2,6 3.6,5.2 3.8,3.8 2.6,2.8 1,3 0.1,4",
  "7": "0,0 4,0 1.4,6",
  "8": "~2,0 0.6,0.7 0.6,2.2 2,3 3.6,3.9 3.6,5.3 2,6 0.4,5.3 0.4,3.9 2,3 3.4,2.2 3.4,0.7 2,0",
  "9": "~0.4,5.4 2,6 3.5,4.5 4,2.2 3.2,0.4 1.8,0 0.4,0.8 0.2,2.2 1.4,3.2 3,3 3.9,2",
  "&": "~4,6 0.9,1.8 1,0.6 2,0 2.9,0.8 2.6,2 0.4,3.8 0.2,5 1.2,6 2.4,5.8 4,3.4",
  "!": "0.6,0 0.5,3.8|0.5,5.9 0.5,6",
  "?": "~0.2,1.2 1.2,0 2.6,0 3.4,1.2 2.8,2.4 1.8,3.2 1.8,4|1.8,5.9 1.8,6",
  ".": "0.5,5.9 0.5,6",
  ",": "0.6,5.6 0.2,6.8",
  ":": "0.5,2 0.5,2.1|0.5,5 0.5,5.1",
  "/": "3,0 0,6",
  "-": "0.3,3.2 2.5,3.2",
  "+": "0.2,3 3.2,3|1.7,1.5 1.7,4.5",
  x: "0.3,2.6 2.7,5.4|2.7,2.6 0.3,5.4",
  "'": "0.5,0 0.3,1.4",
  ">": "0.3,1.2 3,3 0.3,4.8",
  "<": "3,1.2 0.3,3 3,4.8",
  "^": "0.2,4 2,1 3.8,4|2,1 2,6",
  "%": "3.6,0.4 0.4,5.6|0.8,0.8 0.9,0.9|3.2,5 3.3,5.1",
  "#": "1.2,0.5 0.8,5.5|3.2,0.5 2.8,5.5|0,2 4,2|0,4 4,4",
  "(": "~1.8,-0.3 0.4,1.6 0.4,4.4 1.8,6.3",
  ")": "~0.2,-0.3 1.6,1.6 1.6,4.4 0.2,6.3",
};
const WIDTHS: Record<string, number> = {
  I: 1, M: 5, W: 5, "!": 1, ".": 1, ",": 1, ":": 1, "/": 3, "-": 2.8, "+": 3.4, x: 3, "'": 1, " ": 2, "1": 3.4, ">": 3.2, "<": 3.2, "(": 2, ")": 2, L: 3.6, J: 3.2,
};
const parsed = new Map<string, { curve: boolean; pts: number[] }[]>();
function glyph(ch: string): { curve: boolean; pts: number[] }[] {
  let gl = parsed.get(ch);
  if (!gl) {
    const src = GLYPHS[ch] ?? "";
    gl = src
      ? src.split("|").map((s) => {
          const curve = s[0] === "~";
          return { curve, pts: (curve ? s.slice(1) : s).split(/[ ,]/).map(Number) };
        })
      : [];
    parsed.set(ch, gl);
  }
  return gl;
}

export type TextOpt = {
  col?: string | CanvasPattern;
  /** outline colour (drawn as a wider stroke underneath) and its width */
  out?: string;
  ow?: number;
  /** stroke weight as a share of cap height */
  w?: number;
  skew?: number;
  /** per-letter jitter 0..1 */
  jit?: number;
  align?: "left" | "center" | "right";
  /** block shadow colour and offset */
  sh?: string;
  shx?: number;
  shy?: number;
  seed?: number;
  track?: number;
  /** glossy highlight line along each stroke */
  gloss?: string;
  /** darker tone on the shadow side of each stroke */
  tone?: string | CanvasPattern;
  boil?: boolean;
  rot?: number;
};

function fold(s: string): string {
  let out = "";
  for (const ch of s) out += ch === "x" || ch === "×" ? "x" : ch.toUpperCase();
  return out;
}
const wOf = (ch: string): number => WIDTHS[ch] ?? 4;

export function textWidth(s: string, size: number, o: TextOpt = {}): number {
  const u = size / 6;
  const wt = (o.w ?? 0.17) * size;
  const gap = u * 0.85 + wt * 0.95 + (o.track ?? 0);
  let w = 0;
  for (const ch of fold(s)) w += wOf(ch) * u * 0.92 + gap;
  return w - gap;
}

/** Hand-lettered text. `y` is the baseline. Returns the width. */
export function text(s: string, x: number, y: number, size: number, o: TextOpt = {}): number {
  s = fold(s);
  const u = size / 6;
  const wt = (o.w ?? 0.17) * size;
  const gap = u * 0.85 + wt * 0.95 + (o.track ?? 0);
  const skew = o.skew ?? 0.1;
  const jt = o.jit ?? 0.5;
  const seed = (o.seed ?? s.length * 7.3 + s.charCodeAt(0)) + (o.boil ? BOIL * 51.7 : 0);
  const total = textWidth(s, size, o);
  let cx = o.align === "center" ? -total / 2 : o.align === "right" ? -total : 0;
  const path = new Path2D();
  let idx = 0;
  for (const ch of s) {
    idx++;
    const gw = wOf(ch) * u * 0.92;
    const rot = (h(seed + idx * 3.3) - 0.5) * 0.14 * jt;
    const dy = (h(seed + idx * 7.9) - 0.5) * size * 0.1 * jt;
    const sc = 1 + (h(seed + idx * 1.7) - 0.5) * 0.1 * jt;
    const c = Math.cos(rot);
    const sn = Math.sin(rot);
    const tx = (gx: number, gy: number, k: number): [number, number] => {
      let px = gx * u * 0.92 * sc - gw / 2;
      let py = (gy - 6) * u * sc;
      px += -py * skew;
      px += (h(seed + idx * 11.1 + k * 4.7) - 0.5) * u * 0.34 * jt;
      py += (h(seed + idx * 5.3 + k * 9.1) - 0.5) * u * 0.34 * jt;
      return [cx + gw / 2 + px * c - py * sn, dy + px * sn + py * c];
    };
    let k = 0;
    for (const st of glyph(ch)) {
      const n = st.pts.length / 2;
      const q: [number, number][] = [];
      for (let i = 0; i < n; i++) q.push(tx(st.pts[i * 2]!, st.pts[i * 2 + 1]!, k++));
      path.moveTo(q[0]![0], q[0]![1]);
      if (!st.curve) for (let i = 1; i < n; i++) path.lineTo(q[i]![0], q[i]![1]);
      else {
        const P = (i: number): [number, number] => q[Math.max(0, Math.min(n - 1, i))]!;
        for (let i = 0; i < n - 1; i++) {
          path.bezierCurveTo(
            P(i)[0] + (P(i + 1)[0] - P(i - 1)[0]) / 6, P(i)[1] + (P(i + 1)[1] - P(i - 1)[1]) / 6,
            P(i + 1)[0] - (P(i + 2)[0] - P(i)[0]) / 6, P(i + 1)[1] - (P(i + 2)[1] - P(i)[1]) / 6,
            P(i + 1)[0], P(i + 1)[1],
          );
        }
      }
    }
    cx += gw + gap;
  }
  g.save();
  g.translate(x, y);
  if (o.rot) g.rotate(o.rot);
  g.lineCap = "round";
  g.lineJoin = "round";
  const ow = o.out ? (o.ow ?? Math.max(1.5, size * 0.06)) : 0;
  if (o.sh) {
    const sx = o.shx ?? size * 0.07;
    const sy = o.shy ?? size * 0.09;
    g.strokeStyle = o.sh;
    g.lineWidth = wt + ow * 2;
    const steps = Math.max(1, Math.ceil(Math.hypot(sx, sy) / Math.max(1, (wt + ow * 2) * 0.35)));
    for (let i = 1; i <= steps; i++) {
      g.save();
      g.translate((sx * i) / steps, (sy * i) / steps);
      g.stroke(path);
      g.restore();
    }
  }
  if (o.out) {
    g.strokeStyle = o.out;
    g.lineWidth = wt + ow * 2;
    g.stroke(path);
  }
  if (o.tone) {
    g.strokeStyle = o.col ?? PAL.ink;
    g.lineWidth = wt;
    g.stroke(path);
    g.strokeStyle = o.tone;
    g.stroke(path);
    g.save();
    g.translate(-wt * 0.13, -wt * 0.16);
    g.strokeStyle = o.col ?? PAL.ink;
    g.lineWidth = wt * 0.74;
    g.stroke(path);
    g.restore();
  } else {
    g.strokeStyle = o.col ?? PAL.ink;
    g.lineWidth = wt;
    g.stroke(path);
  }
  if (o.gloss) {
    g.save();
    g.translate(-wt * 0.2, -wt * 0.24);
    g.strokeStyle = o.gloss;
    g.lineWidth = Math.max(1, wt * 0.13);
    g.setLineDash([size * 0.5, size * 0.22, size * 0.12, size * 0.6]);
    g.stroke(path);
    g.restore();
  }
  g.restore();
  return total;
}

/** Wrap lettering to a width; returns the y after the last line. */
export function para(s: string, x: number, y: number, size: number, maxW: number, o: TextOpt = {}, lead = 1.55): number {
  const words = s.split(" ");
  let line = "";
  for (const w of words) {
    const t = line ? line + " " + w : w;
    if (textWidth(t, size, o) > maxW && line) {
      text(line, x, y, size, o);
      y += size * lead;
      line = w;
    } else line = t;
  }
  if (line) {
    text(line, x, y, size, o);
    y += size * lead;
  }
  return y;
}

// --- print-world UI pieces ---------------------------------------------------------------------

/** A torn-paper label: ragged left/right edges, a soft drop shadow. */
export function torn(x: number, y: number, w: number, hh: number, col: string, seed: number, o: { rot?: number; tape?: boolean; lw?: number } = {}): void {
  const p: number[] = [];
  const step = 7;
  for (let i = 0; i <= w; i += w / 6) p.push(x + i, y + (h(seed + i) - 0.5) * 1.6);
  for (let j = step; j < hh; j += step) p.push(x + w + (h(seed + j * 3.1) - 0.5) * 6, y + j);
  for (let i = w; i >= 0; i -= w / 6) p.push(x + i, y + hh + (h(seed + i * 1.9) - 0.5) * 1.6);
  for (let j = hh - step; j > 0; j -= step) p.push(x + (h(seed + j * 5.7) - 0.5) * 6, y + j);
  g.save();
  if (o.rot) {
    g.translate(x + w / 2, y + hh / 2);
    g.rotate(o.rot);
    g.translate(-x - w / 2, -y - hh / 2);
  }
  const b = blob(p, { sharp: true, amp: 0, seed });
  g.save();
  g.translate(3, 4);
  g.globalAlpha = 0.28;
  g.fillStyle = PAL.ink;
  g.fill(b);
  g.restore();
  g.fillStyle = col;
  g.fill(b);
  if (o.lw) {
    g.strokeStyle = PAL.ink;
    g.lineWidth = o.lw;
    g.lineJoin = "round";
    g.stroke(b);
  }
  g.restore();
}

/** A strip of masking tape. */
export function tape(x: number, y: number, w: number, rot: number, col = "#ffe9a8"): void {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.globalAlpha = 0.86;
  const p = [-w / 2, -8, w / 2, -8];
  for (let j = -5; j <= 8; j += 3.2) p.push(w / 2 + (j % 2 ? 2.5 : -1), j);
  p.push(w / 2, 9, -w / 2, 9);
  for (let j = 6; j >= -8; j -= 3.2) p.push(-w / 2 + (j % 2 ? -2.5 : 1), j);
  const b = blob(p, { sharp: true, amp: 0 });
  g.fillStyle = col;
  g.fill(b);
  g.globalAlpha = 0.25;
  g.fillStyle = hatch(PAL.ink, 5, 0.12);
  g.fill(b);
  g.restore();
}

/** A die-cut sticker: white border, drop shadow, the art drawn by `fn` on top of the backing. */
export function sticker(p: Path2D, col: string | CanvasPattern, o: CelOpt & { border?: number; peel?: boolean } = {}): void {
  const b = o.border ?? 6;
  g.save();
  g.translate(3, 5);
  g.globalAlpha = 0.3;
  g.fillStyle = PAL.ink;
  g.strokeStyle = PAL.ink;
  g.lineWidth = b * 2;
  g.lineJoin = "round";
  g.fill(p);
  g.stroke(p);
  g.restore();
  g.strokeStyle = PAL.white;
  g.lineWidth = b * 2;
  g.lineJoin = "round";
  g.stroke(p);
  cel(p, col, { lw: 2.6, hv: 1.4, ...o });
}

/** A rubber stamp: rough double ring/box and lettering, slightly under-inked. */
export function stamp(label: string, x: number, y: number, size: number, col: string, rot: number, o: { sub?: string; round?: boolean; alpha?: number } = {}): void {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.globalAlpha = o.alpha ?? 0.86;
  g.globalCompositeOperation = "multiply";
  const w = textWidth(label, size, { w: 0.2 }) + size * 1.3;
  const hh = size * (o.sub ? 2.5 : 1.9);
  g.strokeStyle = col;
  g.lineJoin = "round";
  const outer = o.round ? oval(0, 0, w / 2, w / 2, { amp: 1.5, n: 12, seed: x }) : box(-w / 2, -hh / 2, w, hh, { r: size * 0.3, amp: 1.2, seed: x });
  g.lineWidth = size * 0.17;
  g.stroke(outer);
  const inner = o.round ? oval(0, 0, w / 2 - size * 0.3, w / 2 - size * 0.3, { amp: 1, n: 12, seed: x + 1 }) : box(-w / 2 + size * 0.24, -hh / 2 + size * 0.24, w - size * 0.48, hh - size * 0.48, { r: size * 0.2, amp: 1, seed: x + 1 });
  g.lineWidth = size * 0.07;
  g.stroke(inner);
  text(label, 0, o.sub ? size * 0.1 : size * 0.5, size, { col, w: 0.2, align: "center", jit: 0.5, skew: 0, seed: x });
  if (o.sub) text(o.sub, 0, size * 0.95, size * 0.42, { col, w: 0.18, align: "center", jit: 0.4, skew: 0 });
  g.restore();
}

/** Paper grain and print speckle, baked once and multiplied over the finished frame. */
export function makeGrain(): HTMLCanvasElement {
  const s = 320;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const x = c.getContext("2d")!;
  const r = rng(77);
  for (let i = 0; i < 2600; i++) {
    x.fillStyle = `rgba(90,60,30,${0.03 + r() * 0.06})`;
    x.fillRect(r() * s, r() * s, 1 + r() * 1.6, 1 + r() * 1.6);
  }
  for (let i = 0; i < 90; i++) {
    x.strokeStyle = `rgba(120,80,40,${0.05 + r() * 0.07})`;
    x.lineWidth = 0.7;
    const px = r() * s;
    const py = r() * s;
    const a = r() * 7;
    x.beginPath();
    x.moveTo(px, py);
    x.quadraticCurveTo(px + Math.cos(a) * 8 + r() * 6, py + Math.sin(a) * 8, px + Math.cos(a) * 16, py + Math.sin(a) * 16);
    x.stroke();
  }
  for (let i = 0; i < 500; i++) {
    x.fillStyle = `rgba(255,255,255,${0.1 + r() * 0.2})`;
    x.fillRect(r() * s, r() * s, 1, 1);
  }
  return c;
}

/** Dotted "fit a part here" outline, marching. */
export function dotted(p: Path2D, col: string, lw = 3.2, speed = 14): void {
  g.save();
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = PAL.white;
  g.lineWidth = lw + 3.5;
  g.setLineDash([0.1, lw * 3.1]);
  g.lineDashOffset = -T * speed;
  g.stroke(p);
  g.strokeStyle = col;
  g.lineWidth = lw;
  g.stroke(p);
  g.restore();
}
