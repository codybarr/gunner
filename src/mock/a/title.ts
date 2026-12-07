// Style mock A, view 3: the title. A rooftop over the town, the Flue smoking on the horizon.
import { P, bake, blob, bush, cel, ell, grain, inside, leaf, letter, lump, poly, rad, rng, taper, wrect, type Ctx, type Pt } from "./ink";
import { drawHero } from "./chars";
import { caption, keycap } from "./hud";
import { vista } from "./vista";
import type { View } from "./main";

let bg: HTMLCanvasElement | null = null;
let fg: HTMLCanvasElement | null = null;

interface WordStyle { base: string; shade: string; hi: string; ink: string; halo: string; seed: number }

/** Big cel lettering: flat base, a wavy hard shade across the feet, a crisp light across the shoulders. */
function celWord(dst: Ctx, W: number, H: number, res: number, text: string, x: number, y: number, size: number, s: WordStyle): void {
  const o = { seed: s.seed, round: 0.1, wob: 1.25, track: 0.035 };
  const tmp = bake(W, H, res, (c) => {
    letter(c, text, x, y, size, { ...o, fill: s.base });
    c.globalCompositeOperation = "source-atop";
    const wave: Pt[] = [];
    for (let i = 0; i <= 40; i++) wave.push([x - 40 + i * size * 0.12, y - size * 0.25 + Math.sin(i * 0.9 + s.seed) * size * 0.035]);
    c.fillStyle = s.shade; c.fill(poly([...wave, [x + size * 6, y + size], [x - 40, y + size]]));
    c.fillStyle = s.hi;
    const hiw: Pt[] = [];
    for (let i = 0; i <= 40; i++) hiw.push([x - 40 + i * size * 0.12, y - size * 0.6 + Math.sin(i * 0.7 + s.seed) * size * 0.02]);
    c.fill(poly([...hiw, ...hiw.map(([px, py]) => [px, py + size * 0.07] as Pt).reverse()]));
    c.fillStyle = "rgba(255,255,255,0.9)";
    c.fill(poly([[x + size * 0.1, y - size * 0.69], [x + size * 0.5, y - size * 0.69], [x + size * 0.47, y - size * 0.65], [x + size * 0.07, y - size * 0.65]]));
  });
  letter(dst, text, x + size * 0.035, y + size * 0.08, size, { ...o, fill: "rgba(43,26,58,0.55)", ink: "rgba(43,26,58,0.55)", sw: size * 0.085 });
  letter(dst, text, x, y, size, { ...o, fill: s.halo, ink: s.halo, sw: size * 0.085 });
  letter(dst, text, x, y, size, { ...o, fill: s.ink, ink: s.ink, sw: size * 0.045 });
  dst.drawImage(tmp, 0, 0, W, H);
}

function roof(c: Ctx, W: number, H: number): void {
  // The near rooftop: tangerine tiles, half in sun.
  const top = (x: number): number => 668 - (x / W) * 34;
  const q = rng(61);
  c.fillStyle = "#a23a2a"; c.fill(poly([[-10, top(0)], [W + 10, top(W)], [W + 10, H + 10], [-10, H + 10]]));
  for (let row = 0; row < 7; row++) {
    for (let x = -30 - (row % 2) * 26; x < W + 30; x += 52) {
      const y = top(x) + 6 + row * 24;
      const tile = blob([[x, y], [x + 50, y - 2], [x + 51, y + 22], [x + 40, y + 32], [x + 12, y + 33], [x, y + 23]]);
      const lit = x > W * 0.38 + row * 30;
      cel(c, tile, { base: lit ? (q() < 0.5 ? P.tangerine : "#ff9d3a") : q() < 0.5 ? "#e2551a" : "#d9481f", shade: lit ? P.tangerineDeep : "#a23a2a", rim: lit ? P.sunPale : "#ff9a5a", lw: 1.8, sd: 4, rd: 2.2, ink: "#5a1f2e" });
    }
  }
  // Ridge beam.
  const ridge = poly([[-10, top(0) - 8], [W + 10, top(W) - 8], [W + 10, top(W) + 10], [-10, top(0) + 10]]);
  cel(c, ridge, { base: "#8a4252", shade: "#56263e", rim: "#ffb27a", lw: 2.6, sd: 5, rd: 2.6 });
  // Chimney pot with a weathervane.
  const cx = W * 0.9, cy = top(cx);
  cel(c, wrect(cx - 34, cy - 86, 68, 96, 4, 3, 1.6), { base: "#d9689a", shade: "#9a4a84", rim: "#ffd0b0", lw: 2.6, sd: 9, rd: 3 });
  cel(c, wrect(cx - 42, cy - 100, 84, 20, 5, 4, 1.4), { base: "#f0a0b0", shade: "#b05a8a", rim: "#fff0d6", lw: 2.6, sd: 5, rd: 3 });
  for (let i = 0; i < 3; i++) taper(c, [[cx - 30, cy - 60 + i * 24], [cx + 30, cy - 61 + i * 24]], 2, "#9a4a84");
  taper(c, [[cx, cy - 100], [cx + 1, cy - 190]], 5, P.ink, 0.5);
  c.save(); c.translate(cx + 1, cy - 180); c.rotate(-0.12);
  cel(c, poly([[-46, -5], [20, -5], [20, -14], [48, 0], [20, 14], [20, 5], [-46, 5], [-58, 14], [-58, -14]]), { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: 2.2, sd: 4, rd: 2 });
  c.restore();
  cel(c, lump(cx + 1, cy - 194, 7, 7, 2), { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: 2, sd: 3, rd: 1.4 });
  // A cat keeping watch.
  c.save(); c.translate(W * 0.6, top(W * 0.6) - 8);
  const body = blob([[-20, 0], [-22, -22], [-10, -40], [6, -40], [16, -22], [20, 0]]);
  cel(c, body, { base: "#ff9a3a", shade: "#d9601f", rim: "#ffe0a0", lw: 2.2, sd: 6, rd: 2.2 });
  const head = blob([[-14, -40], [-17, -62], [-9, -54], [3, -54], [11, -63], [10, -40], [-2, -34]]);
  cel(c, head, { base: "#ff9a3a", shade: "#d9601f", rim: "#ffe0a0", lw: 2.2, sd: 4, rd: 2 });
  taper(c, [[16, -4], [34, -2], [44, 6], [38, 16]], 11, P.ink, 0.3); taper(c, [[16, -4], [34, -2], [44, 6], [38, 15]], 6.5, "#ff9a3a", 0.3);
  c.restore();
}

const MENU: [string, string][] = [["Climb", "a new run"], ["Smithy", "7 stamped"], ["Parts book", "7 of 40"], ["Options", ""]];

export const titleView: View = {
  bake(W, H, res) {
    bg = bake(W, H, res, (c) => {
      vista(c, W, H, H * 0.63, 1);
      // Sun rays, fanning from low on the right.
      c.save(); c.globalCompositeOperation = "screen";
      const sx = W * 0.8, sy = H * 0.54;
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (0.62 + i * 0.085);
        c.fillStyle = "rgba(255,236,170,0.09)";
        c.fill(poly([[sx, sy], [sx + Math.cos(a) * 1800, sy + Math.sin(a) * 1800], [sx + Math.cos(a + 0.035) * 1800, sy + Math.sin(a + 0.035) * 1800]]));
      }
      c.restore();
      roof(c, W, H);
      grain(c, W, H, 0.08);
      // Lettering.
      celWord(c, W, H, res, "Brass", 76, 232, 168, { base: P.brass, shade: "#e8891f", hi: P.brassHi, ink: P.ink, halo: P.cream, seed: 3 });
      celWord(c, W, H, res, "&", 150, 368, 104, { base: P.tangerine, shade: P.tangerineDeep, hi: P.sunPale, ink: P.ink, halo: P.cream, seed: 5 });
      celWord(c, W, H, res, "Soot", 248, 388, 168, { base: "#4b3a6c", shade: P.soot, hi: "#9a7fc0", ink: P.ink, halo: P.cream, seed: 8 });
    });
    fg = bake(W, H, res, (c) => {
      // Leaves in the near corners frame the view.
      c.filter = "blur(1.5px)";
      const dark = ["#0b3d3c", P.leafDark, P.leafDeep, P.leaf];
      for (const [x, y, r] of [[W - 60, -10, 150], [W - 250, -50, 110], [W + 20, 190, 100], [-30, -40, 120], [130, -70, 90]] as [number, number, number][]) bush(c, x, y, r, Math.floor(x + r), dark, false);
      c.filter = "none";
      const q = rng(4);
      for (let i = 0; i < 26; i++) { c.fillStyle = i % 3 ? P.leaf : P.leafLight; leaf(c, W - 330 + q() * 330, q() * 260, 14 + q() * 12, q() * 6); }
      for (let i = 0; i < 12; i++) { c.fillStyle = i % 3 ? P.leaf : P.leafLight; leaf(c, q() * 240, q() * 110, 12 + q() * 10, q() * 6); }
      c.fillStyle = rad(c, W * 0.5, H * 0.45, H * 0.5, H * 1.1, [[0, "rgba(60,20,80,0)"], [1, "rgba(60,20,80,0.4)"]]);
      c.fillRect(0, 0, W, H);
    });
  },

  draw(c, t, W, H) {
    if (!bg || !fg) return;
    c.drawImage(bg, 0, 0, W, H);

    // Birds over the town.
    for (let i = 0; i < 5; i++) {
      const bx = ((t * 14 + i * 190) % (W + 200)) - 100, by = 330 + Math.sin(i * 3.1) * 50 + Math.sin(t + i) * 6;
      const flap = Math.sin(t * 7 + i * 2) * 5;
      taper(c, [[bx - 9, by - flap], [bx, by], [bx + 9, by - flap]], 3.2, P.ink, 0.5);
    }
    // Soot specks drifting off the letters of "Soot".
    for (let i = 0; i < 14; i++) {
      const u = (t * 0.12 + i / 14) % 1;
      c.fillStyle = `rgba(44,34,56,${0.8 * (1 - u)})`;
      c.fill(lump(420 + ((i * 97) % 300) + u * 150, 268 - u * 46 + Math.sin(i + u * 6) * 6, 4.5 * (1 - u * 0.5), 3.6 * (1 - u * 0.5), i, 0.25));
    }

    // The apprentice, looking up at the climb.
    const hx = W * 0.72, hy = 668 - 0.72 * 34 - 6;
    c.save(); c.translate(hx, hy); c.scale(2.5, 2.5);
    drawHero(c, t * 0.5, 0.42, { back: true });
    c.restore();

    // Signpost menu.
    const px = 150, py = 470;
    cel(c, wrect(px - 9, py - 30, 18, 216, 4, 3, 1.4), { base: "#8a4252", shade: "#56263e", rim: "#ffb27a", lw: 2.6, sd: 5, rd: 2.4 });
    cel(c, lump(px, py - 34, 13, 11, 2), { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: 2.2, sd: 4, rd: 1.8 });
    MENU.forEach(([name, sub], i) => {
      const hot = i === 0;
      c.save();
      c.translate(px - 26 + (hot ? Math.sin(t * 3) * 4 + 12 : 0), py + i * 52);
      c.rotate([-0.04, 0.025, -0.02, 0.03][i]!);
      const w = hot ? 290 : 262, h = hot ? 50 : 42;
      const plank = poly([[0, -h / 2], [w - 26, -h / 2 - 2], [w, 0], [w - 26, h / 2 + 2], [0, h / 2], [8, 0]]);
      c.fillStyle = "rgba(43,26,58,0.4)"; c.fill(poly([[6, -h / 2 + 8], [w - 20, -h / 2 + 6], [w + 6, 8], [w - 20, h / 2 + 10], [6, h / 2 + 8], [14, 8]]));
      if (hot) { c.strokeStyle = P.sunPale; c.lineWidth = 10 + Math.sin(t * 3) * 2; c.lineJoin = "round"; c.globalAlpha = 0.8; c.stroke(plank); c.globalAlpha = 1; }
      cel(c, plank, hot ? { base: P.tangerine, shade: P.tangerineDeep, rim: P.sunPale, lw: 2.8, sd: 6, rd: 2.6 } : { base: "#16939a", shade: "#0c6f86", rim: "#8ff0e0", lw: 2.4, sd: 5, rd: 2.2 });
      for (const sy of [-h / 2 + 9, h / 2 - 9]) cel(c, lump(22, sy, 3.4, 3.4, i), { base: P.brassHi, shade: P.brassShade, lw: 1.2, sd: 1.2 });
      letter(c, name, 38, hot ? 12 : 9, hot ? 32 : 24, { fill: P.cream, ink: P.ink, sw: hot ? 3 : 2.4, seed: i + 2 });
      if (sub) letter(c, sub, w - 34, 6, 12.5, { fill: hot ? P.ink : P.cream, align: "right", weight: 800, wob: 0.5, seed: i });
      c.restore();
    });
    // A cartridge for a cursor.
    c.save(); c.translate(px - 60 + Math.sin(t * 3) * 5, py); c.rotate(-0.04);
    const b = blob([[-18, -7], [8, -7], [17, -3.5], [22, 0], [17, 3.5], [8, 7], [-18, 7]]);
    cel(c, b, { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: 2, sd: 3, rd: 1.6 });
    inside(c, b, () => { c.fillStyle = P.copper; c.fillRect(8, -8, 16, 16); });
    c.restore();

    // Drifting leaves and motes of light.
    const q = rng(9);
    for (let i = 0; i < 16; i++) {
      const u = (q() + t * (0.02 + q() * 0.02)) % 1, v = q();
      c.fillStyle = [P.leaf, P.sun, P.tangerine, P.leafLight][i % 4]!;
      leaf(c, W * (1.05 - u * 1.2) + Math.sin(t + i) * 20, v * H * 0.5 + u * H * 0.6, 7 + q() * 5, t * (0.6 + q()) + i);
    }
    for (let i = 0; i < 40; i++) {
      const x = q() * W, y = q() * H, ph = q() * 6;
      c.globalAlpha = 0.5 * Math.sin(t * 1.2 + ph) ** 2;
      c.fillStyle = "#fff6c8"; c.fill(ell(x + Math.sin(t * 0.4 + ph) * 14, y - ((t * 6) % 40), 1 + q() * 2.2, 1 + q() * 2.2));
    }
    c.globalAlpha = 1;
    c.drawImage(fg, 0, 0, W, H);

    caption(c, "one gun, rebuilt every climb", 84, 428, 20, P.cream, "left", 3);
    keycap(c, W - 236, H - 44, "enter"); caption(c, "to start", W - 178, H - 30, 16, P.cream, "left", 4);
    caption(c, "working title · style mock A", W - 30, H - 8, 11, "rgba(255,243,214,0.8)", "right", 6);
  },
};
