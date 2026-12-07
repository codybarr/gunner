// Style mock C, view "start": the first room of a run, in-game, with the HUD.
import { bullet, casing, drudge, hero, heroMuzzle, impact, muzzleFlash, puff, ramhorn, sfx, skitter } from "./actors.ts";
import { SLOTS, gunSide, slotIcon } from "./gun.ts";
import { PAL, T, bake, blob, box, cel, dots, dotted, g, glint, h, hatch, ink, inside, oval, splat, stamp, star, sticker, tape, text, textWidth, tone, torn } from "./ink.ts";

const WALL = 200;
const CAP = 30;
const TS = 92;

function crate(x: number, y: number, w: number, hh: number, label: string, col: string = PAL.kraft): void {
  // cast shadow
  g.save();
  g.globalAlpha = 0.5;
  g.fillStyle = dots(PAL.ink, 5, 0.4);
  g.fill(blob([x + 6, y + hh + 16, x + w, y + hh + 16, x + w + 26, y + hh + 34, x + w + 26, y + 40, x + w, y + 20], { sharp: true, amp: 0 }));
  g.restore();
  const top = 22;
  cel(box(x, y, w, top, { amp: 0.8 }), PAL.paper2, { lw: 3, hv: 2 });
  const f = box(x, y + top, w, hh, { amp: 0.8 });
  cel(f, col, { lw: 3, d: 9, sh: PAL.pink, shA: 0.5, hv: 3 });
  inside(f, () => {
    g.fillStyle = PAL.ink;
    for (let i = 1; i < 3; i++) g.fillRect(x, y + top + (hh / 3) * i, w, 1.6);
    g.globalAlpha = 0.35;
    g.fillStyle = hatch(PAL.ink, 6, 0.12);
    g.fillRect(x, y + top, 12, hh);
    g.fillRect(x + w - 12, y + top, 12, hh);
  });
  text(label, x + w / 2, y + top + hh / 2 + 7, 13, { align: "center", w: 0.2, skew: 0, jit: 0.4, col: PAL.ink });
  ink([x + 4, y + 4, x + w - 5, y + 5], 1.6, { amp: 0.3 });
}

function barrel(x: number, y: number, col: string): void {
  g.save();
  g.globalAlpha = 0.5;
  g.fillStyle = dots(PAL.ink, 5, 0.4);
  g.fill(oval(x + 16, y + 44, 34, 14, { amp: 0 }));
  g.restore();
  const b = blob([x - 28, y - 14, x - 30, y + 30, x - 20, y + 44, x, y + 48, x + 20, y + 44, x + 30, y + 30, x + 28, y - 14], { amp: 0.8 });
  cel(b, col, { lw: 3, d: 10, sh: PAL.ink, shA: 0.5, hv: 3 });
  inside(b, () => {
    g.fillStyle = PAL.sun;
    g.fillRect(x - 32, y + 12, 64, 9);
    g.fillStyle = PAL.ink;
    g.fillRect(x - 32, y + 10.5, 64, 1.8);
    g.fillRect(x - 32, y + 20.5, 64, 1.8);
  });
  cel(oval(x, y - 14, 28, 11, { amp: 0.6 }), PAL.sky, { lw: 3, d: 4, sh: PAL.cobalt, shA: 0.6, hv: 1 });
  cel(oval(x + 8, y - 13, 5, 2.6, { amp: 0.2 }), PAL.soot, { lw: 1.4, hv: 0 });
  glint(x - 16, y + 2, 14, 1.5);
}

function coal(x: number, y: number, r: number, seed: number): void {
  const p: number[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + h(seed + i);
    p.push(x + Math.cos(a) * r * (0.7 + h(seed + i * 3) * 0.5), y + Math.sin(a) * r * 0.8 * (0.7 + h(seed + i * 5) * 0.5));
  }
  cel(blob(p, { sharp: true, amp: 0 }), PAL.soot, { lw: 2, rim: h(seed) > 0.5 ? PAL.sky : PAL.pink, rimW: 2, hv: 1.6 });
}

function gear(x: number, y: number, r: number, col: string, rot: number): void {
  const p: number[] = [];
  const n = 9;
  for (let i = 0; i < n * 4; i++) {
    const a = (i / (n * 4)) * Math.PI * 2 + rot;
    const rr = i % 4 < 2 ? r : r * 0.76;
    p.push(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.8);
  }
  const gp = blob(p, { sharp: true, amp: 0.6, seed: x });
  cel(gp, col, { lw: 2.8, d: r * 0.2, sh: PAL.cobalt, shA: 0.5, hv: 2.6 });
  cel(oval(x, y, r * 0.3, r * 0.24, { amp: 0.4 }), PAL.paper, { lw: 2.4, hv: 0 });
}

function drawRoom(VW: number, VH: number, cx: number): void {
  g.fillStyle = PAL.paper;
  g.fillRect(0, 0, VW, VH);

  // --- floor: printed tiles ---
  const x0 = (cx % TS) - TS;
  const cols = Math.ceil(VW / TS) + 2;
  const rows = Math.ceil((VH - WALL) / TS) + 1;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = x0 + i * TS;
      const y = WALL + j * TS;
      const ci = i - Math.round(cx / TS);
      const k = h(ci * 7.31 + j * 13.17);
      if ((ci + j) & 1) {
        g.fillStyle = PAL.paper2;
        g.globalAlpha = 0.55;
        g.fillRect(x - 1.5, y + 1, TS, TS);
        g.globalAlpha = 1;
      }
      if (k < 0.17) {
        g.globalAlpha = 0.5;
        g.fillStyle = dots(k < 0.08 ? PAL.pink : PAL.mint, 7, 0.2);
        g.fillRect(x + 5, y + 5, TS - 10, TS - 10);
        g.globalAlpha = 1;
      } else if (k < 0.3) {
        // a printed quatrefoil
        g.globalAlpha = 0.55;
        const c = k < 0.23 ? PAL.mint : PAL.sky;
        g.fillStyle = c;
        for (let q = 0; q < 4; q++) {
          const a = (q / 4) * Math.PI * 2 + Math.PI / 4;
          g.fill(oval(x + TS / 2 + Math.cos(a) * 17, y + TS / 2 + Math.sin(a) * 17, 13, 7, { rot: a, amp: 0.5, seed: k * 99 + q }));
        }
        g.globalAlpha = 0.9;
        g.strokeStyle = c;
        g.lineWidth = 2;
        g.stroke(oval(x + TS / 2, y + TS / 2, 34, 34, { amp: 1, seed: k * 31 }));
        g.globalAlpha = 1;
      } else if (k < 0.42) {
        // cracks
        const sx = x + 14 + h(k * 51) * 50;
        const sy = y + 10 + h(k * 17) * 30;
        ink([sx, sy, sx + 12, sy + 16, sx + 6, sy + 30, sx + 20, sy + 46], 2.2, { taper: "end", seed: k * 9, amp: 1.5 });
        ink([sx + 12, sy + 16, sx + 28, sy + 20, sx + 36, sy + 14], 1.6, { taper: "end", seed: k * 5, amp: 1 });
      } else if (k < 0.5) {
        // corner studs
        g.fillStyle = PAL.kraft;
        for (const [dx, dy] of [[12, 12], [TS - 12, 12], [12, TS - 12], [TS - 12, TS - 12]] as const) g.fill(oval(x + dx, y + dy, 3.4, 3.4, { amp: 0.4, seed: k + dx }));
      }
    }
  }
  // grout lines, hand-ruled
  for (let j = 0; j <= rows; j++) {
    const p: number[] = [];
    for (let i = 0; i <= cols; i++) p.push(x0 + i * TS, WALL + j * TS);
    ink(p, 2.6, { col: PAL.kraft, taper: "none", amp: 1.6, seed: j * 3.3 });
  }
  for (let i = 0; i <= cols; i++) {
    const p: number[] = [];
    for (let j = 0; j <= rows; j++) p.push(x0 + i * TS, WALL + j * TS);
    ink(p, 2.6, { col: PAL.kraft, taper: "none", amp: 1.6, seed: i * 5.7 });
  }

  // --- floor paint: the room's roundel ---
  const rx = cx + 60;
  const ry = 520;
  g.save();
  g.globalAlpha = 0.5;
  tone(rx - 250, ry - 250, 500, 500, PAL.blush, 11, (x, y) => {
    const d = Math.hypot(x - rx, y - ry);
    return d < 196 ? 0.12 + (d / 196) * 0.5 : 0;
  });
  g.globalAlpha = 0.45;
  g.strokeStyle = PAL.sky;
  g.lineWidth = 13;
  g.stroke(oval(rx, ry, 205, 205, { n: 16, amp: 2.5 }));
  g.lineWidth = 3;
  g.setLineDash([16, 10]);
  g.stroke(oval(rx, ry, 228, 228, { n: 16, amp: 2.5, seed: 4 }));
  g.setLineDash([]);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const px = rx + Math.cos(a) * 205;
    const py = ry + Math.sin(a) * 205;
    g.fillStyle = PAL.sky;
    g.fill(star(px, py, 26, 11, 4, { rot: a, amp: 1, seed: i }));
  }
  g.restore();

  // --- rails along the wall ---
  const RY = WALL + 46;
  for (let x = 44; x < VW + 20; x += 44) {
    cel(box(x, RY - 8, 13, 64, { amp: 1, seed: x }), PAL.kraft, { lw: 2, d: 4, sh: PAL.pink, shA: 0.5, hv: 1.6 });
  }
  for (const ry2 of [RY, RY + 40]) {
    const r = box(34, ry2, VW, 8, { amp: 0.5, seed: ry2 });
    cel(r, PAL.white, { lw: 2.6, d: 3, sh: PAL.cobalt, shA: 0.7, hv: 2.4 });
  }

  // --- soot spill under the vent, hazard apron ---
  const vx = cx + 390;
  g.save();
  g.globalAlpha = 0.85;
  tone(vx - 170, WALL, 340, 190, PAL.ink, 9, (x, y) => {
    const d = Math.hypot((x - vx) / 150, (y - WALL) / 170);
    return d < 1 ? (1 - d) * 0.95 : 0;
  });
  g.restore();
  splat(vx - 6, WALL + 44, 44, PAL.ink, 5);
  splat(vx + 70, WALL + 96, 16, PAL.ink, 8);
  for (let i = 0; i < 9; i++) coal(vx - 120 + h(i * 3.1) * 240, WALL + 30 + h(i * 7.7) * 130, 7 + h(i) * 8, i);

  // --- old kills: bright splats ---
  splat(cx + 30, 632, 38, PAL.mint, 21, { alpha: 0.9 });
  g.save();
  g.globalAlpha = 0.5;
  g.fillStyle = dots(PAL.cobalt, 5, 0.3);
  g.fill(oval(cx + 42, 640, 24, 14, { amp: 2 }));
  g.restore();
  splat(cx - 380, 330, 30, PAL.pink, 33, { alpha: 0.9 });
  splat(cx + 250, 760, 34, PAL.pink, 47, { alpha: 0.9 });
  splat(cx - 250, 760, 22, PAL.ink, 14, { alpha: 0.85 });
  splat(cx + 560, 420, 20, PAL.mint, 61, { alpha: 0.9 });

  // --- puddle ---
  const pud = blob([cx - 470, 640, cx - 420, 622, cx - 360, 632, cx - 340, 660, cx - 380, 684, cx - 440, 688, cx - 486, 668], { amp: 2 });
  cel(pud, PAL.sky, { lw: 2.4, d: 6, sh: PAL.cobalt, shA: 0.7, hv: 0 });
  ink([cx - 450, 648, cx - 420, 640, cx - 390, 644], 3.4, { col: PAL.white });
  ink([cx - 420, 672, cx - 396, 670], 2.4, { col: PAL.white });

  // --- drain grate ---
  const dg = box(cx - 300, 640, 84, 64, { r: 6 });
  cel(dg, PAL.soot, { lw: 3, hv: 0 });
  for (let i = 0; i < 5; i++) cel(box(cx - 292 + i * 15, 647, 8, 50, { r: 3, amp: 0.4 }), PAL.kraft, { lw: 2, d: 3, sh: PAL.pink, shA: 0.6, hv: 0 });

  // --- chalk and paint on the floor ---
  g.save();
  g.globalAlpha = 0.85;
  text("BENCH", cx - 470, 392, 26, { col: PAL.pink, w: 0.16, jit: 1.2, rot: -0.08 });
  ink([cx - 350, 380, cx - 310, 360, cx - 290, 320, cx - 286, 262], 5, { col: PAL.pink, taper: "start", amp: 2 });
  ink([cx - 304, 286, cx - 286, 258, cx - 268, 288], 5, { col: PAL.pink, taper: "none", amp: 1 });
  // tally of days
  for (let i = 0; i < 9; i++) ink([cx - 610 + i * 11 + (i > 4 ? 14 : 0), 470, cx - 607 + i * 11 + (i > 4 ? 14 : 0), 500], 3, { col: PAL.cobalt, seed: i });
  ink([cx - 618, 496, cx - 560, 474], 3, { col: PAL.cobalt });
  // hopscotch
  for (let i = 0; i < 4; i++) {
    g.strokeStyle = PAL.cobalt;
    g.lineWidth = 2.6;
    g.stroke(box(cx + 300 + i * 44, 716 + (i % 2) * 10, 40, 40, { amp: 2, seed: i + 70 }));
    text(String(i + 1), cx + 320 + i * 44, 746 + (i % 2) * 10, 16, { col: PAL.cobalt, align: "center", jit: 1 });
  }
  g.restore();
  // --- scattered paper, brass, coal ---
  for (let i = 0; i < 7; i++) {
    const px = cx - 600 + h(i * 9.1) * 1200;
    const py = 330 + h(i * 4.3) * 500;
    g.save();
    g.translate(px, py);
    g.rotate(h(i) * 6);
    cel(box(-13, -9, 26, 18, { amp: 0.6 }), PAL.white, { lw: 1.6, hv: 1.4 });
    ink([-8, -3, 8, -4], 1.2, { amp: 0.3 });
    ink([-8, 2, 4, 2], 1.2, { amp: 0.3 });
    g.restore();
  }
  for (let i = 0; i < 16; i++) casing(cx - 300 + h(i * 2.9) * 520, 470 + h(i * 6.1) * 230, h(i) * 6, 0.9);

  // --- the wall ---
  // shadow it throws on the floor
  g.save();
  g.globalCompositeOperation = "multiply";
  g.globalAlpha = 0.6;
  tone(0, WALL, VW, 70, PAL.cobalt, 7, (_x, y) => Math.max(0, 1 - (y - WALL) / 60) * 0.8);
  tone(40, WALL, 70, VH, PAL.cobalt, 7, (x) => Math.max(0, 1 - (x - 40) / 56) * 0.7);
  g.restore();

  const face = new Path2D();
  face.rect(-10, CAP, VW + 20, WALL - CAP);
  g.fillStyle = PAL.cobalt;
  g.fill(face);
  g.save();
  g.clip(face);
  // lamp pools
  for (const lx of [cx - 520, cx + 560, cx - 40]) {
    g.fillStyle = PAL.sky;
    g.globalAlpha = 0.55;
    g.fill(oval(lx, 96, 96, 76, { amp: 2 }));
    g.globalAlpha = 1;
    tone(lx - 150, CAP, 300, 160, PAL.sky, 8, (x, y) => {
      const d = Math.hypot((x - lx) / 140, (y - 96) / 110);
      return d < 1 && d > 0.62 ? (1 - d) * 1.6 : 0;
    });
  }
  // bricks
  g.globalAlpha = 0.7;
  for (let r = 0; r < 7; r++) {
    const y = CAP + r * 23;
    ink([-10, y, VW / 3, y + 1, (VW * 2) / 3, y - 1, VW + 10, y], 2, { taper: "none", amp: 1, seed: r });
    for (let x = (r % 2) * 30 - 10; x < VW; x += 60) {
      if (h(x * 1.3 + r * 9.1) < 0.86) ink([x, y, x + 1, y + 23], 1.8, { taper: "none", amp: 0.8, seed: x + r });
      if (h(x * 3.7 + r * 2.3) < 0.1) {
        g.fillStyle = hatch(PAL.ink, 6, 0.2);
        g.fillRect(x + 2, y + 2, 56, 19);
      }
    }
  }
  g.globalAlpha = 1;
  g.restore();
  // skirting and cap
  cel(box(-10, WALL - 14, VW + 20, 14, { amp: 0.6 }), PAL.soot, { lw: 2.6, hv: 3 });
  g.fillStyle = PAL.ink;
  g.fillRect(0, 0, VW, CAP);
  g.fillStyle = dots(PAL.cobalt, 6, 0.26);
  g.fillRect(0, 0, VW, CAP - 6);
  ink([0, CAP, VW / 2, CAP + 1, VW, CAP], 4, { taper: "none" });
  // left wall cap
  g.fillStyle = PAL.ink;
  g.fillRect(0, 0, 40, VH);
  g.fillStyle = dots(PAL.cobalt, 6, 0.26);
  g.fillRect(0, 0, 32, VH);

  // pipe run
  const pipe = box(40, 44, VW, 16, { amp: 0.5 });
  cel(pipe, PAL.mint, { lw: 2.8, d: 5, sh: PAL.cobalt, shA: 0.6, hv: 2.6 });
  for (let x = 120; x < VW; x += 210) cel(box(x, 40, 12, 24, { r: 2 }), PAL.mintPale, { lw: 2.4, hv: 2 });
  // valve
  const vvx = cx - 560;
  cel(star(vvx, 52, 22, 15, 6, { amp: 0.5, seed: 2 }), PAL.pink, { lw: 2.8, d: 4, sh: PAL.red, shA: 0.6 });
  cel(oval(vvx, 52, 6, 6), PAL.white, { lw: 2 });

  // door (shut), left of centre
  const dx = cx - 390;
  cel(box(dx - 78, 46, 156, WALL - 46, { r: 4 }), PAL.soot, { lw: 3.4, rim: PAL.sky, rimW: 3, hv: 3 });
  const door = box(dx - 62, 62, 124, WALL - 62, { amp: 0.6 });
  cel(door, PAL.sun, { lw: 3, d: 10, sh: PAL.pink, shA: 0.8, hv: 0 });
  inside(door, () => {
    g.fillStyle = PAL.ink;
    for (let i = 0; i < 6; i++) g.fillRect(dx - 62 + i * 22 + 8, 62, 5, 130);
    g.fillRect(dx - 62, 108, 124, 5);
    g.fillRect(dx - 2, 62, 4, 130);
  });
  cel(oval(dx, 132, 15, 15), PAL.white, { lw: 3, d: 5, ht: 4 });
  ink([dx, 126, dx, 138], 4, { taper: "none" });
  stamp("SHUT", dx + 4, 88, 15, PAL.cobalt, -0.1, { alpha: 1 });

  // the vent: a fat pipe mouth belching soot
  cel(box(vx - 84, 40, 168, WALL - 44, { r: 6 }), PAL.sun, { lw: 3.4, hv: 3 });
  inside(box(vx - 84, 40, 168, WALL - 44, { r: 6 }), () => {
    g.fillStyle = PAL.ink;
    for (let x = vx - 120; x < vx + 120; x += 30) {
      g.beginPath();
      g.moveTo(x, WALL);
      g.lineTo(x + 14, WALL);
      g.lineTo(x + 54, 40);
      g.lineTo(x + 40, 40);
      g.fill();
    }
  });
  cel(oval(vx, 108, 62, 58, { n: 12 }), PAL.mint, { lw: 3.6, d: 8, sh: PAL.cobalt, shA: 0.6, rim: PAL.white, rimW: 3, hv: 3.4 });
  cel(oval(vx, 110, 46, 43, { n: 12 }), PAL.ink, { lw: 3 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    cel(oval(vx + Math.cos(a) * 54, 108 + Math.sin(a) * 50, 4, 4, { amp: 0.2 }), PAL.white, { lw: 1.6, hv: 0 });
  }
  // eyes in the dark
  for (const [ex, ey, r] of [[-16, 104, 5], [4, 100, 4], [20, 120, 5.5], [-6, 126, 3.5]] as const) {
    g.fillStyle = PAL.sun;
    g.fill(oval(vx + ex, ey, r, r * 1.1, { amp: 0.3 }));
    g.fillStyle = PAL.ink;
    g.fill(oval(vx + ex - 1, ey + 1, r * 0.4, r * 0.5, { amp: 0 }));
  }
  // soot running down the wall
  const drip = blob([vx - 44, 136, vx - 50, 170, vx - 40, 196, vx - 24, 170, vx - 10, 204, vx + 8, 176, vx + 26, 198, vx + 40, 168, vx + 44, 136, vx, 152], { amp: 1.5 });
  g.fillStyle = PAL.ink;
  g.fill(drip);
  text("VENT 2", vx - 190, 190, 13, { col: PAL.white, w: 0.2, skew: 0, jit: 0.5 });

  // posters
  const poster = (px: number, py: number, w: number, hh2: number, col: string, rot: number, fn: () => void): void => {
    g.save();
    g.translate(px, py);
    g.rotate(rot);
    cel(box(-w / 2, -hh2 / 2, w, hh2, { amp: 1 }), col, { lw: 2.2, hv: 2.6 });
    fn();
    tape(0, -hh2 / 2, 34, 0.1);
    g.restore();
  };
  poster(cx + 130, 146, 80, 96, PAL.paper, -0.05, () => {
    text("WANTED", 0, -32, 13, { align: "center", w: 0.22, skew: 0, col: PAL.cobalt });
    cel(blob([-18, 20, -22, 0, -12, -16, 4, -18, 18, -8, 22, 10, 14, 22], { amp: 1 }), PAL.soot, { lw: 2.2, rim: PAL.pink, rimW: 2 });
    g.fillStyle = PAL.sun;
    g.fill(oval(-4, -2, 5, 6));
    g.fill(oval(9, -1, 3.6, 4.4));
    ink([-10, 10, 0, 14, 12, 9], 2.4, { col: PAL.pink });
    text("50 BRASS", 0, 40, 9, { align: "center", w: 0.2, skew: 0 });
  });
  poster(cx - 170, 146, 78, 92, PAL.pink, 0.06, () => {
    text("KEEP", 0, -18, 14, { align: "center", w: 0.24, skew: 0, col: PAL.white });
    text("CLIMBING", 0, 4, 10, { align: "center", w: 0.22, skew: 0, col: PAL.white });
    ink([0, 38, 0, 14], 5, { col: PAL.sun, taper: "none" });
    ink([-10, 24, 0, 12, 10, 24], 5, { col: PAL.sun, taper: "none" });
  });
  poster(cx + 262, 112, 70, 84, PAL.mintPale, 0.04, () => {
    text("NO", 0, -12, 18, { align: "center", w: 0.24, skew: 0 });
    text("NAPS", 0, 16, 14, { align: "center", w: 0.24, skew: 0 });
  });
  // spray graffiti
  g.save();
  text("SOOT OUT!", cx - 20, 168, 24, { col: PAL.sun, out: PAL.ink, ow: 2, w: 0.2, jit: 1.4, skew: 0.25, rot: -0.05, align: "center" });
  ink([cx - 566, 150, cx - 540, 120, cx - 520, 152, cx - 500, 118, cx - 474, 150], 4, { col: PAL.pink, taper: "none", amp: 2 });
  g.restore();
  // lamps
  for (const lx of [cx - 520, cx + 560]) {
    cel(box(lx - 5, 30, 10, 26), PAL.soot, { lw: 2 });
    cel(blob([lx - 20, 60, lx - 10, 48, lx + 10, 48, lx + 20, 60], { sharp: true }), PAL.soot, { lw: 2.6, rim: PAL.sky, rimW: 2 });
    cel(oval(lx, 66, 11, 9), PAL.sun, { lw: 2.6, d: 3, sh: PAL.orange, shA: 0.9 });
    for (let i = 0; i < 5; i++) {
      const a = 0.3 + i * 0.63;
      ink([lx + Math.cos(a) * 18, 68 + Math.sin(a) * 16, lx + Math.cos(a) * 30, 68 + Math.sin(a) * 27], 2.6, { col: PAL.sun, taper: "end" });
    }
  }

  // --- props on the floor ---
  // cart on the rails
  const ctx0 = 250;
  const cart = blob([ctx0 - 62, RY - 34, ctx0 + 62, RY - 34, ctx0 + 50, RY + 30, ctx0 - 50, RY + 30], { sharp: true, amp: 1 });
  g.save();
  g.globalAlpha = 0.5;
  g.fillStyle = dots(PAL.ink, 5, 0.4);
  g.fill(oval(ctx0 + 18, RY + 46, 70, 14, { amp: 0 }));
  g.restore();
  for (let i = 0; i < 7; i++) coal(ctx0 - 44 + i * 15, RY - 38 - (i % 3) * 7, 13, i + 30);
  casing(ctx0 - 10, RY - 50, 0.5, 1.6);
  casing(ctx0 + 26, RY - 46, -0.4, 1.6);
  cel(cart, PAL.orange, { lw: 3.2, d: 12, sh: PAL.cobalt, shA: 0.55, rim: PAL.sun, rimW: 3, hv: 3.4 });
  inside(cart, () => {
    g.fillStyle = PAL.ink;
    g.fillRect(ctx0 - 70, RY - 22, 140, 3);
  });
  text("BRASS CO.", ctx0, RY + 10, 12, { align: "center", col: PAL.white, w: 0.22, skew: 0 });
  for (const wx of [ctx0 - 34, ctx0 + 34]) {
    cel(oval(wx, RY + 34, 15, 13), PAL.soot, { lw: 3, rim: PAL.sky, rimW: 2.4 });
    cel(oval(wx, RY + 34, 5, 4.4), PAL.sun, { lw: 2, hv: 0 });
  }
  // crates and a barrel in the corner
  crate(58, 318, 96, 62, "40 CAL");
  crate(72, 430, 110, 66, "PARTS", PAL.mintPale);
  crate(84, 268, 62, 40, "OIL", PAL.sun);
  barrel(210, 388, PAL.cobalt);
  barrel(96, 590, PAL.pink);
  // a heap of gears, bottom right
  gear(VW - 150, 660, 46, PAL.sun, 0.3);
  gear(VW - 86, 700, 34, PAL.mint, 1);
  gear(VW - 190, 716, 28, PAL.pink, 0.7);
  crate(VW - 130, 540, 100, 60, "SPRINGS");

  // corner vignette in halftone
  g.save();
  g.globalCompositeOperation = "multiply";
  g.globalAlpha = 0.4;
  tone(0, WALL, VW, VH - WALL, PAL.cobalt, 9, (x, y) => {
    const d = Math.hypot((x - cx) / (VW * 0.62), (y - 520) / 560);
    return d > 0.82 ? (d - 0.82) * 1.5 : 0;
  });
  g.restore();
}

// --- HUD ------------------------------------------------------------------------------------------

function heart(x: number, y: number, s: number): Path2D {
  const p = [0, 11, -12, -1, -12.5, -9, -6, -13, 0, -7, 6, -13, 12.5, -9, 12, -1];
  return blob(p.map((v, i) => (i % 2 ? y + v * s : x + v * s)), { amp: 0.5, seed: x });
}

function hud(VW: number, VH: number, cx: number): void {
  // life: six pips as heart stickers on a torn strip
  torn(18, 22, 310, 62, PAL.paper, 3, { rot: -0.015 });
  tape(40, 24, 48, -0.5, PAL.blush);
  text("LIFE", 34, 62, 15, { w: 0.2, col: PAL.ink, jit: 0.8 });
  for (let i = 0; i < 6; i++) {
    const hx = 112 + i * 36;
    const hy = 53 + (i % 2) * 2;
    const p = heart(hx, hy, 1.15);
    if (i < 4) {
      const beat = i === 3 ? 1 + Math.max(0, Math.sin(T * 6)) * 0.08 : 1;
      g.save();
      g.translate(hx, hy);
      g.scale(beat, beat);
      g.translate(-hx, -hy);
      sticker(p, PAL.pink, { d: 5, sh: PAL.red, shA: 0.7, border: 3.5 });
      glint(hx - 6, hy - 6, 6, -0.7);
      g.restore();
    } else dotted(p, PAL.ink, 2.4, 6);
  }

  // dash: a round badge with its cooldown as a pie
  const dxx = 62;
  const dyy = 142;
  const ready = (T * 0.35) % 1;
  const badge = oval(dxx, dyy, 34, 34, { n: 12, amp: 0.8 });
  sticker(badge, PAL.mint, { d: 7, sh: PAL.cobalt, shA: 0.55, border: 4 });
  g.save();
  g.clip(badge);
  g.globalAlpha = 0.55;
  g.fillStyle = dots(PAL.ink, 5, 0.42);
  g.beginPath();
  g.moveTo(dxx, dyy);
  g.arc(dxx, dyy, 40, -Math.PI / 2 + ready * Math.PI * 2, Math.PI * 1.5);
  g.fill();
  g.restore();
  // boot with speed lines
  cel(blob([dxx - 6, dyy - 16, dxx + 6, dyy - 16, dxx + 7, dyy - 2, dxx + 20, dyy + 4, dxx + 20, dyy + 12, dxx - 8, dyy + 12], { amp: 0.6 }), PAL.white, { lw: 2.4, hv: 1.6 });
  for (let i = 0; i < 3; i++) ink([dxx - 14, dyy - 10 + i * 9, dxx - 28 + i * 3, dyy - 10 + i * 9], 3, { taper: "end", amp: 0.2 });
  text("DASH", 108, 138, 16, { w: 0.22, col: PAL.ink, out: PAL.white, ow: 3 });
  // key cap
  cel(box(108, 148, 70, 22, { r: 5 }), PAL.white, { lw: 2.2, hv: 2.4 });
  text("SPACE", 143, 165, 10, { w: 0.2, align: "center", skew: 0 });

  // brass: a price tag
  const bx = VW - 196;
  g.save();
  g.translate(bx, 30);
  g.rotate(0.04);
  const tag = blob([0, 26, 26, 0, 170, 0, 172, 54, 26, 54], { sharp: true, amp: 0.8 });
  sticker(tag, PAL.sun, { d: 8, sh: PAL.pink, shA: 0.8, border: 4 });
  cel(oval(22, 27, 6, 6), PAL.paper, { lw: 2, hv: 0 });
  ink([22, 27, -4, 20, -22, 30], 2, { taper: "none" });
  casing(58, 28, -0.5, 2);
  text("x37", 84, 41, 28, { w: 0.2, col: PAL.ink, jit: 0.7 });
  g.restore();
  text("BRASS", VW - 28, 108, 12, { align: "right", w: 0.22, col: PAL.ink, out: PAL.white, ow: 3 });
  // wave stamp
  torn(VW - 178, 122, 154, 44, PAL.paper, 9, { rot: 0.02 });
  text("WAVE 2/3", VW - 100, 152, 15, { align: "center", w: 0.2, col: PAL.cobalt });
  text("10 SOOT LEFT", VW - 100, 186, 10, { align: "center", w: 0.22, col: PAL.ink, out: PAL.white, ow: 2.6 });

  // the climb: a punched ticket, floor → bench → floor → bench → boss floor → proof bench
  const tw = 470;
  const tx = cx - tw / 2;
  g.save();
  g.translate(cx, 50);
  g.rotate(-0.008);
  g.translate(-cx, -50);
  const tk: number[] = [];
  for (let i = 0; i <= 12; i++) tk.push(tx + (tw / 12) * i, 12);
  tk.push(tx + tw, 30, tx + tw - 9, 49, tx + tw, 68, tx + tw, 88);
  for (let i = 12; i >= 0; i--) tk.push(tx + (tw / 12) * i, 88);
  tk.push(tx, 68, tx + 9, 49, tx, 30);
  const ticket = blob(tk, { sharp: true, amp: 0.7, seed: 2 });
  g.save();
  g.translate(3, 5);
  g.globalAlpha = 0.3;
  g.fillStyle = PAL.ink;
  g.fill(ticket);
  g.restore();
  cel(ticket, PAL.paper, { lw: 2.4, hv: 1.6, reg: true });
  inside(ticket, () => {
    g.fillStyle = PAL.pink;
    g.fillRect(tx, 12, 92, 80);
    g.fillStyle = dots(PAL.red, 5, 0.26);
    g.fillRect(tx, 12, 92, 80);
    g.strokeStyle = PAL.ink;
    g.lineWidth = 2;
    g.setLineDash([3, 5]);
    g.beginPath();
    g.moveTo(tx + 92, 12);
    g.lineTo(tx + 92, 90);
    g.stroke();
    g.setLineDash([]);
  }, true);
  text("FLOOR", tx + 48, 36, 11, { align: "center", w: 0.22, col: PAL.white, skew: 0 });
  text("1", tx + 46, 78, 34, { align: "center", w: 0.22, col: PAL.white, out: PAL.ink, ow: 2.4, sh: PAL.ink });
  text("THE COAL CELLARS", tx + 108, 34, 10, { w: 0.2, col: PAL.ink });
  const stops = ["F1", "BENCH", "F2", "BENCH", "BOSS", "PROOF"];
  const sx0 = tx + 124;
  const gap = 62;
  ink([sx0, 56, sx0 + gap * 2.5, 55, sx0 + gap * 5, 56], 3, { taper: "none", amp: 0.8 });
  // progress so far, in pink
  ink([sx0, 56, sx0 + gap * 0.62, 56], 6, { col: PAL.pink, taper: "none", amp: 0.3 });
  for (let i = 0; i < stops.length; i++) {
    const px = sx0 + gap * i;
    const kind = stops[i]!;
    if (kind === "BENCH") {
      cel(box(px - 8, 48, 16, 16, { r: 2, amp: 0.4 }), PAL.mint, { lw: 2.2, hv: 1.6 });
    } else if (kind === "PROOF") {
      cel(star(px, 56, 15, 7, 6, { amp: 0.4, seed: 3, rot: T * 0.4 }), PAL.sun, { lw: 2.2, hv: 1.6 });
    } else if (kind === "BOSS") {
      cel(blob([px - 11, 62, px - 13, 46, px - 5, 53, px, 44, px + 5, 53, px + 13, 46, px + 11, 62], { sharp: true, amp: 0.4 }), PAL.red, { lw: 2.2, hv: 1.6 });
    } else {
      cel(oval(px, 56, 9, 9, { amp: 0.4 }), i === 0 ? PAL.pink : PAL.white, { lw: 2.4, hv: 1.6 });
    }
    text(kind, px, 81, 8, { align: "center", w: 0.22, col: PAL.ink, skew: 0, jit: 0.3 });
  }
  // you are here
  const youX = sx0 + gap * 0.62;
  cel(blob([youX, 52, youX - 8, 38, youX + 8, 38], { sharp: true, amp: 0.4 }), PAL.cobalt, { lw: 2, hv: 1.4 });
  g.restore();

  // the gun card: the pistol, its magazine as real rounds
  const gy = VH - 148;
  torn(18, gy, 300, 128, PAL.paper, 11, { rot: 0.012 });
  tape(60, gy + 2, 60, 0.25, PAL.mintPale);
  tape(290, gy + 8, 44, -0.6, PAL.mintPale);
  g.save();
  g.translate(100, gy + 50);
  g.rotate(-0.06);
  g.scale(0.3, 0.3);
  gunSide({ simple: true });
  g.restore();
  text("PLAIN PISTOL", 30, gy + 118, 10, { w: 0.22, col: PAL.ink });
  text("5", 196, gy + 62, 46, { w: 0.2, col: PAL.sun, out: PAL.ink, ow: 2.4, sh: PAL.ink, shx: 3, shy: 3, jit: 0.6 });
  text("/8", 240, gy + 62, 22, { w: 0.2, col: PAL.ink });
  for (let i = 0; i < 8; i++) {
    const rx = 172 + i * 16;
    const r = blob([rx - 5, gy + 108, rx - 5, gy + 86, rx, gy + 76, rx + 5, gy + 86, rx + 5, gy + 108], { amp: 0.4, seed: i });
    if (i < 5) {
      cel(r, PAL.sun, { lw: 2, d: 3, sh: PAL.pink, shA: 0.8, hv: 1.4 });
      g.fillStyle = PAL.ink;
      g.fillRect(rx - 5, gy + 101, 10, 1.6);
    } else dotted(r, PAL.ink, 1.8, 5);
  }
  cel(box(266, gy + 92, 22, 20, { r: 4 }), PAL.white, { lw: 2, hv: 2 });
  text("R", 277, gy + 107, 11, { align: "center", w: 0.22, skew: 0 });

  // eight slots: empty die-cut outlines waiting for parts
  const n = SLOTS.length;
  const sw = 74;
  const sx = cx - ((n - 1) * sw) / 2 + 40;
  const sy = VH - 62;
  for (let i = 0; i < n; i++) {
    const px = sx + i * sw;
    const py = sy + (i % 2 ? 3 : -2);
    const c = oval(px, py, 27, 27, { n: 10, amp: 0.8, seed: i * 3 });
    g.save();
    g.globalAlpha = 0.82;
    g.fillStyle = PAL.paper;
    g.fill(c);
    g.restore();
    dotted(c, PAL.ink, 2.6, 7);
    g.save();
    g.translate(px, py);
    g.globalAlpha = 0.6;
    slotIcon(SLOTS[i]!, PAL.ink);
    g.restore();
    text(SLOTS[i]!, px, py + 45, 8, { align: "center", w: 0.24, col: PAL.ink, out: PAL.paper, ow: 2.4, skew: 0, jit: 0.3 });
  }
  g.save();
  g.translate(sx - 60, sy - 24);
  g.rotate(-0.12);
  torn(-52, -13, 104, 26, PAL.sun, 5);
  text("0/8 FITTED", 0, 5, 10, { align: "center", w: 0.22 });
  g.restore();
}

// --- the frame --------------------------------------------------------------------------------

export function startView(VW: number, VH: number): (t: number) => void {
  const cx = VW / 2;
  const bg = bake(VW, VH, () => drawRoom(VW, VH, cx));
  const hx = cx - 170;
  const hy = 560;
  const HS = 1.12;
  type Foe = { kind: "d" | "s" | "r"; x: number; y: number; s: number; seed: number };
  const foes: Foe[] = [
    { kind: "d", x: cx + 130, y: 500, s: 1.02, seed: 1 },
    { kind: "d", x: cx + 290, y: 410, s: 1.0, seed: 2 },
    { kind: "d", x: cx + 330, y: 650, s: 1.08, seed: 3 },
    { kind: "d", x: cx + 430, y: 330, s: 0.94, seed: 4 },
    { kind: "d", x: cx - 30, y: 330, s: 0.98, seed: 5 },
    { kind: "d", x: cx - 500, y: 500, s: 1.0, seed: 6 },
    { kind: "s", x: cx + 20, y: 730, s: 1.05, seed: 7 },
    { kind: "s", x: cx + 120, y: 790, s: 1.0, seed: 8 },
    { kind: "s", x: cx - 80, y: 700, s: 0.95, seed: 9 },
    { kind: "r", x: cx + 520, y: 566, s: 1.0, seed: 10 },
  ];
  const target = foes[0]!;
  const tx = target.x - 34;
  const ty = target.y - 44;

  return () => {
    g.drawImage(bg, 0, 0, VW, VH);
    const aim = Math.atan2(ty - (hy - 50 * HS), tx - hx) + Math.sin(T * 1.3) * 0.015;
    const [mx, my] = heroMuzzle(hx, hy, HS, aim);
    const cyc = (T / 0.5) % 1;
    const firing = cyc < 0.24;

    // soot pouring from the vent
    const vx = cx + 390;
    for (let i = 0; i < 5; i++) {
      const k = (T * 0.35 + i * 0.2) % 1;
      g.save();
      g.globalAlpha = 1 - k;
      g.fillStyle = PAL.ink;
      g.fill(oval(vx - 30 + i * 15 + Math.sin(T * 2 + i) * 6, 80 - k * 46, 10 + k * 12, 9 + k * 10, { amp: 2, seed: i }));
      g.restore();
    }

    // the Ramhorn's tell: a red lane across the floor
    const ram = foes[9]!;
    const wind = (T * 0.55) % 1;
    const ly = ram.y - 22;
    const lane = blob([ram.x - 70, ly - 30, 60, ly - 25, 60, ly + 25, ram.x - 70, ly + 30], { sharp: true, amp: 1.5 });
    g.save();
    g.globalAlpha = 0.08 + wind * 0.12;
    g.fillStyle = PAL.red;
    g.fill(lane);
    g.globalAlpha = 0.6;
    g.fillStyle = dots(PAL.red, 8, 0.24);
    g.fill(lane);
    g.clip(lane);
    g.globalAlpha = 0.85;
    for (let x = ram.x - 60 - ((T * 160) % 130); x > 0; x -= 130) {
      ink([x + 20, ly - 20, x, ly, x + 20, ly + 20], 7, { col: PAL.red, taper: "none", amp: 0.6, seed: 1 });
    }
    g.restore();
    g.save();
    g.strokeStyle = PAL.red;
    g.lineWidth = 3.4;
    g.setLineDash([14, 9]);
    g.lineDashOffset = T * 40;
    g.stroke(lane);
    g.restore();

    // bodies, sorted back to front
    type Item = { y: number; fn: () => void };
    const items: Item[] = [];
    for (const f of foes) {
      const dir = f.x > hx ? -1 : 1;
      const wob = Math.sin(T * 2 + f.seed) * 4;
      if (f.kind === "d") items.push({ y: f.y, fn: () => drudge(f.x + wob * dir, f.y, f.s, f.seed, { dir, hit: f === target && firing && cyc > 0.04 && cyc < 0.13 }) });
      else if (f.kind === "s") items.push({ y: f.y, fn: () => skitter(f.x - ((T * 30) % 14), f.y - ((T * 30) % 14) * 0.6, f.s, f.seed, { dir }) });
      else items.push({ y: f.y, fn: () => ramhorn(f.x, f.y, f.s, f.seed, { dir, wind: 0.5 + wind * 0.5 }) });
    }
    items.push({ y: hy, fn: () => hero(hx, hy, HS, aim, { recoil: firing ? 1 - cyc / 0.24 : 0, walk: 0.6 }) });
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.fn();

    // the tell above the Ramhorn
    g.save();
    g.translate(ram.x - 30, ram.y - 176 - Math.abs(Math.sin(T * 8)) * 6);
    cel(star(0, 0, 34, 20, 9, { seed: 4, amp: 1 }), PAL.red, { lw: 3, hv: 2.6 });
    text("!", 3, 15, 30, { align: "center", col: PAL.white, w: 0.26, out: PAL.ink, ow: 2 });
    g.restore();

    // shots
    const dxm = tx - mx;
    const dym = ty - my;
    for (const off of [0, 0.5]) {
      const k = (cyc * 0.5 + off) % 1;
      if (k > 0.08 && k < 0.92) bullet(mx + dxm * k, my + dym * k, aim, 26);
    }
    if (firing) {
      muzzleFlash(mx, my, aim, 24 * (1 - cyc * 1.6), Math.floor(T * 12));
      impact(tx, ty, 30 * (0.7 + cyc * 2.2), Math.floor(T / 0.5) * 3 + 1, PAL.white);
      for (let i = 0; i < 6; i++) {
        const a = aim + Math.PI + (h(i * 3.3 + Math.floor(T / 0.5)) - 0.5) * 2.4;
        const d = 30 + cyc * 240 * (0.5 + h(i));
        g.fillStyle = i % 2 ? PAL.pink : PAL.ink;
        g.fill(oval(tx + Math.cos(a) * d, ty + Math.sin(a) * d, 5 - cyc * 12, 4 - cyc * 9, { amp: 0.5 }));
      }
      sfx("POW!", tx + 36, ty - 104 - cyc * 30, 30, 0.12, PAL.sun, PAL.white, 4);
    }
    // ejected casing, tumbling
    const ek = cyc;
    casing(hx + 20 - ek * 46, hy - 112 - Math.sin(ek * Math.PI) * 46, ek * 9, 1.1);
    // dust behind the hero
    for (let i = 0; i < 2; i++) {
      const k = (T * 1.5 + i * 0.5) % 1;
      puff(hx - 44 - k * 30, hy - 4 - k * 8, 5 + k * 7, i + 3, 0.8 * (1 - k));
    }
    // brass glints on the floor
    for (let i = 0; i < 4; i++) {
      const px = cx - 260 + h(i * 2.9) * 520;
      const py = 470 + h(i * 6.1) * 230;
      const tw = Math.max(0, Math.sin(T * 3 + i * 1.7));
      if (tw > 0.6) cel(star(px, py - 6, 9 * tw, 3 * tw, 4, { amp: 0, seed: i }), PAL.white, { lw: 1.6, hv: 0 });
    }

    hud(VW, VH, cx);
  };
}
