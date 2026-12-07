// Style mock C, view "smithy": between runs, fit stamped parts to the pistol on a cluttered bench.
import { casing, puff } from "./actors.ts";
import { type Slot, artBuckmaw, artHookbore, artRocketRack, gunSide, slotIcon } from "./gun.ts";
import { PAL, T, bake, blob, box, cel, dots, dotted, g, glint, h, hatch, ink, inside, oval, para, splat, stamp, star, sticker, tape, text, textWidth, tone, torn } from "./ink.ts";

const PEG = 150;

/** A tool drawn as a fat outlined stroke. */
function tube(pts: number[], w: number, col: string, open = true): void {
  const p = blob(pts, { open, amp: 0.6 });
  g.lineCap = "round";
  g.lineJoin = "round";
  g.save();
  g.translate(2, 2.6);
  g.strokeStyle = PAL.ink;
  g.lineWidth = w + 5;
  g.stroke(p);
  g.restore();
  g.strokeStyle = PAL.ink;
  g.lineWidth = w + 5;
  g.stroke(p);
  g.strokeStyle = col;
  g.lineWidth = w;
  g.stroke(p);
  g.save();
  g.translate(-w * 0.2, -w * 0.2);
  g.strokeStyle = "rgba(255,253,246,0.7)";
  g.lineWidth = Math.max(1.2, w * 0.18);
  g.setLineDash([w * 2.2, w * 1.4, w * 0.6, w * 3]);
  g.stroke(p);
  g.restore();
}

function peg(x: number, y: number): void {
  cel(oval(x, y, 5, 5, { amp: 0.3 }), PAL.white, { lw: 2, hv: 1.6 });
}

function at(x: number, y: number, rot: number, fn: () => void, sc = 1): void {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(sc, sc);
  fn();
  g.restore();
}

function jar(x: number, y: number, w: number, hh: number, lid: string, fn: () => void): void {
  const b = box(x - w / 2, y - hh, w, hh, { r: 9, amp: 0.8 });
  g.save();
  g.globalAlpha = 0.5;
  g.fillStyle = PAL.white;
  g.fill(b);
  g.restore();
  inside(b, fn, true);
  cel(b, null, { lw: 3, hv: 2.6 });
  cel(box(x - w / 2 - 3, y - hh - 9, w + 6, 12, { r: 3 }), lid, { lw: 2.6, d: 4, sh: PAL.cobalt, shA: 0.5 });
  glint(x - w / 2 + 8, y - hh * 0.6, hh * 0.34, 1.57);
}

function drawBench(VW: number, VH: number, matX: number, matW: number): void {
  // --- the bench top: printed wood ---
  g.fillStyle = PAL.paper2;
  g.fillRect(0, 0, VW, VH);
  const PL = 118;
  for (let j = 0; j * PL < VH; j++) {
    const y = PEG + j * PL;
    if (j % 2) {
      g.fillStyle = "rgba(217,185,138,0.35)";
      g.fillRect(0, y, VW, PL);
    }
    ink([0, y, VW * 0.3, y + 1.5, VW * 0.7, y - 1.5, VW, y], 3.2, { col: PAL.ink, taper: "none", amp: 1.4, seed: j });
    for (let k = 0; k < 16; k++) {
      const gx = h(j * 9.1 + k * 3.3) * VW;
      const gy = y + 12 + h(j * 4.1 + k * 7.7) * (PL - 24);
      const len = 60 + h(k * 1.9 + j) * 200;
      ink([gx, gy, gx + len * 0.5, gy + (h(k + j * 3) - 0.5) * 8, gx + len, gy], 2, { col: PAL.kraft, amp: 0.6, seed: k + j * 31 });
    }
    // a knot or two
    for (let k = 0; k < 2; k++) {
      const kx = h(j * 5.3 + k * 11.1) * VW;
      const ky = y + 30 + h(j * 2.3 + k) * 60;
      g.strokeStyle = PAL.kraft;
      g.lineWidth = 2;
      g.stroke(oval(kx, ky, 16, 8, { amp: 1 }));
      g.fillStyle = PAL.kraft;
      g.fill(oval(kx, ky, 7, 3.6, { amp: 0.6 }));
    }
    // plank end joints with nails
    const jx = 200 + h(j * 7.7) * (VW - 400);
    ink([jx, y, jx + 1, y + PL], 2.6, { taper: "none", amp: 0.8 });
    for (const dy of [22, PL - 22]) {
      g.fillStyle = PAL.ink;
      g.fill(oval(jx - 12, y + dy, 3, 3, { amp: 0.3 }));
      g.fill(oval(jx + 12, y + dy, 3, 3, { amp: 0.3 }));
    }
  }
  // stains: coffee rings, ink, paint
  g.save();
  g.globalAlpha = 0.55;
  g.strokeStyle = PAL.orange;
  g.lineWidth = 5;
  g.stroke(oval(108, 640, 34, 32, { amp: 2 }));
  g.lineWidth = 3;
  g.stroke(oval(128, 664, 34, 32, { amp: 2, seed: 3 }));
  g.restore();
  splat(matX + matW + 34, 720, 26, PAL.pink, 12, { alpha: 0.9 });
  splat(60, 300, 20, PAL.mint, 31, { alpha: 0.9 });
  splat(matX - 40, 800, 16, PAL.ink, 8, { alpha: 0.85 });
  splat(VW - 60, 846, 24, PAL.cobalt, 77, { alpha: 0.85 });

  // --- cutting mat ---
  const mY = 178;
  const mH = 566;
  g.save();
  g.translate(matX + matW / 2, mY + mH / 2);
  g.rotate(-0.008);
  g.translate(-matX - matW / 2, -mY - mH / 2);
  // shadow
  g.save();
  g.globalAlpha = 0.5;
  g.fillStyle = dots(PAL.ink, 5, 0.4);
  g.fill(box(matX + 10, mY + 12, matW, mH, { r: 22 }));
  g.restore();
  const mat = box(matX, mY, matW, mH, { r: 22, amp: 1.2 });
  cel(mat, PAL.mint, { lw: 3.6, hv: 3, reg: true });
  inside(mat, () => {
    // warm pool of lamp light, then the grid
    tone(matX, mY, matW, mH, PAL.mintPale, 9, (x, y) => {
      const d = Math.hypot((x - matX - matW * 0.48) / (matW * 0.52), (y - mY - mH * 0.42) / (mH * 0.62));
      return d < 1 ? (1 - d) * 1.5 : 0;
    });
    g.strokeStyle = PAL.white;
    g.globalAlpha = 0.75;
    for (let x = matX + 30; x < matX + matW - 20; x += 30) {
      const major = Math.round((x - matX) / 30) % 5 === 0;
      g.lineWidth = major ? 2.4 : 1;
      g.beginPath();
      g.moveTo(x, mY + 30);
      g.lineTo(x + (h(x) - 0.5) * 1.5, mY + mH - 30);
      g.stroke();
    }
    for (let y = mY + 30; y < mY + mH - 20; y += 30) {
      const major = Math.round((y - mY) / 30) % 5 === 0;
      g.lineWidth = major ? 2.4 : 1;
      g.beginPath();
      g.moveTo(matX + 30, y);
      g.lineTo(matX + matW - 30, y + (h(y) - 0.5) * 1.5);
      g.stroke();
    }
    // angle fan and a compass circle
    g.lineWidth = 1.6;
    for (const a of [0.26, 0.52, 0.79, 1.05]) {
      g.beginPath();
      g.moveTo(matX + 30, mY + mH - 30);
      g.lineTo(matX + 30 + Math.cos(a) * 420, mY + mH - 30 - Math.sin(a) * 420);
      g.stroke();
    }
    g.stroke(oval(matX + matW - 170, mY + mH - 150, 96, 96, { n: 14, amp: 0.8 }));
    g.stroke(oval(matX + matW - 170, mY + mH - 150, 60, 60, { n: 14, amp: 0.8 }));
    g.globalAlpha = 0.9;
    for (let i = 1; i * 150 < matW - 40; i++) text(String(i * 5), matX + 30 + i * 150, mY + 24, 9, { col: PAL.white, w: 0.2, align: "center", skew: 0 });
    for (let i = 1; i * 150 < mH - 40; i++) text(String(i * 5), matX + 15, mY + 34 + i * 150, 9, { col: PAL.white, w: 0.2, align: "center", skew: 0 });
    // old cuts
    g.globalAlpha = 0.5;
    for (let i = 0; i < 16; i++) {
      const cx2 = matX + 60 + h(i * 3.7) * (matW - 120);
      const cy2 = mY + 60 + h(i * 8.1) * (mH - 120);
      const a = h(i) * 3;
      ink([cx2, cy2, cx2 + Math.cos(a) * 40, cy2 + Math.sin(a) * 40], 1.8, { col: PAL.cobalt, seed: i });
    }
    g.globalAlpha = 1;
    // shadow side of the mat in tone
    g.globalAlpha = 0.55;
    tone(matX, mY, matW, mH, PAL.cobalt, 7, (x, y) => {
      const d = Math.max((x - matX) / matW, (y - mY) / mH);
      return d > 0.86 ? (d - 0.86) * 4 : 0;
    });
    g.globalAlpha = 1;
  }, true);
  text("BRASS + SOOT GUNWORKS  -  CUT HERE, NOT THE BENCH", matX + matW - 40, mY + mH - 12, 8, { col: PAL.white, w: 0.2, align: "right", skew: 0 });
  // chalked ghost of the gun's shadow: a halftone drop
  g.restore();

  // --- pegboard ---
  const pb = new Path2D();
  pb.rect(0, 0, VW, PEG);
  g.fillStyle = PAL.cobalt;
  g.fill(pb);
  g.save();
  g.clip(pb);
  const lampX = matX + matW * 0.5;
  g.fillStyle = PAL.sky;
  g.globalAlpha = 0.5;
  g.fill(oval(lampX, 150, 330, 120, { amp: 3 }));
  g.globalAlpha = 1;
  tone(lampX - 460, 0, 920, PEG, PAL.sky, 8, (x, y) => {
    const d = Math.hypot((x - lampX) / 440, (y - 150) / 170);
    return d < 1 && d > 0.7 ? (1 - d) * 2 : 0;
  });
  g.fillStyle = PAL.ink;
  for (let y = 16; y < PEG - 6; y += 22) for (let x = 14 + ((y / 22) % 2) * 0; x < VW; x += 22) g.fillRect(x + (h(x * y) - 0.5), y, 4.4, 4.4);
  g.restore();
  // lip of the board, with its shadow on the bench
  cel(box(-10, PEG - 10, VW + 20, 16, { amp: 0.6 }), PAL.kraft, { lw: 3, d: 6, sh: PAL.pink, shA: 0.6, hv: 3.4 });
  g.save();
  g.globalAlpha = 0.5;
  tone(0, PEG + 8, VW, 46, PAL.ink, 7, (_x, y) => Math.max(0, 1 - (y - PEG - 8) / 40) * 0.6);
  g.restore();

  // tools on pegs (each with its painted silhouette)
  const tx = 400;
  // hammer
  at(tx, 20, 0.06, () => {
    peg(0, 4);
    cel(box(-6, 4, 12, 112, { r: 4 }), PAL.kraft, { lw: 2.8, d: 4, sh: PAL.pink, shA: 0.6 });
    cel(blob([-34, -8, 22, -10, 36, -2, 36, 14, 22, 20, -34, 18, -40, 5], { amp: 0.8 }), PAL.soot, { lw: 3, rim: PAL.sky, rimW: 3, hv: 3 });
    glint(-10, -2, 22, 0, PAL.sky);
  });
  // tongs
  at(tx + 74, 22, -0.04, () => {
    peg(0, 0);
    tube([-4, 0, -12, 40, 8, 64, 14, 110], 7, PAL.white);
    tube([4, 0, 12, 40, -8, 64, -14, 110], 7, PAL.white);
    cel(oval(0, 52, 5, 5), PAL.sun, { lw: 2 });
  });
  // wrench
  at(lampX + 392, 20, 0.03, () => {
    peg(0, 6);
    tube([0, 20, 0, 104], 11, PAL.white);
    g.lineCap = "butt";
    const c = new Path2D();
    c.arc(0, 4, 15, 0.9, Math.PI * 2 + 0.2 - 0.9 + 1.2);
    g.strokeStyle = PAL.ink;
    g.lineWidth = 16;
    g.stroke(c);
    g.strokeStyle = PAL.white;
    g.lineWidth = 10;
    g.stroke(c);
  });
  // screwdrivers
  const cols = [PAL.pink, PAL.sun, PAL.mint];
  for (let i = 0; i < 3; i++) {
    at(lampX + 96 + i * 36, 16, 0, () => {
      cel(box(-2.5, 44, 5, 54 - i * 8, { amp: 0.3 }), PAL.white, { lw: 2, hv: 2 });
      const hd = box(-9, 0, 18, 48, { r: 7 });
      cel(hd, cols[i]!, { lw: 2.8, d: 5, sh: PAL.cobalt, shA: 0.5, hv: 2.6 });
      inside(hd, () => {
        g.fillStyle = PAL.ink;
        for (let k = 0; k < 3; k++) g.fillRect(-9, 12 + k * 9, 18, 2);
      });
      glint(-4, 8, 8, 1.57);
    });
  }
  cel(box(lampX + 74, 50, 116, 9, { r: 2 }), PAL.kraft, { lw: 2.4, hv: 2.4 });
  // coil of wire
  at(lampX + 252, 66, 0, () => {
    peg(0, -34);
    for (let i = 0; i < 4; i++) {
      g.strokeStyle = PAL.ink;
      g.lineWidth = 8;
      const o = oval(i * 2 - 3, i * 3, 34 - i * 2, 36 - i * 2, { n: 12, amp: 1, seed: i });
      g.stroke(o);
      g.strokeStyle = PAL.sun;
      g.lineWidth = 4;
      g.stroke(o);
    }
    tube([24, 30, 34, 52, 26, 70], 3, PAL.sun);
  });
  // file and a square
  at(lampX + 332, 20, -0.05, () => {
    peg(0, 0);
    const f = box(-7, 30, 14, 86, { amp: 0.4 });
    cel(f, PAL.white, { lw: 2.4, hv: 2.4 });
    inside(f, () => {
      g.fillStyle = hatch(PAL.ink, 5, 0.2);
      g.fillRect(-8, 30, 16, 90);
    });
    cel(box(-8, -2, 16, 36, { r: 6 }), PAL.pink, { lw: 2.6, d: 4, sh: PAL.red, shA: 0.6 });
  });

  // shelf with jars, top right
  const sx = VW - 440;
  cel(box(sx, 108, 410, 13, { amp: 0.6 }), PAL.kraft, { lw: 3, d: 5, sh: PAL.pink, shA: 0.6, hv: 3 });
  jar(sx + 54, 106, 64, 78, PAL.pink, () => {
    for (let i = 0; i < 14; i++) casing(sx + 30 + h(i * 3.1) * 48, 96 - h(i * 5.3) * 34, h(i) * 6, 1.3);
  });
  jar(sx + 140, 106, 70, 88, PAL.sun, () => {
    // a caught Skitter, sulking
    cel(blob([sx + 114, 104, sx + 112, 82, sx + 126, 66, sx + 148, 64, sx + 164, 78, sx + 168, 104], { amp: 1 }), PAL.soot, { lw: 2.6, rim: PAL.mint, rimW: 2.6, reg: true });
    g.fillStyle = PAL.sun;
    g.fill(oval(sx + 132, 84, 6, 7));
    g.fill(oval(sx + 150, 84, 5, 6));
    g.fillStyle = PAL.ink;
    g.fill(oval(sx + 133, 86, 2.4, 3));
    g.fill(oval(sx + 150, 86, 2, 2.6));
    ink([sx + 124, 74, sx + 134, 77], 2.6, { taper: "start" });
    ink([sx + 156, 75, sx + 146, 78], 2.6, { taper: "start" });
  });
  torn(sx + 112, 56, 56, 16, PAL.paper, 4, { rot: -0.05 });
  text("DO NOT FEED", sx + 140, 68, 6, { align: "center", w: 0.22, skew: 0 });
  jar(sx + 222, 106, 56, 62, PAL.mint, () => {
    g.fillStyle = PAL.pink;
    g.fillRect(sx + 190, 70, 70, 40);
    g.fillStyle = dots(PAL.red, 5, 0.26);
    g.fillRect(sx + 190, 88, 70, 30);
  });
  // paint tins, one dripping
  for (let i = 0; i < 2; i++) {
    const px = sx + 300 + i * 62;
    const c = i ? PAL.mint : PAL.red;
    const t = box(px - 24, 56, 48, 50, { r: 3 });
    cel(t, PAL.white, { lw: 2.8, d: 8, sh: PAL.cobalt, ht: 4, hv: 2.6 });
    cel(box(px - 24, 70, 48, 20, { amp: 0.4 }), c, { lw: 2.2, hv: 0 });
    cel(oval(px, 56, 24, 7), c, { lw: 2.6, hv: 0 });
    if (!i) {
      g.fillStyle = c;
      g.fill(blob([px + 12, 58, px + 24, 60, px + 23, 104, px + 19, 128, px + 15, 104, px + 14, 78], { amp: 0.6 }));
    }
  }

  // --- clutter, left of the mat ---
  // ink pad and the proof stamp
  at(78, 420, -0.1, () => {
    g.save();
    g.globalAlpha = 0.5;
    g.fillStyle = dots(PAL.ink, 5, 0.4);
    g.fill(box(-44, -22, 108, 70, { r: 6 }));
    g.restore();
    cel(box(-54, -32, 108, 70, { r: 6 }), PAL.soot, { lw: 3, rim: PAL.sky, rimW: 3, hv: 3 });
    const pad = box(-44, -23, 88, 52, { r: 3 });
    cel(pad, PAL.red, { lw: 2.4, d: 6, sh: PAL.cobalt, ht: 4, hv: 0 });
    text("PROOF", 0, 10, 13, { align: "center", col: PAL.paper, w: 0.2, skew: 0 });
  });
  at(92, 520, 0.2, () => {
    g.save();
    g.globalAlpha = 0.5;
    g.fillStyle = dots(PAL.ink, 5, 0.4);
    g.fill(oval(12, 34, 40, 14, { amp: 0 }));
    g.restore();
    cel(box(-30, 14, 60, 22, { r: 4 }), PAL.kraft, { lw: 3, d: 6, sh: PAL.pink, shA: 0.6, hv: 3 });
    cel(box(-30, 32, 60, 7, { amp: 0.3 }), PAL.red, { lw: 2.2, hv: 2 });
    cel(blob([-9, 16, -12, -14, -18, -30, -8, -44, 8, -44, 18, -30, 12, -14, 9, 16], { amp: 0.8 }), PAL.sun, { lw: 3, d: 7, sh: PAL.pink, shA: 0.8, rim: PAL.white, rimW: 2.4, hv: 3 });
    glint(-6, -30, 10, 1.4);
  });
  stamp("PROOF", 86, 596, 14, PAL.red, -0.2, { sub: "B+S GUNWORKS" });
  // mug
  at(104, 690, 0, () => {
    g.save();
    g.globalAlpha = 0.5;
    g.fillStyle = dots(PAL.ink, 5, 0.4);
    g.fill(oval(16, 16, 46, 38, { amp: 0 }));
    g.restore();
    tube([30, -6, 58, -4, 56, 20, 30, 18], 8, PAL.pink);
    cel(oval(0, 0, 40, 36, { n: 12 }), PAL.pink, { lw: 3.4, d: 9, sh: PAL.cobalt, shA: 0.5, hv: 3.4 });
    cel(oval(0, -2, 30, 26, { n: 12 }), PAL.soot, { lw: 2.6, rim: PAL.kraft, rimW: 4, hv: 0 });
    glint(-10, -12, 12, -0.4, PAL.kraft);
  });
  // oil can
  at(70, 240, 0, () => {
    g.save();
    g.globalAlpha = 0.5;
    g.fillStyle = dots(PAL.ink, 5, 0.4);
    g.fill(oval(14, 38, 44, 14, { amp: 0 }));
    g.restore();
    tube([10, -26, 40, -44, 78, -40], 5, PAL.white);
    cel(blob([-30, 36, -30, -6, -14, -26, 14, -26, 30, -6, 30, 36], { amp: 0.8 }), PAL.sun, { lw: 3.2, d: 9, sh: PAL.pink, shA: 0.8, rim: PAL.white, rimW: 2.6, hv: 3.2 });
    text("OIL", 0, 20, 14, { align: "center", w: 0.24, skew: 0 });
  });
  // screws, springs, loose rounds
  for (let i = 0; i < 3; i++) {
    const zx = 30 + i * 40;
    const p: number[] = [];
    for (let k = 0; k < 9; k++) p.push(zx + (k % 2 ? 12 : 0), 330 + k * 4 + i * 5);
    tube(p, 2.4, PAL.white);
  }
  // sticky notes
  at(84, 818, -0.06, () => {
    cel(box(-70, -50, 140, 100, { amp: 1 }), PAL.sun, { lw: 0, d: 0 });
    g.fillStyle = "rgba(245,135,31,0.5)";
    g.fill(blob([70, 20, 70, 50, 40, 50], { sharp: true, amp: 0 }));
    text("TRY NEXT:", -58, -26, 10, { w: 0.2, jit: 1 });
    text("COIL + RAIL", -58, -4, 12, { w: 0.2, jit: 1, col: PAL.cobalt });
    text("= STORM", -58, 18, 12, { w: 0.2, jit: 1, col: PAL.cobalt });
    text("FRONT ?!", -58, 40, 12, { w: 0.2, jit: 1, col: PAL.red });
    tape(0, -50, 50, -0.08);
  });
}

type Part = { name: string; rarity: "STOCK" | "TOOLED" | "SIGNED"; desc: string; cost: string; art: () => void; bg: string };
const PARTS: Part[] = [
  { name: "Rocket Rack", rarity: "TOOLED", desc: "Every shot is a micro-rocket: slow off the rail, then it swerves and bursts.", cost: "Two rounds a rocket.", art: artRocketRack, bg: PAL.sky },
  { name: "Buckmaw", rarity: "STOCK", desc: "Six pellets in a wide fan that hurl the front rank back.", cost: "Short range.", art: artBuckmaw, bg: PAL.blush },
  { name: "Hookbore", rarity: "STOCK", desc: "Throws a ring blade that carves out in a teardrop and comes home.", cost: "Fires 30% slower.", art: artHookbore, bg: PAL.mintPale },
];

function card(x: number, y: number, w: number, hh: number, rot: number, p: Part, sel: boolean, seed: number): void {
  g.save();
  g.translate(x + w / 2, y + hh / 2);
  g.rotate(rot);
  if (sel) g.scale(1.04, 1.04);
  g.translate(-w / 2, -hh / 2);
  // shadow
  g.save();
  g.translate(sel ? 10 : 5, sel ? 14 : 7);
  g.globalAlpha = 0.5;
  g.fillStyle = dots(PAL.ink, 5, 0.42);
  g.fill(box(0, 0, w, hh, { r: 12, amp: 0 }));
  g.restore();
  const c = box(0, 0, w, hh, { r: 12, amp: 1, seed });
  cel(c, PAL.paper, { lw: sel ? 4 : 3, hv: sel ? 4 : 3, reg: true });
  // art window
  const aw = hh - 22;
  const win = box(11, 11, aw, aw, { r: 8, amp: 0.8, seed: seed + 1 });
  cel(win, p.bg, { lw: 2.6, hv: 2 });
  inside(win, () => {
    // sunburst rays in tone
    g.globalAlpha = 0.9;
    g.fillStyle = PAL.white;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + seed + (sel ? T * 0.3 : 0);
      g.beginPath();
      g.moveTo(11 + aw / 2, 11 + aw / 2);
      g.lineTo(11 + aw / 2 + Math.cos(a) * 200, 11 + aw / 2 + Math.sin(a) * 200);
      g.lineTo(11 + aw / 2 + Math.cos(a + 0.18) * 200, 11 + aw / 2 + Math.sin(a + 0.18) * 200);
      g.fill();
    }
    g.globalAlpha = 0.5;
    g.fillStyle = dots(PAL.cobalt, 6, 0.3);
    g.fillRect(11, 11 + aw * 0.62, aw, aw);
    g.globalAlpha = 1;
  });
  g.save();
  g.translate(11 + aw / 2 - 4, 11 + aw / 2);
  g.rotate(-0.12 + (sel ? Math.sin(T * 3) * 0.04 : 0));
  g.scale(aw / 150, aw / 150);
  p.art();
  g.restore();
  // text
  const tx = aw + 26;
  text(p.name, tx, 40, 21, { w: 0.2, col: sel ? PAL.red : PAL.ink, jit: 0.7, seed });
  const by = hh - 36;
  const rc = p.rarity === "STOCK" ? PAL.mint : p.rarity === "TOOLED" ? PAL.cobalt : PAL.orange;
  const rw = textWidth(p.rarity, 9, { w: 0.24 }) + 18;
  cel(box(w - rw - 14, by, rw, 20, { r: 9, amp: 0.4 }), rc, { lw: 2, hv: 1.6 });
  text(p.rarity, w - rw / 2 - 14, by + 15, 9, { align: "center", w: 0.24, col: p.rarity === "STOCK" ? PAL.ink : PAL.white, skew: 0, jit: 0.3 });
  ink([tx, 51, tx + (w - tx - 20) * 0.5, 52.5, w - 18, 51], 2.4, { amp: 0.6, seed });
  para(p.desc, tx, 72, 9.6, w - tx - 18, { w: 0.19, jit: 0.4, skew: 0.06, seed });
  // the cost, on a torn pink strip
  const cw = textWidth(p.cost, 9.4, { w: 0.2 }) + 20;
  torn(tx - 4, by, cw, 20, PAL.blush, seed + 4);
  text(p.cost, tx + 6, by + 15, 9.4, { w: 0.2, col: PAL.red, jit: 0.4 });
  g.restore();
}

export function smithyView(VW: number, VH: number): (t: number) => void {
  const matX = 168;
  const pickW = 410;
  const pickX = VW - pickW - 28;
  const matW = pickX - matX - 52;
  const bg = bake(VW, VH, () => drawBench(VW, VH, matX, matW));
  const GS = Math.min(1.34, matW / 610);
  const gx = matX + matW * 0.47 + 10;
  const gy = 408;

  // slot sockets in gun-local units
  const sockets: { slot: Slot; path: () => Path2D; tag: [number, number]; lead?: [number, number]; float?: boolean }[] = [
    { slot: "sight", path: () => box(-118, -110, 112, 38, { r: 13, amp: 0.8 }), tag: [-62, -128], float: true },
    { slot: "barrel", path: () => box(-2, -76, 164, 70, { r: 14, amp: 0.8 }), tag: [60, -96] },
    { slot: "action", path: () => box(-194, -78, 76, 68, { r: 12, amp: 0.8 }), tag: [-206, -98] },
    { slot: "round", path: () => box(166, 70, 92, 38, { r: 19, amp: 0.8 }), tag: [212, 132], float: true },
    { slot: "grip", path: () => blob([-178, 8, -60, 8, -74, 42, -84, 72, -88, 168, -198, 162, -203, 136, -190, 78], { amp: 0.8 }), tag: [-250, 96] },
    { slot: "charm", path: () => oval(-240, 222, 28, 28, { n: 10, amp: 0.8 }), tag: [-158, 240], float: true },
  ];

  return () => {
    g.drawImage(bg, 0, 0, VW, VH);

    // hanging lamp, swaying a touch
    const lampX = matX + matW * 0.5;
    const sway = Math.sin(T * 0.8) * 0.03;
    g.save();
    g.translate(lampX, 0);
    g.rotate(sway);
    ink([0, 0, 1, 40, 0, 74], 4, { taper: "none" });
    const shade = blob([-14, 70, 14, 70, 62, 118, -62, 118], { sharp: true, amp: 1 });
    cel(shade, PAL.red, { lw: 3.4, d: 12, sh: PAL.cobalt, shA: 0.5, rim: PAL.blush, rimW: 3, hv: 3.4 });
    cel(oval(0, 122, 22, 14), PAL.sun, { lw: 3, d: 4, sh: PAL.orange, shA: 0.9 });
    for (let i = 0; i < 7; i++) {
      const a = 0.35 + i * 0.41;
      ink([Math.cos(a) * 34, 124 + Math.sin(a) * 22, Math.cos(a) * (52 + (i % 2) * 10), 124 + Math.sin(a) * (36 + (i % 2) * 8)], 3, { col: PAL.sun, taper: "end" });
    }
    g.restore();

    // --- the gun ---
    g.save();
    g.translate(gx, gy);
    g.rotate(-0.035);
    g.scale(GS, GS);
    // its shadow on the mat
    g.save();
    g.translate(16, 22);
    g.globalAlpha = 0.5;
    g.fillStyle = dots(PAL.ink, 5.5, 0.42);
    g.fill(box(-166, -62, 320, 86, { r: 10, amp: 0 }));
    g.fill(blob([-168, 16, -70, 16, -98, 148, -108, 160, -184, 152, -192, 138], { sharp: true, amp: 0 }));
    g.fill(oval(88, 84, 60, 60, { amp: 0 }));
    g.fill(box(160, -62, 136, 48, { r: 20, amp: 0 }));
    g.restore();
    // charm string
    ink([-180, 170, -200, 196, -226, 200], 3, { taper: "none" });
    gunSide({ drum: true, coil: true });

    // sockets
    for (const s of sockets) {
      const open = s.slot === "barrel";
      const p = s.path();
      if (s.float) {
        g.save();
        g.globalAlpha = 0.55;
        g.fillStyle = PAL.paper;
        g.fill(p);
        g.restore();
      }
      if (open) {
        const pulse = 0.5 + Math.sin(T * 5) * 0.5;
        g.save();
        g.globalAlpha = 0.22 + pulse * 0.2;
        g.fillStyle = PAL.pink;
        g.fill(p);
        g.restore();
        g.save();
        g.strokeStyle = PAL.pink;
        g.globalAlpha = 0.5 * (1 - pulse);
        g.lineWidth = 6 + pulse * 14;
        g.stroke(p);
        g.restore();
      }
      dotted(p, open ? PAL.red : PAL.ink, open ? 4.6 : 3.4, open ? 26 : 12);
      if (s.float) {
        const c = s.slot === "sight" ? [-62, -91] : s.slot === "round" ? [212, 89] : [-240, 222];
        g.save();
        g.translate(c[0]!, c[1]!);
        g.globalAlpha = 0.55;
        slotIcon(s.slot);
        g.restore();
      }
    }
    // tags
    for (const s of sockets) {
      const open = s.slot === "barrel";
      const label = s.slot;
      const w = textWidth(label, 11, { w: 0.22 }) + 40;
      g.save();
      g.translate(s.tag[0], s.tag[1]);
      g.rotate((h(s.tag[0]) - 0.5) * 0.12);
      torn(-w / 2, -12, w, 24, open ? PAL.red : PAL.paper, s.tag[0]);
      text(label, -w / 2 + 9, 5, 11, { w: 0.22, col: open ? PAL.white : PAL.ink, skew: 0, jit: 0.4 });
      // the plus
      cel(oval(w / 2 - 13, 0, 8, 8, { amp: 0.3 }), open ? PAL.sun : PAL.pink, { lw: 1.8, hv: 1 });
      text("+", w / 2 - 13, 5.4, 9, { align: "center", w: 0.26, skew: 0, jit: 0, col: open ? PAL.ink : PAL.white });
      g.restore();
    }
    // fitted parts wear a stamped tag
    const fitted = (label: string, slot: string, x: number, y: number, col: string, rot: number): void => {
      g.save();
      g.translate(x, y);
      g.rotate(rot);
      const w = textWidth(label, 12, { w: 0.22 }) + 22;
      const tg = blob([-w / 2 - 14, 0, -w / 2, -14, w / 2, -14, w / 2, 14, -w / 2, 14], { sharp: true, amp: 0.6 });
      sticker(tg, col, { border: 3, d: 5, sh: PAL.pink, shA: 0.6 });
      cel(oval(-w / 2 - 2, 0, 3.4, 3.4, { amp: 0 }), PAL.paper, { lw: 1.6, hv: 0 });
      text(label, -w / 2 + 8, 5.5, 12, { w: 0.22, skew: 0.06, jit: 0.4 });
      text(slot, w / 2, 28, 7.4, { w: 0.24, align: "right", skew: 0, jit: 0.3, out: PAL.white, ow: 2 });
      g.restore();
    };
    fitted("Kettle Drum", "MAGAZINE - STAMPED", 60, 172, PAL.sun, 0.05);
    fitted("Tesla Coil", "MUZZLE - STAMPED", 232, -124, PAL.mintPale, -0.06);
    g.restore();

    // --- picker: three part cards for the open slot ---
    // string from the socket to the cards
    const sx = gx + 160 * GS;
    const sy = gy - 62 * GS;
    const lead = blob([sx, sy, sx + 40, sy - 70, pickX - 60, 150, pickX + 8, 172], { open: true, amp: 0 });
    dotted(lead, PAL.red, 3.4, 22);
    g.save();
    g.translate(pickX + 6, 148);
    g.rotate(-0.02);
    torn(0, 0, pickW - 30, 40, PAL.red, 21);
    tape(18, 2, 50, -0.4);
    text("BARREL", 22, 28, 18, { w: 0.22, col: PAL.white, sh: PAL.ink, shx: 2, shy: 2 });
    text("3 STAMPED - PICK ONE", pickW - 48, 26, 9.5, { w: 0.22, col: PAL.paper, align: "right", skew: 0 });
    g.restore();
    const ch = 152;
    for (let i = 0; i < 3; i++) {
      const sel = i === 1;
      const float = sel ? Math.sin(T * 2.4) * 3 : 0;
      card(pickX + (sel ? -20 : i === 0 ? 6 : 2), 206 + i * (ch + 16) + float, pickW, ch, sel ? -0.03 : i === 0 ? 0.018 : 0.012, PARTS[i]!, sel, i * 7 + 3);
    }
    // the pointing hand
    const hx = pickX + 236 + Math.sin(T * 2.4) * 3;
    const hy = 206 + ch + 16 + ch - 20 + Math.cos(T * 2.4) * 3;
    g.save();
    g.translate(hx, hy);
    g.rotate(-0.5);
    const hand = blob([-6, -34, 5, -34, 6, -10, 14, -12, 22, -8, 26, 4, 24, 26, 8, 36, -10, 34, -20, 18, -22, 2, -14, -2, -7, 4], { amp: 0.6 });
    sticker(hand, PAL.white, { border: 0, d: 6, sh: PAL.cobalt, ht: 4, lw: 3, hv: 3 });
    ink([8, -8, 8, 6], 2, { taper: "none" });
    ink([16, -6, 16, 6], 2, { taper: "none" });
    g.restore();
    g.save();
    g.translate(pickX + pickW - 34, 206 + ch + 16 + 8);
    cel(star(0, 0, 36, 24, 10, { seed: 6, rot: Math.sin(T * 3) * 0.1 }), PAL.sun, { lw: 3, hv: 3, d: 6, sh: PAL.pink, ht: 4 });
    text("FIT!", 0, 9, 17, { align: "center", w: 0.24, col: PAL.red, out: PAL.ink, ow: 1.6, rot: -0.12 });
    g.restore();

    // --- header label and the stamped tray ---
    g.save();
    g.translate(24, 26);
    g.rotate(-0.025);
    torn(0, 0, 330, 76, PAL.paper, 2);
    tape(16, 4, 60, -0.5, PAL.blush);
    tape(322, 70, 50, -0.6, PAL.blush);
    text("THE SMITHY", 22, 48, 30, { w: 0.21, col: PAL.sun, out: PAL.ink, ow: 2.6, sh: PAL.ink, shx: 3, shy: 4, tone: dots(PAL.orange, 4, 0.3), jit: 0.7 });
    text("RUN 8 - BEST: FLOOR 4", 24, 68, 8.6, { w: 0.22, col: PAL.ink, skew: 0 });
    g.restore();

    const ty = VH - 124;
    const trayW = matW;
    torn(matX, ty, trayW, 100, PAL.paper, 31, { rot: 0.004 });
    tape(matX + 30, ty + 2, 56, 0.3, PAL.mintPale);
    text("STAMPED", matX + 22, ty + 38, 15, { w: 0.22, col: PAL.red });
    text("11/40", matX + 24, ty + 78, 26, { w: 0.2, col: PAL.ink, jit: 0.8 });
    const kinds: Slot[] = ["barrel", "barrel", "barrel", "muzzle", "magazine", "magazine", "round", "grip", "sight", "charm", "action"];
    const tcols = [PAL.sky, PAL.blush, PAL.mintPale, PAL.mint, PAL.sun, PAL.sun, PAL.pink, PAL.sky, PAL.sun, PAL.mintPale, PAL.pink];
    const n = Math.min(14, Math.floor((trayW - 170) / 52));
    for (let i = 0; i < n; i++) {
      const px = matX + 166 + i * 52;
      const py = ty + 52 + (i % 2 ? 5 : -3);
      const c = oval(px, py, 21, 21, { n: 10, amp: 0.7, seed: i });
      if (i < 11) {
        const used = i === 3 || i === 4;
        sticker(c, tcols[i]!, { border: 3, d: 5, sh: PAL.cobalt, shA: 0.4 });
        g.save();
        g.translate(px, py);
        g.scale(0.92, 0.92);
        slotIcon(kinds[i]!);
        g.restore();
        if (used) {
          cel(oval(px + 15, py - 15, 8, 8, { amp: 0.3 }), PAL.red, { lw: 1.8, hv: 1 });
          ink([px + 11, py - 15, px + 14, py - 11, px + 19, py - 19], 2.2, { col: PAL.white, taper: "none", amp: 0 });
        }
      } else {
        dotted(c, PAL.ink, 2.4, 6);
        text("?", px, py + 8, 15, { align: "center", w: 0.2, col: PAL.kraft });
      }
    }

    // --- CLIMB ---
    const bx = pickX + pickW / 2 + 10;
    const by = VH - 84;
    const bw = 320;
    const press = Math.sin(T * 2) * 0.5 + 0.5;
    g.save();
    g.translate(bx, by);
    g.rotate(-0.03);
    // radiating ticks
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + T * 0.4;
      ink([Math.cos(a) * (bw * 0.52), Math.sin(a) * 66, Math.cos(a) * (bw * 0.52 + 14 + press * 8), Math.sin(a) * (66 + 12 + press * 6)], 4, { col: PAL.red, taper: "end", amp: 0 });
    }
    const btn = box(-bw / 2, -46, bw, 92, { r: 26, amp: 1.2 });
    g.save();
    g.translate(7, 10);
    g.fillStyle = PAL.ink;
    g.fill(btn);
    g.restore();
    g.translate(press * 2, press * 3);
    cel(btn, PAL.red, { lw: 4.4, d: 12, sh: PAL.cobalt, shA: 0.45, rim: PAL.blush, rimW: 4, hv: 0 });
    inside(btn, () => {
      g.globalAlpha = 0.5;
      g.fillStyle = dots(PAL.orange, 6, 0.3);
      g.fillRect(-bw / 2, -46, bw, 40);
    });
    text("CLIMB", -24, 22, 46, { align: "center", w: 0.24, col: PAL.sun, out: PAL.ink, ow: 3.4, sh: PAL.ink, shx: 4, shy: 5, gloss: PAL.white, jit: 0.7 });
    // arrow
    const ar = blob([92, 10, 92, -8, 78, -8, 108, -36, 138, -8, 124, -8, 124, 26, 92, 26], { sharp: true, amp: 0.8 });
    g.save();
    g.translate(0, -Math.abs(Math.sin(T * 4)) * 5);
    cel(ar, PAL.white, { lw: 3.4, d: 6, sh: PAL.cobalt, ht: 4, hv: 3 });
    g.restore();
    g.restore();
    text("ENTER", bx, by + 76, 9, { align: "center", w: 0.22, skew: 0, out: PAL.paper, ow: 2.4 });

    // a little soot dust and brass, for life
    for (let i = 0; i < 2; i++) {
      const k = (T * 0.25 + i * 0.5) % 1;
      puff(118 + Math.sin(k * 6 + i) * 8, 656 - k * 60, 6 + k * 8, i + 9, 0.7 * (1 - k));
    }
  };
}

