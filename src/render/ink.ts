// The drawing kit for everything baked at boot ("neon soot" house style, from style mock B): crescent cel shading,
// tapered brush lines, a drawn stroke alphabet. Boot-time only: it allocates freely and must never run in a frame.
// Light comes from the upper left. Every form: ink stroked twice (the second pass shifted down-right), a flat base,
// one hard shade crescent, one crisp highlight crescent, up to two rim crescents (magenta left, cyan right).
// No blur, no gradients.
export type Ctx = CanvasRenderingContext2D;
export type Pt = [number, number];
export type Rnd = () => number;

export const TAU = Math.PI * 2;

/**
 * "Tint space": sprites the batch colours per instance are drawn in these. The shader reads red as "how much tint",
 * green as "how much white-hot"; black is ink. So one sprite gives ink + a colour + a shaded colour + a hot core.
 */
export const T = { ink: "#000000", tint: "#ff0000", shade: "#a80000", pale: "#ff7a00", hot: "#ffff00" };

/** True while a left-facing copy is drawn under a mirrored transform: light and rims are mirrored back so they stay fixed. */
let flip = 1;
export function setFlip(on: boolean): void { flip = on ? -1 : 1; }

export function rng(seed: number): Rnd {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function jit(pts: Pt[], amp: number, r: Rnd): Pt[] {
  return pts.map(([x, y]) => [x + (r() - 0.5) * 2 * amp, y + (r() - 0.5) * 2 * amp]);
}

/** Hard-cornered polygon. */
export function poly(pts: Pt[], closed = true): Path2D {
  const p = new Path2D();
  pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  if (closed) p.closePath();
  return p;
}

export function rect(x: number, y: number, w: number, h: number): Path2D {
  const p = new Path2D();
  p.rect(x, y, w, h);
  return p;
}

/** Smooth closed shape through the midpoints of its control polygon. */
export function blob(pts: Pt[]): Path2D {
  const p = new Path2D();
  const n = pts.length;
  const mid = (i: number): Pt => {
    const a = pts[i % n]!, b = pts[(i + 1) % n]!;
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  };
  const s = mid(n - 1);
  p.moveTo(s[0], s[1]);
  for (let i = 0; i < n; i++) {
    const c = pts[i]!, m = mid(i);
    p.quadraticCurveTo(c[0], c[1], m[0], m[1]);
  }
  p.closePath();
  return p;
}

export function ellipsePts(cx: number, cy: number, rx: number, ry: number, n = 10, rot = 0): Pt[] {
  const out: Pt[] = [];
  const k = 1 / Math.cos(Math.PI / n);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const x = Math.cos(a) * rx * k, y = Math.sin(a) * ry * k;
    out.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]);
  }
  return out;
}
export const oval = (cx: number, cy: number, rx: number, ry: number, rot = 0, n = 10): Path2D => blob(ellipsePts(cx, cy, rx, ry, n, rot));

function sample(pts: Pt[], sub = 8): Pt[] {
  if (pts.length < 3) return pts;
  const out: Pt[] = [];
  const g = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))]!;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2);
    for (let j = 0; j < sub; j++) {
      const t = j / sub, t2 = t * t, t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  out.push(pts[pts.length - 1]!);
  return out;
}

/** A brush stroke: smooth through pts, swelling to `w` and tapering at the ends (a = head taper, b = tail taper, 0..1 of length). */
export function taper(c: Ctx, pts: Pt[], w: number, color: string, a = 0.35, b = 0.5): void {
  const s = sample(pts);
  const n = s.length;
  if (n < 2) return;
  const L: Pt[] = [], R: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const p = s[i]!, q = s[Math.min(n - 1, i + 1)]!, o = s[Math.max(0, i - 1)]!;
    let nx = -(q[1] - o[1]), ny = q[0] - o[0];
    const l = Math.hypot(nx, ny) || 1;
    nx /= l; ny /= l;
    const t = i / (n - 1);
    const k = Math.min(1, a > 0 ? t / a : 1, b > 0 ? (1 - t) / b : 1);
    const hw = (w / 2) * Math.sqrt(Math.max(0, k));
    L.push([p[0] + nx * hw, p[1] + ny * hw]);
    R.push([p[0] - nx * hw, p[1] - ny * hw]);
  }
  c.fillStyle = color;
  c.beginPath();
  L.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  for (let i = n - 1; i >= 0; i--) c.lineTo(R[i]![0], R[i]![1]);
  c.closePath();
  c.fill();
}

const HUGE = 1e4;
/** Fill the part of the current clip that lies in direction (dx,dy) of path p: a hard-edged crescent. */
export function crescent(c: Ctx, p: Path2D, dx: number, dy: number, color: string): void {
  const q = new Path2D();
  q.rect(-HUGE, -HUGE, HUGE * 2, HUGE * 2);
  q.addPath(p, new DOMMatrix().translate(-dx, -dy));
  c.fillStyle = color;
  c.fill(q, "evenodd");
}

export interface Cel {
  base: string; shade?: string; sd?: number; ink?: string | null; lw?: number;
  rim?: string; rimDir?: Pt; rw?: number; rim2?: string; rim2Dir?: Pt;
  hi?: string; hw?: number; light?: Pt;
}
let INK = "#120822";
export function setInk(color: string): void { INK = color; }

/** Ink + flat base + hard shade crescent (away from the light) + optional rim lights + crisp highlight crescent. */
export function cel(c: Ctx, p: Path2D, o: Cel, inner?: (c: Ctx) => void): void {
  const lw = o.lw ?? 3, l = o.light ?? [-0.6, -0.8];
  const lx = l[0] * flip, ly = l[1];
  if (o.ink !== null) {
    c.strokeStyle = o.ink ?? INK;
    c.lineJoin = "round"; c.lineCap = "round";
    c.lineWidth = lw * 1.5; c.stroke(p);
    c.save(); c.translate(lw * 0.45 * flip, lw * 0.6); c.lineWidth = lw * 1.7; c.stroke(p); c.restore();
  }
  c.save();
  c.clip(p);
  c.fillStyle = o.base; c.fill(p);
  if (o.shade) crescent(c, p, -lx * (o.sd ?? 8), -ly * (o.sd ?? 8), o.shade);
  inner?.(c);
  if (o.hi) crescent(c, p, lx * (o.hw ?? 3), ly * (o.hw ?? 3), o.hi);
  if (o.rim) { const d = o.rimDir ?? [-1, -0.2]; crescent(c, p, d[0] * flip * (o.rw ?? 3), d[1] * (o.rw ?? 3), o.rim); }
  if (o.rim2) { const d = o.rim2Dir ?? [1, 0.2]; crescent(c, p, d[0] * flip * (o.rw ?? 3), d[1] * (o.rw ?? 3), o.rim2); }
  c.restore();
}

export function star(x: number, y: number, r1: number, r2: number, n: number, rot = 0, r?: Rnd): Path2D {
  const pts: Pt[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i / (n * 2)) * TAU;
    const rr = (i % 2 ? r2 : r1) * (r ? 0.7 + r() * 0.6 : 1);
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
  }
  return poly(pts);
}

/** Radial speed lines: tapered wedges pointing at (cx,cy). */
export function speedLines(c: Ctx, cx: number, cy: number, r0: number, r1: number, n: number, r: Rnd, color: string, wmax = 10, a0 = 0, a1 = TAU): void {
  c.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const a = a0 + ((i + r() * 0.8) / n) * (a1 - a0);
    const inner = r0 * (0.75 + r() * 0.6), w = ((0.25 + r() * r()) * wmax) / r1;
    c.beginPath();
    c.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    c.lineTo(cx + Math.cos(a - w) * r1, cy + Math.sin(a - w) * r1);
    c.lineTo(cx + Math.cos(a + w) * r1, cy + Math.sin(a + w) * r1);
    c.fill();
  }
}

/** Diagonal manga hatching inside a clip path. */
export function hatch(c: Ctx, p: Path2D | null, box: [number, number, number, number], gap: number, color: string, w = 1.5): void {
  c.save();
  if (p) c.clip(p);
  c.strokeStyle = color; c.lineWidth = w; c.lineCap = "butt";
  c.beginPath();
  const [x, y, bw, bh] = box;
  for (let i = -bh; i < bw; i += gap) { c.moveTo(x + i, y + bh); c.lineTo(x + i + bh, y); }
  c.stroke();
  c.restore();
}

// ---- The drawn alphabet: angular caps on a 4x6 grid, stroked thick with mitred corners. ----
const G: Record<string, string> = {
  A: "0,6 0,2 2,0 4,2 4,6;0,4 4,4", B: "0,0 0,6 3,6 4,5 4,4 3,3 0,3;0,0 3,0 4,1 4,2 3,3", C: "4,1 3,0 1,0 0,1 0,5 1,6 3,6 4,5",
  D: "0,0 0,6 3,6 4,5 4,1 3,0 0,0", E: "4,0 0,0 0,6 4,6;0,3 3,3", F: "4,0 0,0 0,6;0,3 3,3",
  G: "4,1 3,0 1,0 0,1 0,5 1,6 3,6 4,5 4,3 2,3", H: "0,0 0,6;4,0 4,6;0,3 4,3", I: "0,0 0,6", J: "3,0 3,5 2,6 1,6 0,5",
  K: "0,0 0,6;4,0 0,3.4 4,6", L: "0,0 0,6 3.6,6", M: "0,6 0,0 2.5,3.2 5,0 5,6", N: "0,6 0,0 4,6 4,0",
  O: "1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0", P: "0,6 0,0 3,0 4,1 4,2.4 3,3.4 0,3.4", Q: "1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0;2.4,4.4 4.4,6.4",
  R: "0,6 0,0 3,0 4,1 4,2.2 3,3.2 0,3.2;2,3.2 4,6", S: "4,1 3,0 1,0 0,1 0,2 1,3 3,3 4,4 4,5 3,6 1,6 0,5", T: "0,0 4,0;2,0 2,6",
  U: "0,0 0,5 1,6 3,6 4,5 4,0", V: "0,0 2,6 4,0", W: "0,0 1,6 2.5,2.8 4,6 5,0", X: "0,0 4,6;4,0 0,6", Y: "0,0 2,3 4,0;2,3 2,6", Z: "0,0 4,0 0,6 4,6",
  "0": "1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0;1.5,3.9 2.5,2.1", "1": "0,1.4 1.6,0 1.6,6", "2": "0,1 1,0 3,0 4,1 4,2.2 0,6 4,6",
  "3": "0,0 4,0 1.8,2.6 3,2.6 4,3.6 4,5 3,6 1,6 0,5", "4": "3,6 3,0 0,4.2 4,4.2", "5": "4,0 0,0 0,2.6 3,2.6 4,3.6 4,5 3,6 1,6 0,5",
  "6": "3.6,0 1,0 0,1 0,5 1,6 3,6 4,5 4,3.8 3,2.8 0,2.8", "7": "0,0 4,0 1.4,6", "8": "1,0 3,0 4,1 4,2 3,3 4,4 4,5 3,6 1,6 0,5 0,4 1,3 0,2 0,1 1,0;1,3 3,3",
  "9": "0.4,6 3,6 4,5 4,1 3,0 1,0 0,1 0,2.2 1,3.2 4,3.2", "!": "0.3,0 0,3.9;0,5.5 0,6.1", "?": "0,1 1,0 3,0 4,1 4,2 2,3.4 2,4.1;2,5.5 2,6.1",
  "+": "0,3 3.6,3;1.8,1.2 1.8,4.8", "-": "0,3 3,3", "/": "0,6 3,0", ".": "0,5.5 0,6.1",
};
interface Glyph { strokes: Pt[][]; w: number }
const GL: Record<string, Glyph> = {};
for (const k in G) {
  const strokes = G[k]!.split(";").map((s) => s.split(" ").map((q) => q.split(",").map(Number) as Pt));
  GL[k] = { strokes, w: Math.max(...strokes.flat().map((q) => q[0])) };
}
const GAP = 1.9;
export function textW(s: string, size: number, track = 0): number {
  const u = size / 6;
  let w = 0;
  for (const ch of s) w += ch === " " ? 2.6 * u : ((GL[ch]?.w ?? 3) + GAP + track) * u;
  return w - (GAP + track) * u;
}
export interface Txt {
  fill?: string; ink?: string | null; lw?: number; weight?: number; skew?: number; align?: "l" | "c" | "r";
  shadow?: string; so?: number; hi?: string; track?: number; rot?: number; bounce?: number; seed?: number;
}
/** Display lettering. (x,y) is the baseline; `size` is the cap height. */
export function text(c: Ctx, s: string, x: number, y: number, size: number, o: Txt = {}): number {
  const u = size / 6, wt = o.weight ?? size * 0.21, lw = o.lw ?? Math.max(size * 0.02, size * 0.09), track = o.track ?? 0;
  const W = textW(s, size, track);
  const r = rng((o.seed ?? 7) * 977 + s.length * 31);
  const p = new Path2D();
  let cx = 0;
  for (const ch of s) {
    if (ch === " ") { cx += 2.6 * u; continue; }
    const g = GL[ch];
    if (!g) { cx += 4 * u; continue; }
    const by = o.bounce ? (r() - 0.5) * 2 * o.bounce * size : 0;
    const sc = o.bounce ? 1 + (r() - 0.5) * o.bounce * 1.4 : 1;
    for (const st of g.strokes) st.forEach(([gx, gy], i) => {
      const px = cx + gx * u * sc, py = by + (gy - 6) * u * sc;
      if (i) p.lineTo(px, py); else p.moveTo(px, py);
    });
    cx += (g.w * sc + GAP + track) * u;
  }
  c.save();
  c.translate(x, y);
  if (o.rot) c.rotate(o.rot);
  c.transform(1, 0, -(o.skew ?? 0.22), 1, 0, 0);
  c.translate(o.align === "c" ? -W / 2 : o.align === "r" ? -W : 0, 0);
  c.lineJoin = "miter"; c.miterLimit = 4; c.lineCap = "square";
  if (o.shadow) { const so = o.so ?? size * 0.12; c.save(); c.translate(so, so); c.strokeStyle = o.shadow; c.lineWidth = wt + lw * 2; c.stroke(p); c.restore(); }
  if (o.ink !== null) { c.strokeStyle = o.ink ?? INK; c.lineWidth = wt + lw * 2; c.stroke(p); }
  c.strokeStyle = o.fill ?? "#fffbee"; c.lineWidth = wt; c.stroke(p);
  if (o.hi) {
    c.save(); c.beginPath(); c.rect(-size, -size * 1.3, W + size * 2, size * 0.78); c.clip();
    c.strokeStyle = o.hi; c.lineWidth = wt; c.stroke(p); c.restore();
  }
  c.restore();
  return W;
}

// ---- atlas packing: shelves, left to right ----

/** One atlas entry: its box in tiles round the pivot (x0, y0, x1, y1; +y down) and how to draw it (tile units, origin at the pivot). */
export interface Def { b: [number, number, number, number]; draw: (c: Ctx) => void; solid?: boolean; /** drawn in tint space */ tint?: boolean }

/**
 * Draw every def into `canvas` and write 8 floats per entry into `out`: u0, v0, u1, v1 (v down), w, h (tiles, padding
 * included), ax, ay (the pivot in the quad, 0..1 from the left and from the bottom). Throws when the canvas is full.
 */
export function packAtlas(canvas: HTMLCanvasElement, defs: Def[], px: number, pad: number, out: Float32Array): void {
  const W = canvas.width, H = canvas.height;
  const c = canvas.getContext("2d")!;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, W, H);
  // tallest first packs the shelves tighter; the ids keep their order
  const order = defs.map((_, i) => i).sort((p, q) => (defs[q]!.b[3] - defs[q]!.b[1]) - (defs[p]!.b[3] - defs[p]!.b[1]));
  let x = 0, y = 0, rowH = 0;
  for (const i of order) {
    const def = defs[i]!;
    const [x0, y0, x1, y1] = def.b;
    const pw = Math.ceil((x1 - x0) * px) + pad * 2, ph = Math.ceil((y1 - y0) * px) + pad * 2;
    if (x + pw > W) { x = 0; y += rowH + 2; rowH = 0; }
    if (y + ph > H) throw new Error("atlas full: lower render.pxPerTile");
    const ox = x + pad - x0 * px, oy = y + pad - y0 * px;   // the pivot, in sheet px
    c.save();
    c.beginPath(); c.rect(x, y, pw, ph); c.clip();
    c.setTransform(px, 0, 0, px, ox, oy);
    def.draw(c);
    c.restore();
    const o = i * 8;
    if (def.solid) {
      // sample the very middle so filtering never reaches an edge
      const cx = (x + pw / 2) / W, cy = (y + ph / 2) / H, e = 0.5 / W;
      out[o] = cx - e; out[o + 1] = cy - e; out[o + 2] = cx + e; out[o + 3] = cy + e;
    } else {
      out[o] = x / W; out[o + 1] = y / H; out[o + 2] = (x + pw) / W; out[o + 3] = (y + ph) / H;
    }
    out[o + 4] = pw / px; out[o + 5] = ph / px;
    out[o + 6] = (ox - x) / pw; out[o + 7] = (y + ph - oy) / ph;
    x += pw + 2;
    rowH = Math.max(rowH, ph);
  }
}
