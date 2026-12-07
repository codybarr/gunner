// Style mock C, view "title": a printed cover. Working title "Brass & Soot".
import { casing, drudge, hero, heroMuzzle, muzzleFlash, puff, ramhorn, skitter } from "./actors.ts";
import { PAL, T, bake, blob, box, cel, dots, g, h, ink, inside, oval, stamp, star, sticker, tape, text, textWidth, tone, torn } from "./ink.ts";

const M = 20; // paper margin round the printed panel

function drawCover(VW: number, VH: number, bx: number, by: number): void {
  g.fillStyle = PAL.paper;
  g.fillRect(0, 0, VW, VH);
  const panel = box(M, M, VW - M * 2, VH - M * 2, { amp: 1.6, seed: 5 });
  g.save();
  g.clip(panel);
  g.fillStyle = PAL.paper;
  g.fillRect(0, 0, VW, VH);
  // rays from behind the hero
  for (let i = 0; i < 28; i++) {
    const a0 = (i / 28) * Math.PI * 2 + 0.05;
    const a1 = a0 + (Math.PI * 2) / 56;
    g.beginPath();
    g.moveTo(bx, by);
    g.lineTo(bx + Math.cos(a0) * 2400, by + Math.sin(a0) * 2400);
    g.lineTo(bx + Math.cos(a1) * 2400, by + Math.sin(a1) * 2400);
    g.fillStyle = i % 2 ? PAL.sun : PAL.blush;
    g.globalAlpha = i % 2 ? 0.5 : 0.55;
    g.fill();
  }
  g.globalAlpha = 1;
  // tone: pink dots swelling toward the bottom, cobalt from the top-left
  g.globalAlpha = 0.75;
  tone(0, 0, VW, VH, PAL.pink, 13, (_x, y) => Math.max(0, (y - VH * 0.45) / (VH * 0.6)) * 0.85);
  g.globalAlpha = 0.6;
  tone(0, 0, VW, VH, PAL.cobalt, 13, (x, y) => Math.max(0, 1 - Math.hypot(x / (VW * 0.75), y / (VH * 0.8))) * 0.7);
  g.globalAlpha = 1;

  // the tower you climb, far off
  const tx = VW * 0.48;
  const tower = blob([tx - 70, VH, tx - 58, 560, tx - 78, 540, tx - 50, 380, tx - 68, 362, tx - 34, 230, tx - 8, 150, tx + 22, 228, tx + 50, 360, tx + 34, 380, tx + 66, 540, tx + 48, 560, tx + 70, VH], { sharp: true, amp: 2.5, seed: 3 });
  cel(tower, PAL.sky, { lw: 3.4, d: 26, sh: PAL.cobalt, ht: 7, hv: 3.4 });
  inside(tower, () => {
    g.fillStyle = PAL.cobalt;
    for (let i = 0; i < 22; i++) {
      const wy = 250 + i * 30;
      const wx = tx - 30 + h(i * 3.3) * 50;
      g.fill(box(wx, wy, 9, 14, { r: 3, amp: 0.6, seed: i }));
    }
    g.fillStyle = PAL.sun;
    for (const i of [2, 7, 11, 16]) g.fill(box(tx - 30 + h(i * 3.3) * 50, 250 + i * 30, 9, 14, { r: 3, amp: 0.6, seed: i }));
  });
  // the burst behind the hero
  const burst = star(bx, by, 330, 268, 22, { seed: 9, amp: 2 });
  g.save();
  g.translate(10, 12);
  g.fillStyle = PAL.pink;
  g.fill(burst);
  g.restore();
  cel(burst, PAL.sun, { lw: 5, hv: 5, d: 40, sh: PAL.orange, shA: 1, ht: 8 });
  cel(oval(bx, by, 214, 214, { n: 18, amp: 2 }), PAL.white, { lw: 0 });
  g.globalAlpha = 0.9;
  tone(bx - 230, by - 230, 460, 460, PAL.sun, 10, (x, y) => {
    const d = Math.hypot(x - bx, y - by);
    return d < 208 ? Math.max(0, (d - 90) / 118) * 0.9 : 0;
  });
  g.globalAlpha = 1;

  // ground: a heap of spent brass and coal
  const heap = blob([-20, VH + 20, -20, VH - 70, VW * 0.2, VH - 110, VW * 0.42, VH - 86, bx - 150, VH - 196, bx, VH - 236, bx + 170, VH - 190, VW + 20, VH - 120, VW + 20, VH + 20], { amp: 3, seed: 2 });
  cel(heap, PAL.ink, { lw: 0 });
  inside(heap, () => {
    g.fillStyle = dots(PAL.cobalt, 8, 0.3);
    g.fillRect(0, VH - 260, VW, 70);
    g.fillStyle = dots(PAL.cobalt, 8, 0.16);
    g.fillRect(0, VH - 190, VW, 60);
  });
  for (let i = 0; i < 40; i++) casing(bx - 260 + h(i * 2.7) * 520, VH - 196 + h(i * 5.1) * 90 + Math.abs(h(i * 2.7) - 0.5) * 80, h(i) * 6, 2 + h(i * 9) * 1.4);
  g.restore();

  // panel border, heavy and hand-ruled
  g.strokeStyle = PAL.ink;
  g.lineWidth = 7;
  g.lineJoin = "round";
  g.stroke(panel);
  // print furniture in the margin: registration marks and ink swatches
  for (const [rx, ry] of [[M * 0.5, VH / 2], [VW - M * 0.5, VH / 2]] as const) {
    g.strokeStyle = PAL.ink;
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(rx, ry, 5, 0, 7);
    g.moveTo(rx - 9, ry);
    g.lineTo(rx + 9, ry);
    g.moveTo(rx, ry - 9);
    g.lineTo(rx, ry + 9);
    g.stroke();
  }
  const sw = [PAL.red, PAL.cobalt, PAL.sun, PAL.pink, PAL.mint, PAL.ink];
  for (let i = 0; i < sw.length; i++) {
    g.fillStyle = sw[i]!;
    g.fillRect(VW - 60 - i * 16, VH - 14, 13, 9);
  }
}

export function titleView(VW: number, VH: number): (t: number) => void {
  const bx = VW * 0.72;
  const by = 420;
  const bg = bake(VW, VH, () => drawCover(VW, VH, bx, by));
  const HS = 2.9;
  const hx = bx - 10;
  const hy = VH - 214;

  const menu = ["NEW RUN", "SMITHY", "PARTS BOOK", "OPTIONS"];

  return () => {
    g.drawImage(bg, 0, 0, VW, VH);
    g.save();
    g.beginPath();
    g.rect(M + 3, M + 3, VW - M * 2 - 6, VH - M * 2 - 6);
    g.clip();

    // the horde, massing at the foot of the heap
    const mass = blob([-20, VH + 20, -20, VH - 30, VW * 0.3, VH - 54, VW * 0.5, VH - 40, VW * 0.72, VH - 66, VW + 20, VH - 44, VW + 20, VH + 20], { amp: 4, seed: 8 });
    g.fillStyle = PAL.ink;
    g.fill(mass);
    ramhorn(VW - 190, VH + 4, 1.9, 3, { dir: -1, wind: 0.6 });
    const row: [number, number, number, number][] = [
      [VW * 0.36, VH + 30, 1.9, 2],
      [VW * 0.5, VH + 44, 2.3, 5],
      [VW * 0.62, VH + 70, 2.0, 1],
      [bx + 150, VH + 56, 2.1, 4],
      [VW * 0.24, VH + 50, 2.2, 6],
      [80, VH + 62, 2.4, 7],
    ];
    for (const [x, y, s, seed] of row) drudge(x, y, s, seed, { dir: x < hx ? 1 : -1 });
    skitter(VW * 0.43, VH - 40, 1.7, 3, { dir: 1 });
    skitter(bx + 260, VH - 96, 1.5, 5, { dir: -1 });
    skitter(VW * 0.3, VH - 20, 1.4, 9, { dir: 1 });

    // the hero on the heap, gun up
    const aim = -0.62 + Math.sin(T * 1.2) * 0.02;
    hero(hx, hy, HS, aim, { walk: 0.25 });
    const [mx, my] = heroMuzzle(hx, hy, HS, aim);
    const cyc = (T / 0.9) % 1;
    if (cyc < 0.3) muzzleFlash(mx, my, aim, 58 * (1 - cyc * 1.4), Math.floor(T * 10));
    for (let i = 0; i < 3; i++) {
      const k = (T * 0.5 + i * 0.33) % 1;
      puff(mx + 30 + k * 60, my - 30 - k * 90, 14 + k * 22, i + 17, 0.9 * (1 - k));
    }
    for (let i = 0; i < 3; i++) {
      const k = (T * 0.8 + i * 0.37) % 1;
      casing(hx - 20 - k * 150 - i * 20, hy - 250 - Math.sin(k * Math.PI) * 120 + k * 150, k * 8 + i, 2.6);
    }
    g.restore();

    // --- the logo ---
    g.save();
    g.translate(64, 78);
    g.rotate(-0.045);
    const LS = Math.min(1, (VW * 0.5) / 700);
    g.scale(LS, LS);
    // soot behind SOOT
    for (let i = 0; i < 7; i++) {
      const k = Math.sin(T * 1.3 + i) * 3;
      g.fillStyle = PAL.ink;
      g.fill(oval(170 + i * 78, 250 + (i % 2) * 34 + k, 62, 50, { amp: 3, seed: i + 60 }));
    }
    text("BRASS", 0, 150, 138, {
      w: 0.31, col: PAL.sun, out: PAL.ink, ow: 9, sh: PAL.ink, shx: 12, shy: 14, tone: dots(PAL.orange, 7, 0.34), gloss: PAL.white,
      jit: 0.7, skew: 0.12, seed: 4, track: -10, boil: true,
    });
    text("SOOT", 168, 312, 138, {
      w: 0.31, col: PAL.soot, out: PAL.white, ow: 8, sh: PAL.pink, shx: 11, shy: 13, tone: dots(PAL.cobalt, 7, 0.34), gloss: PAL.sky,
      jit: 0.7, skew: 0.12, seed: 11, track: -10, boil: true,
    });
    // drips off SOOT
    for (let i = 0; i < 6; i++) {
      const dx = 196 + i * 92 + h(i * 3.1) * 30;
      const len = 26 + h(i * 7.7) * 40 + Math.sin(T * 1.5 + i) * 5;
      ink([dx, 318, dx + 1, 318 + len * 0.6, dx, 318 + len], 13, { taper: "end", col: PAL.soot, amp: 0.5, seed: i });
      g.fillStyle = PAL.soot;
      g.fill(oval(dx, 322 + len + 9 + ((T * 30 + i * 17) % 34), 4.5, 6, { amp: 0.3 }));
    }
    // the ampersand on its own burst
    g.save();
    g.translate(84, 250);
    g.rotate(0.1 + Math.sin(T * 2) * 0.03);
    const amp = star(0, 0, 76, 56, 12, { seed: 7, amp: 1.5 });
    g.save();
    g.translate(6, 7);
    g.fillStyle = PAL.ink;
    g.fill(amp);
    g.restore();
    cel(amp, PAL.pink, { lw: 4.4, hv: 0, d: 14, sh: PAL.red, ht: 6 });
    text("&", 4, 38, 78, { align: "center", w: 0.26, col: PAL.white, out: PAL.ink, ow: 4.4, sh: PAL.ink, shx: 5, shy: 6, jit: 0 });
    g.restore();
    g.restore();

    // tagline strip
    g.save();
    g.translate(70, 462);
    g.rotate(-0.03);
    const tag = "ONE GUN. EIGHT SLOTS. FORTY PARTS.";
    const tw = textWidth(tag, 15, { w: 0.22 }) + 44;
    torn(0, 0, tw, 40, PAL.paper, 6);
    tape(8, 4, 50, -0.5, PAL.mintPale);
    text(tag, 24, 27, 15, { w: 0.22, col: PAL.ink, jit: 0.6 });
    g.restore();

    // --- menu: a stack of torn labels ---
    for (let i = 0; i < menu.length; i++) {
      const sel = i === 0;
      const my2 = 540 + i * 66;
      const label = menu[i]!;
      const size = sel ? 30 : 22;
      const w = textWidth(label, size, { w: 0.22 }) + (sel ? 110 : 64);
      const nud = sel ? Math.sin(T * 4) * 4 : 0;
      g.save();
      g.translate(96 + nud + (sel ? 0 : 14), my2);
      g.rotate((h(i * 3.3) - 0.5) * 0.05);
      if (sel) {
        const lab = blob([0, -28, w - 30, -30, w, 0, w - 30, 30, 0, 28], { sharp: true, amp: 1, seed: 3 });
        sticker(lab, PAL.red, { border: 5, d: 9, sh: PAL.cobalt, shA: 0.45, rim: PAL.blush, rimW: 3 });
        text(label, 26, 12, size, { w: 0.23, col: PAL.sun, out: PAL.ink, ow: 2.6, sh: PAL.ink, shx: 3, shy: 4, gloss: PAL.white });
        // pointer: a brass round
        g.save();
        g.translate(-34 - nud * 2, 0);
        casing(0, 0, 0, 3.4);
        g.restore();
      } else {
        torn(0, -21, w, 42, PAL.paper, i * 7 + 2);
        text(label, 22, 9, size, { w: 0.21, col: PAL.ink, jit: 0.6 });
        if (i === 2) {
          g.save();
          g.translate(w + 6, -2);
          g.rotate(0.14);
          cel(box(-34, -15, 68, 30, { r: 14, amp: 0.5 }), PAL.mint, { lw: 2.4, hv: 2 });
          text("11/40", 0, 6, 12, { align: "center", w: 0.22, skew: 0 });
          g.restore();
        }
      }
      g.restore();
    }

    // sticker: forty parts
    g.save();
    g.translate(VW - 148, 150);
    g.rotate(0.14 + Math.sin(T * 1.6) * 0.03);
    const st = star(0, 0, 96, 76, 14, { seed: 12, amp: 1.2 });
    sticker(st, PAL.mint, { border: 6, d: 14, sh: PAL.cobalt, ht: 6, lw: 3.4 });
    text("40", 0, 4, 46, { align: "center", w: 0.24, col: PAL.white, out: PAL.ink, ow: 3.4, sh: PAL.ink, shx: 4, shy: 5 });
    text("PARTS TO STAMP", 0, 30, 9.4, { align: "center", w: 0.24, col: PAL.ink, skew: 0 });
    g.restore();

    // press start, blinking like a stamp being re-inked
    g.save();
    g.translate(VW * 0.5 - 60, VH - 76);
    g.rotate(-0.04);
    torn(-128, -26, 256, 52, PAL.paper, 17);
    tape(-110, -24, 46, -0.5, PAL.blush);
    g.restore();
    if ((T * 1.2) % 1 < 0.72) stamp("CLICK TO CLIMB", VW * 0.5 - 60, VH - 76, 15, PAL.red, -0.04, { alpha: 1 });
    text("WORKING TITLE - A HORDE GUN ROGUE-LITE - STYLE MOCK C: POP-PRINT CEL", M + 6, VH - 6, 6.4, { w: 0.2, col: PAL.ink, skew: 0, jit: 0.2 });
  };
}

