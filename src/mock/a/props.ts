// Style mock A: clutter. Three-quarter top-down props; (x, y) is the front-left foot.
import { P, blob, bush, cel, ell, inside, lump, poly, rng, taper, wrect, type Ctx } from "./ink";

export function castShadow(c: Ctx, x: number, y: number, w: number, len: number, d = 10): void {
  c.fillStyle = P.shadow;
  c.fill(poly([[x, y], [x + w, y], [x + w + len, y + len * 0.42], [x + w + len - 4, y + len * 0.42 + d], [x + len, y + len * 0.42 + d], [x, y + 3]]));
}

export function crate(c: Ctx, x: number, y: number, w: number, h: number, d: number, seed = 1, tint = P.wood): void {
  const front = wrect(x, y - h, w, h, 2, seed, 1.2);
  cel(c, front, { base: P.woodShade, shade: P.woodDark, lw: 2.2, sd: 5 });
  inside(c, front, () => {
    c.fillStyle = "rgba(90,44,46,0.5)";
    c.fillRect(x, y - h, 7, h); c.fillRect(x + w - 7, y - h, 7, h);
    for (let i = 1; i < 3; i++) taper(c, [[x + 8, y - h + (h * i) / 3], [x + w - 8, y - h + (h * i) / 3 + 1]], 1.8, P.woodDark);
  });
  const top = wrect(x, y - h - d, w, d, 2, seed + 1, 1.2);
  cel(c, top, { base: tint, shade: P.woodShade, rim: P.woodHi, lw: 2.2, sd: 4, rd: 2.4 });
  inside(c, top, () => {
    for (let i = 1; i < 4; i++) taper(c, [[x + (w * i) / 4, y - h - d + 2], [x + (w * i) / 4 + 1, y - h - 2]], 1.6, P.woodShade);
  });
  for (const cx of [x + 5, x + w - 5]) { c.fillStyle = P.brass; c.fill(ell(cx, y - h - d + 5, 1.8, 1.8)); c.fill(ell(cx, y - h - 5, 1.8, 1.8)); }
}

export function barrel(c: Ctx, x: number, y: number, s = 1, seed = 1): void {
  const w = 46 * s, h = 44 * s;
  const body = blob([[x, y - h], [x + w, y - h], [x + w + 4 * s, y - h / 2], [x + w - 1, y], [x + w / 2, y + 5 * s], [x + 1, y], [x - 4 * s, y - h / 2]]);
  cel(c, body, { base: P.woodShade, shade: P.woodDark, lw: 2.2, sd: 7 * s });
  inside(c, body, () => {
    for (let i = 1; i < 5; i++) taper(c, [[x + (w * i) / 5, y - h], [x + (w * i) / 5 + (i - 2.5) * 1.5, y + 4]], 1.6, P.woodDark);
    c.fillStyle = P.steelShade; c.fillRect(x - 6, y - h * 0.78, w + 12, 5 * s); c.fillRect(x - 6, y - h * 0.22, w + 12, 5 * s);
    c.fillStyle = P.steelHi; c.fillRect(x - 2, y - h * 0.78, w * 0.3, 1.6 * s);
  });
  const top = ell(x + w / 2, y - h, w / 2 + 1, 11 * s);
  cel(c, top, { base: P.wood, shade: P.woodShade, rim: P.woodHi, lw: 2.2, sd: 4, rd: 2 });
  c.strokeStyle = P.steelShade; c.lineWidth = 3 * s; c.stroke(ell(x + w / 2, y - h, w / 2 - 3, 8.5 * s));
}

export function pot(c: Ctx, x: number, y: number, s: number, seed: number, flowers?: string): void {
  const p = poly([[x - 16 * s, y - 26 * s], [x + 16 * s, y - 26 * s], [x + 12 * s, y], [x - 12 * s, y]]);
  bush(c, x, y - 44 * s, 26 * s, seed);
  cel(c, p, { base: P.tangerineDeep, shade: "#a23a2a", rim: "#ffb27a", lw: 2.1, sd: 5 * s, rd: 2 });
  cel(c, wrect(x - 19 * s, y - 31 * s, 38 * s, 8 * s, 3, seed, 0.6), { base: P.tangerine, shade: P.tangerineDeep, lw: 2, sd: 3 });
  if (flowers) {
    const q = rng(seed * 3);
    for (let i = 0; i < 6; i++) {
      const fx = x + (q() - 0.6) * 40 * s, fy = y - 44 * s + (q() - 0.6) * 34 * s;
      c.fillStyle = P.ink; c.fill(lump(fx, fy, 5.6 * s, 5.6 * s, i, 0.2));
      c.fillStyle = flowers; c.fill(lump(fx, fy, 4.4 * s, 4.4 * s, i, 0.2));
      c.fillStyle = P.woodDark; c.fill(ell(fx, fy, 1.6 * s, 1.6 * s));
    }
  }
}

export function sack(c: Ctx, x: number, y: number, s: number, seed: number): void {
  const b = blob([[x - 20 * s, y], [x - 24 * s, y - 20 * s], [x - 10 * s, y - 36 * s], [x - 5 * s, y - 44 * s], [x + 7 * s, y - 43 * s], [x + 10 * s, y - 34 * s], [x + 22 * s, y - 18 * s], [x + 20 * s, y]]);
  cel(c, b, { base: "#f1cf96", shade: "#c9925f", rim: P.cream, lw: 2.1, sd: 7 * s, rd: 2 });
  taper(c, [[x - 8 * s, y - 36 * s], [x + 1 * s, y - 33 * s], [x + 10 * s, y - 35 * s]], 3, P.tangerineDeep);
  taper(c, [[x - 12 * s, y - 20 * s], [x - 9 * s, y - 8 * s]], 1.6, "#a8714a");
}

export function lantern(c: Ctx, x: number, y: number, s = 1): void {
  taper(c, [[x, y - 30 * s], [x, y - 12 * s]], 2.4, P.ink, 0.5);
  cel(c, wrect(x - 9 * s, y - 13 * s, 18 * s, 6 * s, 2, 1, 0.5), { base: P.steelShade, lw: 1.8 });
  const g = wrect(x - 8 * s, y - 8 * s, 16 * s, 18 * s, 4, 2, 0.6);
  cel(c, g, { base: P.sun, shade: P.tangerine, lw: 1.8, sd: 4 });
  c.fillStyle = "#fffbe0"; c.fill(ell(x - 1 * s, y, 3.4 * s, 5 * s));
  cel(c, wrect(x - 9 * s, y + 9 * s, 18 * s, 5 * s, 2, 3, 0.5), { base: P.steelShade, lw: 1.8 });
}
