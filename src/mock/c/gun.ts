// Style mock C: the gun in side view (smithy, HUD, title), slot pictograms and part-card art.
import { PAL, T, BOIL, blob, box, cel, dots, g, glint, h, hatch, ink, inside, oval, star } from "./ink.ts";

export type GunOpt = { drum?: boolean; coil?: boolean; simple?: boolean };

/** The pistol, muzzle to +x. Local units: the slide runs x -160..140, the grip hangs to y 160. */
export function gunSide(o: GunOpt = {}): void {
  const lw = o.simple ? 5 : 4;
  // hammer
  cel(blob([-166, -40, -184, -52, -178, -66, -162, -60, -156, -44], { amp: 1 }), PAL.soot, { lw, rim: PAL.sky, rimW: 2.5 });
  // grip
  const grip = blob([-168, 16, -70, 16, -80, 40, -92, 70, -98, 148, -108, 160, -184, 152, -192, 138, -180, 80], { sharp: true, amp: 1.2 });
  cel(grip, PAL.pink, { lw, d: 14, sh: PAL.cobalt, shA: 0.5, rim: PAL.blush, rimW: 4, hv: 4 });
  if (!o.simple) {
    const panel = blob([-160, 38, -96, 38, -110, 132, -176, 128, -168, 84], { sharp: true, amp: 1 });
    g.save();
    g.clip(panel);
    g.fillStyle = hatch(PAL.ink, 9, 0.14);
    g.fill(panel);
    g.scale(-1, 1);
    g.translate(270, 0);
    g.fillStyle = hatch(PAL.ink, 9, 0.14);
    g.fillRect(-100, 0, 400, 200);
    g.restore();
    g.strokeStyle = PAL.ink;
    g.lineWidth = 2.4;
    g.stroke(panel);
    const med = oval(-136, 84, 15, 15, { amp: 0.6 });
    cel(med, PAL.sun, { lw: 2.6, d: 4, sh: PAL.pink, shA: 0.8 });
    cel(star(-136, 84, 9, 4, 5, { rot: -0.3, amp: 0.3 }), PAL.white, { lw: 1.6, hv: 0 });
    // lanyard ring
    g.strokeStyle = PAL.ink;
    g.lineWidth = 7;
    g.beginPath();
    g.arc(-180, 160, 9, 0, 7);
    g.stroke();
    g.strokeStyle = PAL.sun;
    g.lineWidth = 3;
    g.stroke();
  }
  // trigger guard
  const tg = new Path2D();
  tg.moveTo(-58, 24);
  tg.bezierCurveTo(-56, 84, 26, 86, 30, 22);
  g.lineCap = "round";
  g.strokeStyle = PAL.ink;
  g.lineWidth = 15;
  g.stroke(tg);
  g.strokeStyle = PAL.cobalt;
  g.lineWidth = 7;
  g.stroke(tg);
  cel(blob([-22, 26, -8, 26, -10, 46, -20, 60, -26, 56, -18, 44], { amp: 0.8 }), PAL.sun, { lw: 3, d: 4, sh: PAL.pink, shA: 0.8 });
  // frame
  const frame = blob([-170, -14, 150, -14, 152, 8, 124, 22, 34, 22, 24, 32, -62, 32, -72, 22, -170, 22], { sharp: true, amp: 1.1 });
  cel(frame, PAL.cobalt, { lw, d: 10, sh: PAL.ink, shA: 0.5, rim: PAL.sky, rimW: 3.5, hv: 4 });
  if (!o.simple) {
    for (const [sx, sy] of [[-150, 6], [100, 4], [-90, 8]] as const) {
      cel(oval(sx, sy, 5.5, 5.5, { amp: 0.3 }), PAL.white, { lw: 2, hv: 0.8 });
      ink([sx - 3, sy + 2, sx + 3, sy - 2], 1.6, { taper: "none", amp: 0 });
    }
  }
  // muzzle stub
  cel(box(138, -52, 18, 28, { r: 3 }), PAL.soot, { lw, rim: PAL.sky, rimW: 2.5 });
  // slide
  const slide = box(-162, -60, 302, 48, { r: 7, amp: 1.1 });
  cel(slide, PAL.white, { lw, d: 13, sh: PAL.cobalt, ht: 5, hv: 4.5 });
  inside(slide, () => {
    g.fillStyle = PAL.sun;
    g.fillRect(-170, -24, 320, 5);
    g.fillStyle = PAL.ink;
    g.fillRect(-170, -26, 320, 2);
  });
  if (!o.simple) {
    for (let i = 0; i < 7; i++) ink([-150 + i * 8, -54, -146 + i * 8, -30], 3, { taper: "end", amp: 0.3 });
    // ejection port with a round showing
    const port = box(-44, -54, 60, 20, { r: 4, amp: 0.6 });
    cel(port, PAL.soot, { lw: 2.6, hv: 0 });
    inside(port, () => {
      cel(box(-34, -50, 34, 11, { r: 3, amp: 0.3 }), PAL.sun, { lw: 2, d: 3, sh: PAL.pink, shA: 0.8, reg: true });
      cel(blob([0, -50, 10, -48, 14, -44.5, 10, -41, 0, -39], { amp: 0.2 }), PAL.orange, { lw: 2, reg: true });
    });
    glint(60, -50, 46, 0);
    glint(-80, -50, 16, 0);
    cel(box(118, -69, 13, 10, { amp: 0.4 }), PAL.soot, { lw: 2.4 });
    cel(box(-152, -70, 18, 11, { amp: 0.4 }), PAL.soot, { lw: 2.4 });
    // maker's stamp
    g.save();
    g.globalAlpha = 0.75;
    g.strokeStyle = PAL.cobalt;
    g.lineWidth = 1.8;
    g.stroke(oval(96, -40, 11, 8, { amp: 0.3 }));
    ink([90, -38, 94, -44, 97, -37, 101, -44], 1.6, { col: PAL.cobalt, taper: "none", amp: 0 });
    g.restore();
  }
  if (o.drum) kettleDrum(88, 84, 58);
  else if (!o.simple) cel(box(-190, 150, 86, 13, { r: 3 }), PAL.soot, { lw: 3 });
  if (o.coil) teslaCoil(156, -38);
}

/** Kettle Drum magazine: a copper drum slung under the frame. */
export function kettleDrum(x: number, y: number, r: number): void {
  cel(box(x - 26, y - r - 12, 52, 22, { r: 3 }), PAL.soot, { lw: 3.4, rim: PAL.sky, rimW: 2.5 });
  const d = oval(x, y, r, r, { n: 12, amp: 1.3 });
  cel(d, PAL.sun, { lw: 4.2, d: 15, sh: PAL.pink, shA: 0.85, rim: PAL.white, rimW: 3.5, hv: 4.5 });
  inside(d, () => {
    g.fillStyle = dots(PAL.orange, 6, 0.3);
    g.fill(oval(x + r * 0.3, y + r * 0.35, r * 0.9, r * 0.8, { amp: 0 }));
  });
  // tension lugs
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    g.save();
    g.translate(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
    g.rotate(a);
    cel(box(-7, -4.5, 14, 9, { r: 2, amp: 0.3 }), PAL.white, { lw: 2.2, hv: 1 });
    g.restore();
  }
  const skin = oval(x, y, r * 0.56, r * 0.56, { n: 10, amp: 1 });
  cel(skin, PAL.paper, { lw: 3, d: 7, sh: PAL.orange, ht: 4 });
  // spiral of rounds
  for (let i = 0; i < 9; i++) {
    const a = i * 0.72 + 0.4;
    const rr = r * (0.12 + i * 0.043);
    cel(oval(x + Math.cos(a) * rr, y + Math.sin(a) * rr, 3.6, 3.6, { amp: 0.2 }), PAL.orange, { lw: 1.5, hv: 0, reg: true });
  }
  // wind-up key
  cel(oval(x, y, 6, 6, { amp: 0.3 }), PAL.soot, { lw: 2.4 });
  glint(x - r * 0.52, y - r * 0.6, r * 0.34, -0.75);
}

/** A jagged electric arc between two points, re-rolled with the line boil. */
export function arc(x0: number, y0: number, x1: number, y1: number, seed: number, w = 5, col = PAL.pink): void {
  const p: number[] = [x0, y0];
  const n = 5;
  const len = Math.hypot(x1 - x0, y1 - y0);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const k = (h(seed + i * 7.1 + BOIL * 13.3) - 0.5) * len * 0.34;
    p.push(x0 + (x1 - x0) * t - ((y1 - y0) / len) * k, y0 + (y1 - y0) * t + ((x1 - x0) / len) * k);
  }
  p.push(x1, y1);
  const path = blob(p, { sharp: true, open: true, amp: 0 });
  g.lineJoin = "miter";
  g.lineCap = "round";
  g.strokeStyle = PAL.ink;
  g.lineWidth = w + 4;
  g.stroke(path);
  g.strokeStyle = col;
  g.lineWidth = w;
  g.stroke(path);
  g.strokeStyle = PAL.white;
  g.lineWidth = w * 0.35;
  g.stroke(path);
  g.lineJoin = "round";
}

/** Tesla Coil muzzle: stacked windings, a top-load ball, live arcs. */
export function teslaCoil(x: number, y: number): void {
  cel(box(x, y - 20, 16, 40, { r: 3 }), PAL.soot, { lw: 3.4, rim: PAL.sky, rimW: 2.5 });
  cel(box(x + 14, y - 5, 92, 10, { amp: 0.5 }), PAL.white, { lw: 2.6, d: 4, ht: 4 });
  for (let i = 0; i < 6; i++) {
    const w = oval(x + 26 + i * 12, y, 7.5, 23 - i * 1.6, { amp: 0.7, seed: i + 3 });
    cel(w, PAL.mint, { lw: 3.2, d: 6, sh: PAL.cobalt, shA: 0.6, rim: PAL.white, rimW: 2, hv: 2.4 });
  }
  const ball = oval(x + 116, y, 20, 20, { n: 10, amp: 0.9 });
  cel(ball, PAL.white, { lw: 3.8, d: 8, sh: PAL.cobalt, ht: 4, hv: 3.4 });
  glint(x + 109, y - 9, 10, -0.7, PAL.mintPale);
  // arcs
  const bx = x + 116;
  for (let i = 0; i < 3; i++) {
    const a = -1.1 + i * 0.95 + Math.sin(T * 2 + i) * 0.25;
    const r = 52 + h(i + BOIL * 3.1) * 26;
    arc(bx + Math.cos(a) * 20, y + Math.sin(a) * 20, bx + Math.cos(a) * r, y + Math.sin(a) * r, i * 11 + 2, 4.5, i === 1 ? PAL.mint : PAL.pink);
    cel(star(bx + Math.cos(a) * r, y + Math.sin(a) * r, 9, 3.5, 4, { rot: T * 3 + i, amp: 0.4, seed: i }), PAL.white, { lw: 2, hv: 1 });
  }
  arc(x + 30, y - 24, x + 70, y - 30, 40, 3, PAL.mint);
}

export const SLOTS = ["barrel", "action", "magazine", "round", "muzzle", "sight", "grip", "charm"] as const;
export type Slot = (typeof SLOTS)[number];

/** Slot pictograms, drawn with the brush in a ±12 box. */
export function slotIcon(slot: Slot, col: string = PAL.ink): void {
  const s = (p: number[], w = 3.4, taper: "both" | "end" | "start" | "none" = "none"): void => ink(p, w, { col, taper, amp: 0.4 });
  switch (slot) {
    case "barrel":
      s([-12, -4, 11, -4]);
      s([-12, 4, 11, 4]);
      s([11, -6, 11, 6], 4);
      s([-12, -4, -12, 4]);
      s([-5, 0, 4, 0], 2.4, "both");
      break;
    case "action":
      g.strokeStyle = col;
      g.lineWidth = 3.4;
      g.stroke(star(0, 0, 11, 7.5, 7, { amp: 0.3, seed: 3 }));
      g.fillStyle = col;
      g.fill(oval(0, 0, 2.8, 2.8, { amp: 0 }));
      break;
    case "magazine":
      s([-6, -11, 6, -11, 9, 10, -3, 11, -6, -11], 3.2);
      s([-3, -5, 5, -5], 2.4);
      s([-2, 0, 6, 0], 2.4);
      s([-1, 5, 7, 5], 2.4);
      break;
    case "round":
      s([-5, 11, -5, -3, 0, -12, 5, -3, 5, 11, -5, 11], 3.2);
      s([-5, 5, 5, 5], 2.4);
      break;
    case "muzzle":
      s([-12, -3, -4, -3]);
      s([-12, 3, -4, 3]);
      s([0, 0, 12, 0], 3.4, "end");
      s([-1, -5, 8, -11], 3.2, "end");
      s([-1, 5, 8, 11], 3.2, "end");
      break;
    case "sight":
      g.strokeStyle = col;
      g.lineWidth = 3.2;
      g.stroke(oval(0, 0, 8.5, 8.5, { amp: 0.4, seed: 2 }));
      s([0, -13, 0, -5], 3, "start");
      s([0, 13, 0, 5], 3, "start");
      s([-13, 0, -5, 0], 3, "start");
      s([13, 0, 5, 0], 3, "start");
      break;
    case "grip":
      s([-7, -11, 8, -11, 5, -2, 3, 11, -9, 10, -6, -1, -7, -11], 3.2);
      s([-2, -4, 2, -4], 2.2);
      s([-3, 1, 1, 1], 2.2);
      s([-4, 6, 0, 6], 2.2);
      break;
    case "charm":
      s([0, -13, 1, -6], 2.6);
      g.strokeStyle = col;
      g.lineWidth = 3.2;
      g.lineJoin = "round";
      g.stroke(star(0, 3, 10.5, 4.6, 5, { rot: -Math.PI / 2, amp: 0.3, seed: 4 }));
      break;
  }
}

// --- part-card art, each in a ~±50 box ----------------------------------------------------------

export function artRocketRack(): void {
  // pod
  const pod = box(-44, -30, 70, 60, { r: 8, amp: 1 });
  cel(pod, PAL.cobalt, { lw: 3.6, d: 10, sh: PAL.ink, shA: 0.5, rim: PAL.sky, rimW: 3, hv: 3.4 });
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 2; i++) {
      const cx = 6;
      const cy = -15 + j * 30;
      const ox = -22 + i * 0;
      if (i === 0) {
        cel(box(ox - 12, cy - 9, 40, 18, { r: 4, amp: 0.5 }), PAL.soot, { lw: 2.4, hv: 0 });
      } else {
        // rocket nose poking out
        const k = j === 0 ? 14 : 0;
        cel(blob([cx - 6 + k, cy - 8, cx + 20 + k, cy - 8, cx + 36 + k, cy, cx + 20 + k, cy + 8, cx - 6 + k, cy + 8], { amp: 0.5 }), PAL.white, { lw: 2.8, d: 5, sh: PAL.cobalt, ht: 4 });
        cel(blob([cx + 18 + k, cy - 8, cx + 36 + k, cy, cx + 18 + k, cy + 8], { amp: 0.4 }), PAL.pink, { lw: 2.8, d: 3, sh: PAL.red, shA: 0.6 });
        if (j === 0) {
          ink([cx - 10, cy, cx - 34, cy - 2], 7, { taper: "end", col: PAL.sun, amp: 0.4 });
          ink([cx - 8, cy + 1, cx - 24, cy + 2], 3, { taper: "end", col: PAL.white, amp: 0.2 });
        }
      }
    }
  cel(box(-50, -8, 10, 16, { r: 2 }), PAL.sun, { lw: 2.4, d: 3, sh: PAL.pink, shA: 0.8 });
  glint(-24, -24, 14, 0);
}

export function artBuckmaw(): void {
  // flared scatter barrel with teeth
  const b = blob([-50, -12, -6, -14, 22, -30, 44, -34, 48, 0, 44, 34, 22, 30, -6, 14, -50, 12], { amp: 1 });
  cel(b, PAL.sun, { lw: 3.6, d: 10, sh: PAL.pink, shA: 0.85, rim: PAL.white, rimW: 3, hv: 3.4 });
  const maw = oval(40, 0, 9, 27, { amp: 0.8 });
  cel(maw, PAL.soot, { lw: 3, hv: 0 });
  inside(maw, () => {
    g.fillStyle = PAL.white;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.moveTo(30, -22 + i * 13);
      g.lineTo(44, -17 + i * 13);
      g.lineTo(30, -11 + i * 13);
      g.fill();
    }
  });
  cel(box(-34, -16, 9, 32, { r: 2 }), PAL.soot, { lw: 2.4 });
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 0.32;
    cel(oval(66 + Math.cos(a) * 8 + (i % 2) * 8, Math.sin(a) * 60, 4.5, 4.5, { amp: 0.3 }), PAL.orange, { lw: 2, hv: 1 });
  }
  glint(-10, -8, 20, -0.15);
}

export function artHookbore(): void {
  cel(box(-52, -10, 50, 20, { r: 3 }), PAL.white, { lw: 3.4, d: 6, sh: PAL.cobalt, ht: 4, hv: 3 });
  cel(box(-40, -14, 9, 28, { r: 2 }), PAL.soot, { lw: 2.4 });
  // ring blade
  const p: number[] = [];
  const n = 9;
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 + T * 0.8;
    const r = i % 2 ? 26 : 38;
    p.push(26 + Math.cos(a + (i % 2 ? 0.2 : 0)) * r, Math.sin(a + (i % 2 ? 0.2 : 0)) * r);
  }
  const ring = blob(p, { sharp: true, amp: 0.6, seed: 9 });
  cel(ring, PAL.mint, { lw: 3.4, d: 8, sh: PAL.cobalt, shA: 0.6, rim: PAL.white, rimW: 2.5, hv: 3 });
  cel(oval(26, 0, 14, 14, { amp: 0.6 }), PAL.paper, { lw: 3, hv: 0 });
  ink([56, -40, 72, -30, 78, -12], 3, { taper: "end" });
  ink([-4, 40, 12, 50, 30, 50], 3, { taper: "start" });
}
