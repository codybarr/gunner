// Style mock A: the painted town under the Flue, used behind the title and through the smithy window.
import { P, blob, bush, dabs, lin, lump, poly, rad, rng, wrect, type Ctx, type Pt } from "./ink";

/** Anime cumulus: lilac underside, white body, a peach-lit shoulder. No ink: it is background paint. */
export function cloud(c: Ctx, x: number, y: number, s: number, seed: number): void {
  const q = rng(seed);
  const puffs: [number, number, number][] = [];
  const n = 7 + Math.floor(q() * 4);
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const r = s * (0.22 + Math.sin(u * Math.PI) * 0.3 + q() * 0.1);
    puffs.push([x + (u - 0.5) * s * 2.2, y - Math.sin(u * Math.PI) * s * 0.5 - q() * s * 0.15, r]);
  }
  c.save();
  const base = new Path2D();
  base.rect(x - s * 2, y - s * 2, s * 4, s * 2 + s * 0.16);
  c.clip(base);
  c.fillStyle = "#9fd4ea";
  for (const [px, py, r] of puffs) c.fill(lump(px + r * 0.1, py + r * 0.22, r, r * 0.9, seed + px, 0.1));
  c.fillStyle = "#e9fbff";
  for (const [px, py, r] of puffs) c.fill(lump(px, py, r * 0.96, r * 0.84, seed + px, 0.1));
  c.fillStyle = "#ffffff";
  for (const [px, py, r] of puffs) c.fill(lump(px - r * 0.12, py - r * 0.14, r * 0.78, r * 0.66, seed + px + 1, 0.12));
  c.fillStyle = "#ffe6bd";
  for (const [px, py, r] of puffs) if (q() < 0.5) c.fill(lump(px + r * 0.36, py + r * 0.3, r * 0.3, r * 0.16, seed + px + 2, 0.2));
  c.restore();
}

function house(c: Ctx, x: number, y: number, w: number, h: number, roof: string, roofShade: string, wall: string, haze: number, seed: number): void {
  const q = rng(seed);
  const rh = h * (0.45 + q() * 0.2);
  c.fillStyle = wall; c.fill(wrect(x, y - h, w, h + 4, 1, seed, 1));
  c.fillStyle = "rgba(120,70,150,0.28)"; c.fillRect(x + w * 0.55, y - h, w * 0.45, h + 4);
  // Windows.
  const cols = Math.max(1, Math.floor(w / 26));
  for (let i = 0; i < cols; i++) {
    c.fillStyle = q() < 0.35 ? P.sun : "#3f6f9a";
    c.fill(wrect(x + 7 + (i * (w - 12)) / cols, y - h * 0.62, 9, 13, 2, i + seed, 0.6));
  }
  const peak: Pt = [x + w * (0.4 + q() * 0.2), y - h - rh];
  c.fillStyle = roofShade; c.fill(poly([[x - 6, y - h + 2], peak, [x + w + 6, y - h + 2]]));
  c.fillStyle = roof; c.fill(poly([[x - 6, y - h + 2], peak, [x + w * 0.52, y - h + 2]]));
  c.fillStyle = "rgba(255,240,190,0.5)"; c.fill(poly([[x - 6, y - h + 2], peak, [peak[0] - 3, peak[1] + 5], [x + 2, y - h + 2]]));
  if (q() < 0.7) { c.fillStyle = roofShade; c.fillRect(x + w * 0.7, y - h - rh * 0.75, 9, rh * 0.5); c.fillStyle = "#5a2c3e"; c.fillRect(x + w * 0.7 - 2, y - h - rh * 0.78, 13, 4); }
  if (haze > 0) { c.fillStyle = `rgba(150,220,220,${haze})`; c.fillRect(x - 8, y - h - rh - 2, w + 16, h + rh + 8); }
}

/** The tower everyone climbs: a vast chimney, hazy with distance, pouring soot into a clean sky. */
export function flue(c: Ctx, x: number, base: number, top: number, w: number, t = 0): void {
  const body = poly([[x - w * 0.5, base], [x - w * 0.3, top + 20], [x - w * 0.36, top + 12], [x - w * 0.36, top], [x + w * 0.36, top], [x + w * 0.36, top + 12], [x + w * 0.3, top + 20], [x + w * 0.5, base]]);
  c.fillStyle = "#5468b8"; c.fill(body);
  c.save(); c.clip(body);
  c.fillStyle = "#3c4a96"; c.fillRect(x + w * 0.08, top, w, base - top);
  c.fillStyle = "#ffd9a0"; c.fill(poly([[x - w * 0.5, base], [x - w * 0.3, top + 20], [x - w * 0.36, top], [x - w * 0.27, top], [x - w * 0.2, top + 20], [x - w * 0.36, base]]));
  c.fillStyle = "rgba(54,60,120,0.6)";
  for (let y = top + 44; y < base; y += 58) c.fillRect(x - w, y, w * 2, 5);
  c.fillStyle = P.sun;
  const q = rng(5);
  for (let y = top + 70; y < base - 20; y += 29) if (q() < 0.6) c.fill(wrect(x - w * 0.2 + q() * w * 0.3, y, 4, 7, 1, y, 0.3));
  c.fillStyle = lin(c, 0, base - (base - top) * 0.4, 0, base, [[0, "rgba(160,230,220,0)"], [1, "rgba(160,230,220,0.7)"]]);
  c.fillRect(x - w, base - (base - top) * 0.4, w * 2, (base - top) * 0.4);
  c.restore();
  // Soot plume, drifting east.
  for (let i = 0; i < 16; i++) {
    const u = i / 15, d = (t * 0.02 + u) % 1;
    const px = x + d * w * 6.5 + Math.sin(i * 1.7) * 8, py = top - 8 - Math.pow(d, 0.6) * w * 1.5 + Math.sin(i * 2.3) * 8;
    const r = w * (0.26 + d * 0.75);
    c.fillStyle = `rgba(58,44,84,${0.92 - d * 0.55})`; c.fill(lump(px, py, r, r * 0.74, i, 0.16));
    c.fillStyle = `rgba(122,88,150,${0.8 - d * 0.5})`; c.fill(lump(px - r * 0.2, py - r * 0.24, r * 0.6, r * 0.4, i + 40, 0.2));
  }
}

/** Sky, clouds, the Flue, hills and two ranks of rooftops. `horizon` is where the town's feet are. */
export function vista(c: Ctx, w: number, h: number, horizon: number, detail = 1): void {
  c.fillStyle = lin(c, 0, 0, 0, horizon, [[0, "#0a86c2"], [0.4, "#19b6c9"], [0.72, "#8fe8d2"], [0.92, "#fff1a8"], [1, "#ffc48a"]]);
  c.fillRect(0, 0, w, h);
  dabs(c, 60, 0, 0, w, horizon * 0.7, ["#33c9e0", "#0a7fb8", "#6fe0e0"], h * 0.14, 0.1, 3, 0.3);
  // Low sun, off to the right.
  c.fillStyle = rad(c, w * 0.8, horizon * 0.86, 0, h * 0.6, [[0, "rgba(255,255,230,0.95)"], [0.12, "rgba(255,241,168,0.7)"], [1, "rgba(255,210,63,0)"]]);
  c.fillRect(0, 0, w, h);
  cloud(c, w * 0.2, horizon * 0.5, h * 0.2, 11);
  cloud(c, w * 0.52, horizon * 0.3, h * 0.11, 12);
  cloud(c, w * 0.93, horizon * 0.44, h * 0.15, 13);
  cloud(c, w * 0.36, horizon * 0.8, h * 0.07, 14);
  cloud(c, w * 0.72, horizon * 0.74, h * 0.06, 15);
  flue(c, w * 0.64, horizon, horizon * 0.2, h * 0.11);
  // Hills.
  c.fillStyle = "#5fc7b0"; c.fill(blob([[0, horizon], [0, horizon - h * 0.08], [w * 0.2, horizon - h * 0.13], [w * 0.42, horizon - h * 0.05], [w * 0.7, horizon - h * 0.1], [w, horizon - h * 0.06], [w, horizon]]));
  c.fillStyle = "#35a884"; c.fill(blob([[0, horizon], [0, horizon - h * 0.03], [w * 0.3, horizon - h * 0.07], [w * 0.55, horizon - h * 0.02], [w * 0.85, horizon - h * 0.06], [w, horizon - h * 0.02], [w, horizon]]));
  // Far rooftops, hazed.
  const q = rng(21);
  const roofs: [string, string][] = [[P.tangerine, P.tangerineDeep], ["#ff6a4a", "#c93a3a"], [P.teal, P.tealShade], [P.sun, P.tangerine], ["#ff9d5a", "#d9603a"]];
  const walls = ["#fff3d6", "#ffe0b0", "#ffd0b8", "#fbe9a8"];
  for (let x = -20; x < w + 20; ) {
    const hw = h * (0.05 + q() * 0.045) * (1 + detail * 0.3);
    const r = roofs[Math.floor(q() * roofs.length)]!;
    house(c, x, horizon + h * 0.03, hw, h * (0.035 + q() * 0.04), r[0], r[1], walls[Math.floor(q() * 4)]!, 0.3, Math.floor(x) + 3);
    x += hw * (0.8 + q() * 0.4);
    if (q() < 0.4) bush(c, x, horizon + h * 0.01, h * 0.03, Math.floor(x), ["#2f9d78", "#5cc77a", "#a6e66a"], false);
  }
  // Near rooftops.
  c.fillStyle = "#2f9d78"; c.fillRect(0, horizon + h * 0.03, w, h);
  for (let x = -40; x < w + 40; ) {
    const hw = h * (0.1 + q() * 0.08);
    const r = roofs[Math.floor(q() * roofs.length)]!;
    house(c, x, horizon + h * 0.2, hw, h * (0.07 + q() * 0.07), r[0], r[1], walls[Math.floor(q() * 4)]!, 0, Math.floor(x) + 7);
    x += hw * (0.85 + q() * 0.3);
    if (q() < 0.55) bush(c, x - 6, horizon + h * 0.14, h * (0.04 + q() * 0.025), Math.floor(x), [P.leafDeep, P.leaf, P.leafLight], false);
  }
  c.fillStyle = lin(c, 0, horizon + h * 0.1, 0, h, [[0, "rgba(31,125,74,0)"], [1, "rgba(15,82,70,0.5)"]]);
  c.fillRect(0, horizon + h * 0.1, w, h);
}
