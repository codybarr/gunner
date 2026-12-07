// Style mock B: the painted undercity backdrop (flat hard-edged layers, no gradients). Fills the rect x,y,w,h.
import { P, blob, oval, poly, rng, taper, type Ctx, type Pt } from "./kit";

export function cityscape(c: Ctx, x: number, y: number, w: number, h: number, seed = 5, towerX = 0.5): void {
  const r = rng(seed), u = h / 400;
  c.save();
  c.beginPath(); c.rect(x, y, w, h); c.clip();
  // air: stacked hard bands from the cavern roof down to the furnace horizon
  const bands: [number, string][] = [[0, "#1a0b44"], [0.16, "#22105a"], [0.32, "#2d1474"], [0.48, "#3d1a8e"], [0.62, "#5a1f9c"], [0.74, "#8a2296"], [0.84, "#c22a86"], [0.92, P.magenta], [0.97, P.furnace]];
  for (const [f, col] of bands) {
    c.fillStyle = col;
    const yy = y + h * f, pts: Pt[] = [[x, y + h], [x, yy]];
    for (let i = 1; i <= 6; i++) pts.push([x + (w * i) / 6, yy + (r() - 0.5) * 16 * u]);
    pts.push([x + w, y + h]);
    c.fill(poly(pts));
  }
  // cavern roof: hanging girders, pipes and stalactite blocks
  c.fillStyle = "#0f0626";
  for (let px = x - 20; px < x + w; ) {
    const bw = (18 + r() * 60) * u, bh = (14 + r() * r() * 110) * u;
    c.fill(poly([[px, y], [px + bw, y], [px + bw - 3 * u, y + bh], [px + 4 * u, y + bh + 6 * u]]));
    if (r() < 0.3) { c.fillRect(px + bw / 2 - 1.5 * u, y + bh, 3 * u, 30 * u * r() + 8 * u); }
    px += bw + r() * 26 * u;
  }
  // search beams
  c.save(); c.globalCompositeOperation = "screen";
  for (const [bx, a, col] of [[0.18, -0.35, P.cyan], [0.82, 0.3, P.magenta], [0.62, -0.12, "#9a6cf0"]] as [number, number, string][]) {
    const ox = x + w * bx, oy = y + h * 0.95, len = h * 1.1;
    c.fillStyle = col; c.globalAlpha = 0.16;
    c.fill(poly([[ox - 5 * u, oy], [ox + 5 * u, oy], [ox + Math.sin(a + 0.07) * len, oy - Math.cos(a + 0.07) * len], [ox + Math.sin(a - 0.07) * len, oy - Math.cos(a - 0.07) * len]]));
  }
  c.restore();

  const skyline = (base: number, hmin: number, hmax: number, col: string, lit: string[], dens: number, wmin: number, wmax: number, rimc?: string): void => {
    for (let px = x - 30 * u; px < x + w; ) {
      const bw = (wmin + r() * (wmax - wmin)) * u, bh = (hmin + r() * (hmax - hmin)) * u, top = y + h * base - bh;
      const step = r() < 0.5 ? bw * (0.2 + r() * 0.3) : 0;
      const pts: Pt[] = [[px, y + h], [px, top + step * 0.6], [px + step, top + step * 0.6], [px + step, top], [px + bw, top + (r() - 0.5) * 6 * u], [px + bw, y + h]];
      c.fillStyle = col; c.fill(poly(pts));
      if (rimc) { c.fillStyle = rimc; c.fillRect(px + step, top, 2.4 * u, bh); c.fillRect(px + step, top, bw - step, 2 * u); }
      if (r() < 0.45) { c.fillStyle = col; c.fillRect(px + bw * r(), top - (10 + r() * 34) * u, 2.6 * u, 50 * u); }
      if (r() < 0.25) { // chimney with a cel smoke plume
        const sx = px + bw * 0.6, sy = top - 16 * u;
        c.fillRect(sx - 4 * u, sy, 8 * u, 20 * u);
        c.fillStyle = "#6a3fc8"; c.fill(blob([[sx - 6 * u, sy], [sx - 14 * u, sy - 18 * u], [sx + 2 * u, sy - 40 * u], [sx + 30 * u, sy - 54 * u], [sx + 44 * u, sy - 40 * u], [sx + 20 * u, sy - 26 * u], [sx + 8 * u, sy - 6 * u]]));
        c.fillStyle = "#8f63e6"; c.fill(oval(sx + 2 * u, sy - 26 * u, 9 * u, 7 * u, 0, 7));
      }
      for (let wy = top + 10 * u; wy < y + h; wy += 11 * u) for (let wx = px + step + 5 * u; wx < px + bw - 6 * u; wx += 9 * u)
        if (r() < dens) { c.fillStyle = lit[(r() * lit.length) | 0]!; c.fillRect(wx, wy, 4.4 * u, 5.4 * u); }
      if (r() < 0.3 && rimc) { // a vertical neon bar sign
        const col2 = lit[(r() * lit.length) | 0]!;
        c.fillStyle = P.ink; c.fillRect(px + bw - 9 * u, top + 12 * u, 8 * u, Math.min(bh - 16 * u, 60 * u));
        c.fillStyle = col2; c.fillRect(px + bw - 7 * u, top + 15 * u, 4 * u, Math.min(bh - 22 * u, 54 * u));
      }
      px += bw + r() * 8 * u;
    }
  };
  skyline(1, 70, 190, "#4a1f9a", ["#b98cff", P.pink], 0.1, 22, 60);

  // the tower you climb: it runs off the top of the frame
  const tx = x + w * towerX, tw = 54 * u;
  const tower = poly([[tx - tw * 1.25, y + h], [tx - tw * 0.78, y - 10], [tx + tw * 0.78, y - 10], [tx + tw * 1.25, y + h]]);
  c.fillStyle = "#1c0b4a"; c.fill(tower);
  c.save(); c.clip(tower);
  c.fillStyle = "#2e1474"; c.fill(poly([[tx - tw * 1.3, y + h], [tx - tw * 0.8, y - 10], [tx - tw * 0.2, y - 10], [tx - tw * 0.4, y + h]]));
  c.fillStyle = P.magenta; c.fill(poly([[tx - tw * 1.25, y + h], [tx - tw * 0.78, y - 10], [tx - tw * 0.7, y - 10], [tx - tw * 1.14, y + h]]));
  c.fillStyle = P.cyan; c.fill(poly([[tx + tw * 1.25, y + h], [tx + tw * 0.78, y - 10], [tx + tw * 0.73, y - 10], [tx + tw * 1.18, y + h]]));
  for (let i = 0, yy = y + h * 0.1; yy < y + h; yy += h * 0.11, i++) {
    c.fillStyle = "#0f0626"; c.fillRect(tx - tw * 1.4, yy, tw * 2.8, 9 * u);
    c.fillStyle = i % 3 === 1 ? P.acid : P.cyan;
    for (let wx = -5; wx <= 5; wx++) if (r() < 0.75) c.fillRect(tx + wx * tw * 0.2 - 3 * u, yy + 2.5 * u, 6 * u, 4 * u);
    for (let wx = -4; wx <= 4; wx++) if (r() < 0.3) { c.fillStyle = r() < 0.5 ? P.brass : "#b98cff"; c.fillRect(tx + wx * tw * 0.22, yy + 20 * u + r() * 12 * u, 4 * u, 7 * u); }
  }
  c.restore();
  // ring gantries
  for (const f of [0.3, 0.63]) {
    taper(c, [[tx - tw * 1.9, y + h * f + 6 * u], [tx, y + h * f + 14 * u], [tx + tw * 1.9, y + h * f + 6 * u]], 7 * u, "#0f0626", 0.15, 0.15);
    taper(c, [[tx - tw * 1.6, y + h * f + 5 * u], [tx, y + h * f + 12 * u], [tx + tw * 1.6, y + h * f + 5 * u]], 2 * u, P.magenta, 0.2, 0.2);
  }

  skyline(1, 40, 130, "#2c1272", [P.acid, P.cyan, P.magenta, "#b98cff"], 0.16, 26, 70, "#5a2fc0");
  skyline(1, 14, 74, "#140838", [P.acid, P.magenta, P.cyan], 0.12, 30, 90, "#3a1a8a");
  c.restore();
}
