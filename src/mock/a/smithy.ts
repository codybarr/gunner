// Style mock A, view 2: the smithy between runs. The gun lies on the bench in the window light.
import { P, bake, blob, bush, cel, dabs, dashed, ell, grain, inside, leaf, letter, lin, lump, paragraph, poly, rng, shaft, star, taper, wrect, type Ctx, type Pt } from "./ink";
import { SLOT_ANCHOR, drawGun, drawSlot, type SlotId } from "./gun";
import { caption, keycap, slotIcon } from "./hud";
import { vista } from "./vista";
import type { View } from "./main";

const BENCH_Y = 400, GS = 1.4;
let bg: HTMLCanvasElement | null = null;
let gunShadow: HTMLCanvasElement | null = null;
let over: HTMLCanvasElement | null = null;

const lightPatch = (): Pt[] => [[230, BENCH_Y], [640, BENCH_Y], [1090, 800], [470, 800]];

function tool(c: Ctx, kind: number, x: number, y: number): void {
  c.save(); c.translate(x, y);
  const metal = { base: P.steel, shade: P.steelShade, rim: P.steelHi, lw: 1.9, sd: 3, rd: 1.4 };
  const handle = { base: P.tangerine, shade: P.tangerineDeep, rim: P.peach, lw: 1.9, sd: 3, rd: 1.4 };
  if (kind === 0) { // hammer
    cel(c, wrect(-5, -6, 10, 70, 3, 2, 0.8), { ...handle, base: P.wood, shade: P.woodShade, rim: P.woodHi });
    cel(c, wrect(-22, -20, 44, 18, 4, 3, 0.8), metal);
  } else if (kind === 1) { // tongs
    for (const s of [-1, 1]) cel(c, blob([[s * 2, -20], [s * 9, -8], [s * 3, 6], [s * 8, 34], [s * 12, 62], [s * 7, 62], [s * 2, 34], [-s * 3, 6], [s * 4, -8]]), metal);
    cel(c, lump(0, 6, 4, 4, 2), { base: P.brass, shade: P.brassShade, lw: 1.5, sd: 1.5 });
  } else if (kind === 2) { // wrench
    cel(c, blob([[-5, -4], [-12, -14], [-9, -22], [-3, -15], [3, -15], [9, -22], [12, -14], [5, -4], [5, 50], [0, 56], [-5, 50]]), metal);
  } else if (kind === 3) { // file
    cel(c, wrect(-4, -22, 8, 50, 2, 4, 0.5), metal);
    cel(c, wrect(-6, 26, 12, 30, 5, 5, 0.6), handle);
  } else { // screwdriver
    cel(c, wrect(-2, -22, 4, 40, 1, 6, 0.4), metal);
    cel(c, wrect(-6, 14, 12, 34, 5, 7, 0.6), { ...handle, base: P.sky, shade: P.skyDeep, rim: P.skyPale });
  }
  c.restore();
}

function paintRoom(c: Ctx, W: number, H: number): void {
  // Plaster wall, warm even in shade.
  c.fillStyle = lin(c, 0, 0, 0, BENCH_Y, [[0, "#f6ac74"], [1, "#e58468"]]);
  c.fillRect(0, 0, W, BENCH_Y);
  dabs(c, 160, 0, 0, W, BENCH_Y, ["#ffc48a", "#e2706a", "#f9b08a", "#d9689a", "#ffd9a0"], 46, 0.14, 21);
  const q = rng(13);
  for (const [bx, by, n] of [[470, 250, 8], [W - 420, 60, 6], [900, 300, 7]] as [number, number, number][]) {
    for (let i = 0; i < n; i++) {
      const rx = bx + (i % 3) * 30 + (Math.floor(i / 3) % 2) * 15, ry = by + Math.floor(i / 3) * 15;
      cel(c, wrect(rx, ry, 27, 12, 2, i + bx, 0.8), { base: i % 2 ? "#cf5a44" : "#b84a44", shade: "#8f3540", rim: "#ff9a6e", lw: 1.2, sd: 2, rd: 1.2, ink: "#7a2f3e" });
    }
  }
  // Teal wainscot.
  const wy = 306;
  for (let x = -6; x < W; ) {
    const w = 46 + q() * 16;
    cel(c, wrect(x, wy, w - 2, BENCH_Y - wy + 6, 2, Math.floor(x), 1), { base: q() < 0.5 ? "#14999c" : "#0f8794", shade: "#0a5f7a", rim: "#6fd8cc", lw: 1.6, sd: 4, rd: 1.6, ink: "#06304a" });
    x += w;
  }
  cel(c, wrect(-10, wy - 8, W + 20, 13, 3, 4, 1), { base: "#7a3a4a", shade: "#56263e", rim: "#e08a5a", lw: 2.2, sd: 3, rd: 2 });
  // Timber post.
  cel(c, wrect(418, -10, 22, wy + 4, 2, 5, 1.2), { base: "#7a3a4a", shade: "#56263e", rim: "#e08a5a", lw: 2.4, sd: 5, rd: 2.4 });

  // The window: the town, and the Flue over it.
  const wx = 56, wtop = 44, ww = 344, wh = 252;
  cel(c, wrect(wx - 14, wtop - 14, ww + 28, wh + 28, 6, 7, 1.6), { base: "#8a4252", shade: "#56263e", rim: "#ffb27a", lw: 2.8, sd: 6, rd: 2.6 });
  c.save();
  const glass = wrect(wx, wtop, ww, wh, 3, 8, 1);
  c.clip(glass);
  c.translate(wx, wtop);
  vista(c, ww, wh, wh * 0.66, 0);
  bush(c, 20, wh + 10, 60, 5, [P.leafDark, P.leafDeep, P.leaf, P.leafLight], false);
  bush(c, ww - 10, wh + 24, 54, 6, [P.leafDark, P.leafDeep, P.leaf, P.leafLight], false);
  c.fillStyle = "rgba(255,255,255,0.16)"; c.fill(poly([[60, 0], [110, 0], [20, wh], [-30, wh]])); c.fill(poly([[130, 0], [144, 0], [54, wh], [40, wh]]));
  c.restore();
  c.strokeStyle = P.ink; c.lineWidth = 2.4; c.stroke(glass);
  cel(c, wrect(wx + ww / 2 - 5, wtop - 2, 10, wh + 4, 1, 9, 0.5), { base: "#8a4252", shade: "#56263e", rim: "#ffb27a", lw: 1.9, sd: 2, rd: 1.6 });
  cel(c, wrect(wx - 2, wtop + wh * 0.42, ww + 4, 9, 1, 10, 0.5), { base: "#8a4252", shade: "#56263e", rim: "#ffb27a", lw: 1.9, sd: 2, rd: 1.6 });
  cel(c, wrect(wx - 26, wtop + wh + 10, ww + 52, 16, 4, 11, 1), { base: "#f4b877", shade: "#b5604e", rim: P.cream, lw: 2.4, sd: 4, rd: 2.4 });
  // Sill: a pot of sunflowers and a cat asleep in the warm.
  const sy = wtop + wh + 10;
  c.save(); c.translate(wx + 44, sy);
  bush(c, 0, -52, 30, 31);
  for (const [fx, fy] of [[-14, -70], [12, -82], [20, -56], [-4, -48]] as Pt[]) {
    c.fillStyle = P.ink; c.fill(star(fx, fy, 7, 12, 9, 0.2, 3)); c.fillStyle = P.sun; c.fill(star(fx, fy, 6, 10.5, 9, 0.2, 3));
    c.fillStyle = P.woodDark; c.fill(ell(fx, fy, 4, 4));
  }
  cel(c, poly([[-20, -30], [20, -30], [15, 0], [-15, 0]]), { base: P.tangerineDeep, shade: "#a23a2a", rim: "#ffb27a", lw: 2.1, sd: 5, rd: 2 });
  cel(c, wrect(-23, -35, 46, 9, 3, 2, 0.6), { base: P.tangerine, shade: P.tangerineDeep, lw: 2, sd: 3 });
  c.restore();
  c.save(); c.translate(wx + 250, sy);
  const cat = blob([[-52, 0], [-56, -18], [-40, -32], [-10, -36], [20, -30], [40, -30], [50, -18], [50, 0]]);
  cel(c, cat, { base: "#ff9a3a", shade: "#d9601f", rim: "#ffe0a0", lw: 2.2, sd: 7, rd: 2.4 });
  inside(c, cat, () => { c.fillStyle = "#d9601f"; for (let i = 0; i < 4; i++) c.fill(poly([[-34 + i * 16, -40], [-28 + i * 16, -40], [-30 + i * 16, -22]])); });
  const head = blob([[26, -6], [22, -24], [26, -40], [32, -30], [44, -30], [52, -40], [56, -22], [52, -6], [38, 0]]);
  cel(c, head, { base: "#ff9a3a", shade: "#d9601f", rim: "#ffe0a0", lw: 2.2, sd: 4, rd: 2 });
  taper(c, [[30, -17], [34, -14], [38, -17]], 2.2, P.ink); taper(c, [[43, -17], [47, -14], [51, -17]], 2.2, P.ink);
  c.fillStyle = P.heart; c.fill(ell(40.5, -10, 2, 1.5));
  c.restore();

  // Shelves on the right: jars, tins, spare parts, a fern.
  const sx = W - 286;
  for (const [yy, seed] of [[110, 1], [206, 2]] as Pt[]) {
    cel(c, wrect(sx, yy, 250, 11, 2, seed, 1), { base: P.wood, shade: P.woodShade, rim: P.woodHi, lw: 2.2, sd: 4, rd: 2 });
    for (const bx of [sx + 14, sx + 226]) cel(c, poly([[bx, yy + 11], [bx + 9, yy + 11], [bx, yy + 30]]), { base: P.woodShade, lw: 1.8 });
  }
  const jars = [P.sun, P.sky, P.heart, P.leaf, P.tangerine, P.cream, "#b48cf0"];
  for (let i = 0; i < 6; i++) {
    const jx = sx + 12 + i * 31, jh = 30 + ((i * 7) % 3) * 9;
    const jar = wrect(jx, 110 - jh, 23, jh, 6, 90 + i, 0.8);
    cel(c, jar, { base: jars[i]!, shade: "rgba(60,30,90,0.32)", rim: "#ffffff", lw: 1.9, sd: 6, rd: 2 });
    cel(c, wrect(jx + 2, 106 - jh, 19, 6, 2, i, 0.4), { base: P.woodDark, lw: 1.5 });
    if (i % 2) { c.fillStyle = P.paper; c.fill(wrect(jx + 4, 110 - jh * 0.6, 15, 9, 1, i, 0.5)); }
  }
  bush(c, sx + 224, 80, 28, 44);
  cel(c, poly([[sx + 208, 84], [sx + 240, 84], [sx + 236, 110], [sx + 212, 110]]), { base: P.teal, shade: P.tealShade, rim: "#8ff0e0", lw: 2, sd: 4, rd: 1.6 });
  // Lower shelf: a bell-mouth, a box of springs, books.
  cel(c, poly([[sx + 16, 180], [sx + 46, 172], [sx + 62, 160], [sx + 62, 206], [sx + 46, 196], [sx + 16, 192]]), { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: 2, sd: 5, rd: 2 });
  crateBox(c, sx + 78, 206, 50, 30);
  const books = [P.heart, P.teal, P.sun, P.tangerineDeep, "#8a6ad0"];
  for (let i = 0; i < 5; i++) cel(c, wrect(sx + 142 + i * 15, 206 - 44 - (i % 2) * 6, 13, 44 + (i % 2) * 6, 2, i + 50, 0.6), { base: books[i]!, shade: "rgba(60,30,90,0.35)", rim: "rgba(255,255,255,0.7)", lw: 1.7, sd: 3, rd: 1.4 });
  cel(c, lump(sx + 232, 190, 14, 15, 3, 0.03, 12), { base: P.copper, shade: P.copperShade, rim: "#ffc79a", lw: 2, sd: 5, rd: 1.8 });
  // Tools on hooks under the shelf.
  for (let i = 0; i < 5; i++) {
    const hx = sx + 28 + i * 49;
    c.save(); c.translate(hx, 248); c.rotate(i % 2 ? 0.05 : -0.04); c.scale(0.86, 0.86);
    c.fillStyle = "rgba(90,40,110,0.3)"; c.fillRect(2, -12, 9, 64);
    tool(c, i, 0, 0); c.restore();
    cel(c, lump(hx, 226, 3, 3, i), { base: P.brass, shade: P.brassShade, lw: 1.3, sd: 1.2 });
  }

  // Bunting across the room.
  const bx0 = 440, bx1 = W - 20;
  const sag = (u: number): Pt => [bx0 + (bx1 - bx0) * u, 8 + Math.sin(u * Math.PI) * 26];
  const cols = [P.sun, P.sky, P.heart, P.leaf, P.tangerine, P.cream];
  for (let i = 0; i < 16; i++) {
    const [fx, fy] = sag((i + 0.5) / 16);
    cel(c, poly([[fx - 13, fy], [fx + 13, fy + 1], [fx + (q() - 0.5) * 6, fy + 28]]), { base: cols[i % 6]!, shade: "rgba(60,30,90,0.3)", lw: 1.7, sd: 3 });
  }
  const line: Pt[] = []; for (let i = 0; i <= 16; i++) line.push(sag(i / 16));
  taper(c, line, 3, P.ink, 0.5);

  // The bench top.
  c.fillStyle = lin(c, 0, BENCH_Y, 0, H, [[0, "#e9a058"], [1, "#d27c40"]]);
  c.fillRect(0, BENCH_Y, W, H - BENCH_Y);
  dabs(c, 140, 0, BENCH_Y, W, H - BENCH_Y, ["#ffc078", "#c9703a", "#f6ac6a", "#e08a6a"], 70, 0.16, 33, 0.16);
  let py = BENCH_Y;
  for (let i = 0; i < 5; i++) {
    const ph = 56 + i * 22;
    taper(c, [[-20, py + ph], [W * 0.4, py + ph + 2], [W + 20, py + ph - 1]], 4.5, "#8a4630", 0.5);
    c.fillStyle = "rgba(255,226,170,0.5)"; c.fillRect(0, py + ph + 2.5, W, 2);
    for (let k = 0; k < 9; k++) {
      const gx = q() * W, gy = py + 8 + q() * (ph - 16), gl = 60 + q() * 180;
      taper(c, [[gx, gy], [gx + gl * 0.5, gy + (q() - 0.5) * 6], [gx + gl, gy + (q() - 0.5) * 4]], 2.2, "rgba(160,84,48,0.6)", 0.5);
    }
    if (i % 2) { const kx = q() * W, ky = py + ph * 0.5; c.strokeStyle = "rgba(138,70,48,0.8)"; c.lineWidth = 2; c.stroke(lump(kx, ky, 10, 5, i, 0.2)); c.fillStyle = "rgba(138,70,48,0.7)"; c.fill(ell(kx, ky, 4, 2)); }
    py += ph;
  }
  c.fillStyle = lin(c, 0, BENCH_Y, 0, BENCH_Y + 26, [[0, "rgba(90,40,110,0.55)"], [1, "rgba(90,40,110,0)"]]);
  c.fillRect(0, BENCH_Y, W, 26);
  taper(c, [[-10, BENCH_Y], [W / 2, BENCH_Y + 1.5], [W + 10, BENCH_Y]], 5, P.ink, 0.5);
}

function crateBox(c: Ctx, x: number, y: number, w: number, h: number): void {
  const b = wrect(x, y - h, w, h, 2, 3, 1);
  cel(c, b, { base: P.wood, shade: P.woodShade, rim: P.woodHi, lw: 2, sd: 4, rd: 1.8 });
  taper(c, [[x + 3, y - h / 2], [x + w - 3, y - h / 2 + 1]], 1.8, P.woodShade);
  for (let i = 0; i < 3; i++) { c.strokeStyle = P.steelHi; c.lineWidth = 2; c.beginPath(); c.arc(x + 12 + i * 13, y - h - 2, 5, Math.PI, 0); c.stroke(); }
}

function paintBenchClutter(c: Ctx, W: number, H: number, gx0: number, gy0: number): void {
  // The felt mat the gun lies on.
  c.save(); c.translate(gx0 + 165, gy0 + 62); c.rotate(-0.012);
  const mw = 770, mh = 366;
  c.fillStyle = "rgba(90,40,110,0.4)"; c.fill(wrect(-mw / 2 + 8, -mh / 2 + 10, mw, mh, 16, 4, 3));
  const mat = wrect(-mw / 2, -mh / 2, mw, mh, 16, 4, 3);
  cel(c, mat, { base: "#4e3278", shade: "#3a2460", lw: 2.6, sd: 0 });
  inside(c, mat, () => dabs(c, 80, -mw / 2, -mh / 2, mw, mh, ["#6a4696", "#3a2460", "#5a3a8a", "#7a52a8"], 50, 0.2, 9));
  dashed(c, wrect(-mw / 2 + 12, -mh / 2 + 12, mw - 24, mh - 24, 10, 5, 2.4), P.tangerine, 2.4, 0, [9, 7]);
  c.restore();

  // Left of the mat: blueprint, mug, oil can, loose rounds.
  c.save(); c.translate(120, 590); c.rotate(-0.16);
  const sheet = wrect(-96, -70, 192, 140, 3, 6, 2);
  c.fillStyle = "rgba(90,40,110,0.3)"; c.fill(wrect(-90, -62, 192, 140, 3, 6, 2));
  cel(c, sheet, { base: "#d6f4f0", shade: "#a6dbe0", lw: 2, sd: 6 });
  inside(c, sheet, () => {
    c.strokeStyle = "rgba(10,127,166,0.25)"; c.lineWidth = 1;
    for (let i = -6; i < 7; i++) { c.beginPath(); c.moveTo(i * 16, -80); c.lineTo(i * 16, 80); c.stroke(); c.beginPath(); c.moveTo(-100, i * 16); c.lineTo(100, i * 16); c.stroke(); }
  });
  // Pencil sketch of a barrel.
  const pencil = "rgba(10,90,140,0.85)";
  taper(c, [[-70, -20], [0, -24], [60, -22]], 2.2, pencil, 0.5); taper(c, [[-70, 4], [0, 2], [60, 4]], 2.2, pencil, 0.5);
  taper(c, [[-70, -20], [-72, -8], [-70, 4]], 2, pencil); taper(c, [[60, -22], [66, -9], [60, 4]], 2, pencil);
  for (let i = 0; i < 4; i++) c.stroke(ell(-40 + i * 26, -9, 4, 10));
  letter(c, "mk. II ?", -64, 40, 15, { fill: pencil, weight: 700, seed: 3 });
  taper(c, [[10, 30], [40, 26], [70, 34]], 1.6, pencil); taper(c, [[10, 42], [36, 40], [56, 44]], 1.6, pencil);
  c.restore();
  // Mug.
  c.save(); c.translate(196, 462);
  c.fillStyle = P.shadow; c.fill(ell(14, 26, 34, 10));
  c.strokeStyle = P.ink; c.lineWidth = 11; c.beginPath(); c.arc(26, 2, 13, -1.2, 1.2); c.stroke();
  c.strokeStyle = P.sky; c.lineWidth = 6; c.beginPath(); c.arc(26, 2, 13, -1.2, 1.2); c.stroke();
  cel(c, blob([[-24, -22], [24, -22], [24, 8], [20, 24], [0, 29], [-20, 24], [-24, 8]]), { base: P.sky, shade: P.skyDeep, rim: P.skyPale, lw: 2.2, sd: 7, rd: 2.4 });
  cel(c, ell(0, -22, 24, 9), { base: P.cream, lw: 2 });
  c.fillStyle = "#a8552a"; c.fill(ell(0, -21, 20, 6.5)); c.fillStyle = "#d98a4a"; c.fill(ell(-5, -22, 9, 2.4));
  c.restore();
  // Oil can.
  c.save(); c.translate(70, 470);
  c.fillStyle = P.shadow; c.fill(ell(12, 22, 30, 9));
  taper(c, [[10, -34], [30, -50], [56, -54]], 7, P.ink, 0.25); taper(c, [[10, -34], [30, -50], [55, -54]], 3.6, P.brass, 0.25);
  cel(c, blob([[-22, 22], [-22, -8], [-8, -32], [8, -32], [22, -8], [22, 22], [0, 26]]), { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: 2.2, sd: 7, rd: 2.4 });
  c.fillStyle = P.tangerineDeep; c.fill(wrect(-14, -4, 28, 14, 3, 2, 0.6)); letter(c, "OIL", 0, 7, 10, { align: "center", fill: P.cream });
  c.restore();
  // Loose rounds and screws.
  const q = rng(88);
  for (let i = 0; i < 9; i++) {
    const rx = i < 5 ? 40 + q() * 190 : W - 220 + q() * 180, ry = i < 5 ? 690 + q() * 80 : 450 + q() * 60;
    c.save(); c.translate(rx, ry); c.rotate(q() * 6);
    c.fillStyle = P.shadow; c.fill(wrect(-12, 0, 30, 10, 4, 1, 0.5));
    const b = blob([[-14, -5], [8, -5], [15, -2.5], [18, 0], [15, 2.5], [8, 5], [-14, 5]]);
    cel(c, b, { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: 1.8, sd: 2.4, rd: 1.4 });
    inside(c, b, () => { c.fillStyle = P.copper; c.fillRect(8, -6, 12, 12); });
    c.restore();
  }
  // Right of the mat: polishing rag, tray of screws, tools.
  c.save(); c.translate(W - 120, 500);
  c.fillStyle = P.shadow; c.fill(wrect(-56, -22, 124, 62, 5, 2, 1));
  cel(c, wrect(-62, -30, 124, 60, 5, 2, 1.4), { base: P.wood, shade: P.woodShade, rim: P.woodHi, lw: 2.2, sd: 5, rd: 2.2 });
  cel(c, wrect(-54, -22, 108, 44, 3, 3, 1), { base: P.woodDark, lw: 1.6 });
  for (let i = 0; i < 16; i++) { const sx = -44 + q() * 88, sy = -14 + q() * 28; cel(c, lump(sx, sy, 4, 4, i), { base: i % 3 ? P.steelHi : P.brass, shade: P.steelShade, lw: 1.2, sd: 1.4 }); taper(c, [[sx - 2.5, sy + 1], [sx + 2.5, sy - 1]], 1.4, P.ink); }
  c.restore();
  c.save(); c.translate(60, 730); c.rotate(1.2); tool(c, 4, 0, 0); c.restore();
  c.save(); c.translate(W - 60, 566); c.rotate(-0.4); tool(c, 2, 0, 0); c.restore();
}

function paintLight(c: Ctx, W: number, H: number): void {
  const p = lightPatch();
  const sh = new Path2D();
  sh.rect(0, BENCH_Y, W, H - BENCH_Y);
  sh.addPath(poly(p));
  c.save();
  c.globalCompositeOperation = "multiply";
  c.fillStyle = "rgba(150,112,214,0.52)";
  c.fill(sh, "evenodd");
  const mid = (a: Pt, b: Pt, u: number): Pt => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  c.fill(poly([mid(p[0]!, p[1]!, 0.48), mid(p[0]!, p[1]!, 0.52), mid(p[3]!, p[2]!, 0.52), mid(p[3]!, p[2]!, 0.48)]));
  // The far end of the room falls into dusk.
  c.fillStyle = lin(c, 380, 0, W, 0, [[0, "rgba(150,112,214,0)"], [1, "rgba(130,92,204,0.36)"]]);
  c.fillRect(380, 0, W, BENCH_Y);
  c.restore();
  c.save();
  c.globalCompositeOperation = "screen"; c.filter = "blur(26px)";
  c.fillStyle = "rgba(255,180,80,0.34)"; c.fill(poly(p));
  c.fillStyle = "rgba(255,230,160,0.22)"; c.fill(wrect(40, 30, 380, 290, 20, 2, 1));
  c.restore();
}

interface Card { name: string; rarity: 1 | 2 | 3; tier: string; text: string; cost: string; tint: string; art: (c: Ctx, t: number) => void }

function artRocketRack(c: Ctx, t: number): void {
  const pod = wrect(-62, -30, 74, 60, 8, 3, 1);
  cel(c, pod, { base: P.steel, shade: P.steelShade, rim: P.steelHi, lw: 2.2, sd: 7, rd: 2.2 });
  cel(c, wrect(-66, -8, 82, 9, 2, 4, 0.6), { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: 1.8, sd: 2.4, rd: 1.4 });
  for (const [hx, hy] of [[-40, -17], [-10, -17], [-40, 17], [-10, 17]] as Pt[]) {
    c.fillStyle = P.ink; c.fill(ell(hx, hy, 10.5, 10.5));
    cel(c, lump(hx, hy, 6.5, 6.5, hx + hy), { base: P.tangerine, shade: P.tangerineDeep, rim: P.sunPale, lw: 0, sd: 2.4, rd: 1.6 });
  }
  // One on its way.
  const k = Math.sin(t * 3) * 2;
  c.save(); c.translate(44 + k, -6); c.rotate(-0.22);
  c.fillStyle = P.sun; c.fill(star(-22, 0, 4, 13, 5, t * 3, 2)); c.fillStyle = "#fffbe0"; c.fill(star(-21, 0, 2, 7, 5, t * 3, 2));
  cel(c, poly([[-18, -9], [-10, -5], [-10, 5], [-18, 9]]), { base: P.teal, shade: P.tealShade, lw: 1.7, sd: 2 });
  cel(c, blob([[-12, -6], [10, -6], [22, 0], [10, 6], [-12, 6]]), { base: P.cream, shade: P.paperShade, lw: 1.9, sd: 3 });
  cel(c, blob([[8, -6], [22, 0], [8, 6]]), { base: P.tangerine, shade: P.tangerineDeep, lw: 1.6, sd: 2 });
  c.restore();
}
function artBuckmaw(c: Ctx, t: number): void {
  const b = poly([[-62, -11], [-4, -13], [26, -30], [34, -28], [34, 28], [26, 30], [-4, 13], [-62, 11]]);
  cel(c, b, { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: 2.2, sd: 7, rd: 2.4 });
  cel(c, wrect(-30, -15, 10, 30, 2, 2, 0.5), { base: P.steel, shade: P.steelShade, rim: P.steelHi, lw: 1.8, sd: 3, rd: 1.4 });
  c.fillStyle = P.ink; c.fill(ell(33, 0, 5, 25));
  for (let i = 0; i < 6; i++) {
    const a = (i - 2.5) * 0.24, d = 24 + ((t * 30 + i * 5) % 14);
    cel(c, lump(36 + Math.cos(a) * d, Math.sin(a) * d * 1.3, 3.6, 3.6, i), { base: P.sun, shade: P.brassShade, lw: 1.4, sd: 1.4 });
  }
}
function artThunderRail(c: Ctx, t: number): void {
  for (const y of [-22, 12]) cel(c, wrect(-62, y, 124, 10, 3, y + 30, 0.8), { base: P.steel, shade: P.steelShade, rim: P.steelHi, lw: 2, sd: 3, rd: 1.6 });
  for (const x of [-56, -10, 36]) cel(c, wrect(x, -27, 12, 54, 3, x + 70, 0.8), { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: 1.9, sd: 3, rd: 1.6 });
  const q = rng(Math.floor(t * 8));
  const pts: Pt[] = [[-44, 0]];
  for (let i = 1; i <= 7; i++) pts.push([-44 + i * 16, (q() - 0.5) * 16]);
  c.lineJoin = "miter"; c.lineCap = "round";
  c.strokeStyle = P.ink; c.lineWidth = 8; c.stroke(poly(pts, false));
  c.strokeStyle = P.sky; c.lineWidth = 5.5; c.stroke(poly(pts, false));
  c.strokeStyle = "#f2ffff"; c.lineWidth = 2.2; c.stroke(poly(pts, false));
}

const CARDS: Card[] = [
  { name: "Buckmaw", rarity: 1, tier: "stock", tint: "#ffe0a8", art: artBuckmaw, text: "Six pellets in a wide fan that hurl the front rank of the horde back.", cost: "Each pellet does 40%. Short range." },
  { name: "Rocket Rack", rarity: 2, tier: "tooled", tint: "#bdf0e6", art: artRocketRack, text: "Every shot is a swerving micro-rocket that bursts on impact.", cost: "Each rocket eats two rounds." },
  { name: "Thunder Rail", rarity: 3, tier: "signed", tint: "#ffd9e0", art: artThunderRail, text: "Every shot is a rail: an instant beam that pierces everything to the wall.", cost: "Half the pace, half the magazine." },
];

function drawCard(c: Ctx, t: number, card: Card, hot: boolean, seed: number): void {
  const w = 184, h = 262;
  c.fillStyle = "rgba(60,26,90,0.35)"; c.fill(wrect(-w / 2 + 7, 9, w, h, 10, seed, 2));
  if (hot) { c.strokeStyle = P.sun; c.lineWidth = 9; c.lineJoin = "round"; c.stroke(wrect(-w / 2, 0, w, h, 10, seed, 2)); }
  const body = wrect(-w / 2, 0, w, h, 10, seed, 2);
  cel(c, body, { base: P.paper, shade: P.paperShade, lw: 2.4, sd: 5 });
  // Illustration.
  const art = wrect(-w / 2 + 10, 12, w - 20, 96, 7, seed + 1, 1.6);
  cel(c, art, { base: card.tint, lw: 1.8 });
  inside(c, art, () => {
    dabs(c, 12, -w / 2, 10, w, 100, ["#ffffff", P.sunPale], 30, 0.5, seed);
    c.fillStyle = "rgba(255,255,255,0.5)"; c.fill(poly([[-w / 2 + 30, 10], [-w / 2 + 70, 10], [-w / 2 + 30, 110], [-w / 2 - 10, 110]]));
  });
  c.save(); c.translate(0, 60); card.art(c, t); c.restore();
  // Clothes peg.
  cel(c, wrect(-7, -14, 14, 30, 3, seed + 2, 0.6), { base: P.woodHi, shade: P.wood, lw: 1.9, sd: 3 });
  taper(c, [[-6, 0], [6, 0]], 2.4, P.steelShade);
  // Lettering.
  letter(c, card.name, -w / 2 + 14, 138, 23, { fill: P.ink, seed });
  c.save(); c.translate(-w / 2 + 21, 156); slotIcon(c, "barrel", 6.5, P.tangerineDeep); c.restore();
  letter(c, `barrel · ${card.tier}`, -w / 2 + 34, 160, 12.5, { fill: P.tangerineDeep, weight: 800, wob: 0.5, seed });
  for (let i = 0; i < 3; i++) {
    const s = star(w / 2 - 50 + i * 15, 155, 2.8, 6.6, 5, -Math.PI / 2, 3);
    if (i < card.rarity) cel(c, s, { base: P.brass, shade: P.brassShade, lw: 1.4, sd: 1.5 });
    else { c.strokeStyle = "rgba(43,26,58,0.35)"; c.lineWidth = 1.4; c.stroke(s); }
  }
  const y = paragraph(c, card.text, -w / 2 + 14, 180, 12.5, w - 28, 15.5, { fill: P.inkSoft, seed });
  paragraph(c, card.cost, -w / 2 + 14, y + 5, 12, w - 28, 15, { fill: "#a8408a", seed: seed + 5 });
}

/** A paper tag tied on with string, for a part that is fitted. */
function partTag(c: Ctx, t: number, x: number, y: number, ax: number, ay: number, name: string, sub: string, rot: number, seed: number): void {
  taper(c, [[ax, ay], [(ax + x) / 2 + 8, (ay + y) / 2 - 10], [x, y]], 4.2, P.ink, 0.5);
  taper(c, [[ax, ay], [(ax + x) / 2 + 8, (ay + y) / 2 - 10], [x, y]], 2, "#ffe3b0", 0.5);
  c.save(); c.translate(x, y); c.rotate(rot + Math.sin(t * 1.4 + seed) * 0.015);
  c.font = "800 19px sans-serif";
  const w = Math.max(c.measureText(name).width + 50, 150);
  const tag = poly([[0, 0], [16, -22], [w, -24], [w + 2, 24], [16, 22]]);
  c.fillStyle = "rgba(60,26,90,0.35)"; c.fill(poly([[5, 7], [21, -15], [w + 5, -17], [w + 7, 31], [21, 29]]));
  cel(c, tag, { base: P.paper, shade: P.paperShade, lw: 2.2, sd: 4 });
  c.fillStyle = P.ink; c.fill(ell(11, 0, 3.6, 3.6));
  letter(c, name, 24, 1, 19, { fill: P.ink, seed });
  letter(c, sub, 24, 16, 11.5, { fill: P.tangerineDeep, weight: 800, wob: 0.5, seed: seed + 1 });
  // Proof stamp.
  c.save(); c.translate(w - 8, -16); c.rotate(0.3);
  cel(c, star(0, 0, 9, 12.5, 10, 0, 3), { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: 1.6, sd: 2, rd: 1.2 });
  c.fillStyle = P.brassShade; c.fill(star(0, 0, 2.6, 6, 5, -1.57, 2));
  c.restore();
  c.restore();
}

export const smithyView: View = {
  bake(W, H, res) {
    const gx0 = W / 2 - 170, gy0 = 540;
    bg = bake(W, H, res, (c) => {
      paintRoom(c, W, H);
      paintBenchClutter(c, W, H, gx0, gy0);
      paintLight(c, W, H);
      grain(c, W, H, 0.085);
    });
    // The gun's silhouette, for a hard cel shadow on the felt.
    gunShadow = bake(W, H, res, (c) => {
      c.translate(gx0, gy0); c.scale(GS, GS);
      drawGun(c, 0, { drum: true, coil: true });
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = "source-in";
      c.fillStyle = "#2a1650"; c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    });
    over = bake(W, H, res, (c) => {
      c.fillStyle = lin(c, 0, 0, 0, H, [[0, "rgba(60,20,80,0.0)"], [0.75, "rgba(60,20,80,0)"], [1, "rgba(60,20,80,0.3)"]]);
      c.fillRect(0, 0, W, H);
    });
  },

  draw(c, t, W, H) {
    if (!bg || !gunShadow || !over) return;
    c.drawImage(bg, 0, 0, W, H);
    const gx0 = W / 2 - 170, gy0 = 540;
    const at = (id: SlotId): Pt => [gx0 + SLOT_ANCHOR[id][0] * GS, gy0 + SLOT_ANCHOR[id][1] * GS];

    // Cat's tail and steam: small signs of life.
    const tx = 56 + 250 - 52, ty = 44 + 252 + 10;
    const tail: Pt[] = [[tx + 4, ty - 6], [tx - 18, ty + 2 + Math.sin(t * 1.6) * 3], [tx - 30, ty + 22 + Math.sin(t * 1.6 + 1) * 6], [tx - 22 + Math.sin(t * 1.6 + 2) * 8, ty + 40]];
    taper(c, tail, 15, P.ink, 0.36); taper(c, tail, 10.5, "#ff9a3a", 0.36);
    for (let i = 0; i < 3; i++) {
      const u = (t * 0.25 + i / 3) % 1;
      c.fillStyle = `rgba(255,243,214,${0.5 * Math.sin(u * Math.PI)})`;
      c.fill(lump(196 + Math.sin(u * 6 + i) * 8, 432 - u * 70, 7 + u * 9, 9 + u * 10, i, 0.25));
    }

    // The gun.
    c.save(); c.globalAlpha = 0.6; c.drawImage(gunShadow, 12, 16, W, H); c.restore();
    c.save();
    c.translate(gx0, gy0); c.scale(GS, GS);
    const empty: SlotId[] = ["action", "sight", "grip", "charm", "round", "barrel"];
    for (const id of empty) if (id === "grip" || id === "barrel") continue; else drawSlot(c, id, t, false);
    drawGun(c, t, { drum: true, coil: true });
    drawSlot(c, "grip", t, false);
    drawSlot(c, "barrel", t, true);
    c.restore();

    // Slot names, lettered straight onto the scene.
    const names: [SlotId, number, number, "left" | "right" | "center"][] = [["action", -22, 2, "right"], ["grip", -22, 6, "right"], ["charm", -20, 8, "right"], ["round", 22, 6, "left"], ["sight", -22, 4, "right"]];
    for (const [id, dx, dy, align] of names) {
      const [ax, ay] = at(id);
      if (align !== "center") taper(c, [[ax, ay], [ax + dx * 0.8, ay]], 3.4, P.cream, 0.5);
      const tx2 = ax + dx, ty2 = ay + dy;
      const w = caption(c, id, tx2 + (align === "left" ? 22 : align === "right" ? -22 : 9), ty2, 21, P.cream, align, id.length);
      const ix = align === "left" ? tx2 + 9 : align === "right" ? tx2 - 9 : tx2 - w / 2 - 6;
      c.save(); c.translate(ix, ty2 - 7); c.fillStyle = P.ink; c.fill(ell(0, 0, 11, 11)); slotIcon(c, id, 6, P.sun); c.restore();
    }
    {
      const [ax, ay] = at("magazine");
      partTag(c, t, ax + 54, ay + 46, ax - 4, ay - 6, "Kettle Drum", "magazine · stock · fitted", 0.05, 3);
      const [mx, my] = at("muzzle");
      partTag(c, t, mx + 76, my - 50, mx + 10, my - 6, "Tesla Coil", "muzzle · tooled · fitted", -0.06, 7);
    }

    // The picker: three stamped barrels pegged on a line.
    const pcx = W / 2 + 70, py = 30;
    const line: Pt[] = []; for (let i = 0; i <= 12; i++) { const u = i / 12; line.push([pcx - 340 + u * 680, py + Math.sin(u * Math.PI) * 16]); }
    taper(c, line, 5.5, P.ink, 0.5); taper(c, line, 2.6, "#ffe3b0", 0.5);
    const [bx, by] = at("barrel");
    const hotX = pcx, hotY = py + 30 + 252;
    const lead = new Path2D(); lead.moveTo(bx, by); lead.bezierCurveTo(bx + 40, by - 50, hotX + 60, hotY + 70, hotX + 10, hotY + 8);
    dashed(c, lead, P.ink, 6.5, t, [0.1, 12]); dashed(c, lead, P.sun, 3.8, t, [0.1, 12]);
    CARDS.forEach((card, i) => {
      const hot = i === 1;
      c.save();
      c.translate(pcx + (i - 1) * 198, py + 14 + Math.sin(((i + 0.5) / 3) * Math.PI) * 10 + (hot ? 12 : 0));
      c.rotate((i - 1) * 0.035 + Math.sin(t * 1.3 + i * 2) * 0.012);
      if (hot) c.scale(1.07, 1.07);
      drawCard(c, t, card, hot, i * 7 + 3);
      c.restore();
    });
    caption(c, "barrel: pick a stamped part", pcx - 160, py + 338, 17, P.cream, "center", 4);

    // Window light across the room, and dust in it.
    const p = lightPatch();
    shaft(c, [[60, 50], [400, 50], p[2]!, p[3]!], lin(c, 200, 50, 800, 800, [[0, "rgba(255,230,150,1)"], [1, "rgba(255,170,90,0.1)"]]), 0.13 + Math.sin(t * 0.6) * 0.012);
    shaft(c, [[120, 50], [240, 50], [p[2]![0] - 330, 800], [p[3]![0] + 60, 800]], "rgba(255,244,190,1)", 0.07);
    const dq = rng(7);
    for (let i = 0; i < 80; i++) {
      const u = dq(), v = dq(), ph = dq() * 6, sz = 0.8 + dq() * 2.4;
      const k = (v + t * 0.01 * (0.4 + u)) % 1;
      const yy = 80 + k * 720;
      const xx = 80 + k * 520 + u * (300 + k * 300) + Math.sin(t * 0.5 + ph) * 12;
      c.globalAlpha = 0.25 + 0.5 * Math.sin(t * 1.3 + ph) ** 2;
      c.fillStyle = "#fff6c8"; c.fill(ell(xx, yy, sz, sz));
    }
    c.globalAlpha = 1;
    c.drawImage(over, 0, 0, W, H);

    // Shop sign.
    c.save(); c.translate(150, 0); c.rotate(Math.sin(t * 0.9) * 0.012);
    taper(c, [[-90, -6], [-90, 22]], 4, P.ink, 0.5); taper(c, [[90, -6], [90, 22]], 4, P.ink, 0.5);
    const sign = wrect(-128, 18, 256, 62, 10, 3, 2.4);
    c.fillStyle = "rgba(60,26,90,0.35)"; c.fill(wrect(-122, 26, 256, 62, 10, 3, 2.4));
    cel(c, sign, { base: "#8a4252", shade: "#56263e", rim: "#ffb27a", lw: 2.8, sd: 6, rd: 2.6 });
    for (const sx of [-112, 112]) cel(c, lump(sx, 49, 5, 5, sx), { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: 1.5, sd: 2, rd: 1 });
    letter(c, "The Smithy", 0, 62, 34, { align: "center", fill: P.sun, ink: P.ink, sw: 3, seed: 2 });
    c.restore();
    caption(c, "fit what you've stamped, then climb", 30, 112, 16, P.cream, "left", 9);

    // Proof-stamp tally.
    c.save(); c.translate(W - 250, H - 196); c.rotate(-0.1); c.scale(0.86, 0.86);
    c.fillStyle = "rgba(60,26,90,0.4)"; c.fill(star(5, 7, 40, 48, 14, 0, 3));
    cel(c, star(0, 0, 40, 48, 14, 0, 3), { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: 2.4, sd: 6, rd: 2.4 });
    c.strokeStyle = P.brassShade; c.lineWidth = 2; c.stroke(ell(0, 0, 32, 32));
    letter(c, "7", -4, 10, 38, { align: "right", fill: P.ink, seed: 2 });
    letter(c, "/40", -2, 10, 17, { fill: P.ink, seed: 3 });
    c.restore();
    caption(c, "parts stamped", W - 202, H - 196, 19, P.cream, "left", 5);
    caption(c, "best climb: floor 5", W - 202, H - 174, 14, P.sun, "left", 6);

    // Climb: the brightest thing in the room.
    const pulse = 1 + Math.sin(t * 3) * 0.018;
    c.save(); c.translate(W - 170, H - 92); c.rotate(-0.045); c.scale(pulse, pulse);
    const plank = poly([[-128, -44], [96, -50], [140, -4], [100, 46], [-126, 44], [-134, 0]]);
    c.fillStyle = "rgba(60,26,90,0.4)"; c.fill(poly([[-121, -35], [103, -41], [147, 5], [107, 55], [-119, 53], [-127, 9]]));
    c.strokeStyle = P.sunPale; c.lineWidth = 12 + Math.sin(t * 3) * 3; c.lineJoin = "round"; c.globalAlpha = 0.75; c.stroke(plank); c.globalAlpha = 1;
    cel(c, plank, { base: P.tangerine, shade: P.tangerineDeep, rim: P.sunPale, lw: 3, sd: 8, rd: 3 });
    inside(c, plank, () => { for (let i = 0; i < 5; i++) taper(c, [[-130, -30 + i * 18], [-20, -32 + i * 18], [140, -29 + i * 18]], 1.8, "rgba(226,85,26,0.7)", 0.5); });
    for (const [sx, sy] of [[-112, -30], [-112, 30], [88, -34], [88, 32]] as Pt[]) cel(c, lump(sx, sy, 5, 5, sx), { base: P.brassHi, shade: P.brassShade, lw: 1.5, sd: 2 });
    letter(c, "Climb!", -18, 18, 52, { align: "center", fill: P.cream, ink: P.ink, sw: 4, seed: 5 });
    c.restore();
    keycap(c, W - 222, H - 34, "enter"); caption(c, "floor 1 awaits", W - 166, H - 20, 15, P.cream, "left", 2);
  },
};
