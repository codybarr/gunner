// Style mock B: the hero and the soot horde, three-quarter top-down. Bodies flip, never rotate; only the gun rotates.
import { P, TAU, blob, cel, oval, poly, star, taper, type Ctx, type Pt } from "./kit";

const SHADOW = "rgba(10,4,26,0.62)";
const SOOT_INK = "#0a0416";

/** The starter pistol seen from above, muzzle along +x. */
export function pistolTop(c: Ctx): void {
  cel(c, poly([[26, -4.5], [47, -4], [47, 4], [26, 4.5]]), { base: P.steel, shade: P.deep, sd: 3, hi: P.steelHi, hw: 1.5, lw: 2.2 });
  cel(c, poly([[-9, -7.5], [30, -6.5], [32, 0], [30, 6.5], [-9, 7.5], [-12, 0]]), { base: P.brass, shade: P.brassShade, sd: 5, hi: P.brassHi, hw: 2, lw: 2.4 });
  c.fillStyle = P.ink; c.fillRect(6, -2.2, 13, 4.4);
  c.fillStyle = P.brassHi; c.fillRect(-4, -5, 8, 1.8);
}

/** The gunsmith: acid jacket, magenta scarf, indigo spikes, brass goggles. Feet at (x,y). Returns the muzzle point. */
export function hero(c: Ctx, x: number, y: number, aim: number, t: number, s = 1.2, recoil = 0): Pt {
  const face = Math.cos(aim) >= 0 ? 1 : -1;
  const bob = Math.sin(t * 6) * 1.6;
  c.save();
  c.translate(x, y); c.scale(s, s);
  c.fillStyle = SHADOW; c.fill(oval(0, 3, 42, 13));

  // scarf: two tails streaming behind
  const sx = -face, w1 = Math.sin(t * 5) * 7, w2 = Math.cos(t * 4.2) * 8;
  const tail = (dy: number, len: number, w: number): void => {
    const sc: Pt[] = [[sx * 4, -82 + bob], [sx * 36 * len, -96 + w1 + dy + bob], [sx * 74 * len, -78 + w2 + dy], [sx * 108 * len, -94 + w1 + dy * 2], [sx * 140 * len, -76 + w2 + dy * 2]];
    taper(c, sc, w + 8, P.ink, 0.04, 0.55);
    taper(c, sc, w, P.magenta, 0.04, 0.55);
    taper(c, sc.map(([a, b]) => [a, b - w * 0.22] as Pt), w * 0.28, P.pink, 0.15, 0.6);
    taper(c, sc.map(([a, b]) => [a, b + w * 0.3] as Pt), w * 0.3, "#b0146a", 0.1, 0.5);
  };
  tail(14, 0.72, 16); tail(0, 1, 21);

  // boots and legs
  for (const [bx, by] of [[-15, -4], [15, -1]] as Pt[])
    cel(c, oval(bx + face * 4, by, 15, 9.5), { base: "#33208f", shade: P.night, sd: 4, hi: P.steelHi, hw: 2.4, rim: P.cyan, rimDir: [face, 0.4], rw: 2.2, lw: 2.6 });
  cel(c, poly([[-21, -44], [21, -44], [25, -9], [7, -9], [0, -27], [-7, -9], [-25, -9]]), { base: "#4a30c0", shade: "#24115c", sd: 8, lw: 2.6 });

  // off arm
  const sh: Pt = [-face * 19, -72 + bob];
  c.lineCap = "round"; c.lineJoin = "round";
  const arm = (a: Pt, b: Pt, m: Pt): void => {
    const p = new Path2D(); p.moveTo(a[0], a[1]); p.quadraticCurveTo(m[0], m[1], b[0], b[1]);
    c.strokeStyle = P.ink; c.lineWidth = 19; c.stroke(p);
    c.strokeStyle = "#d98a12"; c.lineWidth = 13; c.stroke(p);
    c.save(); c.translate(-1.5, -2); c.strokeStyle = P.acid; c.lineWidth = 9; c.stroke(p); c.restore();
  };
  arm(sh, [-face * 26, -44 + bob], [-face * 32, -60 + bob]);
  cel(c, oval(-face * 26, -42 + bob, 8.5, 8), { base: "#33208f", shade: P.night, sd: 3, hi: P.steelHi, hw: 2, lw: 2.4 });

  // jacket
  const coat = poly([[-23, -88 + bob], [23, -88 + bob], [33, -58 + bob], [43, -30], [22, -24], [5, -35], [-13, -24], [-40, -33], [-31, -58 + bob]]);
  cel(c, coat, { base: P.acid, shade: "#e39a14", sd: 10, hi: P.white, hw: 2.5, rim: P.cyan, rimDir: [face, 0.25], rw: 3, lw: 3.2 }, (k) => {
    k.fillStyle = "#33208f"; k.fill(poly([[-12, -90 + bob], [12, -90 + bob], [3, -66 + bob], [-3, -66 + bob]])); // collar gap
    taper(k, [[0, -66 + bob], [2, -50], [4, -34]], 3, P.ink, 0.1, 0.4);
    k.fillStyle = P.ink; k.fill(poly([[-34, -50 + bob], [36, -47 + bob], [37, -40 + bob], [-35, -43 + bob]])); // belt
    k.fillStyle = P.brass; k.fill(poly([[-5, -51 + bob], [7, -50 + bob], [7, -40 + bob], [-5, -41 + bob]]));
    // bandolier with brass rounds
    k.fillStyle = "#33208f"; k.fill(poly([[-face * 26, -90 + bob], [-face * 14, -90 + bob], [face * 34, -52 + bob], [face * 30, -44 + bob]]));
    k.fillStyle = P.brass;
    for (let i = 0; i < 4; i++) { const u = 0.2 + i * 0.2; k.fillRect(-face * 20 + face * 52 * u - 2.5, -90 + bob + 42 * u - 3, 5, 9); }
  });

  // head
  const hx = face * 3, hy = -110 + bob;
  c.save(); c.translate(hx, hy);
  const spikes: Pt[] = [[-28, -4], [-46, -16], [-31, -24], [-41, -46], [-20, -38], [-15, -60], [0, -43], [15, -59], [17, -39], [37, -46], [29, -25], [45, -16], [28, -4]];
  cel(c, poly(spikes.map(([a, b]) => [a * face, b] as Pt)), { base: "#2b23b8", shade: "#170d5e", sd: 8, lw: 3 });
  cel(c, oval(0, 4, 22, 20), { base: "#ffd9b0", shade: "#f28f86", sd: 6, lw: 2.6, rim: P.cyan, rimDir: [face, 0.3], rw: 2 });
  // eyes, brows, mouth
  for (const ex of [-9, 10]) {
    const X = ex + face * 4;
    c.fillStyle = P.ink; c.fill(poly([[X - 5.5, 2], [X + 5.5, 3.5 - face * (ex < 0 ? -1.5 : 1.5)], [X + 4.5, 10], [X - 4.5, 9.5]]));
    c.fillStyle = P.cyan; c.fillRect(X - 1.5 + face, 4.5, 3.4, 4.2);
    c.fillStyle = P.white; c.fillRect(X - 3.5 + face, 4, 2.4, 2.4);
    taper(c, [[X - 8 * Math.sign(ex), -3.5], [X + 7 * Math.sign(ex), 1.5]], 3.4, P.ink, 0.2, 0.2);
  }
  taper(c, [[face * 2, 17], [face * 8, 16]], 2.4, P.ink, 0.3, 0.3);
  // bangs
  const bangs: Pt[] = [[-27, -2], [-28, -24], [-12, -33], [8, -35], [25, -26], [28, -4], [21, 3], [16, -9], [9, 2], [3, -10], [-4, 3], [-10, -9], [-17, 2], [-22, -7]];
  cel(c, poly(bangs.map(([a, b]) => [a * face, b] as Pt)), { base: "#2b23b8", shade: "#170d5e", sd: 5, lw: 2.6 }, (k) => {
    taper(k, [[-20 * face, -20], [-6 * face, -27], [10 * face, -25], [21 * face, -17]], 5, P.cyan, 0.3, 0.3);
    taper(k, [[-8 * face, -25], [4 * face, -27], [12 * face, -23]], 2, P.white, 0.3, 0.3);
  });
  // goggles pushed up
  taper(c, [[-27, -15], [0, -21], [27, -15]], 6, P.ink, 0.1, 0.1);
  for (const gx of [-10, 11]) {
    cel(c, oval(gx + face * 2, -20, 9, 7.5), { base: P.brass, shade: P.brassShade, sd: 3, lw: 2.2 });
    c.fillStyle = P.cyan; c.fill(oval(gx + face * 2, -20, 5.6, 4.4));
    c.fillStyle = P.white; c.fill(poly([[gx + face * 2 - 4, -22], [gx + face * 2, -23.5], [gx + face * 2 - 3, -19]]));
  }
  c.restore();

  // gun arm and gun (rotates)
  const gs: Pt = [face * 17, -70 + bob];
  const reach = 40 - recoil * 7;
  const hand: Pt = [gs[0] + Math.cos(aim) * reach, gs[1] + Math.sin(aim) * reach * 0.85 + 6];
  arm(gs, hand, [(gs[0] + hand[0]) / 2, (gs[1] + hand[1]) / 2 + 8]);
  c.save(); c.translate(hand[0], hand[1]); c.rotate(aim - recoil * 0.25 * face);
  pistolTop(c);
  c.restore();
  cel(c, oval(hand[0], hand[1] + 1, 9, 8.5), { base: "#33208f", shade: P.night, sd: 3, hi: P.steelHi, hw: 2, lw: 2.4 });
  c.restore();
  return [x + (hand[0] + Math.cos(aim) * 50) * s, y + (hand[1] + Math.sin(aim) * 50) * s];
}

function wisps(c: Ctx, pts: Pt[], t: number, seed: number, h = 30, w = 13): void {
  pts.forEach(([wx, wy], i) => {
    const ph = t * 3.2 + seed + i * 1.9, k = 0.7 + 0.3 * Math.sin(ph * 0.7);
    taper(c, [[wx, wy + 6], [wx + Math.sin(ph) * 6, wy - h * 0.5 * k], [wx + Math.sin(ph + 1) * 11, wy - h * k]], w, P.soot, 0.02, 0.9);
  });
}

function slitEyes(c: Ctx, x: number, y: number, face: number, s = 1): void {
  for (const e of [-1, 1]) {
    const X = x + e * 6.5 * s;
    c.fillStyle = P.ink;
    c.fill(poly([[X + e * 5 * s, y - 4.5 * s], [X - e * 4.5 * s, y + 0.5 * s], [X - e * 3.5 * s, y + 4 * s], [X + e * 4 * s, y + 3.5 * s]]));
    c.fillStyle = P.magenta; c.fillRect(X - 1.2 * s + face * s, y - 0.5 * s, 2.6 * s, 3 * s);
  }
}

/** Drudge: the body of the horde. A hunched soot heap behind a pale mask. */
export function drudge(c: Ctx, x: number, y: number, face: number, t: number, seed: number, s = 1, flash = 0): void {
  const sway = Math.sin(t * 3 + seed) * 3, step = Math.sin(t * 6 + seed);
  c.save(); c.translate(x, y); c.scale(s, s);
  c.fillStyle = SHADOW; c.fill(oval(0, 3, 40, 12));
  const tp: Pt[] = [[-46, -22], [-47, -40], [-36, -70], [-15 + sway, -94], [7 + sway, -102], [29 + sway * 0.5, -86], [44, -52], [45, -30], [44, -22]];
  const body = new Path2D();
  body.moveTo(tp[0]![0], tp[0]![1]);
  for (let i = 1; i < tp.length - 1; i++) { const q = tp[i]!, n = tp[i + 1]!; body.quadraticCurveTo(q[0], q[1], i === tp.length - 2 ? n[0] : (q[0] + n[0]) / 2, i === tp.length - 2 ? n[1] : (q[1] + n[1]) / 2); }
  for (const [qx, qy] of [[40, 8], [28, -1], [19, 10], [8, -1], [-4, 9], [-15, -1], [-26, 10], [-34, -2], [-47, 6]] as Pt[]) body.lineTo(qx, qy);
  body.closePath();
  // arms drag behind the body's ink
  for (const e of [-1, 1]) {
    const a: Pt[] = [[e * 30, -58], [e * 47, -30 + step * e * 3], [e * 40 + face * 10, -4 + step * e * 2]];
    taper(c, a, 24, SOOT_INK, 0.05, 0.25); taper(c, a, 17, P.soot, 0.05, 0.3);
    taper(c, a.map(([px, py]) => [px + e * 5, py - 1] as Pt), 3.2, e < 0 ? P.magenta : P.cyan, 0.2, 0.5);
    for (let k = -1; k <= 1; k++) taper(c, [[a[2]![0], a[2]![1] - 4], [a[2]![0] + face * 8 + k * 6, a[2]![1] + 9]], 5, P.mask, 0.1, 0.8);
  }
  wisps(c, [[-16 + sway, -86], [4 + sway, -96], [22 + sway, -82]], t, seed);
  cel(c, body, { base: P.soot, ink: SOOT_INK, lw: 3, hi: P.sootHi, hw: 9, rim: P.magenta, rimDir: [-1, -0.25], rw: 3.2, rim2: P.cyan, rim2Dir: [1, 0.15] });
  const mx = face * 11 + sway * 0.5, my = -60;
  cel(c, oval(mx, my, 15, 19.5, face * 0.14), { base: P.mask, shade: "#a593ea", sd: 6, lw: 2.6, light: [-0.5, -0.85] });
  slitEyes(c, mx + face * 2, my - 2, face);
  taper(c, [[mx - 3, my + 8], [mx + face * 2, my + 12], [mx - 1, my + 18]], 2, P.ink, 0.2, 0.6);
  if (flash > 0) {
    c.globalAlpha = flash; c.fillStyle = P.white; c.fill(body);
    c.lineWidth = 6; c.strokeStyle = P.white; c.lineJoin = "round"; c.stroke(body); c.globalAlpha = 1;
  }
  c.restore();
}

/** Skitter: low, fast, six legs and one pale fang-eye. */
export function skitter(c: Ctx, x: number, y: number, face: number, t: number, seed: number, s = 1): void {
  c.save(); c.translate(x, y + Math.abs(Math.sin(t * 14 + seed)) * -3); c.scale(s * face, s);
  c.fillStyle = SHADOW; c.fill(oval(0, 4, 30, 8));
  for (let i = 0; i < 3; i++) for (const e of [-1, 1]) {
    const ph = Math.sin(t * 18 + seed + i * 2 + (e > 0 ? 1.5 : 0)) * 5;
    const bx = -12 + i * 12;
    const leg: Pt[] = [[bx, -10], [bx + e * 4 + ph * 0.4, -24 + (e > 0 ? 6 : 0)], [bx + (i - 1) * 9 + ph, 3 + (e > 0 ? 3 : -3)]];
    taper(c, leg, 6, SOOT_INK, 0.2, 0.75);
  }
  const body = poly([[-27, -3], [-36, -20], [-22, -17], [-19, -34], [-8, -22], [0, -37], [8, -23], [19, -30], [20, -17], [31, -12], [25, 0], [-18, 2]]);
  cel(c, body, { base: P.soot, ink: SOOT_INK, lw: 2.6, hi: P.sootHi, hw: 5, rim: P.magenta, rimDir: [-1, -0.3], rw: 2.6, rim2: P.cyan, rim2Dir: [1, 0.2] });
  cel(c, oval(15, -11, 7.5, 6.5), { base: P.mask, shade: "#a593ea", sd: 3, lw: 2 });
  c.fillStyle = P.ink; c.fill(poly([[11, -13], [20, -11], [18, -8], [12, -9]]));
  c.fillStyle = P.magenta; c.fillRect(15, -12, 2.4, 2.6);
  c.restore();
}

/** Ramhorn: a soot boulder with two pale horns; `wind` 0..1 leans it back for the charge. */
export function ramhorn(c: Ctx, x: number, y: number, face: number, t: number, wind: number, s = 1): void {
  c.save(); c.translate(x, y); c.scale(s * face, s);
  c.fillStyle = SHADOW; c.fill(oval(4, 4, 92, 22));
  c.transform(1, 0, 0.16 * wind, 1, -8 * wind, 0);
  const shake = Math.sin(t * 40) * 1.5 * wind;
  c.translate(shake, 0);
  for (const fx of [-52, -14, 30, 62]) cel(c, oval(fx, -6, 17, 12), { base: P.soot, ink: SOOT_INK, lw: 2.6, hi: P.sootHi, hw: 4 });
  wisps(c, [[-46, -84], [-18, -102], [12, -100], [38, -86]], t, 3, 36, 17);
  const body = blob([[-70, 0], [-90, -40], [-70, -88], [-22, -110], [30, -100], [66, -74], [82, -36], [70, 0]]);
  cel(c, body, { base: P.soot, ink: SOOT_INK, lw: 3.6, hi: P.sootHi, hw: 13, rim: P.magenta, rimDir: [-1, -0.25], rw: 4, rim2: P.cyan, rim2Dir: [1, 0.15] }, (k) => {
    for (let i = 0; i < 4; i++) taper(k, [[-58 + i * 26, -82 + i * 3], [-50 + i * 26, -58], [-56 + i * 26, -36]], 5, SOOT_INK, 0.2, 0.7);
  });
  // lowered head
  const head = blob([[46, -8], [38, -40], [56, -64], [86, -62], [104, -40], [98, -12], [74, -2]]);
  // far horn, head, near horn
  const horn = (o: number, dark: boolean): void => {
    const h: Pt[] = [[58, -56 + o], [84, -86 + o], [122, -80 + o], [146, -52 + o], [150, -22 + o]];
    taper(c, h, 31, P.ink, 0.02, 0.8);
    taper(c, h, 23, dark ? "#a593ea" : P.mask, 0.02, 0.8);
    if (!dark) taper(c, h.map(([a, b]) => [a - 3, b + 6] as Pt), 9, "#a593ea", 0.05, 0.7);
    for (let i = 1; i < 4; i++) { const q = h[i]!; taper(c, [[q[0] - 8, q[1] - 9], [q[0] - 2, q[1] + 8]], 2.4, P.ink, 0.2, 0.5); }
  };
  horn(-12, true);
  cel(c, head, { base: P.soot, ink: SOOT_INK, lw: 3, hi: P.sootHi, hw: 7, rim2: P.cyan, rim2Dir: [1, 0.3], rw: 3 });
  horn(6, false);
  c.fillStyle = P.mask; c.fill(poly([[76, -40], [94, -34], [92, -27], [78, -31]]));
  c.fillStyle = P.danger; c.fillRect(84, -36, 5, 5.5);
  // snort
  for (let i = 0; i < 3; i++) {
    const ph = (t * 1.6 + i / 3) % 1;
    c.globalAlpha = (1 - ph) * wind;
    c.fillStyle = "#cdbcff"; c.fill(oval(104 + ph * 44, -14 + i * 5 - ph * 12, 7 + ph * 11, 5 + ph * 8, 0, 7));
  }
  c.globalAlpha = 1;
  c.restore();
}

/** An ink splat left by a kill. */
export function splat(c: Ctx, x: number, y: number, r: number, seed: number): void {
  let a = seed * 12.9898;
  const rnd = () => { a = (a * 9301 + 49297) % 233280; return a / 233280; };
  c.fillStyle = "#12071f";
  const pts: Pt[] = [];
  for (let i = 0; i < 14; i++) {
    const an = (i / 14) * TAU, rr = r * (0.55 + rnd() * 0.8) * (i % 2 ? 1 : 0.7);
    pts.push([x + Math.cos(an) * rr * 1.4, y + Math.sin(an) * rr * 0.6]);
  }
  c.fill(blob(pts));
  for (let i = 0; i < 7; i++) { const an = rnd() * TAU, d = r * (1.2 + rnd() * 0.9); c.fill(oval(x + Math.cos(an) * d * 1.4, y + Math.sin(an) * d * 0.6, 2 + rnd() * 5, 1.5 + rnd() * 3, 0, 6)); }
  c.fillStyle = "#3a1d7a"; c.fill(oval(x - r * 0.4, y - r * 0.12, r * 0.3, r * 0.08, -0.2, 6));
}

/** A brass scrap pickup: a hex nut with a glint. */
export function brassBit(c: Ctx, x: number, y: number, r: number, rot: number, glint: number): void {
  cel(c, star(x, y, r, r * 0.86, 6, rot), { base: P.brass, shade: P.brassShade, sd: r * 0.4, hi: P.brassHi, hw: 1.5, lw: 2 });
  c.fillStyle = P.ink; c.fill(oval(x, y, r * 0.34, r * 0.3, 0, 6));
  if (glint > 0.6) { c.fillStyle = P.white; c.fill(star(x - r * 0.5, y - r * 0.6, r * 0.9 * glint, r * 0.12, 4, 0)); }
}
