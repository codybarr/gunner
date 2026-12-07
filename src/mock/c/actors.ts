// Style mock C: the cast (hero, soot horde) and combat effects, top-down three-quarter view.
import { PAL, T, blob, box, cel, dots, g, glint, h, ink, inside, oval, star, text } from "./ink.ts";

function groundShadow(rx: number, ry: number, y = 3): void {
  g.save();
  g.globalAlpha = 0.5;
  g.fillStyle = dots(PAL.ink, 5, 0.4);
  g.fill(oval(3, y, rx, ry, { amp: 0 }));
  g.restore();
}

const MUZ = { x: 76, y: -4 };
const SHOULDER = { x: 8, y: -45 };

/** World position of the hero's muzzle for a given aim. */
export function heroMuzzle(x: number, y: number, s: number, aim: number): [number, number] {
  const f = Math.cos(aim) >= 0 ? 1 : -1;
  const la = f > 0 ? aim : Math.PI - aim;
  const lx = SHOULDER.x + MUZ.x * Math.cos(la) - MUZ.y * Math.sin(la);
  const ly = SHOULDER.y + MUZ.x * Math.sin(la) + MUZ.y * Math.cos(la);
  return [x + lx * s * f, y + ly * s];
}

/** The plain starter pistol as held: +x is the muzzle. */
function heldPistol(): void {
  // grip
  cel(blob([29, 2, 39, 2, 37, 17, 28, 16], { sharp: true, amp: 0.4 }), PAL.soot, { lw: 2.2, hv: 1.2 });
  // trigger guard
  ink([40, 4, 44, 11, 50, 4], 2.2, { taper: "none", amp: 0.2 });
  // slide
  const sl = box(27, -10, 44, 12, { r: 2, amp: 0.4 });
  cel(sl, PAL.white, { lw: 2.4, d: 4, ht: 3, sh: PAL.cobalt, hv: 1.6 });
  inside(sl, () => {
    g.fillStyle = PAL.sun;
    g.fillRect(27, -1.5, 44, 2.2);
  });
  for (let i = 0; i < 3; i++) ink([31 + i * 3.4, -8, 31.6 + i * 3.4, -3], 1.4, { taper: "none", amp: 0 });
  // muzzle and sights
  cel(box(70, -8, 6, 8, { amp: 0.3 }), PAL.soot, { lw: 1.8, hv: 0.8 });
  cel(box(64, -13, 4, 4, { amp: 0.2 }), PAL.soot, { lw: 1.4, hv: 0 });
  glint(44, -7.4, 9, 0);
}

export function hero(x: number, y: number, s: number, aim: number, o: { recoil?: number; walk?: number } = {}): void {
  const f = Math.cos(aim) >= 0 ? 1 : -1;
  const la = f > 0 ? aim : Math.PI - aim;
  const wk = o.walk ?? 1;
  const bob = Math.sin(T * 9) * 2 * wk;
  const st = Math.sin(T * 9) * wk;
  g.save();
  g.translate(x, y);
  g.scale(s * f, s);
  groundShadow(38, 12);

  // scarf tails, whipping behind
  const w1 = Math.sin(T * 7) * 5;
  const w2 = Math.cos(T * 5.3) * 7;
  cel(blob([-6, -60 + bob, -30, -70 + bob + w1, -56, -60 + w2, -78, -70 + w1, -66, -50 + w2, -34, -54 + bob + w1, -8, -47 + bob], { amp: 0.8 }), PAL.pink, { lw: 2.6, d: 5, sh: PAL.cobalt, shA: 0.45 });
  cel(blob([-8, -52 + bob, -28, -50 + bob - w1, -48, -38 - w2, -56, -42 - w1 * 0.5, -40, -30 - w2, -24, -40 + bob - w1], { amp: 0.8 }), PAL.pink, { lw: 2.4, d: 4, sh: PAL.cobalt, shA: 0.45 });

  // boots
  const boot = (bx: number, by: number, lift: number): void => {
    const b = oval(bx, by - lift, 12, 8.5, { amp: 0.6 });
    cel(b, PAL.soot, { lw: 2.6, rim: PAL.sky, rimW: 2 });
    cel(box(bx - 9, by - lift - 10, 16, 5, { amp: 0.4 }), PAL.sun, { lw: 2, hv: 0.6 });
  };
  boot(-11, -5, Math.max(0, st) * 5);
  boot(13, -4, Math.max(0, -st) * 5);

  // coat: flared, with a notched hem
  const coat = blob([-19, -55 + bob, 0, -59 + bob, 20, -55 + bob, 25, -36 + bob, 32, -13, 18, -9, 10, -17, 2, -10, -12, -9, -16, -16, -30, -12, -25, -36 + bob], { amp: 0.9 });
  cel(coat, PAL.cobalt, { lw: 3, d: 10, sh: PAL.ink, shA: 0.5, rim: PAL.sky, rimW: 2.6, hv: 2.4 });
  inside(coat, () => {
    g.fillStyle = PAL.sun;
    g.fillRect(-32, -34 + bob, 70, 6);
    g.fillStyle = PAL.ink;
    g.fillRect(-32, -35.2 + bob, 70, 1.8);
    g.fillRect(-32, -28.4 + bob, 70, 1.8);
    g.fillStyle = PAL.white;
    g.fillRect(0, -35 + bob, 8, 8);
  });
  ink([4, -56 + bob, 6, -44 + bob, 3, -36 + bob], 2, { taper: "end" });
  ink([2, -26 + bob, 4, -18, 2, -11], 1.8, { taper: "end" });
  // pocket of spare rounds
  for (let i = 0; i < 3; i++) cel(box(-18 + i * 5, -27 + bob, 3.6, 8, { amp: 0.2 }), PAL.sun, { lw: 1.3, hv: 0 });

  // head
  const head = oval(4, -74 + bob, 22, 20, { amp: 0.8 });
  // hair behind
  cel(blob([-12, -92 + bob, -22, -78 + bob, -24, -62 + bob, -14, -54 + bob, -6, -60 + bob, -10, -74 + bob], { amp: 0.8 }), PAL.mint, { lw: 2.6, d: 5, sh: PAL.cobalt, shA: 0.5 });
  cel(head, PAL.skin, { lw: 2.8, d: 6, sh: PAL.pink, shA: 0.55 });
  // scarf wrap over the chin
  cel(blob([-14, -62 + bob, 2, -56 + bob, 22, -62 + bob, 22, -52 + bob, 4, -45 + bob, -15, -51 + bob], { amp: 0.8 }), PAL.pink, { lw: 2.6, d: 4, sh: PAL.cobalt, shA: 0.45 });
  // face
  g.fillStyle = PAL.blush;
  g.fill(oval(6, -67 + bob, 4.5, 2.6, { amp: 0 }));
  const eye = (ex: number, ey: number, r: number): void => {
    g.fillStyle = PAL.ink;
    g.fill(oval(ex, ey, r * 0.72, r, { amp: 0.3 }));
    g.fillStyle = PAL.white;
    g.beginPath();
    g.arc(ex - r * 0.2, ey - r * 0.4, r * 0.32, 0, 7);
    g.fill();
  };
  eye(11, -74 + bob, 6.4);
  eye(22, -73 + bob, 5.2);
  ink([5, -84 + bob, 11, -85.5 + bob, 16, -82.5 + bob], 2.4, { taper: "start" });
  ink([19, -82 + bob, 23, -83 + bob, 26, -80 + bob], 2, { taper: "end" });
  // fringe
  cel(blob([-10, -90 + bob, 6, -93 + bob, 22, -88 + bob, 16, -84 + bob, 10, -88 + bob, 4, -81 + bob, -2, -87 + bob, -8, -80 + bob], { sharp: true, amp: 0.5 }), PAL.mint, { lw: 2.2, hv: 0.8 });

  // hat: wide brim, dented crown, goggles pushed up
  g.save();
  g.translate(2, -92 + bob);
  g.rotate(-0.14);
  cel(oval(0, 0, 38, 11.5, { amp: 0.8 }), PAL.sun, { lw: 3, d: 5, sh: PAL.pink, shA: 0.75, hv: 2.2 });
  const crown = blob([-20, 0, -19, -18, -8, -27, 4, -22, 13, -26, 20, -14, 20, 0, 0, 4], { amp: 0.8 });
  cel(crown, PAL.sun, { lw: 2.8, d: 8, sh: PAL.pink, shA: 0.75, rim: PAL.white, rimW: 2 });
  inside(crown, () => {
    g.fillStyle = PAL.ink;
    g.fillRect(-24, -9, 50, 8);
  });
  const lens = (lx: number, ly: number): void => {
    cel(oval(lx, ly, 7, 6, { amp: 0.4 }), PAL.mint, { lw: 2.6, d: 3, sh: PAL.cobalt, shA: 0.6 });
    glint(lx - 1.5, ly - 1.5, 5, -0.7);
  };
  lens(-3, -6);
  lens(12, -5);
  g.restore();

  // gun arm
  g.save();
  g.translate(SHOULDER.x, SHOULDER.y + bob);
  g.rotate(la);
  g.translate(-(o.recoil ?? 0) * 7, 0);
  heldPistol();
  const sleeve = blob([-6, -8, 12, -8, 24, -5, 25, 5, 12, 8, -6, 8], { amp: 0.6 });
  cel(sleeve, PAL.cobalt, { lw: 2.6, d: 5, sh: PAL.ink, shA: 0.5, rim: PAL.sky, rimW: 2 });
  cel(box(21, -6.5, 5, 13, { amp: 0.4 }), PAL.white, { lw: 2, hv: 0.8 });
  cel(oval(32, 1, 7, 6.5, { amp: 0.5 }), PAL.skin, { lw: 2.4, d: 3, sh: PAL.pink, shA: 0.55 });
  g.restore();
  g.restore();
}

// --- the horde ---------------------------------------------------------------------------------

function sootEye(x: number, y: number, rx: number, ry: number, lookX: number, lookY: number, col = PAL.sun): void {
  const e = oval(x, y, rx, ry, { amp: 0.5 });
  cel(e, col, { lw: 2.4, d: ry * 0.35, sh: PAL.orange, shA: 0.9, hv: 1 });
  g.fillStyle = PAL.ink;
  g.fill(oval(x + lookX * rx * 0.35, y + lookY * ry * 0.3, rx * 0.36, ry * 0.46, { amp: 0.2 }));
  g.fillStyle = PAL.white;
  g.beginPath();
  g.arc(x + lookX * rx * 0.35 - rx * 0.2, y - ry * 0.3, Math.max(1.2, rx * 0.17), 0, 7);
  g.fill();
}

/** Smoke wisps curling off a soot body. */
function wisps(x: number, y: number, seed: number, n = 3, k = 1): void {
  for (let i = 0; i < n; i++) {
    const ph = T * 1.6 + seed + i * 2.1;
    const ox = (h(seed + i * 3.3) - 0.5) * 34 * k;
    const sw = Math.sin(ph) * 6 * k;
    ink([x + ox, y, x + ox + sw, y - 12 * k, x + ox - sw * 0.6, y - 24 * k, x + ox + sw * 0.8, y - 34 * k], 5 * k, { taper: "end", col: PAL.soot, amp: 0.6, seed: seed + i });
    g.fillStyle = PAL.soot;
    g.beginPath();
    g.arc(x + ox + sw * 0.8 + Math.cos(ph) * 3, y - 42 * k - ((T * 14 + i * 9) % 12), 2.2 * k, 0, 7);
    g.fill();
  }
}

export type FoeOpt = { dir?: number; hit?: boolean; mood?: number; rim?: string };

/** Drudge: the body of the horde. A chunky lump of soot with too much mouth. */
export function drudge(x: number, y: number, s: number, seed: number, o: FoeOpt = {}): void {
  const dir = o.dir ?? -1;
  const ph = T * 6 + seed * 1.7;
  const bob = Math.sin(ph) * 2.5;
  const sq = 1 + Math.sin(ph) * 0.035;
  const rim = o.rim ?? (seed % 2 ? PAL.mint : PAL.pink);
  const body = o.hit ? PAL.white : PAL.soot;
  g.save();
  g.translate(x, y);
  g.scale(s * dir, s);
  groundShadow(40, 13);
  wisps(-4, -62 + bob, seed, 3);
  // feet
  cel(oval(-15, -3 - Math.max(0, Math.sin(ph)) * 4, 11, 7, { amp: 0.5 }), PAL.soot, { lw: 2.6, rim, rimW: 2 });
  cel(oval(15, -3 - Math.max(0, -Math.sin(ph)) * 4, 11, 7, { amp: 0.5 }), PAL.soot, { lw: 2.6, rim, rimW: 2 });
  g.scale(1 / sq, sq);
  // back arm
  cel(blob([-30, -40 + bob, -46, -48 + bob * 2, -52, -38 + bob * 2, -42, -28 + bob], { amp: 1 }), body, { lw: 2.8, rim, rimW: 2.4 });
  const b = blob([-28, -6, -37, -28 + bob, -30, -52 + bob, -14, -66 + bob, -2, -62 + bob, 10, -69 + bob, 28, -54 + bob, 37, -30 + bob, 30, -7, 10, -2, -10, -2], { amp: 1.4, seed });
  cel(b, body, { lw: 3.4, d: 9, sh: PAL.ink, shA: 0.85, rim, rimW: 3.6, hv: 2.8 });
  // halftone belly light
  inside(b, () => {
    g.globalAlpha = 0.55;
    g.fillStyle = dots(rim, 5, 0.22);
    g.fill(oval(-12, -40 + bob, 16, 20, { amp: 0 }));
  });
  // mouth
  const open = 9 + (o.mood ?? h(seed) * 6) + Math.sin(ph * 0.5) * 2;
  const m = blob([-6, -24 + bob, 10, -27 + bob, 27, -22 + bob, 24, -22 + open + bob, 8, -17 + open + bob, -4, -20 + open + bob], { amp: 0.8, seed: seed + 3 });
  cel(m, PAL.pink, { lw: 2.6, d: 4, sh: PAL.red, shA: 0.7, hv: 1 });
  inside(m, () => {
    g.fillStyle = PAL.white;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.moveTo(-4 + i * 8, -28 + bob);
      g.lineTo(0 + i * 8, -18 + bob + (i % 2) * 2);
      g.lineTo(4 + i * 8, -28 + bob);
      g.fill();
    }
    g.fillRect(4, -14 + open + bob, 7, -6);
  });
  // eyes, mismatched
  const big = 9 + h(seed + 1) * 3;
  sootEye(1, -45 + bob, big * 0.86, big, 0.9, 0.2);
  sootEye(21, -43 + bob, 6.5, 7.5, 0.9, 0.2);
  ink([-10, -60 + bob, 2, -58 + bob, 12, -52 + bob], 4, { taper: "start" });
  ink([15, -51 + bob, 23, -54 + bob, 30, -53 + bob], 3.4, { taper: "end" });
  // front arm, reaching
  cel(blob([22, -34 + bob, 40, -40 - bob, 50, -34 - bob, 46, -26 - bob, 30, -24 + bob], { amp: 1 }), body, { lw: 2.8, rim, rimW: 2.4 });
  for (let i = 0; i < 3; i++) ink([46, -36 + i * 4 - bob, 54, -38 + i * 5 - bob], 3, { taper: "end", amp: 0.3 });
  g.restore();
}

/** Skitter: small, fast, comes in packs. One eye, all legs. */
export function skitter(x: number, y: number, s: number, seed: number, o: FoeOpt = {}): void {
  const dir = o.dir ?? -1;
  const ph = T * 18 + seed * 2.3;
  const rim = o.rim ?? PAL.mint;
  g.save();
  g.translate(x, y);
  g.scale(s * dir, s);
  groundShadow(20, 7);
  // speed lines
  for (let i = 0; i < 3; i++) ink([-22 - i * 4, -22 + i * 8, -52 - h(seed + i) * 20, -22 + i * 8], 2.6, { taper: "end", seed: seed + i, amp: 0.3 });
  for (let i = 0; i < 4; i++) {
    const a = Math.sin(ph + i * 1.6) * 7;
    const lx = -14 + i * 9;
    ink([lx, -12, lx + (i < 2 ? -7 : 7) + a * 0.4, -6, lx + (i < 2 ? -9 : 10) + a, 1], 4, { taper: "end", amp: 0.3 });
  }
  const p: number[] = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r = i % 2 ? 15 : 22 + h(seed + i) * 5;
    p.push(Math.cos(a) * r * 1.1, -20 + Math.sin(a) * r * 0.9 + Math.sin(ph) * 1.5);
  }
  const b = blob(p, { amp: 1, seed });
  cel(b, o.hit ? PAL.white : PAL.soot, { lw: 2.8, d: 5, sh: PAL.ink, shA: 0.85, rim, rimW: 2.6, hv: 2 });
  sootEye(6, -22, 8, 9, 0.9, 0.1, PAL.sun);
  ink([-2, -33, 8, -32, 15, -27], 3, { taper: "start" });
  const m = blob([6, -10, 17, -12, 15, -6, 8, -5], { amp: 0.4 });
  cel(m, PAL.pink, { lw: 1.8, hv: 0 });
  g.restore();
}

/** Ramhorn: breaks your line. `wind` 0..1 is the wind-up pose (head down, hoof scraping). */
export function ramhorn(x: number, y: number, s: number, seed: number, o: FoeOpt & { wind?: number } = {}): void {
  const dir = o.dir ?? -1;
  const wind = o.wind ?? 0;
  const ph = T * 5 + seed;
  const bob = Math.sin(ph) * 2;
  const shake = wind * Math.sin(T * 40) * 1.6;
  const rim = PAL.pink;
  g.save();
  g.translate(x + shake, y);
  g.scale(s * dir, s);
  groundShadow(70, 20, 4);
  wisps(-40, -92, seed, 4, 1.4);
  // hind legs
  cel(blob([-56, -26, -62, -2, -40, 0, -36, -24], { amp: 1 }), PAL.soot, { lw: 3, rim, rimW: 2.4 });
  cel(box(-64, -8, 28, 10, { r: 3 }), PAL.white, { lw: 2.6, d: 4, ht: 4 });
  // scraping fore hoof
  const scr = wind * Math.sin(T * 16) * 9;
  cel(blob([14, -30, 8 + scr, -2, 30 + scr, 0, 34, -26], { amp: 1 }), PAL.soot, { lw: 3, rim, rimW: 2.4 });
  cel(box(6 + scr, -8, 28, 10, { r: 3 }), PAL.white, { lw: 2.6, d: 4, ht: 4 });
  // body: a hunched boulder with a furnace hump
  const b = blob([-70, -30, -74, -62 + bob, -56, -92 + bob, -26, -104 + bob, 6, -96 + bob, 30, -78 + bob, 44, -50, 36, -24, 0, -16, -40, -16], { amp: 1.6, seed });
  cel(b, PAL.soot, { lw: 4, d: 14, sh: PAL.ink, shA: 0.85, rim, rimW: 4.5, hv: 3.4 });
  inside(b, () => {
    g.globalAlpha = 0.6;
    g.fillStyle = dots(rim, 6, 0.24);
    g.fill(oval(-40, -70 + bob, 26, 22, { amp: 0 }));
  });
  // back plates
  for (let i = 0; i < 4; i++) {
    const px = -62 + i * 20;
    const py = -86 - Math.sin((i + 0.6) * 0.9) * 16 + bob;
    cel(blob([px - 8, py + 6, px + 2, py - 16, px + 10, py + 5], { sharp: true, amp: 0.8 }), PAL.sun, { lw: 2.6, d: 4, sh: PAL.pink, shA: 0.8 });
  }
  // head, lowered as it winds up
  g.save();
  g.translate(34, -52 + bob);
  g.rotate(0.15 + wind * 0.5);
  const hd = blob([-18, -24, 8, -30, 34, -18, 44, 4, 34, 22, 6, 26, -16, 16], { amp: 1.2, seed: seed + 5 });
  // far horn
  cel(blob([10, -24, 20, -52, 46, -62, 62, -48, 50, -46, 38, -40, 30, -22], { amp: 1 }), PAL.paper2, { lw: 3, d: 6, sh: PAL.cobalt, shA: 0.5 });
  cel(hd, PAL.soot, { lw: 3.6, d: 9, sh: PAL.ink, shA: 0.85, rim, rimW: 3.6, hv: 3 });
  // snout
  const sn = blob([24, 0, 46, -2, 52, 12, 42, 24, 22, 20], { amp: 1 });
  cel(sn, PAL.pink, { lw: 2.8, d: 5, sh: PAL.red, shA: 0.6 });
  g.fillStyle = PAL.ink;
  g.fill(oval(40, 6, 3, 4.4, { amp: 0.3 }));
  g.fill(oval(47, 10, 2.6, 4, { amp: 0.3 }));
  // nose ring
  g.strokeStyle = PAL.ink;
  g.lineWidth = 5.5;
  g.beginPath();
  g.arc(44, 24, 8, 0.2, Math.PI - 0.2);
  g.stroke();
  g.strokeStyle = PAL.sun;
  g.lineWidth = 2.6;
  g.stroke();
  // eye, glaring
  sootEye(14, -6, 9, 8, 0.9, 0.5, wind > 0.3 ? PAL.white : PAL.sun);
  ink([0, -20, 14, -17, 28, -8], 6, { taper: "start" });
  // near horn: fat, striped
  const horn = blob([-8, -18, -10, -46, 14, -70, 44, -74, 60, -58, 44, -58, 28, -50, 18, -34, 14, -16], { amp: 1 });
  cel(horn, PAL.white, { lw: 3.4, d: 8, sh: PAL.cobalt, ht: 4, hv: 2.6 });
  inside(horn, () => {
    g.strokeStyle = PAL.pink;
    g.lineWidth = 5;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.moveTo(-14 + i * 16, -24 - i * 14);
      g.lineTo(18 + i * 16, -30 - i * 10);
      g.stroke();
    }
  });
  glint(8, -52, 12, -0.9);
  g.restore();
  // snort
  if (wind > 0) {
    for (let i = 0; i < 2; i++) {
      const k = (T * 1.4 + i * 0.5) % 1;
      puff(76 + k * 34, -38 + wind * 26 + i * 8 - k * 10, 6 + k * 9, seed + i, 1 - k);
    }
  }
  g.restore();
}

// --- effects -----------------------------------------------------------------------------------

export function puff(x: number, y: number, r: number, seed: number, alpha = 1): void {
  const p: number[] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const rr = r * (0.8 + h(seed + i * 2.3) * 0.45);
    p.push(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.85);
  }
  g.save();
  g.globalAlpha = alpha;
  cel(blob(p, { amp: 0.6, seed }), PAL.white, { lw: 2.2, d: r * 0.3, ht: 4, sh: PAL.cobalt, hv: 1.2 });
  g.restore();
}

export function muzzleFlash(x: number, y: number, ang: number, r: number, seed: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  const sh = (k: number): Path2D => blob([0, -r * 0.2 * k, r * 0.5 * k, -r * 0.75 * k, r * 0.62 * k, -r * 0.2 * k, r * 1.9 * k, 0, r * 0.62 * k, r * 0.2 * k, r * 0.5 * k, r * 0.75 * k, 0, r * 0.2 * k], { sharp: true, amp: r * 0.07, seed });
  g.save();
  g.translate(4, 3);
  g.fillStyle = PAL.pink;
  g.fill(sh(1.08));
  g.restore();
  cel(sh(1), PAL.sun, { lw: 2.8, hv: 1.6 });
  g.fillStyle = PAL.white;
  g.fill(sh(0.55));
  for (let i = 0; i < 5; i++) {
    const a = (h(seed + i * 3.1) - 0.5) * 1.5;
    ink([Math.cos(a) * r * 1.2, Math.sin(a) * r * 1.2, Math.cos(a) * r * (1.7 + h(seed + i) * 0.7), Math.sin(a) * r * (1.7 + h(seed + i) * 0.7)], 2.6, { taper: "end", amp: 0 });
  }
  g.restore();
}

export function bullet(x: number, y: number, ang: number, len = 30): void {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  ink([-len * 2.6, 0, -len, 0, 0, 0], 9, { taper: "start", col: PAL.pink, amp: 0.4, min: 0 });
  ink([-len * 2, -1, -len * 0.6, -1, 0, -1], 6, { taper: "start", col: PAL.sun, amp: 0.4, min: 0 });
  ink([-len * 2.4, -9, -len * 1.2, -9], 1.8, { taper: "both", amp: 0 });
  ink([-len * 2.9, 8, -len * 1.6, 8], 1.8, { taper: "both", amp: 0 });
  const b = blob([-10, -5, 4, -5, 12, 0, 4, 5, -10, 5], { amp: 0.3 });
  cel(b, PAL.sun, { lw: 2.4, hv: 1.4, reg: true });
  g.fillStyle = PAL.white;
  g.fill(oval(0, -1, 6, 2, { amp: 0 }));
  g.restore();
}

export function impact(x: number, y: number, r: number, seed: number, col = PAL.sun): void {
  g.save();
  g.translate(4, 4);
  g.fillStyle = PAL.pink;
  g.fill(star(x, y, r * 1.05, r * 0.5, 8, { seed, rot: 0.2 }));
  g.restore();
  cel(star(x, y, r, r * 0.45, 8, { seed, rot: 0.2 }), col, { lw: 3, hv: 2 });
  g.fillStyle = PAL.white;
  g.fill(star(x, y, r * 0.55, r * 0.22, 8, { seed: seed + 1, rot: 0.2 }));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + h(seed + i) * 0.4;
    const r0 = r * 1.15;
    const r1 = r * (1.5 + h(seed + i * 3) * 0.6);
    ink([x + Math.cos(a) * r0, y + Math.sin(a) * r0, x + Math.cos(a) * r1, y + Math.sin(a) * r1], 3, { taper: "end", amp: 0 });
  }
}

export function casing(x: number, y: number, rot: number, s = 1): void {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(s, s);
  const b = box(-7, -3.2, 14, 6.4, { r: 1.5, amp: 0.2 });
  cel(b, PAL.sun, { lw: 1.8, d: 2.4, sh: PAL.pink, shA: 0.8, hv: 0.9 });
  g.fillStyle = PAL.ink;
  g.fillRect(4.6, -3.2, 1.3, 6.4);
  g.fillStyle = PAL.white;
  g.fillRect(-5, -2.2, 7, 1.2);
  g.restore();
}

/** A comic sound word on a burst. */
export function sfx(word: string, x: number, y: number, size: number, rot: number, col: string, burst: string | null, seed: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  if (burst) {
    const w = size * word.length * 0.52;
    const st = (k: number): Path2D => {
      const p: number[] = [];
      const n = 11;
      for (let i = 0; i < n * 2; i++) {
        const a = (i / (n * 2)) * Math.PI * 2;
        const r = i % 2 ? 0.72 : 1 + h(seed + i) * 0.3;
        p.push(Math.cos(a) * w * r * k, -size * 0.45 + Math.sin(a) * size * 1.25 * r * k);
      }
      return blob(p, { sharp: true, amp: 1.5, seed });
    };
    cel(st(1), burst, { lw: 3, hv: 3, d: size * 0.28, ht: 5, sh: PAL.pink });
  }
  text(word, 0, 0, size, { col, out: PAL.ink, ow: size * 0.09, w: 0.24, align: "center", skew: 0.2, jit: 1, sh: PAL.ink, seed, gloss: PAL.white });
  g.restore();
}
