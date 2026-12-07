// Style mock A: the hero and the soot horde. Feet at the origin, up is -y, light from the upper left.
import { P, blob, cel, crescent, ell, inside, light, lump, poly, rng, star, taper, wrect, type Ctx, type Pt } from "./ink";
import { miniPistol } from "./gun";

const RIM = "#ffc46b";

export function groundShadow(c: Ctx, rx: number, ry: number): void {
  c.fillStyle = P.shadow;
  c.fill(ell(rx * 0.22, 2, rx, ry, 0.04));
}

/** The gunsmith's apprentice. `aim` is the gun arm's angle; `t` drives the idle bob and scarf. */
export function drawHero(c: Ctx, t: number, aim: number, opts: { back?: boolean; flash?: boolean } = {}): void {
  const bob = Math.sin(t * 5) * 1.4;
  const lw = 1.9;
  groundShadow(c, 27, 9);

  // Boots and shorts.
  const step = Math.sin(t * 5) * 2;
  for (const s of [-1, 1]) {
    const x = s * 9, y = s > 0 ? -step * 0.4 : step * 0.4;
    cel(c, blob([[x - 6, -20 + y], [x + 6, -20 + y], [x + 8, -5 + y], [x + 10, 1 + y], [x - 7, 2 + y], [x - 8, -6 + y]]), { base: P.woodDark, shade: "#3b1c2c", rim: "#b06a4a", lw, sd: 3, rd: 1.5 });
    c.fillStyle = P.brass; c.fillRect(x - 5, -13 + y, 10, 2.4);
  }
  c.save();
  c.translate(0, bob);
  cel(c, wrect(-15, -34, 30, 17, 5, 3, 1), { base: P.steelShade, shade: "#1f2a4e", lw, sd: 4 });

  // Scarf tails, streaming to the left.
  for (let k = 0; k < 2; k++) {
    const pts: Pt[] = [];
    const len = 34 - k * 8, w0 = 7 - k;
    for (let i = 0; i <= 6; i++) {
      const u = i / 6;
      pts.push([-10 - u * len, -56 + k * 5 + Math.sin(t * 6 + u * 4 + k) * (2 + u * 5) + u * 6]);
    }
    const top = pts.map(([x, y], i) => [x, y - w0 * (1 - i / 9)] as Pt);
    const bot = pts.map(([x, y], i) => [x, y + w0 * (1 - i / 9)] as Pt).reverse();
    cel(c, poly([...top, ...bot]), { base: k ? P.tangerineDeep : P.tangerine, shade: P.tangerineDeep, lw: lw * 0.9, sd: 3 });
  }

  // Back arm.
  cel(c, blob([[-20, -52], [-13, -52], [-13, -36], [-17, -30], [-23, -34]]), { base: P.tealShade, lw });
  cel(c, lump(-18, -29, 4.5, 4.5, 2), { base: P.cream, shade: "#e0b9a0", lw: lw * 0.8, sd: 2 });

  // Jacket, shirt, belt.
  const torso = blob([[-16, -57], [16, -57], [20, -40], [17, -26], [-17, -26], [-20, -40]]);
  cel(c, torso, { base: P.teal, shade: P.tealShade, rim: "#8ff0e0", lw, sd: 7, rd: 2 });
  inside(c, torso, () => {
    c.fillStyle = P.cream; c.fill(poly([[-3, -60], [9, -60], [7, -30], [-1, -30]]));
    c.fillStyle = P.woodDark; c.fillRect(-22, -33, 44, 4.5);
    c.fillStyle = P.brass; c.fill(wrect(1, -34.5, 7, 7, 2, 2, 0.3));
  });
  taper(c, [[-3, -56], [-2, -36]], 1.8, P.ink);
  taper(c, [[9, -56], [8, -36]], 1.8, P.ink);

  // Head.
  const hair = "#63304a", hairShade = "#3d1c3a", hairHi = "#f08a4a";
  if (!opts.back) {
    cel(c, lump(-3, -82, 27, 25, 5, 0.05, 10), { base: hair, shade: hairShade, lw, sd: 8 });
    cel(c, blob([[-24, -78], [-36, -72], [-42, -60], [-33, -64], [-25, -66]]), { base: hair, shade: hairShade, lw, sd: 4 });
    const head = lump(1, -77, 22, 20.5, 6, 0.025, 12);
    cel(c, head, { base: P.skin, shade: P.skinShade, lw, sd: 5 });
    inside(c, head, () => {
      c.fillStyle = "rgba(255,110,110,0.38)";
      c.fill(ell(-3, -66, 5, 3)); c.fill(ell(20, -66, 4, 3));
    });
    // Eyes: tall anime ovals with a crisp light.
    for (const [ex, ey, rx, ry] of [[4, -73, 4.2, 6.6], [16.5, -73, 3.4, 6.2]] as [number, number, number, number][]) {
      const eye = ell(ex, ey, rx, ry, 0.05);
      c.fillStyle = P.ink; c.fill(eye);
      inside(c, eye, () => { c.fillStyle = P.sky; c.fillRect(ex - 6, ey + 1.5, 12, 8); });
      c.fillStyle = "#fff"; c.fill(ell(ex - 1.2, ey - 2.8, 1.7, 2.1));
      taper(c, [[ex - rx - 2.5, ey - ry - 0.5], [ex, ey - ry - 2.2], [ex + rx + 1.5, ey - ry + 0.5]], 2.6, P.ink);
    }
    taper(c, [[-2, -84.5], [4, -83], [9, -80.5]], 2.2, hairShade);
    taper(c, [[13, -80.5], [18, -83], [22, -84]], 2, hairShade);
    taper(c, [[8, -63], [11.5, -61.6], [15, -63.4]], 1.8, P.ink);
    // Fringe.
    const fr = new Path2D();
    fr.moveTo(-24, -70); fr.quadraticCurveTo(-31, -100, -5, -104); fr.quadraticCurveTo(22, -106, 26, -82);
    fr.lineTo(23, -72); fr.lineTo(20, -84); fr.lineTo(13, -79); fr.lineTo(8, -88); fr.lineTo(-1, -78); fr.lineTo(-8, -89);
    fr.lineTo(-15, -74); fr.lineTo(-19, -62); fr.closePath();
    cel(c, fr, { base: hair, shade: hairShade, lw, sd: 5 });
    inside(c, fr, () => {
      c.fillStyle = hairHi;
      c.fill(poly([[-20, -92], [-12, -97], [-9, -92], [-14, -88], [-18, -85]]));
      c.fill(poly([[-6, -98], [6, -99], [4, -93], [-1, -90], [-5, -93]]));
    });
    taper(c, [[-4, -103], [-2, -112], [6, -114], [10, -109]], 4.2, hair);
    // Goggles pushed up.
    taper(c, [[-27, -88], [-8, -98], [12, -99], [26, -90]], 5.5, P.woodDark, 0.5);
    for (const [gx, gy, r] of [[2, -98, 6.8], [17, -96, 6]] as [number, number, number][]) {
      cel(c, lump(gx, gy, r, r * 0.92, gx), { base: P.brass, shade: P.brassShade, lw: lw * 0.9, sd: 2 });
      const lens = lump(gx, gy, r - 2.6, r * 0.92 - 2.6, gx);
      c.fillStyle = P.sky; c.fill(lens);
      inside(c, lens, () => { c.fillStyle = "#e8fffb"; c.fill(poly([[gx - 5, gy + 1], [gx + 1, gy - 5], [gx + 3, gy - 5], [gx - 5, gy + 3]])); });
    }
  } else {
    // Three-quarters from behind: a sliver of cheek, an ear, the goggle strap, a ponytail in the wind.
    const sw = Math.sin(t * 6) * 2.5;
    cel(c, blob([[-20, -88], [-36, -84 + sw * 0.4], [-54, -70 + sw], [-46, -64 + sw], [-36, -70 + sw * 0.5], [-22, -72]]), { base: hair, shade: hairShade, lw, sd: 4 });
    cel(c, lump(7, -76, 20, 19, 6, 0.03, 12), { base: P.skin, shade: P.skinShade, lw, sd: 4 });
    cel(c, lump(23, -75, 4, 5.5, 3), { base: P.skin, shade: P.skinShade, lw: lw * 0.8, sd: 1.5 });
    const mop = new Path2D();
    mop.moveTo(-25, -74); mop.quadraticCurveTo(-30, -104, -2, -106); mop.quadraticCurveTo(22, -106, 24, -88);
    mop.lineTo(18, -81); mop.lineTo(20, -67); mop.lineTo(12, -73); mop.lineTo(8, -59); mop.lineTo(1, -67); mop.lineTo(-5, -56);
    mop.lineTo(-11, -65); mop.lineTo(-18, -56); mop.lineTo(-21, -67); mop.closePath();
    cel(c, mop, { base: hair, shade: hairShade, lw, sd: 7 });
    inside(c, mop, () => {
      c.fillStyle = hairHi; c.fill(poly([[-20, -92], [-10, -99], [-6, -94], [-13, -89], [-18, -85]])); c.fill(poly([[-3, -100], [8, -101], [6, -95], [0, -93]]));
      c.fillStyle = P.woodDark; c.fill(poly([[-30, -90], [30, -85], [30, -79], [-30, -84]]));
      c.fillStyle = P.brass; c.fill(wrect(-8, -91, 9, 9, 2, 3, 0.4));
    });
    taper(c, [[-2, -104], [0, -113], [8, -115], [12, -110]], 4.2, hair);
    cel(c, lump(23, -90, 5.5, 5.5, 4), { base: P.brass, shade: P.brassShade, lw: lw * 0.8, sd: 1.6 });
    c.fillStyle = P.sky; c.fill(ell(23.5, -90, 2.8, 3));
    cel(c, lump(-7, -55, 6, 5, 9), { base: P.tangerine, shade: P.tangerineDeep, lw: lw * 0.8, sd: 2 });
  }

  // Gun arm.
  c.save();
  c.translate(11, -47); c.rotate(aim);
  cel(c, wrect(-3, -5.5, 19, 11, 5, 7, 0.6), { base: P.teal, shade: P.tealShade, rim: "#8ff0e0", lw, sd: 3, rd: 1.4 });
  c.translate(21, 0);
  miniPistol(c, 1.7);
  cel(c, lump(0, 2, 5.4, 5.4, 4), { base: P.cream, shade: "#e0b9a0", lw: lw * 0.85, sd: 2 });
  if (opts.flash) {
    c.fillStyle = P.ink; c.fill(star(46, -7, 7, 25, 6, 0.3, 3));
    c.fillStyle = P.sun; c.fill(star(46, -7, 6, 22, 6, 0.3, 3));
    c.fillStyle = "#fffbe0"; c.fill(star(45, -7, 3, 11, 6, 0.3, 3));
  }
  c.restore();
  c.restore();
}

function sootBody(c: Ctx, body: Path2D, lw: number, sd = 7): void {
  cel(c, body, { base: P.soot, shade: P.sootShade, lw, sd, ink: "#140c1c" });
  crescent(c, body, 7 * light.x, 8, "rgba(126,88,150,0.6)");
  crescent(c, body, 3 * light.x, 3.4, RIM);
}

/** Drudge: a waddling clot of chimney soot that wears a cracked pale chimney pot, still smoking. */
export function drawDrudge(c: Ctx, t: number, seed: number, dir: number, hit = false): void {
  const q = rng(seed);
  const sway = Math.sin(t * 3.2 + seed) * 2.2;
  const squash = 1 + Math.sin(t * 6.4 + seed) * 0.04;
  const tilt = (q() - 0.5) * 0.5;
  groundShadow(c, 28, 8);
  c.save();
  c.scale(dir, 1); light.x = dir;
  // Smoke from the pot.
  for (let i = 0; i < 4; i++) {
    const u = (t * 0.5 + i / 4 + q()) % 1;
    c.fillStyle = `rgba(44,34,56,${0.75 * (1 - u)})`;
    c.fill(lump(-2 + sway - u * 18 + Math.sin(u * 7 + i) * 4, -72 - u * 30, 7 * (1 - u * 0.5), 6 * (1 - u * 0.5), i + seed, 0.2));
  }
  c.scale(1 / squash, squash);
  for (const s of [-1, 1]) cel(c, lump(s * 12, -1, 8, 5, s + 3), { base: P.sootShade, lw: 1.6, ink: "#140c1c" });
  // A lumpy, squat body: clumps of soot, not a smooth sack.
  const body = blob([[-24, -3], [-31, -16], [-25, -27], [-29, -38], [-18, -47], [-7 + sway * 0.4, -52], [8 + sway * 0.6, -51], [20, -46], [29, -36], [26, -25], [31, -14], [24, -3], [8, 2], [-8, 2]]);
  if (hit) { c.strokeStyle = P.ink; c.lineWidth = 4; c.stroke(body); c.fillStyle = "#fff"; c.fill(body); }
  else {
    sootBody(c, body, 2.2);
    // Reaching arms.
    const reach = Math.sin(t * 3.2 + seed) * 3;
    for (const [ay, len] of [[-27, 22], [-19, 18]] as Pt[]) {
      c.lineCap = "round"; c.strokeStyle = "#140c1c"; c.lineWidth = 10.5;
      const arm = new Path2D(); arm.moveTo(16, ay); arm.quadraticCurveTo(28, ay - 4, 22 + len, ay + 6 + reach);
      c.stroke(arm); c.strokeStyle = P.soot; c.lineWidth = 6.5; c.stroke(arm);
    }
    // Two pale, cross eyes burning in the soot.
    for (const [ex, rx] of [[3, 5.8], [17.5, 5]] as Pt[]) {
      c.save(); c.translate(ex + sway * 0.4, -31); c.rotate(ex < 10 ? 0.5 : -0.5);
      c.fillStyle = P.mask; c.fill(blob([[-rx, 0], [0, -3.4], [rx, 0], [0, 3.4]]));
      c.restore();
    }
  }
  // The pot.
  c.save();
  c.translate(1 + sway * 0.7, -47); c.rotate(tilt);
  const pot = poly([[-13, 3], [13, 2], [10.5, -22], [-10.5, -21]]);
  cel(c, pot, { base: P.mask, shade: P.maskShade, lw: 2, sd: 5 });
  cel(c, wrect(-14, -28, 28, 8.5, 3, seed, 0.6), { base: P.mask, shade: P.maskShade, lw: 2, sd: 3 });
  c.fillStyle = "#140c1c"; c.fill(ell(0, -27, 9.5, 2.6));
  const cx = (q() - 0.5) * 12;
  taper(c, [[cx, -20], [cx + 3, -12], [cx - 1, -8], [cx + 2, 1]], 1.8, P.ink, 0.3);
  taper(c, [[-12, -8], [0, -7], [12, -9]], 1.6, P.maskShade);
  c.restore();
  c.restore();
  light.x = 1;
}

/** Skitter: low, quick, all legs and a pale tooth plate. */
export function drawSkitter(c: Ctx, t: number, seed: number, dir: number): void {
  groundShadow(c, 20, 6);
  c.save();
  c.scale(dir, 1); light.x = dir;
  for (let i = 0; i < 3; i++) {
    for (const s of [-1, 1]) {
      const ph = Math.sin(t * 16 + i * 2.1 + (s > 0 ? 0 : Math.PI) + seed) * 4;
      const x0 = -10 + i * 9, y0 = -9;
      const pts: Pt[] = [[x0, y0], [x0 + s * 2 + ph * 0.5, y0 - 10 - (s < 0 ? 4 : 0)], [x0 + ph + (i - 1) * 5, s < 0 ? -3 : 3]];
      taper(c, pts, 5, "#140c1c", 0.36);
    }
  }
  const body = blob([[-18, -8], [-14, -20], [0, -24], [14, -21], [21, -11], [16, -3], [-10, -2]]);
  sootBody(c, body, 1.9, 4);
  const plate = poly([[10, -17], [22, -15], [24, -8], [21, -9], [19, -3], [17, -8], [14, -3], [12, -8], [9, -6]]);
  cel(c, plate, { base: P.mask, shade: P.maskShade, lw: 1.5, sd: 2 });
  c.fillStyle = P.mask; c.fill(ell(4, -17, 2, 2.6)); c.fill(ell(-3, -18, 1.6, 2.2));
  c.restore();
  light.x = 1;
}

/** Ramhorn: a hunched bulk behind a pale skull plate and two sweeping horns. `wind` 0..1 is the wind-up. */
export function drawRamhorn(c: Ctx, t: number, dir: number, wind: number): void {
  groundShadow(c, 56, 15);
  c.save();
  c.scale(dir, 1); light.x = dir;
  const shake = Math.sin(t * 40) * wind * 1.4;
  c.translate(shake - wind * 6, 0);
  const lw = 2.6;
  for (const x of [-34, -8, 22, 40]) cel(c, blob([[x - 9, -20], [x + 9, -20], [x + 10, 0], [x - 10, 2]]), { base: P.sootShade, lw: 2, ink: "#140c1c" });
  const breathe = Math.sin(t * 3) * 1.5;
  const body = blob([[-52, -8], [-60, -40], [-46, -74 - breathe], [-12, -92 - breathe], [26, -80], [50, -54 + wind * 8], [56, -26 + wind * 6], [46, -6], [18, 0], [-30, 0]]);
  sootBody(c, body, lw, 12);
  // Mane ridge.
  for (let i = 0; i < 6; i++) {
    const x = -44 + i * 13, y = -76 - Math.sin((i / 5) * Math.PI) * 15 - breathe;
    cel(c, poly([[x - 6, y + 8], [x - 4, y - 14], [x + 7, y + 6]]), { base: P.mask, shade: P.maskShade, lw: 1.8, sd: 2.5, ink: "#140c1c" });
  }
  // Skull plate, lowered.
  c.save();
  c.translate(46, -38 + wind * 14); c.rotate(0.25 + wind * 0.35);
  for (const s of [1, -1]) {
    const horn = blob([[-6, -14 * s], [6, -30 * s], [30, -38 * s], [52, -26 * s], [58, -12 * s], [44, -22 * s], [26, -22 * s], [8, -10 * s]]);
    cel(c, horn, { base: s > 0 ? P.mask : P.maskShade, shade: s > 0 ? P.maskShade : "#b08a86", lw: 2.2, sd: 4 });
  }
  const skull = blob([[-16, -16], [4, -20], [22, -12], [30, 2], [24, 16], [6, 22], [-14, 16], [-20, 0]]);
  cel(c, skull, { base: P.mask, shade: P.maskShade, lw: 2.2, sd: 6 });
  taper(c, [[0, -8], [8, -5], [14, 0]], 6, P.ink, 0.42);
  taper(c, [[20, 8], [25, 9], [27, 6]], 2.4, P.ink);
  taper(c, [[-8, -18], [-5, -8], [-9, -2]], 1.8, P.ink, 0.3);
  c.restore();
  // Snort.
  if (wind > 0.1) {
    for (let i = 0; i < 3; i++) {
      const u = (t * 1.6 + i / 3) % 1;
      c.fillStyle = `rgba(255,243,214,${0.8 * (1 - u)})`;
      c.fill(lump(84 + u * 26, -18 - u * 8 + i * 5, 4 + u * 5, 3 + u * 4, i, 0.2));
    }
  }
  c.restore();
  light.x = 1;
}

export function inkSplat(c: Ctx, seed: number, r: number): void {
  const q = rng(seed);
  c.fillStyle = "rgba(34,22,46,0.82)";
  c.fill(lump(0, 0, r, r * 0.55, seed, 0.3, 10));
  for (let i = 0; i < 7; i++) {
    const a = q() * Math.PI * 2, d = r * (0.9 + q() * 0.8);
    c.fill(lump(Math.cos(a) * d, Math.sin(a) * d * 0.55, 2 + q() * 4, 1.4 + q() * 2.4, i));
  }
}

export function coin(c: Ctx, t: number, seed: number): void {
  const k = Math.abs(Math.cos(t * 3 + seed));
  c.fillStyle = P.shadow; c.fill(ell(2, 6, 6, 2.4));
  cel(c, ell(0, -Math.abs(Math.sin(t * 3 + seed)) * 3, 2 + 5 * k, 7), { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: 1.5, sd: 2, rd: 1.2 });
}
