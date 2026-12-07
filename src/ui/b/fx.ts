// Neon soot: neon tubes, fire and steam, all flat shapes (no blur, no gradients).
import { P, blob, oval, text, type Ctx } from "./kit";

export function neon(c: Ctx, p: Path2D, color: string, w = 5, on = 1): void {
  c.lineCap = "round"; c.lineJoin = "round";
  c.strokeStyle = P.ink; c.lineWidth = w * 2.4; c.stroke(p);
  c.globalAlpha = 0.3 * on; c.strokeStyle = color; c.lineWidth = w * 3.4; c.stroke(p);
  c.globalAlpha = 0.35 + 0.65 * on; c.lineWidth = w * 1.5; c.stroke(p);
  c.globalAlpha = on; c.strokeStyle = P.white; c.lineWidth = w * 0.5; c.stroke(p);
  c.globalAlpha = 1;
}
export function neonText(c: Ctx, s: string, x: number, y: number, size: number, color: string, on = 1, align: "l" | "c" | "r" = "c"): void {
  const wt = size * 0.13;
  c.globalAlpha = 0.3 * on; text(c, s, x, y, size, { fill: color, ink: null, weight: wt * 3.6, align, skew: 0 });
  c.globalAlpha = 0.35 + 0.65 * on; text(c, s, x, y, size, { fill: color, ink: null, weight: wt * 1.7, align, skew: 0 });
  c.globalAlpha = on; text(c, s, x, y, size, { fill: P.white, ink: null, weight: wt * 0.6, align, skew: 0 });
  c.globalAlpha = 1;
}


export function fire(c: Ctx, x: number, y: number, s: number, t: number): void {
  const fl = (ph: number, w: number, h: number, col: string): void => {
    const a = Math.sin(t * 9 + ph) * 5 * s, b = Math.sin(t * 13 + ph * 2) * 4 * s;
    c.fillStyle = col;
    c.fill(blob([[x - w, y], [x - w * 0.9 + b, y - h * 0.5], [x - w * 0.2 + a, y - h * 0.7], [x + a * 1.6, y - h - b], [x + w * 0.4 + b, y - h * 0.6], [x + w * 0.95, y - h * 0.4 + a], [x + w, y]]));
  };
  fl(0, 30 * s, 62 * s, P.furnace); fl(1.7, 21 * s, 44 * s, P.acid); fl(3.1, 11 * s, 26 * s, P.white);
}

export function steam(c: Ctx, x: number, y: number, t: number, seed: number, n = 5, rise = 110): void {
  for (let i = 0; i < n; i++) {
    const ph = (t * 0.35 + i / n + seed) % 1;
    const px = x + Math.sin(ph * 5 + i * 2 + seed) * 16 + ph * 22, py = y - ph * rise, rr = 9 + ph * 24;
    c.globalAlpha = ph < 0.55 ? 0.5 : ph < 0.8 ? 0.3 : 0.14;
    c.fillStyle = "#b9a2ff"; c.fill(oval(px, py, rr, rr * 0.8, i, 7));
    c.fillStyle = "#ece6ff"; c.fill(oval(px - rr * 0.22, py - rr * 0.22, rr * 0.55, rr * 0.42, i, 6));
  }
  c.globalAlpha = 1;
}
