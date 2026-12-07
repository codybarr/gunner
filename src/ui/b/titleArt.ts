// Neon soot: the title's painted backdrop and the "Brass & Soot" logo. From style mock B.
import { cityscape } from "./city";
import { P, cel, hatch, poly, rng, speedLines, star, taper, text, type Ctx, type Pt } from "./kit";

export function bake(c: Ctx, W: number, H: number): void {
  const r = rng(31);
  cityscape(c, 0, 0, W, H * 0.86, 23, 0.63);
  // hard light shafts from the tower's crown
  c.save(); c.globalCompositeOperation = "screen";
  const tx = W * 0.63;
  for (const [a, w, col, al] of [[-1.1, 0.13, P.magenta, 0.16], [-0.55, 0.08, P.cyan, 0.12], [0.5, 0.1, P.magenta, 0.13], [1.05, 0.14, P.cyan, 0.14]] as [number, number, string, number][]) {
    c.fillStyle = col; c.globalAlpha = al;
    c.fill(poly([[tx, 40], [tx + Math.sin(a - w) * 1800, 40 + Math.cos(a - w) * 1800], [tx + Math.sin(a + w) * 1800, 40 + Math.cos(a + w) * 1800]]));
  }
  c.restore();
  // foreground: a rooftop of pipes and plate the hero stands on
  const gy = H * 0.8;
  c.fillStyle = "#0d051c"; c.fill(poly([[-10, gy + 30], [W * 0.3, gy - 6], [W * 0.62, gy + 14], [W + 10, gy - 24], [W + 10, H + 10], [-10, H + 10]]));
  taper(c, [[-10, gy + 30], [W * 0.3, gy - 6], [W * 0.62, gy + 14], [W + 10, gy - 24]], 5, P.magenta, 0, 0);
  taper(c, [[W * 0.5, gy + 8], [W * 0.62, gy + 14], [W + 10, gy - 24]], 2.4, P.cyan, 0, 0);
  for (let i = 0; i < 7; i++) {
    const px = r() * W, pw = 40 + r() * 160, py = gy + 30 + r() * (H - gy);
    cel(c, poly([[px, py], [px + pw, py - 6], [px + pw, py + 16], [px, py + 22]]), { base: "#1c0d38", shade: "#0d051c", sd: 6, hi: "#44208a", hw: 3, lw: 3, light: [0, -1] });
  }
  hatch(c, poly([[0, gy + 20], [W, gy - 10], [W, H], [0, H]]), [0, gy - 30, W, H - gy + 40], 13, "rgba(68,32,138,0.35)", 2);
  // vent stack with a neon collar, left
  const vx = W * 0.07;
  cel(c, poly([[vx - 44, H + 10], [vx - 36, gy - 120], [vx + 36, gy - 124], [vx + 44, H + 10]]), { base: "#1c0d38", shade: "#0d051c", sd: 12, hi: "#44208a", hw: 4, lw: 4, rim: P.magenta, rimDir: [1, 0], rw: 5 });
  cel(c, poly([[vx - 50, gy - 120], [vx + 50, gy - 126], [vx + 50, gy - 102], [vx - 50, gy - 96]]), { base: P.cyan, shade: "#0c8fc4", sd: 6, hi: P.white, hw: 3, lw: 3.4 });
}

export function logo(c: Ctx, x: number, y: number, s: number, t: number): void {
  c.save(); c.translate(x, y); c.scale(s, s); c.rotate(-0.07);
  // impact burst behind the lettering
  const r = rng(8);
  c.lineJoin = "miter"; c.miterLimit = 10;
  const burst = new Path2D(); burst.addPath(star(0, 0, 400, 250, 15, 0.1, r), new DOMMatrix().translate(350, 20).scale(1.22, 0.78));
  c.save(); c.translate(12, 14); c.fillStyle = P.ink; c.fill(burst); c.restore();
  c.fillStyle = P.magenta; c.fill(burst);
  c.save(); c.clip(burst);
  speedLines(c, 350, 20, 150, 700, 54, r, "#ff6aa8", 34);
  speedLines(c, 350, 20, 240, 700, 26, r, P.ink, 8);
  c.restore();
  c.strokeStyle = P.ink; c.lineWidth = 9; c.stroke(burst);

  text(c, "BRASS", 0, 0, 150, { fill: P.brass, hi: P.brassHi, shadow: P.ink, so: 13, ink: P.ink, lw: 11, weight: 36, skew: 0.2 });
  // a hard shade band along the foot of the brass letters, and glints
  c.save(); c.transform(1, 0, -0.2, 1, 0, 0); c.beginPath(); c.rect(-40, -34, 800, 60); c.clip(); c.transform(1, 0, 0.2, 1, 0, 0);
  text(c, "BRASS", 0, 0, 150, { fill: P.brassShade, ink: null, weight: 36, skew: 0.2 });
  c.restore();
  const gl = (Math.sin(t * 1.6) + 1) / 2;
  c.fillStyle = P.white; c.fill(star(52, -138, 34 + gl * 16, 5, 4, 0)); c.fill(star(610, -92, 20 + (1 - gl) * 14, 4, 4, 0.2));

  // soot wisps rising off SOOT
  for (let i = 0; i < 7; i++) {
    const wx = 250 + i * 66, ph = t * 2.2 + i * 1.7, hgt = 46 + (i % 3) * 22;
    taper(c, [[wx, 62], [wx + Math.sin(ph) * 9, 62 - hgt * 0.5], [wx + Math.sin(ph + 1.2) * 18, 62 - hgt]], 24, P.ink, 0.02, 0.9);
  }
  text(c, "&", 108, 170, 84, { fill: P.cyan, hi: P.white, shadow: P.ink, so: 8, lw: 8, weight: 20, skew: 0.2 });
  text(c, "SOOT", 236, 180, 124, { fill: "#1c0d38", hi: "#44208a", shadow: P.cyan, so: 10, ink: P.white, lw: 7, weight: 31, skew: 0.2 });
  // drips
  for (const [dx, dl] of [[282, 34], [404, 52], [520, 26], [662, 44]] as Pt[]) taper(c, [[dx, 186], [dx - 2, 186 + dl * 0.6], [dx - 3, 186 + dl]], 13, "#1c0d38", 0.02, 0.5);
  c.restore();
}
