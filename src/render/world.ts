// The world atlas: everything a floor is built from, drawn once at boot with Canvas2D into its own canvas (same house
// style as the sprites, ink.ts). Riveted violet plates, brick wall faces, pipes, pillars, vents, neon signs, crates,
// puddles, hatches, grates. floorMesh.ts lays these out once per floor; nothing here runs in a frame.
// 60 "units" to a tile, as in the style mock.
import { config } from "../config";
import { TAU, blob, cel, crescent, hatch, jit, oval, packAtlas, poly, rect, rng, setInk, star, taper, text, type Ctx, type Def, type Pt, type Rnd } from "./ink";

export const WORLD_SIZE = 2048;

export const PLATES = 10, FACES = 6, TOPS = 4, PUDDLES = 4, DEBRIS = 4;
/** Tiles: a floor plate, a tall wall face (a faced wall with wall or void above it), the dark cap above it. */
export const PLATE_W = 3, PLATE_H = 2, FACE_H = 1.75, CAP_H = 0.25, SHORT_FACE = 0.62;

export const SIGNS: { word: string; color: "cyan" | "acid" | "pink" | "ember"; w: number; h: number }[] = [
  { word: "FORGE 7", color: "cyan", w: 3.0, h: 1.05 },
  { word: "HOT", color: "pink", w: 1.5, h: 1.5 },
  { word: "COAL", color: "acid", w: 2.3, h: 1.0 },
  { word: "SLAG", color: "ember", w: 2.3, h: 1.0 },
  { word: "PIT 3", color: "cyan", w: 2.4, h: 1.0 },
  { word: "ASH", color: "acid", w: 1.9, h: 1.0 },
];

const names: string[] = ["solid"];
const many = (base: string, n: number): void => { for (let i = 0; i < n; i++) names.push(base + i); };
many("plate", PLATES); many("face", FACES); many("top", TOPS); many("puddle", PUDDLES); many("debris", DEBRIS);
many("sign", SIGNS.length); many("num", 10);
names.push(
  "pillar", "pipeCyan", "pipeCyanClamp", "pipeBrass", "pipePink", "cable", "wallVent", "furnace", "lamp",
  "apron", "hatch", "grate", "floorVent", "slag", "stripLight",
  "crateA", "crateB", "crateC", "barrelA", "barrelB", "cart", "brazier", "valve",
);
export const WNAMES = names;
/** World-atlas ids by name; the numbered families start at `plate0`, `face0`, … */
export const W = Object.fromEntries(names.map((n, i) => [n, i])) as Record<string, number>;
/** 8 floats per entry, as SPR in sheet.ts. */
export const WSPR = new Float32Array(names.length * 8);
/** 4 floats per entry: the UVs of its exact box (no padding), for tiles that must meet edge to edge. */
export const WBOX = new Float32Array(names.length * 4);

type Pal = typeof config.render.palette;
let pal: Pal = config.render.palette;
const U = 60;
const LW = 3;
const DARK = "#12072c";

function u(c: Ctx): void { c.scale(1 / U, 1 / U); }

function plate(i: number): Def {
  return {
    b: [0, 0, PLATE_W, PLATE_H],
    draw(c) {
      u(c);
      const r = rng(220 + i * 17), pw = PLATE_W * U, ph = PLATE_H * U;
      c.fillStyle = pal.floorGap; c.fillRect(-8, -8, pw + 16, ph + 16);
      const tones = [pal.floorA, pal.floorB, pal.floorC, pal.floorD, pal.floorA];
      const p = poly(jit([[3, 3], [pw - 3, 3], [pw - 3, ph - 3], [3, ph - 3]], 2.2, r));
      c.fillStyle = tones[i % tones.length]!; c.fill(p);
      c.save(); c.clip(p);
      crescent(c, p, -3, -3, pal.floorHi); crescent(c, p, 3.5, 3.5, pal.floorLo);
      if (r() < 0.45) hatch(c, null, [10 + r() * 80, 8 + r() * 50, 50 + r() * 40, 30 + r() * 30], 7, pal.floorLo, 1.6);
      if (r() < 0.4) { const sx = 20 + r() * 90, sy = 15 + r() * 70; taper(c, [[sx, sy], [sx + 20 + r() * 30, sy + 12 * (r() - 0.5)], [sx + 44 + r() * 30, sy + 30 * (r() - 0.3)]], 3.4, pal.floorGap, 0.1, 0.8); }
      if (r() < 0.3) { c.fillStyle = pal.floorC; c.fill(poly(jit([[pw * 0.5, 10], [pw - 12, 10], [pw - 12, ph * 0.5], [pw * 0.6, ph * 0.45]], 6, r))); }
      if (r() < 0.75) for (const [qx, qy] of [[13, 13], [pw - 13, 13], [pw - 13, ph - 13], [13, ph - 13]] as Pt[]) {
        c.fillStyle = pal.floorLo; c.fill(oval(qx + 1, qy + 1.2, 3.6, 3.6, 0, 6)); c.fillStyle = pal.haze; c.globalAlpha = 0.55; c.fill(oval(qx, qy, 2.4, 2.4, 0, 6)); c.globalAlpha = 1;
      }
      // scattered bolts and grit
      for (let k = 0; k < 3; k++) { c.fillStyle = r() < 0.4 ? pal.floorHi : pal.floorGap; c.fill(oval(r() * pw, r() * ph, 1.5 + r() * 2.5, 1.2 + r() * 1.6, r() * 3, 5)); }
      c.restore();
    },
  };
}

function face(i: number): Def {
  return {
    b: [0, -FACE_H, 1, 0],
    draw(c) {
      u(c);
      const r = rng(900 + i * 31), H = FACE_H * U, skirt = 17, rows = 6, bh = (H - skirt) / rows;
      c.fillStyle = pal.wallFaceShade; c.fillRect(-6, -H - 6, U + 12, H + 12);
      const tones = [pal.wallFace, pal.wallFaceB, pal.wallFaceC, pal.wallFaceB, pal.wallFace];
      for (let row = 0; row < rows; row++) {
        const y = -H + row * bh;
        for (let x = (row % 2 ? -15 : 0) - 30; x < U + 30; x += 30) {
          // a brick that crosses the tile's edge is the same in every variant, so neighbours meet
          const edge = x < 0 || x + 30 > U, pick = r(), tone = r();
          const dark = !edge && pick < 0.07;
          c.fillStyle = dark ? pal.floorGap : edge ? pal.wallFace : tones[(tone * tones.length) | 0]!;
          c.fillRect(x + 1.2, y + 1.2, 30 - 2.4, bh - 2.4);
          if (!dark) { c.fillStyle = pal.wallFaceHi; c.fillRect(x + 1.2, y + 1.2, 30 - 2.4, 2.2); }
        }
      }
      // grime: a hard shadow shape dropping from the cap
      if (i % 2 === 0) {
        c.fillStyle = pal.floorLo; c.globalAlpha = 0.5;
        const x = r() * 30;
        c.fill(poly([[x, -H], [x + 22 + r() * 16, -H], [x + 16 + r() * 10, -H + 30 + r() * 36], [x + 5, -H + 16 + r() * 20]]));
        c.globalAlpha = 1;
      }
      // skirting
      c.fillStyle = pal.floorGap; c.fillRect(-6, -skirt, U + 12, skirt + 6);
      c.fillStyle = pal.wallTopHi; c.fillRect(-6, -skirt, U + 12, 2.6);
      if (i === 3) for (let k = 0; k < 3; k++) { const sx = 12 + k * 16; taper(c, [[sx, -skirt - 30], [sx + 1, -skirt - 8], [sx - 1, -2]], 7, pal.wallTop, 0.02, 0.85); }
    },
  };
}

function top(i: number): Def {
  return {
    b: [0, 0, 1, 1],
    draw(c) {
      u(c);
      const r = rng(50 + i * 7);
      c.fillStyle = pal.wallTop; c.fillRect(-6, -6, U + 12, U + 12);
      c.fillStyle = pal.wallFaceShade;
      if (i === 1) c.fillRect(-6, 28, U + 12, 3);
      if (i === 2) c.fillRect(30, -6, 3, U + 12);
      if (i === 3) { c.fill(poly(jit([[10, 12], [48, 10], [50, 46], [12, 48]], 3, r))); c.fillStyle = pal.wallTopHi; c.fill(oval(18, 18, 2.4, 2.4, 0, 6)); c.fill(oval(42, 42, 2.4, 2.4, 0, 6)); }
    },
  };
}

function puddle(i: number): Def {
  const rx = [78, 96, 64, 110][i]!, ry = [26, 24, 20, 30][i]!;
  const cols = [[pal.cyan, pal.ice, pal.cyan], [pal.acid, pal.cyan], [pal.cyan], [pal.ember, pal.acid, pal.cyan]][i]!;
  return {
    b: [-rx / U - 0.4, -ry / U - 0.2, rx / U + 0.4, ry / U + 0.2],
    draw(c) {
      u(c);
      // a dark mirror with hard neon streaks
      const r = rng(300 + i * 13), pts: Pt[] = [];
      for (let k = 0; k < 11; k++) { const a = (k / 11) * TAU, q = 0.7 + r() * 0.55; pts.push([Math.cos(a) * rx * q, Math.sin(a) * ry * q]); }
      const p = blob(pts);
      c.fillStyle = DARK; c.fill(p);
      c.save(); c.clip(p);
      cols.forEach((col, k) => {
        c.fillStyle = col; c.globalAlpha = 0.75;
        const sx = -rx * 0.6 + k * rx * 0.5 + r() * 20;
        c.fill(poly([[sx, -ry * 1.3], [sx + 9 + r() * 12, -ry * 1.3], [sx + 2 + r() * 10, ry * 1.3], [sx - 6, ry * 1.3]]));
      });
      c.globalAlpha = 1; crescent(c, p, 2.5, 3, "#7a55dc");
      c.restore();
    },
  };
}

function debris(i: number): Def {
  return {
    b: [-0.5, -0.4, 0.5, 0.4],
    draw(c) {
      u(c);
      const r = rng(700 + i * 3);
      if (i === 3) {
        // an old ink splat
        c.fillStyle = pal.splat;
        const pts: Pt[] = [];
        for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU, rr = 15 * (0.55 + r() * 0.8) * (k % 2 ? 1 : 0.7); pts.push([Math.cos(a) * rr * 1.4, Math.sin(a) * rr * 0.6]); }
        c.fill(blob(pts));
        c.fillStyle = pal.splatHi; c.fill(oval(-6, -2, 5, 1.6, -0.2, 6));
        return;
      }
      for (let k = 0; k < 4 + i * 2; k++) {
        const x = (r() - 0.5) * 48, y = (r() - 0.5) * 36;
        if (r() < 0.45) { c.fillStyle = DARK; c.fill(oval(x + 1, y + 1.2, 3.4, 2.6, r() * 3, 6)); c.fillStyle = r() < 0.3 ? pal.brassShade : pal.haze; c.fill(oval(x, y, 2.6, 2, r() * 3, 6)); }
        else { c.fillStyle = DARK; c.fill(oval(x, y, 2 + r() * 3, 1.5 + r() * 2, r() * 3, 5)); }
      }
    },
  };
}

function neonPath(c: Ctx, p: Path2D, color: string, w: number): void {
  c.lineCap = "round"; c.lineJoin = "round";
  c.strokeStyle = pal.ink; c.lineWidth = w * 2.4; c.stroke(p);
  c.globalAlpha = 0.3; c.strokeStyle = color; c.lineWidth = w * 3.4; c.stroke(p);
  c.globalAlpha = 1; c.lineWidth = w * 1.5; c.stroke(p);
  c.strokeStyle = pal.white; c.lineWidth = w * 0.5; c.stroke(p);
}
function neonText(c: Ctx, s: string, x: number, y: number, size: number, color: string): void {
  const wt = size * 0.13;
  c.globalAlpha = 0.3; text(c, s, x, y, size, { fill: color, ink: null, weight: wt * 3.6, align: "c", skew: 0 });
  c.globalAlpha = 1; text(c, s, x, y, size, { fill: color, ink: null, weight: wt * 1.7, align: "c", skew: 0 });
  text(c, s, x, y, size, { fill: pal.white, ink: null, weight: wt * 0.6, align: "c", skew: 0 });
}
export function signColor(k: "cyan" | "acid" | "pink" | "ember"): string {
  return k === "cyan" ? pal.cyan : k === "acid" ? pal.acid : k === "pink" ? pal.magenta : pal.ember;
}

function sign(i: number): Def {
  const s = SIGNS[i]!;
  return {
    b: [-s.w / 2 - 0.1, -s.h - 0.1, s.w / 2 + 0.1, 0.1],
    draw(c) {
      u(c);
      const w = s.w * U, h = s.h * U, r = rng(60 + i), col = signColor(s.color);
      cel(c, poly(jit([[-w / 2, -h], [w / 2, -h], [w / 2, 0], [-w / 2, 0]], 1.5, r)), { base: DARK, lw: LW * 1.1, hi: pal.wallTopHi, hw: 2.5 });
      if (s.word === "HOT") {
        neonText(c, s.word, 0, -h + 30, 19, col);
        const ring = new Path2D(); ring.ellipse(0, -30, 13, 20, 0, 0, TAU);
        neonPath(c, ring, col, 3.2);
        neonPath(c, poly([[0, -22], [5, -30], [0, -40], [-5, -30]]), pal.acid, 2.2);
      } else {
        neonPath(c, poly(jit([[-w / 2 + 8, -h + 8], [w / 2 - 8, -h + 8], [w / 2 - 8, -8], [-w / 2 + 8, -8]], 1, r)), col, 2.2);
        neonText(c, s.word, 0, -h / 2 + 13, 26, col);
      }
    },
  };
}

function num(i: number): Def {
  return {
    b: [-0.75, -2.3, 0.95, 0.1],
    draw(c) { u(c); text(c, String(i), 0, 0, 128, { fill: pal.floorHi, ink: null, weight: 23, skew: 0.3, align: "c" }); },
  };
}

function crate(c: Ctx, x: number, y: number, w: number, h: number, d: number, topC: string, front: string, dark: string, r: Rnd): void {
  const f = poly(jit([[x, y - h], [x + w, y - h], [x + w, y], [x, y]], 1.5, r));
  const tp = poly(jit([[x + 5, y - h - d], [x + w + 5, y - h - d], [x + w, y - h], [x, y - h]], 1.5, r));
  cel(c, f, { base: front, shade: dark, sd: 9, lw: LW, rim2: pal.cyan, rim2Dir: [1, 0], rw: 3 }, (k) => {
    k.fillStyle = dark; k.fillRect(x, y - h, w, 7); k.fillRect(x, y - 9, w, 9);
    taper(k, [[x + 6, y - h + 10], [x + w * 0.5, y - h * 0.5], [x + w - 6, y - 12]], 7, dark, 0.1, 0.1);
  });
  cel(c, tp, { base: topC, hi: pal.white, hw: 2, lw: LW }, (k) => {
    for (let i = 1; i < 3; i++) taper(k, [[x + (w * i) / 3 + 4, y - h - d], [x + (w * i) / 3, y - h]], 2.5, front, 0.2, 0.2);
  });
}
function barrel(c: Ctx, x: number, y: number, r: number, h: number, base: string, shade: string, topC: string, stripe: string): void {
  const b = new Path2D();
  b.moveTo(x - r, y - h); b.lineTo(x - r, y); b.quadraticCurveTo(x, y + r * 0.7, x + r, y); b.lineTo(x + r, y - h); b.closePath();
  cel(c, b, { base, shade, sd: r * 0.55, hi: pal.haze, hw: 3, lw: LW, rim2: pal.cyan, rim2Dir: [1, 0], rw: 3, light: [-1, 0] }, (k) => {
    k.fillStyle = stripe; k.fillRect(x - r, y - h * 0.62, r * 2, h * 0.2);
    k.fillStyle = pal.ink; k.fillRect(x - r, y - h * 0.3, r * 2, 3.5); k.fillRect(x - r, y - h * 0.72, r * 2, 3.5);
  });
  cel(c, oval(x, y - h, r, r * 0.42, 0, 12), { base: topC, hi: pal.white, hw: 2, lw: LW }, (k) => {
    k.strokeStyle = shade; k.lineWidth = 3; k.stroke(oval(x, y - h, r * 0.66, r * 0.26, 0, 10));
    k.fillStyle = pal.ink; k.fill(oval(x + r * 0.3, y - h + 1, 4, 2.4, 0, 6));
  });
}
function pipe(base: string, shade: string, hi: string, th: number, clamp: boolean): Def {
  return {
    b: [0, -th / U / 2 - 0.1, 1, th / U / 2 + 0.1],
    draw(c) {
      u(c);
      cel(c, rect(-10, -th / 2, U + 20, th), { base, shade, sd: th * 0.45, hi, hw: 2.4, lw: LW, light: [0, -1] });
      if (clamp) cel(c, rect(22, -th / 2 - 4, 15, th + 8), { base: shade, hi, hw: 2, lw: LW * 0.85 });
    },
  };
}

const DEFS: Record<string, () => Def> = {
  solid: () => ({ b: [0, 0, 0.1, 0.1], solid: true, draw: (c) => { c.fillStyle = "#ffffff"; c.fillRect(-1, -1, 3, 3); } }),
  pillar: () => ({
    b: [-0.42, -FACE_H - CAP_H - 0.08, 0.42, 0.12],
    draw(c) {
      u(c);
      const H = (FACE_H + CAP_H) * U;
      cel(c, poly([[-20, -H], [20, -H], [22, 5], [-22, 5]]), { base: "#4a27a4", shade: "#22105a", sd: 12, hi: "#8a66ee", hw: 3, lw: LW * 1.05, light: [-1, 0] }, (k) => {
        for (let y = -H + 22; y < 0; y += 34) { k.fillStyle = pal.ink; k.fill(oval(-8, y, 3.6, 3.6, 0, 6)); k.fillStyle = "#8a66ee"; k.fill(oval(-9, y - 1, 2, 2, 0, 6)); }
      });
    },
  }),
  pipeCyan: () => pipe(pal.pipe, pal.pipeShade, pal.ice, 18, false),
  pipeCyanClamp: () => pipe(pal.pipe, pal.pipeShade, pal.ice, 18, true),
  pipeBrass: () => pipe(pal.brass, pal.brassShade, pal.brassLight, 8, false),
  pipePink: () => pipe("#b0246e", "#5e1050", pal.pink, 11, false),
  cable: () => ({
    b: [0, -0.1, 4, 0.8],
    draw(c) { u(c); taper(c, [[0, 0], [120, 34], [240, 0]], 4, pal.ink, 0, 0); taper(c, [[0, 0], [120, 34], [240, 0]], 1.4, pal.wallTopHi, 0.3, 0.3); },
  }),
  wallVent: () => ({
    b: [-0.7, -1.5, 0.7, 0.75],
    draw(c) {
      u(c);
      const r = rng(8), cy = -52;
      // soot the horde has poured down the wall
      for (let i = 0; i < 6; i++) { const sx = -26 + i * 10 + r() * 5; taper(c, [[sx, cy + 22], [sx + r() * 4 - 2, cy + 44 + r() * 12], [sx + r() * 6 - 3, cy + 62 + r() * 24]], 8 + r() * 5, pal.wallTop, 0.02, 0.85); }
      cel(c, oval(0, cy, 36, 36, 0, 12), { base: pal.door, shade: pal.doorShade, sd: 8, hi: pal.doorHi, hw: 3, lw: LW * 1.2 });
      cel(c, oval(0, cy, 27, 27, 0, 12), { base: pal.vent, lw: LW * 0.85 }, (k) => {
        for (let i = -2; i <= 2; i++) { k.fillStyle = pal.steelDark; k.fill(poly([[i * 12 - 3, cy - 30], [i * 12 + 2.4, cy - 30], [i * 12 + 4, cy + 30], [i * 12 - 2, cy + 30]])); }
      });
    },
  }),
  furnace: () => ({
    b: [-1.2, -1.85, 1.2, 0.12],
    draw(c) {
      u(c);
      cel(c, poly([[-56, 3], [-56, -78], [-34, -106], [34, -106], [56, -78], [56, 3]]), { base: pal.door, shade: pal.doorShade, sd: 9, hi: pal.doorHi, hw: 3, lw: LW * 1.2 });
      cel(c, poly([[-39, -5], [-39, -72], [-24, -90], [24, -90], [39, -72], [39, -5]]), { base: pal.ember, lw: LW }, (k) => {
        k.fillStyle = pal.acid; k.fill(blob([[-26, 0], [-22, -50], [0, -70], [22, -50], [26, 0]]));
        k.fillStyle = pal.white; k.fill(blob([[-12, 0], [-10, -28], [0, -40], [10, -28], [12, 0]]));
        for (let i = -1; i <= 1; i++) { k.fillStyle = pal.ink; k.fillRect(i * 20 - 3.4, -92, 6.8, 100); }
        k.fillRect(-42, -52, 84, 6);
      });
    },
  }),
  lamp: () => ({
    b: [-0.45, -0.5, 0.45, 0.2],
    draw(c) {
      u(c);
      // a caged wall lamp (the mesh picks which way its pool falls)
      cel(c, poly([[-16, -24], [16, -24], [12, -14], [-12, -14]]), { base: pal.steelDark, hi: pal.steel, hw: 2, lw: LW * 0.9 });
      cel(c, poly([[-11, -14], [11, -14], [8, 4], [-8, 4]]), { base: pal.white, lw: LW * 0.9 }, (k) => { k.fillStyle = pal.ice; k.fillRect(-11, -4, 22, 8); k.fillStyle = pal.ink; k.fillRect(-1.2, -14, 2.4, 18); });
    },
  }),
  apron: () => ({
    b: [0, 0, 1, 1],
    draw(c) {
      u(c);
      // a worn hazard apron in a doorway: acid chevrons on dark
      const r = rng(4);
      c.fillStyle = pal.floorGap; c.fillRect(-8, -8, U + 16, U + 16);
      c.fillStyle = "#1a0b3c"; c.fillRect(-8, 6, U + 16, U - 12);
      c.save(); c.beginPath(); c.rect(-8, 10, U + 16, U - 20); c.clip();
      c.fillStyle = pal.acid; c.globalAlpha = 0.9;
      for (let x = -60; x < 80; x += 30) c.fill(poly([[x, U - 10], [x + 15, U - 10], [x + 55, 10], [x + 40, 10]]));
      c.globalAlpha = 1; c.fillStyle = pal.floorC;
      for (let i = 0; i < 9; i++) c.fill(oval(r() * U, 10 + r() * (U - 20), 3 + r() * 8, 2 + r() * 4, r(), 6));
      c.restore();
    },
  }),
  hatch: () => ({
    b: [-2.6, -1.14, 2.6, 1.14],
    draw(c) {
      u(c);
      cel(c, oval(0, 0, 150, 62, 0, 16), { base: "#2a1466", shade: "#1a0b3c", sd: 5, hi: "#6a44cc", hw: 3, lw: LW * 1.1 }, (k) => {
        k.strokeStyle = pal.floorGap; k.lineWidth = 5; k.stroke(oval(0, 0, 120, 49, 0, 16));
        k.strokeStyle = pal.floorHi; k.lineWidth = 2; k.stroke(oval(-1, -1.5, 120, 49, 0, 16));
        hatch(k, oval(0, 0, 112, 44, 0, 16), [-120, -50, 240, 100], 15, pal.floorB, 6);
        for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; k.fillStyle = "#6a44cc"; k.fill(oval(Math.cos(a) * 135, Math.sin(a) * 55, 4, 3, 0, 6)); }
      });
    },
  }),
  grate: () => ({
    b: [-1.25, -0.6, 1.25, 0.6],
    draw(c) {
      u(c);
      cel(c, poly([[-66, -28], [66, -30], [70, 28], [-70, 30]]), { base: pal.vent, lw: LW * 1.1 }, (k) => {
        for (let i = 0; i < 9; i++) { k.fillStyle = pal.door; k.fillRect(-68 + i * 16, -34, 7, 68); k.fillStyle = pal.doorHi; k.fillRect(-68 + i * 16, -34, 2, 68); }
      });
    },
  }),
  floorVent: () => ({
    b: [-0.8, -0.72, 0.8, 0.72],
    draw(c) {
      u(c);
      // where a wave rises: a barred pit, soot spilling out of it
      const r = rng(12);
      c.fillStyle = pal.splat;
      for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + r(), d = 28 + r() * 12; taper(c, [[Math.cos(a) * 14, Math.sin(a) * 10], [Math.cos(a) * d, Math.sin(a) * d * 0.72]], 9 + r() * 6, pal.splat, 0.05, 0.9); }
      cel(c, oval(0, 0, 30, 24, 0, 12), { base: pal.door, shade: pal.doorShade, sd: 6, hi: pal.doorHi, hw: 2.4, lw: LW });
      cel(c, oval(0, 0, 22, 17, 0, 12), { base: pal.vent, lw: LW * 0.8 }, (k) => {
        for (let i = -2; i <= 2; i++) { k.fillStyle = pal.steelDark; k.fillRect(i * 10 - 2.2, -20, 4.4, 40); k.fillStyle = pal.steel; k.fillRect(i * 10 - 2.2, -20, 1.4, 40); }
      });
    },
  }),
  slag: () => ({
    b: [-0.5, -0.5, 0.5, 0.5],
    draw(c) {
      u(c);
      const r = rng(31);
      const crust = poly(jit([[-26, -26], [26, -26], [26, 26], [-26, 26]], 4, r));
      cel(c, crust, { base: DARK, lw: LW }, (k) => {
        for (const pts of [[[-22, -8], [-6, 2], [4, -10], [22, 6]], [[-10, 20], [-2, 4], [12, 18]]] as Pt[][]) { taper(k, pts, 7, pal.vermilion, 0.1, 0.3); taper(k, pts, 2.4, pal.acid, 0.2, 0.4); }
      });
    },
  }),
  stripLight: () => ({
    b: [-0.9, -0.2, 0.9, 0.2],
    draw(c) {
      u(c);
      // a strip light let into the floor
      cel(c, poly([[-48, -8], [48, -8], [46, 8], [-46, 8]]), { base: DARK, lw: LW, hi: pal.floorHi, hw: 1.6 });
      c.fillStyle = pal.cyan; c.fillRect(-40, -3.6, 80, 7.2);
      c.fillStyle = pal.white; c.fillRect(-36, -1.4, 72, 2.8);
      c.fillStyle = pal.ink; for (const x of [-14, 14]) c.fillRect(x - 1.5, -4, 3, 8);
    },
  }),
  crateA: () => ({ b: [-0.75, -1.5, 0.85, 0.12], draw: (c) => { c.scale(1 / 78, 1 / 78); crate(c, -52, 0, 104, 70, 40, "#2bb6cf", "#1c7696", "#124a74", rng(1)); } }),
  crateB: () => ({ b: [-0.58, -1.15, 0.66, 0.12], draw: (c) => { c.scale(1 / 78, 1 / 78); crate(c, -38, 0, 76, 52, 32, "#8a66ee", "#5a36b8", "#2a1466", rng(2)); } }),
  crateC: () => ({ b: [-0.5, -1.0, 0.58, 0.12], draw: (c) => { c.scale(1 / 78, 1 / 78); crate(c, -32, 0, 64, 44, 28, pal.acid, "#b8a31c", "#6b5a12", rng(3)); } }),
  barrelA: () => ({ b: [-0.48, -1.2, 0.48, 0.34], draw: (c) => { c.scale(1 / 70, 1 / 70); barrel(c, 0, 0, 26, 58, pal.door, pal.doorShade, pal.steel, pal.acid); } }),
  barrelB: () => ({ b: [-0.48, -1.2, 0.48, 0.34], draw: (c) => { c.scale(1 / 70, 1 / 70); barrel(c, 0, 0, 26, 58, "#1c7696", "#124a74", "#2bb6cf", pal.white); } }),
  cart: () => ({
    b: [-1.0, -1.35, 1.05, 0.3],
    draw(c) {
      c.scale(1 / 70, 1 / 70); c.translate(-60, 0);
      for (const wx of [22, 98]) cel(c, oval(wx, 2, 15, 15, 0, 9), { base: pal.doorShade, hi: pal.steel, hw: 3, lw: LW });
      cel(c, poly([[-6, -60], [126, -60], [114, -4], [6, -4]]), { base: pal.door, shade: pal.doorShade, sd: 12, hi: pal.doorHi, hw: 3, lw: LW * 1.1, rim2: pal.ember, rim2Dir: [1, 0], rw: 4 }, (k) => { k.fillStyle = pal.ink; k.fillRect(-10, -40, 150, 5); });
      cel(c, blob([[-2, -58], [16, -84], [48, -92], [84, -88], [112, -76], [122, -58]]), { base: pal.soot, hi: pal.splatHi, hw: 6, lw: LW }, (k) => {
        for (const [ex, ey] of [[30, -70], [70, -78], [96, -66]] as Pt[]) { k.fillStyle = pal.ember; k.fill(oval(ex, ey, 7, 4, 0.3, 6)); k.fillStyle = pal.acid; k.fill(oval(ex, ey, 3, 1.8, 0.3, 6)); }
      });
    },
  }),
  brazier: () => ({
    b: [-0.62, -1.75, 0.62, 0.42],
    draw(c) {
      c.scale(1 / 70, 1 / 70);
      barrel(c, 0, 0, 34, 46, pal.steelDark, "#1a0f4a", DARK, pal.ember);
      const fl = (w: number, h: number, col: string, a: number, b: number): void => {
        c.fillStyle = col;
        c.fill(blob([[-w, -46], [-w * 0.9 + b, -46 - h * 0.5], [-w * 0.2 + a, -46 - h * 0.7], [a * 1.6, -46 - h - b], [w * 0.4 + b, -46 - h * 0.6], [w * 0.95, -46 - h * 0.4 + a], [w, -46]]));
      };
      c.lineJoin = "round";
      fl(34, 70, pal.ink, 4, 3); fl(30, 62, pal.ember, 4, 3); fl(21, 44, pal.acid, -3, 2); fl(11, 26, pal.white, 2, -1);
    },
  }),
  valve: () => ({
    b: [-0.5, -0.5, 0.5, 0.5],
    draw(c) {
      u(c);
      cel(c, oval(0, 0, 22, 22, 0, 8), { base: pal.brass, shade: pal.brassShade, sd: 7, hi: pal.brassLight, hw: 3, lw: LW }, (k) => { k.fillStyle = DARK; for (let i = 0; i < 4; i++) k.fill(oval(Math.cos(i * 1.57 + 0.78) * 11, Math.sin(i * 1.57 + 0.78) * 11, 5.5, 5.5, 0, 6)); });
      c.fillStyle = pal.ink; c.fill(oval(0, 0, 4, 4, 0, 6));
    },
  }),
};
void star;

let canvas: HTMLCanvasElement | null = null;
const PAD = 6;

/** Draw (or redraw) the world atlas from config.render. Returns the canvas; WSPR and WBOX are rewritten. */
export function drawWorld(): HTMLCanvasElement {
  pal = config.render.palette;
  setInk(pal.ink);
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.width = WORLD_SIZE;
    canvas.height = WORLD_SIZE;
  }
  const px = config.render.pxPerTile;
  const defs: Def[] = names.map((n) => {
    const m = /^(plate|face|top|puddle|debris|sign|num)(\d+)$/.exec(n);
    if (m) {
      const i = Number(m[2]);
      return m[1] === "plate" ? plate(i) : m[1] === "face" ? face(i) : m[1] === "top" ? top(i) : m[1] === "puddle" ? puddle(i)
        : m[1] === "debris" ? debris(i) : m[1] === "sign" ? sign(i) : num(i);
    }
    return DEFS[n]!();
  });
  packAtlas(canvas, defs, px, PAD, WSPR);
  for (let i = 0; i < defs.length; i++) {
    const [x0, y0, x1, y1] = defs[i]!.b, o = i * 8;
    const u0 = WSPR[o]! + PAD / WORLD_SIZE, v0 = WSPR[o + 1]! + PAD / WORLD_SIZE;
    WBOX[i * 4] = u0; WBOX[i * 4 + 1] = v0;
    WBOX[i * 4 + 2] = u0 + ((x1 - x0) * px) / WORLD_SIZE; WBOX[i * 4 + 3] = v0 + ((y1 - y0) * px) / WORLD_SIZE;
  }
  return canvas;
}
