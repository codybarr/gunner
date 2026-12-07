// Style mock A, view 1: the first room of a run, at a gameplay camera.
import { P, bake, blob, bush, cel, dabs, ell, grain, inside, leaf, letter, lin, lump, poly, rad, rng, shaft, star, taper, wrect, type Ctx, type Pt } from "./ink";
import { coin, drawDrudge, drawHero, drawRamhorn, drawSkitter, inkSplat } from "./chars";
import { barrel, castShadow, crate, lantern, pot, sack } from "./props";
import { drawHud } from "./hud";
import type { View } from "./main";

const HS = 1.25; // hero scale
const FLOOR_Y = 156; // where the north wall's face meets the floor
const WALL_L = 46;
let bg: HTMLCanvasElement | null = null;
let fg: HTMLCanvasElement | null = null;

const WINDOWS = [170, 400];
const OFF = 42; // the roof band above the wall; the HUD's charms hang over it
const patch = (wx: number): Pt[] => [[wx + 6, FLOOR_Y], [wx + 112, FLOOR_Y], [wx + 500, FLOOR_Y + 450], [wx + 270, FLOOR_Y + 450]];

function paintFloor(c: Ctx, W: number, H: number): void {
  c.fillStyle = "#b9694a";
  c.fillRect(0, 0, W, H);
  // Flagstones: uneven courses, each stone its own warm tone with a cel bevel.
  const q = rng(77);
  const tones = ["#f6c98b", "#f1b877", "#f9d59c", "#eaa86e", "#f4c08f", "#eeb383", "#f7c6a0", "#e9b06a"];
  let y = FLOOR_Y - 10;
  while (y < H + 20) {
    const h = 52 + q() * 22;
    let x = WALL_L - 30 - q() * 60;
    while (x < W + 20) {
      const w = 64 + q() * 74;
      const s = wrect(x + 2.5, y + 2.5, w - 5, h - 5, 7, Math.floor(q() * 9999), 2.6);
      cel(c, s, { base: tones[Math.floor(q() * tones.length)]!, shade: "rgba(196,116,82,0.55)", rim: "rgba(255,236,190,0.8)", lw: 0, sd: 3.5, rd: 2 });
      if (q() < 0.5) inside(c, s, () => dabs(c, 5, x, y, w, h, ["#ffe0ae", "#e09a6c", "#f6b6a0"], 16, 0.35, Math.floor(q() * 9999)));
      if (q() < 0.16) taper(c, [[x + w * 0.3, y + 4], [x + w * 0.45, y + h * 0.4], [x + w * 0.38, y + h * 0.7], [x + w * 0.55, y + h - 4]], 2, "#a85e48", 0.4);
      if (q() < 0.3) { c.fillStyle = "rgba(168,94,72,0.6)"; for (let i = 0; i < 4; i++) c.fill(ell(x + q() * w, y + q() * h, 1.4, 1.1)); }
      x += w;
    }
    y += h;
  }
  dabs(c, 90, 0, FLOOR_Y, W, H - FLOOR_Y, ["#ffd9a0", "#ff9d6e", "#f7a0a0", "#ffe9b8"], 70, 0.07, 5);
}

function rug(c: Ctx, cx: number, cy: number): void {
  c.save();
  c.translate(cx, cy); c.rotate(-0.045);
  const w = 430, h = 230;
  const q = rng(9);
  // Fringe.
  for (let i = 0; i < 30; i++) {
    const yy = -h / 2 + 6 + (i / 29) * (h - 12);
    taper(c, [[-w / 2 - 12 - q() * 5, yy + (q() - 0.5) * 4], [-w / 2 + 2, yy]], 3, "#ffe3b0", 0.6);
    taper(c, [[w / 2 - 2, yy], [w / 2 + 12 + q() * 5, yy + (q() - 0.5) * 4]], 3, "#ffe3b0", 0.4);
  }
  const body = wrect(-w / 2, -h / 2, w, h, 8, 12, 3);
  cel(c, body, { base: "#12939f", shade: "#0c6f86", lw: 2.2, sd: 0 });
  inside(c, body, () => {
    dabs(c, 40, -w / 2, -h / 2, w, h, ["#19b6c9", "#0c6f86", "#3ccfc4"], 40, 0.25, 4);
    c.strokeStyle = P.tangerine; c.lineWidth = 12; c.stroke(wrect(-w / 2 + 16, -h / 2 + 16, w - 32, h - 32, 6, 13, 2));
    c.strokeStyle = P.sun; c.lineWidth = 3; c.stroke(wrect(-w / 2 + 29, -h / 2 + 29, w - 58, h - 58, 6, 14, 2));
    for (let i = -3; i <= 3; i++) {
      const dx = i * 52;
      c.fillStyle = i % 2 ? P.cream : P.sun;
      c.fill(poly([[dx, -30], [dx + 22, 0], [dx, 30], [dx - 22, 0]]));
      c.fillStyle = i % 2 ? P.tangerineDeep : "#0c6f86";
      c.fill(poly([[dx, -13], [dx + 10, 0], [dx, 13], [dx - 10, 0]]));
    }
    // Worn patches.
    dabs(c, 14, -w / 2, -h / 2, w, h, ["#e9b06a"], 16, 0.28, 8);
  });
  c.restore();
}

function tuft(c: Ctx, x: number, y: number, s: number, seed: number, flower?: string): void {
  const q = rng(seed);
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (q() - 0.5) * 1.8;
    const l = s * (0.6 + q() * 0.7);
    taper(c, [[x + (q() - 0.5) * s * 0.5, y], [x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.6], [x + Math.cos(a) * l, y + Math.sin(a) * l]], s * 0.36, i % 3 ? P.leaf : i % 2 ? P.leafDeep : P.leafLight, 0.3);
  }
  if (flower) {
    c.fillStyle = flower;
    for (let i = 0; i < 2; i++) c.fill(lump(x + (q() - 0.5) * s, y - s * (0.5 + q() * 0.5), 2.6, 2.6, i, 0.25));
  }
}

function windowAt(c: Ctx, wx: number): void {
  const frame = wrect(wx - 8, 36, 134, 96, 5, wx, 1.2);
  cel(c, frame, { base: "#0c6f86", shade: "#084a66", lw: 2.6, sd: 5 });
  const glass = wrect(wx, 44, 118, 80, 3, wx + 1, 0.8);
  c.fillStyle = lin(c, 0, 44, 0, 124, [[0, "#7fe0e0"], [0.55, "#d6fbe6"], [1, "#fff6c4"]]);
  c.fill(glass);
  inside(c, glass, () => {
    // Cloud and garden beyond.
    c.fillStyle = "#ffffff"; c.fill(lump(wx + 84, 70, 30, 14, wx, 0.2)); c.fill(lump(wx + 60, 78, 20, 10, wx + 2, 0.2));
    bush(c, wx + 12, 126, 34, wx + 3, [P.leafDeep, P.leaf, P.leafLight, "#e6ff8a"], false);
    bush(c, wx + 100, 136, 30, wx + 4, [P.leafDeep, P.leaf, P.leafLight], false);
    c.fillStyle = "rgba(255,246,196,0.55)"; c.fill(poly([[wx + 20, 44], [wx + 52, 44], [wx + 12, 124], [wx - 20, 124]]));
  });
  c.strokeStyle = P.ink; c.lineWidth = 2; c.stroke(glass);
  cel(c, wrect(wx + 56, 42, 6, 84, 1, 3, 0.4), { base: "#0c6f86", lw: 1.6 });
  cel(c, wrect(wx - 2, 80, 122, 6, 1, 4, 0.4), { base: "#0c6f86", lw: 1.6 });
  cel(c, wrect(wx - 14, 128, 146, 10, 3, 5, 0.8), { base: "#f4b877", shade: "#b5604e", rim: P.cream, lw: 2.2, sd: 3, rd: 2 });
}

function paintWalls(c: Ctx, W: number, H: number, doorX: number, ventX: number): void {
  // North wall face: sun-warmed plaster in shade, timber posts, a stone footing.
  c.fillStyle = lin(c, 0, 26, 0, FLOOR_Y, [[0, "#f0a070"], [1, "#d97a66"]]);
  c.fillRect(0, 26, W, FLOOR_Y - 26);
  dabs(c, 120, 0, 26, W, FLOOR_Y - 26, ["#ffc48a", "#e2706a", "#f7a98a", "#c9628a"], 34, 0.16, 21);
  // Brick showing through broken plaster.
  const q = rng(31);
  for (const [bx, by, n] of [[150, 96, 7], [470, 40, 5], [doorX + 120, 92, 8], [ventX - 150, 50, 6], [W - 90, 100, 6]] as [number, number, number][]) {
    for (let i = 0; i < n; i++) {
      const rx = bx + (i % 3) * 24 + (Math.floor(i / 3) % 2) * 12 + (q() - 0.5) * 3, ry = by + Math.floor(i / 3) * 12;
      cel(c, wrect(rx, ry, 22, 10, 2, i + bx, 0.8), { base: i % 2 ? "#c9553f" : "#b5463f", shade: "#8f3540", rim: "#ff9a6e", lw: 1.2, sd: 2, rd: 1.2, ink: "#7a2f3e" });
    }
  }
  // Footing stones.
  for (let x = WALL_L - 10; x < W; ) {
    const w = 44 + q() * 36;
    cel(c, wrect(x, FLOOR_Y - 24, w - 2, 24, 4, Math.floor(x), 1.4), { base: q() < 0.5 ? "#a8668a" : "#9a5a84", shade: "#74406e", rim: "#e0a0a8", lw: 1.6, sd: 3, rd: 1.6 });
    x += w;
  }
  // Timber.
  for (let x = 120; x < W; x += 196) {
    if (Math.abs(x - doorX) < 80 || WINDOWS.some((w) => x > w - 20 && x < w + 140) || Math.abs(x - ventX) < 70) continue;
    cel(c, wrect(x, 26, 16, FLOOR_Y - 48, 2, x, 1), { base: "#7a3a4a", shade: "#56263e", rim: "#c9793a", lw: 2.2, sd: 4, rd: 2 });
  }
  for (const wx of WINDOWS) windowAt(c, wx);

  // Brass steam pipe along the wall, with a valve.
  const py = 40;
  c.lineCap = "round"; c.lineJoin = "round";
  const pipe = new Path2D();
  pipe.moveTo(WALL_L, py + 4); pipe.lineTo(WINDOWS[1]! + 170, py + 4); pipe.lineTo(WINDOWS[1]! + 170, py + 60); pipe.lineTo(doorX - 76, py + 60);
  c.strokeStyle = P.ink; c.lineWidth = 12; c.stroke(pipe);
  c.strokeStyle = P.brassShade; c.lineWidth = 7.5; c.stroke(pipe);
  c.save(); c.translate(-1, -1.6); c.strokeStyle = P.brass; c.lineWidth = 3.6; c.stroke(pipe); c.restore();
  for (const jx of [160, 400, WINDOWS[1]! + 150]) cel(c, wrect(jx, py - 3, 10, 14, 2, jx, 0.5), { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: 1.6, sd: 2, rd: 1.2 });
  const vx = WINDOWS[1]! + 170, vy = py + 34;
  c.strokeStyle = P.ink; c.lineWidth = 6.5; c.stroke(ell(vx, vy, 11, 11));
  c.strokeStyle = P.tangerineDeep; c.lineWidth = 3.4; c.stroke(ell(vx, vy, 11, 11));
  taper(c, [[vx - 10, vy], [vx + 10, vy]], 3, P.ink); taper(c, [[vx, vy - 10], [vx, vy + 10]], 3, P.ink);

  // Door: shut and barred while the horde is in.
  const arch = new Path2D();
  arch.moveTo(doorX - 62, FLOOR_Y); arch.lineTo(doorX - 62, 76); arch.quadraticCurveTo(doorX - 60, 30, doorX, 28); arch.quadraticCurveTo(doorX + 60, 30, doorX + 62, 76); arch.lineTo(doorX + 62, FLOOR_Y); arch.closePath();
  cel(c, arch, { base: "#b06a8a", shade: "#7a4474", rim: "#f0b0a8", lw: 2.6, sd: 5, rd: 2.5 });
  const door = new Path2D();
  door.moveTo(doorX - 48, FLOOR_Y); door.lineTo(doorX - 48, 80); door.quadraticCurveTo(doorX - 46, 44, doorX, 42); door.quadraticCurveTo(doorX + 46, 44, doorX + 48, 80); door.lineTo(doorX + 48, FLOOR_Y); door.closePath();
  cel(c, door, { base: "#16939a", shade: "#0c5f7a", lw: 2.4, sd: 8 });
  inside(c, door, () => {
    for (let i = -2; i <= 2; i++) taper(c, [[doorX + i * 19, 44], [doorX + i * 19 + 1, FLOOR_Y]], 2, "#084a66");
    for (const by of [70, 128]) {
      c.fillStyle = P.ink; c.fillRect(doorX - 50, by - 1.5, 100, 12);
      c.fillStyle = P.brassShade; c.fillRect(doorX - 50, by, 100, 9);
      c.fillStyle = P.brass; c.fillRect(doorX - 50, by, 100, 4);
      for (let i = -2; i <= 2; i++) { c.fillStyle = P.brassHi; c.fill(ell(doorX + i * 19 + 9, by + 4, 1.8, 1.8)); }
    }
  });
  cel(c, wrect(doorX - 58, 94, 116, 13, 3, 71, 1), { base: "#7a3a4a", shade: "#56263e", rim: "#c9793a", lw: 2.2, sd: 3, rd: 2 });
  cel(c, lump(doorX, 100, 9, 9, 3), { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: 1.8, sd: 3, rd: 1.4 });

  // Soot vent: where the horde pours in.
  const vent = new Path2D();
  vent.moveTo(ventX - 46, FLOOR_Y + 4); vent.lineTo(ventX - 46, 84); vent.quadraticCurveTo(ventX - 44, 44, ventX, 42); vent.quadraticCurveTo(ventX + 44, 44, ventX + 46, 84); vent.lineTo(ventX + 46, FLOOR_Y + 4); vent.closePath();
  c.save(); c.filter = "blur(10px)"; c.fillStyle = "rgba(34,22,46,0.55)"; c.fill(lump(ventX, 80, 80, 70, 4, 0.2)); c.restore();
  cel(c, vent, { base: "#150d1e", lw: 3 });
  c.strokeStyle = "#7a4474"; c.lineWidth = 7; c.stroke(vent);
  c.strokeStyle = P.ink; c.lineWidth = 1.6; c.stroke(vent);
  inside(c, vent, () => {
    for (let i = -2; i <= 2; i++) { c.fillStyle = "#3d2c52"; c.fillRect(ventX + i * 17 - 2.5, 40, 5, 130); c.fillStyle = "#6a5080"; c.fillRect(ventX + i * 17 - 2.5, 40, 1.6, 130); }
  });

  // Shelf, jars, a pinned notice.
  const sx = doorX + 110;
  cel(c, wrect(sx, 74, 120, 8, 2, 81, 0.8), { base: P.wood, shade: P.woodShade, rim: P.woodHi, lw: 2, sd: 3, rd: 1.6 });
  const jars = [P.sun, P.sky, P.heart, P.leaf, P.tangerine];
  for (let i = 0; i < 5; i++) {
    const jx = sx + 8 + i * 22, jh = 16 + (i % 3) * 5;
    cel(c, wrect(jx, 74 - jh, 15, jh, 4, 90 + i, 0.6), { base: jars[i]!, shade: "rgba(60,30,90,0.35)", rim: "#ffffff", lw: 1.7, sd: 4, rd: 1.6 });
    c.fillStyle = P.woodDark; c.fillRect(jx + 2, 71 - jh, 11, 4);
  }
  c.save(); c.translate(92, 76); c.rotate(-0.06);
  cel(c, wrect(-24, -18, 48, 46, 2, 5, 1.4), { base: P.paper, shade: P.paperShade, lw: 1.8, sd: 4 });
  letter(c, "WANTED", 0, -4, 9.5, { align: "center", fill: P.tangerineDeep });
  c.fillStyle = P.soot; c.fill(lump(0, 13, 11, 8, 3, 0.2)); c.fillStyle = P.mask; c.fill(poly([[-5, 6], [5, 6], [4, -1], [-4, -1]]));
  c.fillStyle = P.vermilion; c.fill(ell(0, -18, 2.6, 2.6));
  c.restore();

  // Slate roof over the wall, sunlit: the HUD's charms hang in front of it.
  c.fillStyle = "#084a66"; c.fillRect(0, -OFF - 4, W, OFF + 30);
  const slate = ["#0f8794", "#0c6f86", "#14999c", "#0a5f7a", "#0d7a8c"];
  for (let row = 0; row < 4; row++) {
    const ry = -OFF - 14 + row * 20;
    for (let x = -20 - (row % 2) * 17; x < W + 20; x += 34) {
      const tile = blob([[x, ry], [x + 33, ry], [x + 33, ry + 20], [x + 26, ry + 27], [x + 7, ry + 27], [x, ry + 20]]);
      cel(c, tile, { base: slate[Math.floor(q() * slate.length)]!, shade: "#084a66", rim: q() < 0.7 ? "#6fd8cc" : "#c4f6e0", lw: 1.3, sd: 3, rd: 1.8, ink: "#06304a" });
    }
  }
  dabs(c, 40, 0, -OFF, W, OFF + 20, ["#19b6c9", "#b9ea4e", "#084a66"], 30, 0.12, 71);
  cel(c, wrect(-10, 22, W + 20, 9, 2, 72, 1), { base: "#7a3a4a", shade: "#56263e", rim: "#e08a5a", lw: 2.2, sd: 3, rd: 2 });
  c.fillStyle = "rgba(90,40,120,0.3)"; c.fillRect(0, 31, W, 7);
  // West wall: seen from above, just its thick top.
  c.fillStyle = "#5a2f58"; c.fillRect(0, 30, WALL_L, H);
  for (let y = 32; y < H; ) {
    const h = 54 + q() * 40;
    cel(c, wrect(-8, y, WALL_L + 6, h - 2, 6, Math.floor(y) + 9, 1.8), { base: q() < 0.5 ? "#8a4a78" : "#7c406e", shade: "#562a56", rim: "#ffb88a", lw: 1.8, sd: 4, rd: 2.4 });
    y += h;
  }
  taper(c, [[WALL_L + 1, FLOOR_Y - 10], [WALL_L + 2.5, H * 0.5], [WALL_L + 1, H + 40]], 5, P.ink, 0.5);
}

function scatter(c: Ctx, W: number, H: number): void {
  const q = rng(404);
  // Grass and flowers push up along the walls and through the cracks.
  for (let i = 0; i < 46; i++) {
    const edge = q();
    const x = edge < 0.4 ? WALL_L + 4 + q() * 26 : WALL_L + q() * (W - WALL_L);
    const y = edge < 0.4 ? FLOOR_Y + q() * (H - FLOOR_Y) : edge < 0.75 ? FLOOR_Y + 6 + q() * 20 : FLOOR_Y + q() * (H - FLOOR_Y);
    tuft(c, x, y, 9 + q() * 9, i, q() < 0.4 ? (q() < 0.5 ? "#ffffff" : P.sun) : undefined);
  }
  // Fallen leaves.
  for (let i = 0; i < 26; i++) {
    c.fillStyle = [P.tangerine, P.sun, P.leaf, P.tangerineDeep][i % 4]!;
    leaf(c, WALL_L + q() * (W - WALL_L), FLOOR_Y + 20 + q() * (H - FLOOR_Y), 5 + q() * 3, q() * 6);
  }
}

function fountain(c: Ctx, x: number, y: number): void {
  // A stone basin of rainwater: a patch of sky on the floor.
  const front = blob([[x - 66, y - 24], [x - 60, y + 6], [x - 30, y + 20], [x, y + 24], [x + 30, y + 20], [x + 60, y + 6], [x + 66, y - 24]]);
  cel(c, front, { base: "#a8668a", shade: "#74406e", lw: 2.6, sd: 9 });
  const rim = ell(x, y - 26, 67, 30);
  cel(c, rim, { base: "#d79aa8", shade: "#9a5a84", rim: "#ffe0c0", lw: 2.6, sd: 5, rd: 3 });
  const water = ell(x, y - 25, 53, 21);
  cel(c, water, { base: P.sky, shade: P.skyDeep, lw: 2, sd: 0 });
  inside(c, water, () => {
    c.fillStyle = P.skyDeep; c.fill(ell(x + 6, y - 38, 56, 18));
    c.fillStyle = P.sky; c.fill(ell(x - 4, y - 16, 50, 16));
    c.fillStyle = P.skyPale; c.fill(lump(x - 16, y - 20, 16, 5, 3, 0.2)); c.fill(lump(x + 22, y - 16, 9, 3, 4, 0.2));
    c.fillStyle = "#fff"; c.fill(lump(x - 22, y - 22, 6, 2, 5, 0.2));
  });
  c.fillStyle = P.leaf; leaf(c, x + 14, y - 28, 7, 0.4); c.fillStyle = P.sun; leaf(c, x - 30, y - 30, 5, 2);
  bush(c, x + 64, y - 6, 20, 77);
  tuft(c, x - 62, y + 10, 14, 5, P.sun);
}

function paintLight(c: Ctx, W: number, H: number): void {
  // Everything out of the window light sits in cool violet shade.
  const sh = new Path2D();
  sh.rect(0, FLOOR_Y, W, H - FLOOR_Y);
  for (const wx of WINDOWS) sh.addPath(poly(patch(wx)));
  c.save();
  c.globalCompositeOperation = "multiply";
  c.fillStyle = "rgba(156,122,216,0.47)";
  c.fill(sh, "evenodd");
  // Mullion shadows inside the patches.
  for (const wx of WINDOWS) {
    const p = patch(wx);
    const mid = (a: Pt, b: Pt, u: number): Pt => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    c.fill(poly([mid(p[0]!, p[1]!, 0.47), mid(p[0]!, p[1]!, 0.53), mid(p[3]!, p[2]!, 0.53), mid(p[3]!, p[2]!, 0.47)]));
    c.fill(poly([mid(p[0]!, p[3]!, 0.46), mid(p[1]!, p[2]!, 0.46), mid(p[1]!, p[2]!, 0.52), mid(p[0]!, p[3]!, 0.52)]));
  }
  // Contact shadow under the north wall.
  c.fillStyle = lin(c, 0, FLOOR_Y, 0, FLOOR_Y + 46, [[0, "rgba(90,50,140,0.7)"], [1, "rgba(90,50,140,0)"]]);
  c.fillRect(0, FLOOR_Y, W, 46);
  c.restore();
  // Bloom on the lit stone.
  c.save();
  c.globalCompositeOperation = "screen";
  c.filter = "blur(22px)";
  c.fillStyle = "rgba(255,190,90,0.42)";
  for (const wx of WINDOWS) c.fill(poly(patch(wx)));
  c.restore();
}

interface Mob { kind: "drudge" | "skitter" | "ram" | "hero" | "coin" | "prop"; x: number; y: number; seed: number; dir: number; hit?: boolean; draw?: (c: Ctx) => void }

export const startView: View = {
  bake(W, H, res) {
    const doorX = Math.max(820, W * 0.62), ventX = W - 120;
    bg = bake(W, H, res, (c) => {
      c.translate(0, OFF);
      paintFloor(c, W, H);
      rug(c, W * 0.47 - 30, 452);
      // Ash drift under the vent, ink splats from the first wave.
      c.save(); c.filter = "blur(14px)"; c.fillStyle = "rgba(44,34,56,0.5)"; c.fill(lump(ventX, FLOOR_Y + 34, 110, 44, 3, 0.25)); c.restore();
      const q = rng(55);
      for (let i = 0; i < 26; i++) { c.fillStyle = "rgba(44,34,56,0.7)"; c.fill(lump(ventX + (q() - 0.5) * 220, FLOOR_Y + 12 + q() * 80, 2 + q() * 6, 1.5 + q() * 3, i, 0.3)); }
      for (const [sx, sy, r, s] of [[W * 0.47 + 150, 560, 26, 3], [W * 0.47 - 190, 380, 20, 8], [W * 0.47 + 300, 300, 22, 12], [W * 0.47 + 70, 690, 18, 5]] as [number, number, number, number][]) {
        c.save(); c.translate(sx, sy); inkSplat(c, s, r); c.restore();
      }
      scatter(c, W, H);
      // Cast shadows of the standing clutter, then the walls and the things against them.
      castShadow(c, 70, FLOOR_Y + 40, 130, 60); castShadow(c, 64, 612, 74, 50); castShadow(c, W - 226, 512, 112, 36);
      castShadow(c, 330, FLOOR_Y + 30, 100, 40); castShadow(c, doorX + 120, FLOOR_Y + 28, 150, 44);
      paintWalls(c, W, H, doorX, ventX);
      // Workbench with a vice against the north wall.
      cel(c, wrect(70, FLOOR_Y - 8, 132, 46, 3, 3, 1.4), { base: P.woodShade, shade: P.woodDark, lw: 2.4, sd: 6 });
      cel(c, wrect(64, FLOOR_Y - 36, 144, 32, 3, 4, 1.4), { base: P.wood, shade: P.woodShade, rim: P.woodHi, lw: 2.4, sd: 5, rd: 2.6 });
      cel(c, wrect(150, FLOOR_Y - 52, 34, 22, 3, 5, 0.8), { base: P.steel, shade: P.steelShade, rim: P.steelHi, lw: 2, sd: 4, rd: 1.6 });
      taper(c, [[140, FLOOR_Y - 42], [194, FLOOR_Y - 40]], 4, P.ink);
      cel(c, wrect(80, FLOOR_Y - 28, 40, 10, 2, 6, 0.6), { base: P.paper, shade: P.paperShade, lw: 1.6, sd: 2 });
      cel(c, wrect(96, FLOOR_Y - 20, 30, 7, 3, 7, 0.5), { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: 1.6, sd: 2, rd: 1 });
      // Crates, barrels, sacks, pots.
      crate(c, 340, FLOOR_Y + 36, 62, 34, 26, 11); crate(c, 392, FLOOR_Y + 30, 48, 26, 22, 12, "#e08a4a");
      barrel(c, doorX + 120, FLOOR_Y + 30, 1.05, 2); barrel(c, doorX + 176, FLOOR_Y + 40, 0.9, 3);
      sack(c, doorX + 250, FLOOR_Y + 40, 0.9, 4);
      pot(c, WINDOWS[0]! + 22, 130, 0.5, 51, P.heart); pot(c, WINDOWS[1]! + 96, 130, 0.5, 52, P.sun);
      pot(c, doorX - 92, FLOOR_Y + 30, 1, 53); pot(c, doorX + 94, FLOOR_Y + 22, 0.8, 54, "#ffffff");
      crate(c, 62, 620, 70, 40, 30, 21); crate(c, 74, 566, 50, 30, 24, 22, "#e08a4a"); sack(c, 150, 628, 0.85, 23);
      pot(c, 84, 360, 1.15, 61, P.sun);
      // Ivy spilling over the walls.
      for (const [ix, iy, r] of [[30, 250, 30], [20, 300, 24], [36, 470, 26], [310, -8, 28], [doorX - 120, -10, 30], [doorX + 250, -8, 24], [26, 700, 30]] as [number, number, number][]) {
        bush(c, ix, iy, r, Math.floor(ix + iy));
        const qq = rng(ix);
        for (let i = 0; i < 5; i++) { c.fillStyle = i % 2 ? P.leaf : P.leafDeep; leaf(c, ix + (qq() - 0.3) * r * 1.6, iy + r * 0.7 + qq() * r * 0.9, 6 + qq() * 4, 1 + qq()); }
      }
      fountain(c, W - 170, 500);
      paintLight(c, W, H);
      c.translate(0, -OFF);
      grain(c, W, H, 0.09);
    });
    // Foreground: leaves in the near corners, out of focus, to frame the shot.
    fg = bake(W, H, res, (c) => {
      c.filter = "blur(2.5px)";
      bush(c, W - 20, H + 6, 110, 91, ["#0b3d3c", P.leafDark, P.leafDeep, P.leaf], false);
      bush(c, W - 150, H + 40, 70, 92, ["#0b3d3c", P.leafDark, P.leafDeep], false);
      c.filter = "none";
      // Vignette: warm centre, plum corners.
      c.fillStyle = rad(c, W * 0.45, H * 0.5, H * 0.45, H * 1.05, [[0, "rgba(60,20,80,0)"], [1, "rgba(60,20,80,0.42)"]]);
      c.fillRect(0, 0, W, H);
    });
  },

  draw(c, t, W, H) {
    if (!bg || !fg) return;
    c.drawImage(bg, 0, 0, W, H);
    c.save();
    c.translate(0, OFF);
    const hx = W * 0.47, hy = 446;
    const ventX = W - 120;
    const aim = -0.3;

    // Ramhorn tell: a vermilion lane across the floor, straight through where you stand.
    const ram = { x: hx + 400, y: 290 };
    const wind = (t * 0.9) % 1;
    const dx = hx - 150 - ram.x, dy = hy + 110 - ram.y;
    const len = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    c.save();
    c.translate(ram.x - 30, ram.y - 8); c.rotate(a);
    const lane = wrect(20, -26, len, 52, 10, 5, 2);
    c.globalAlpha = 0.2 + wind * 0.2; c.fillStyle = P.vermilion; c.fill(lane);
    c.globalAlpha = 0.95; c.strokeStyle = P.vermilion; c.lineWidth = 3.2; c.setLineDash([16, 9]); c.lineDashOffset = -t * 60; c.stroke(lane);
    c.setLineDash([]);
    for (let i = 0; i < 6; i++) {
      const u = ((t * 0.9 + i / 6) % 1) * len;
      c.globalAlpha = 0.85 * Math.sin((u / len) * Math.PI);
      c.fillStyle = P.vermilion; c.fill(poly([[u + 20, -15], [u + 36, 0], [u + 20, 15], [u + 27, 0]]));
    }
    c.restore();

    // Vent smoke.
    for (let i = 0; i < 9; i++) {
      const u = (t * 0.22 + i / 9) % 1;
      c.fillStyle = `rgba(34,24,46,${0.6 * (1 - u)})`;
      c.fill(lump(ventX + Math.sin(i * 2.4 + u * 5) * 26, FLOOR_Y - 20 - u * 120, 16 + u * 26, 13 + u * 18, i, 0.2));
    }

    // Spent brass on the floor.
    const q = rng(8);
    for (let i = 0; i < 7; i++) {
      c.save(); c.translate(hx - 40 + q() * 80, hy + 8 + q() * 34); c.rotate(q() * 6);
      cel(c, wrect(-4, -1.6, 8, 3.2, 1.2, i, 0.2), { base: P.brass, shade: P.brassShade, lw: 1.1, sd: 1 });
      c.restore();
    }

    const mobs: Mob[] = [
      { kind: "hero", x: hx, y: hy, seed: 0, dir: 1 },
      { kind: "drudge", x: hx + 250, y: hy - 96, seed: 3, dir: -1, hit: Math.floor(t * 4) % 6 === 0 },
      { kind: "drudge", x: hx + 330, y: hy + 40, seed: 5, dir: -1 },
      { kind: "drudge", x: hx + 400, y: hy + 150, seed: 9, dir: -1 },
      { kind: "drudge", x: hx + 190, y: hy + 190, seed: 14, dir: -1 },
      { kind: "drudge", x: hx - 370, y: hy + 70, seed: 21, dir: 1 },
      { kind: "drudge", x: ventX - 4, y: FLOOR_Y + 34, seed: 30, dir: -1 },
      { kind: "skitter", x: hx - 240, y: hy - 30, seed: 2, dir: 1 },
      { kind: "skitter", x: hx + 120, y: hy + 110, seed: 6, dir: -1 },
      { kind: "skitter", x: hx - 120, y: hy + 230, seed: 11, dir: 1 },
      { kind: "ram", x: ram.x, y: ram.y, seed: 0, dir: -1 },
      { kind: "coin", x: hx + 160, y: hy - 150, seed: 1, dir: 1 },
      { kind: "coin", x: hx + 180, y: hy - 136, seed: 2, dir: 1 },
      { kind: "coin", x: hx - 180, y: hy - 96, seed: 3, dir: 1 },
    ];
    mobs.sort((p, r) => p.y - r.y);
    const firing = (t * 4) % 1 < 0.35;
    for (const m of mobs) {
      c.save();
      const walk = m.kind === "hero" || m.kind === "coin" ? 0 : Math.sin(t * 1.3 + m.seed) * 5;
      c.translate(m.x + walk * m.dir, m.y);
      if (m.kind === "hero") { c.scale(HS, HS); drawHero(c, t, aim, { flash: firing }); }
      else if (m.kind === "drudge") { c.scale(1.16, 1.16); drawDrudge(c, t, m.seed, m.dir, m.hit); }
      else if (m.kind === "skitter") { c.scale(1.12, 1.12); drawSkitter(c, t, m.seed, m.dir); }
      else if (m.kind === "ram") { c.scale(1.1, 1.1); drawRamhorn(c, t, m.dir, wind); }
      else coin(c, t, m.seed);
      c.restore();
    }

    // Bullets: brass streaks with a white core. One has just landed.
    const gx = hx + (11 + Math.cos(aim) * 70) * HS, gy = hy + (-54 + Math.sin(aim) * 70) * HS;
    const tx = hx + 244, ty = hy - 136;
    for (let i = 0; i < 3; i++) {
      const u = (t * 4 * 0.33 + i / 3) % 1;
      const bx = gx + (tx - gx) * u, by = gy + (ty - gy) * u;
      const ba = Math.atan2(ty - gy, tx - gx);
      c.save(); c.translate(bx, by); c.rotate(ba);
      taper(c, [[-46, 0], [-10, 0], [8, 0]], 9.5, P.ink, 0.8);
      taper(c, [[-42, 0], [-10, 0], [6, 0]], 6.5, P.brass, 0.8);
      taper(c, [[-22, 0], [-4, 0], [5, 0]], 3, "#fffbe0", 0.8);
      c.restore();
    }
    // Hit spark on the drudge and flying soot.
    const sp = (t * 4) % 1;
    c.save(); c.translate(tx, ty);
    c.fillStyle = P.ink; c.fill(star(0, 0, 7 + sp * 3, 26 + sp * 12, 7, t, Math.floor(t * 4)));
    c.fillStyle = "#fffbe0"; c.fill(star(0, 0, 6 + sp * 3, 23 + sp * 12, 7, t, Math.floor(t * 4)));
    c.fillStyle = P.sun; c.fill(star(0, 0, 3, 12 + sp * 4, 7, t + 0.4, Math.floor(t * 4)));
    for (let i = 0; i < 6; i++) {
      const an = -0.3 + (i - 2.5) * 0.5, d = 24 + sp * 42;
      c.fillStyle = P.soot; c.fill(lump(Math.cos(an) * d, Math.sin(an) * d + sp * sp * 16, 5 * (1 - sp), 4 * (1 - sp), i, 0.3));
    }
    c.restore();
    // Ejected casing, tumbling.
    const cu = (t * 4) % 1;
    c.save(); c.translate(hx + 44 - cu * 30, hy - 78 - Math.sin(cu * Math.PI) * 30); c.rotate(cu * 9);
    cel(c, wrect(-4.5, -2, 9, 4, 1.4, 2, 0.2), { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: 1.3, sd: 1, rd: 0.8 });
    c.restore();

    // Light shafts and drifting dust, over everything in the room.
    for (const wx of WINDOWS) {
      const p = patch(wx);
      shaft(c, [[wx + 6, 50], [wx + 112, 50], p[2]!, p[3]!], lin(c, wx, 50, wx + 400, FLOOR_Y + 450, [[0, "rgba(255,226,140,0.9)"], [1, "rgba(255,170,90,0.05)"]]), 0.2 + Math.sin(t * 0.7 + wx) * 0.02);
      shaft(c, [[wx + 40, 50], [wx + 76, 50], [p[2]![0] - 60, p[2]![1]], [p[3]![0] + 70, p[3]![1]]], "rgba(255,240,180,1)", 0.08);
    }
    const dq = rng(12);
    for (let i = 0; i < 70; i++) {
      const wx = WINDOWS[i % 2]!;
      const v = dq(), u = dq(), ph = dq() * 6, sz = 0.8 + dq() * 2.2;
      const yy = FLOOR_Y - 60 + ((v + t * 0.012 * (0.5 + u)) % 1) * 500;
      const k = (yy - FLOOR_Y) / 450;
      const xx = wx + 40 + k * 340 + (u - 0.5) * (110 + k * 100) + Math.sin(t * 0.6 + ph) * 10;
      c.globalAlpha = 0.35 + 0.45 * Math.sin(t * 1.5 + ph) ** 2;
      c.fillStyle = "#fff6c8"; c.fill(ell(xx, yy, sz, sz));
    }
    c.globalAlpha = 1;

    // Aim reticle, hand-drawn.
    const rx = tx + 34, ry = ty - 20;
    c.save(); c.translate(rx, ry); c.rotate(Math.sin(t * 2) * 0.08);
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI / 2);
      taper(c, [[9, 0], [22, 0]], 6.5, P.ink); taper(c, [[10, 0], [21, 0]], 3.4, P.cream);
    }
    c.fillStyle = P.ink; c.fill(ell(0, 0, 3.6, 3.6)); c.fillStyle = P.sun; c.fill(ell(0, 0, 2.2, 2.2));
    c.restore();

    c.restore();
    c.drawImage(fg, 0, 0, W, H);
    drawHud(c, t, W, H);
  },
};
