// Style mock A: ink, cel and paint helpers. Everything is procedural Canvas2D.
export type Ctx = CanvasRenderingContext2D;
export type Pt = [number, number];

export const P = {
  ink: "#2b1a3a", inkSoft: "#4a2f55",
  sky: "#19b6c9", skyDeep: "#0a7fa6", skyPale: "#bdf0e6",
  tangerine: "#ff8a1f", tangerineDeep: "#e2551a", peach: "#ffc48a",
  leaf: "#4fbf3a", leafDeep: "#1f7d4a", leafDark: "#0f5246", leafLight: "#b9ea4e",
  sun: "#ffd23f", sunPale: "#fff1a8", cream: "#fff3d6",
  brass: "#f2b632", brassHi: "#fff0a0", brassShade: "#b56a1e",
  copper: "#e8743b", copperShade: "#a23a2a",
  steel: "#3f72b8", steelShade: "#27488a", steelHi: "#bfe6ff",
  wood: "#c9793a", woodShade: "#8a4630", woodDark: "#5a2c2e", woodHi: "#f0a659",
  soot: "#2c2238", sootShade: "#17111f", sootHi: "#4b3a5c", mask: "#fbecc9", maskShade: "#d9b79a",
  vermilion: "#ff3b1f",
  heart: "#ff5d7a", heartShade: "#c92a5c",
  shadow: "rgba(62,36,110,0.34)", rim: "#ffe08a",
  paper: "#fff0cf", paperShade: "#ecc892",
  teal: "#14a3a8", tealShade: "#0c6f86",
  skin: "#ffd2a6", skinShade: "#ef9f7e",
};

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Catmull-Rom through the points, returned as a dense polyline. */
export function spline(pts: Pt[], closed = true, seg = 8): Pt[] {
  const n = pts.length;
  const out: Pt[] = [];
  const at = (i: number): Pt => (closed ? pts[((i % n) + n) % n]! : pts[Math.max(0, Math.min(n - 1, i))]!);
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    for (let s = 0; s < seg; s++) {
      const t = s / seg, t2 = t * t, t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  if (!closed) out.push(pts[n - 1]!);
  return out;
}

export function poly(pts: Pt[], closed = true): Path2D {
  const p = new Path2D();
  pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])));
  if (closed) p.closePath();
  return p;
}

/** Smooth organic shape through hand-placed points. */
export function blob(pts: Pt[], closed = true): Path2D {
  return poly(spline(pts, closed), closed);
}

export function jitter(pts: Pt[], amt: number, seed: number): Pt[] {
  const r = rng(seed);
  return pts.map(([x, y]) => [x + (r() - 0.5) * 2 * amt, y + (r() - 0.5) * 2 * amt] as Pt);
}

/** A hand-cut rectangle: bowed edges, uneven rounded corners. */
export function wrect(x: number, y: number, w: number, h: number, r = 6, seed = 1, j = 1.5): Path2D {
  const q = rng(seed * 7919 + 13);
  const o = () => (q() - 0.5) * 2 * j;
  const p = new Path2D();
  const rr = Math.min(r, w / 2, h / 2);
  p.moveTo(x + rr, y + o());
  p.quadraticCurveTo(x + w / 2, y + o(), x + w - rr, y + o());
  p.quadraticCurveTo(x + w + o() * 0.4, y + o() * 0.4, x + w + o(), y + rr);
  p.quadraticCurveTo(x + w + o(), y + h / 2, x + w + o(), y + h - rr);
  p.quadraticCurveTo(x + w + o() * 0.4, y + h + o() * 0.4, x + w - rr, y + h + o());
  p.quadraticCurveTo(x + w / 2, y + h + o(), x + rr, y + h + o());
  p.quadraticCurveTo(x + o() * 0.4, y + h + o() * 0.4, x + o(), y + h - rr);
  p.quadraticCurveTo(x + o(), y + h / 2, x + o(), y + rr);
  p.quadraticCurveTo(x + o() * 0.4, y + o() * 0.4, x + rr, y + o());
  p.closePath();
  return p;
}

export function ell(x: number, y: number, rx: number, ry: number, rot = 0): Path2D {
  const p = new Path2D();
  p.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  return p;
}

/** A slightly lumpy circle, so nothing is a perfect primitive. */
export function lump(x: number, y: number, rx: number, ry: number, seed = 1, j = 0.06, n = 9): Path2D {
  const q = rng(seed * 31 + 7);
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + (q() - 0.5) * 2 * j;
    pts.push([x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]);
  }
  return blob(pts);
}

export function shifted(path: Path2D, dx: number, dy: number): Path2D {
  const p = new Path2D();
  p.addPath(path, new DOMMatrix().translate(dx, dy));
  return p;
}

/** Fill the part of `path` not covered by the same path moved by (dx, dy): a cel crescent. */
export function crescent(c: Ctx, path: Path2D, dx: number, dy: number, color: string): void {
  c.save();
  c.clip(path);
  const p = new Path2D();
  p.rect(-4000, -4000, 8000, 8000);
  p.addPath(path, new DOMMatrix().translate(dx, dy));
  c.fillStyle = color;
  c.fill(p, "evenodd");
  c.restore();
}

/** Set x to -1 while drawing inside a horizontal flip, so the light still comes from the upper left. */
export const light = { x: 1 };

export interface Cel {
  base: string; shade?: string; rim?: string; ink?: string;
  lw?: number; sd?: number; rd?: number;
}

/**
 * The house treatment: an ink outline that is heavier on the shadow side, a flat base, a hard
 * shade crescent away from the light (upper left) and a thin warm rim toward it.
 */
export function cel(c: Ctx, path: Path2D, o: Cel): void {
  const lw = o.lw ?? 2.2;
  if (lw > 0) {
    c.lineJoin = "round"; c.lineCap = "round";
    c.strokeStyle = o.ink ?? P.ink;
    c.lineWidth = lw * 2;
    c.stroke(path);
    c.lineWidth = lw * 1.5;
    c.stroke(shifted(path, lw * 0.45 * light.x, lw * 0.6));
  }
  c.fillStyle = o.base;
  c.fill(path);
  if (o.shade) crescent(c, path, -(o.sd ?? 5) * light.x, -(o.sd ?? 5) * 1.1, o.shade);
  if (o.rim) crescent(c, path, (o.rd ?? 2) * light.x, (o.rd ?? 2) * 1.1, o.rim);
}

/** Paint inside a shape (for hand-placed shade shapes and highlights). */
export function inside(c: Ctx, path: Path2D, fn: () => void): void {
  c.save(); c.clip(path); fn(); c.restore();
}

/** A brush-pen stroke: swells in the middle, tapers to nothing at both ends. */
export function taper(c: Ctx, pts: Pt[], w: number, color: string = P.ink, bias = 0.5): void {
  const d = pts.length > 2 ? spline(pts, false, 6) : [pts[0]!, [(pts[0]![0] + pts[1]![0]) / 2, (pts[0]![1] + pts[1]![1]) / 2] as Pt, pts[1]!];
  const n = d.length;
  const L: Pt[] = [], R: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = d[Math.max(0, i - 1)]!, b = d[Math.min(n - 1, i + 1)]!;
    let nx = -(b[1] - a[1]), ny = b[0] - a[0];
    const len = Math.hypot(nx, ny) || 1;
    nx /= len; ny /= len;
    const t = i / (n - 1);
    const k = Math.pow(Math.sin(Math.PI * Math.pow(t, bias * 2)), 0.7) * w * 0.5;
    L.push([d[i]![0] + nx * k, d[i]![1] + ny * k]);
    R.push([d[i]![0] - nx * k, d[i]![1] - ny * k]);
  }
  c.fillStyle = color;
  c.fill(poly([...L, ...R.reverse()]));
}

const FONT = `ui-rounded, "Hiragino Maru Gothic ProN", "Nunito", "Quicksand", "Varela Round", "Arial Rounded MT Bold", "Adwaita Sans", "Noto Sans", system-ui, sans-serif`;

export interface Lettering {
  fill?: string; ink?: string; sw?: number; align?: "left" | "center" | "right";
  rot?: number; wob?: number; seed?: number; weight?: number; track?: number; round?: number;
}

/**
 * Hand-lettered text: each glyph is nudged and tilted, fattened with a round-joined stroke of
 * its own colour (so any system face reads as a soft brush face) and optionally inked.
 */
export function letter(c: Ctx, text: string, x: number, y: number, size: number, o: Lettering = {}): number {
  const q = rng((o.seed ?? 1) * 97 + text.length * 13 + Math.round(size));
  c.save();
  c.font = `${o.weight ?? 800} ${size}px ${FONT}`;
  c.textBaseline = "alphabetic"; c.textAlign = "left";
  c.lineJoin = "round"; c.lineCap = "round";
  const track = (o.track ?? 0) * size;
  const ws = [...text].map((ch) => c.measureText(ch).width + track);
  const total = ws.reduce((a, b) => a + b, 0) - track;
  c.translate(x, y);
  if (o.rot) c.rotate(o.rot);
  let cx = o.align === "center" ? -total / 2 : o.align === "right" ? -total : 0;
  const wob = o.wob ?? 1;
  const round = (o.round ?? 0.07) * size;
  const glyphs = [...text].map((ch, i) => {
    const g = { ch, x: cx, dy: (q() - 0.5) * size * 0.07 * wob, r: (q() - 0.5) * 0.09 * wob };
    cx += ws[i]!;
    return g;
  });
  const pass = (fn: (ch: string) => void) => {
    for (const g of glyphs) {
      if (g.ch === " ") continue;
      c.save(); c.translate(g.x, g.dy); c.rotate(g.r); fn(g.ch); c.restore();
    }
  };
  if (o.ink && (o.sw ?? 0) > 0) {
    c.strokeStyle = o.ink; c.lineWidth = (o.sw ?? 0) * 2 + round;
    pass((ch) => c.strokeText(ch, 0, 0));
  }
  c.fillStyle = o.fill ?? P.ink; c.strokeStyle = o.fill ?? P.ink; c.lineWidth = round;
  pass((ch) => { if (round > 0) c.strokeText(ch, 0, 0); c.fillText(ch, 0, 0); });
  c.restore();
  return total;
}

/** Word-wrapped hand lettering; returns the y after the last line. */
export function paragraph(c: Ctx, text: string, x: number, y: number, size: number, maxW: number, lineH: number, o: Lettering = {}): number {
  c.save();
  c.font = `${o.weight ?? 700} ${size}px ${FONT}`;
  const lines: string[] = [];
  let cur = "";
  for (const word of text.split(" ")) {
    const next = cur ? `${cur} ${word}` : word;
    if (c.measureText(next).width > maxW && cur) { lines.push(cur); cur = word; } else cur = next;
  }
  if (cur) lines.push(cur);
  c.restore();
  lines.forEach((ln, i) => letter(c, ln, x, y + i * lineH, size, { weight: 700, wob: 0.45, round: 0.03, ...o, seed: (o.seed ?? 1) + i }));
  return y + lines.length * lineH;
}

/** Loose painterly dabs inside a rectangle. */
export function dabs(c: Ctx, n: number, x: number, y: number, w: number, h: number, colors: string[], size: number, alpha: number, seed: number, flat = 0.45): void {
  const q = rng(seed);
  c.save();
  for (let i = 0; i < n; i++) {
    c.globalAlpha = alpha * (0.4 + q() * 0.6);
    c.fillStyle = colors[Math.floor(q() * colors.length)]!;
    const s = size * (0.4 + q());
    c.beginPath();
    c.ellipse(x + q() * w, y + q() * h, s, s * flat * (0.6 + q() * 0.8), (q() - 0.5) * 0.6, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

let grainTile: HTMLCanvasElement | null = null;
/** Paper tooth over a baked painting. */
export function grain(c: Ctx, w: number, h: number, alpha = 0.07): void {
  if (!grainTile) {
    grainTile = document.createElement("canvas");
    grainTile.width = grainTile.height = 256;
    const g = grainTile.getContext("2d")!;
    const im = g.createImageData(256, 256);
    const q = rng(4242);
    for (let i = 0; i < im.data.length; i += 4) {
      const v = q() < 0.5 ? 255 : 0;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = v;
      im.data[i + 3] = Math.floor(q() * 255);
    }
    g.putImageData(im, 0, 0);
  }
  c.save();
  c.globalAlpha = alpha;
  c.globalCompositeOperation = "overlay";
  c.fillStyle = c.createPattern(grainTile, "repeat")!;
  c.fillRect(0, 0, w, h);
  c.restore();
}

export function lin(c: Ctx, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]): CanvasGradient {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  for (const [t, col] of stops) g.addColorStop(t, col);
  return g;
}
export function rad(c: Ctx, x: number, y: number, r0: number, r1: number, stops: [number, string][]): CanvasGradient {
  const g = c.createRadialGradient(x, y, r0, x, y, r1);
  for (const [t, col] of stops) g.addColorStop(t, col);
  return g;
}

export function leaf(c: Ctx, x: number, y: number, s: number, a: number): void {
  c.save();
  c.translate(x, y); c.rotate(a);
  c.beginPath();
  c.moveTo(-s, 0);
  c.quadraticCurveTo(-s * 0.1, -s * 0.62, s, 0);
  c.quadraticCurveTo(-s * 0.1, s * 0.5, -s, 0);
  c.fill();
  c.restore();
}

/** A leafy clump: dark mass, mid leaves, sunlit leaves toward the upper left. */
export function bush(c: Ctx, x: number, y: number, r: number, seed: number, tones: string[] = [P.leafDark, P.leafDeep, P.leaf, P.leafLight], outline = true): void {
  const q = rng(seed);
  const n = Math.max(14, Math.floor(r * 0.9));
  c.save();
  if (outline) {
    c.fillStyle = P.ink;
    c.fill(lump(x, y, r * 1.02 + 2.5, r * 0.86 + 2.5, seed, 0.16, 11));
  }
  c.fillStyle = tones[0]!;
  c.fill(lump(x, y, r, r * 0.84, seed, 0.16, 11));
  for (let layer = 1; layer < tones.length; layer++) {
    c.fillStyle = tones[layer]!;
    const k = 1 - layer * 0.2;
    const ox = -r * 0.14 * layer, oy = -r * 0.14 * layer;
    const m = Math.floor(n * (1 - layer * 0.18));
    for (let i = 0; i < m; i++) {
      const a = q() * Math.PI * 2, d = Math.sqrt(q()) * r * k;
      const lx = x + ox + Math.cos(a) * d, ly = y + oy + Math.sin(a) * d * 0.84;
      const s = r * (0.16 + q() * 0.14);
      leaf(c, lx, ly, s, a + (q() - 0.5));
    }
  }
  c.restore();
}

/** A warm shaft of light, drawn additively. */
export function shaft(c: Ctx, pts: Pt[], fill: string | CanvasGradient, alpha: number): void {
  c.save();
  c.globalCompositeOperation = "screen";
  c.globalAlpha = alpha;
  c.fillStyle = fill;
  c.fill(poly(pts));
  c.restore();
}

/** Hard cel star for flashes and sparks. */
export function star(x: number, y: number, r0: number, r1: number, n: number, rot = 0, seed = 1): Path2D {
  const q = rng(seed);
  const pts: Pt[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i / (n * 2)) * Math.PI * 2;
    const r = i % 2 ? r0 : r1 * (0.7 + q() * 0.5);
    pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
  }
  return poly(pts);
}

export function dashed(c: Ctx, path: Path2D, color: string, lw: number, t: number, dash: number[] = [3, 9]): void {
  c.save();
  c.lineCap = "round"; c.lineJoin = "round";
  c.setLineDash(dash); c.lineDashOffset = -t * 14;
  c.strokeStyle = color; c.lineWidth = lw;
  c.stroke(path);
  c.restore();
}

export function bake(w: number, h: number, dpr: number, fn: (c: Ctx) => void): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = Math.ceil(w * dpr); cv.height = Math.ceil(h * dpr);
  const c = cv.getContext("2d")!;
  c.scale(dpr, dpr);
  fn(c);
  return cv;
}
