// The sprite sheet: every sprite drawn at boot with Canvas2D paths into one canvas, in the "neon soot" house style
// (ink.ts): ink stroked twice, flat base, one hard shade crescent, one crisp highlight, magenta rim on the left and
// cyan on the right. Bodies are baked facing right and facing left (never mirrored at draw time: the rims and the
// light stay where they are). Sprites the batch colours per instance are drawn in tint space (ink.ts `T`).
import { config } from "../config";
import { T, TAU, blob, cel, hatch, jit, oval, packAtlas, poly, rect, rng, setFlip, setInk, speedLines, star, taper, text, type Ctx, type Def, type Pt } from "./ink";

export const SHEET_SIZE = 2048;

/** Bodies: each has a left-facing copy right after it in the sheet (`id + 1`). */
const BODIES = [
  "hero0", "hero1", "hero2",
  "drudge0", "drudge1",
  "skitter0", "skitter1",
  "ramhorn0", "ramhorn1", "ramhornWindup", "ramhornAttack",
  "cinder0", "cinder1", "cinderWindup",
] as const;
type BodyName = (typeof BODIES)[number];

const PLAIN = [
  "solid",
  "arm", "pistol",
  "bRound", "bPellet", "bSlug", "bBell", "bShard", "bClot", "bMag",
  "brass", "pip", "shadow",
  "tellRing", "tellDisc", "tellDash", "tellChevron", "tellHead",
  "blastStar", "muzzleStar", "impactStar", "glint", "ring",
  "splat0", "splat1", "splat2", "splat3",
  "droplet", "spark", "streak", "casing", "puff", "fire0", "fire1", "stun",
  "stairClosed", "stairOpen", "doorFace", "doorTop", "bench",
  // the loud parts
  "bSaw", "bMissile", "bFlame", "bRing", "bShell", "bBomblet", "bMine", "bBee", "bDrone", "bGhost",
  "reticle", "vortex", "cone", "smoke", "flameP", "orb",
  // juice
  "burstLines", "sfx0", "sfx1", "sfx2", "sfx3", "sfx4", "sfx5",
  "d0", "d1", "d2", "d3", "d4", "d5", "d6", "d7", "d8", "d9",
] as const;

/** Sprite ids. A body `x` is followed by `xL`. */
export const NAMES: string[] = [...PLAIN, ...BODIES.flatMap((n) => [n, n + "L"])];
export type SpriteName = (typeof PLAIN)[number] | BodyName | `${BodyName}L`;
export const S = Object.fromEntries(NAMES.map((n, i) => [n, i])) as { [K in SpriteName]: number };

/**
 * 8 floats per sprite: u0, v0, u1, v1 (sheet, v down), w, h (world tiles, padding included),
 * ax, ay (pivot in the quad, 0..1 from the left and from the bottom). Rewritten in place on redraw.
 */
export const SPR = new Float32Array(NAMES.length * 8);
/** 1 for sprites drawn in tint space: the renderer adds TINT to their mode. */
export const TINTED = new Uint8Array(NAMES.length);

/** The body radius each enemy sprite was drawn for; the renderer scales by `r / drawnR`. */
export const DRAWN_R = [0.42, 0.28, 0.6, 0.5];
/** Per BulletLook: the radius that look's sprite was drawn for (the renderer scales by `r / drawn`). */
export const DRAWN_LOOK_R = [0.14, 0.14, 0.14, 0.14, 0.14, 0.14, 0.14, 0.3, 0.1, 0.32, 0.22, 0.22, 0.09, 0.3, 0.08, 0.2, 0.2];
/** The sound-effect words, in sprite order (sfx0…). */
export const SFX_WORDS = ["KRAK!", "BLAM!", "POW!", "THOOM!", "ZAP!", "KRSH!"];
/** Tiles: the hero's arm sprite is this long from shoulder to hand; the pistol's muzzle is this far from its grip. */
export const ARM_LEN = 0.34, MUZZLE_LEN = 0.46;
/** Tiles: one period of the tell lane's dashed edge, and the dash sprite's length. */
export const DASH_LEN = 6;

type Pal = typeof config.render.palette;
let pal: Pal = config.render.palette;
let LW = 3;          // ink weight, in the units of the body being drawn

/** Draw in "units": `u` units to a tile. Ink weight follows so every body has the same line on screen. */
function units(c: Ctx, u: number): void {
  c.scale(1 / u, 1 / u);
  LW = (config.render.inkPx / config.render.pxPerTile) * u * 0.62;
}

// ───────────── the gunsmith ─────────────
const HERO_U = 108;

/** Spiky indigo hair, brass goggles, acid jacket, magenta scarf. Feet at the origin, facing +x. frame 0 idle, 1 and 2 walk. */
function hero(frame: number): Def {
  return {
    b: [-0.92, -1.66, 0.52, 0.1],
    draw(c) {
      units(c, HERO_U);
      const bob = frame === 0 ? 0 : frame === 1 ? -2.4 : 1.2;
      const ph = frame * 2.1;
      // scarf: two tails streaming behind
      const w1 = Math.sin(ph) * 7, w2 = Math.cos(ph * 1.3) * 8, reach = frame === 0 ? 0.5 : 0.62;
      const tail = (dy: number, len: number, w: number): void => {
        const sc: Pt[] = [[-4, -82 + bob], [-36 * len, -96 + w1 + dy + bob], [-74 * len, -78 + w2 + dy], [-108 * len, -94 + w1 + dy * 2], [-140 * len, -76 + w2 + dy * 2]];
        taper(c, sc, w + LW * 2.6, pal.ink, 0.04, 0.55);
        taper(c, sc, w, pal.magenta, 0.04, 0.55);
        taper(c, sc.map(([a, b]) => [a, b - w * 0.22] as Pt), w * 0.28, pal.pink, 0.15, 0.6);
        taper(c, sc.map(([a, b]) => [a, b + w * 0.3] as Pt), w * 0.3, pal.magentaShade, 0.1, 0.5);
      };
      tail(14, reach * 0.72, 15); tail(0, reach, 20);

      // boots and legs
      const lf: Pt = frame === 1 ? [-21, -9] : frame === 2 ? [-9, -2] : [-15, -4];
      const rf: Pt = frame === 1 ? [20, -1] : frame === 2 ? [10, -8] : [15, -1];
      for (const [bx, by] of [lf, rf])
        cel(c, oval(bx + 4, by, 15, 9.5), { base: pal.boot, shade: pal.ink, sd: 4, hi: pal.steel, hw: 2.4, rim2: pal.cyan, rim2Dir: [1, 0.4], rw: 2.2, lw: LW * 0.9 });
      cel(c, poly([[-21, -44 + bob], [21, -44 + bob], [rf[0] + 10, rf[1] - 8], [rf[0] - 8, rf[1] - 8], [0, -27 + bob], [lf[0] + 8, lf[1] - 5], [lf[0] - 10, lf[1] - 5]]),
        { base: pal.cloth, shade: pal.clothShade, sd: 8, lw: LW * 0.9 });

      // off arm
      c.lineCap = "round"; c.lineJoin = "round";
      const swing = frame === 1 ? 6 : frame === 2 ? -6 : 0;
      const armP = new Path2D(); armP.moveTo(-19, -72 + bob); armP.quadraticCurveTo(-32, -60 + bob, -26 + swing, -44 + bob);
      c.strokeStyle = pal.ink; c.lineWidth = 13 + LW * 2.2; c.stroke(armP);
      c.strokeStyle = pal.coatShade; c.lineWidth = 13; c.stroke(armP);
      c.save(); c.translate(-1.5, -2); c.strokeStyle = pal.coat; c.lineWidth = 9; c.stroke(armP); c.restore();
      cel(c, oval(-26 + swing, -42 + bob, 8.5, 8), { base: pal.boot, shade: pal.ink, sd: 3, hi: pal.steel, hw: 2, lw: LW * 0.8 });

      // jacket
      const coat = poly([[-23, -88 + bob], [23, -88 + bob], [33, -58 + bob], [43, -30], [22, -24], [5, -35], [-13, -24], [-40, -33], [-31, -58 + bob]]);
      cel(c, coat, { base: pal.coat, shade: pal.coatShade, sd: 10, hi: pal.white, hw: 2.5, rim2: pal.cyan, rim2Dir: [1, 0.25], rw: 3, lw: LW * 1.05 }, (k) => {
        k.fillStyle = pal.boot; k.fill(poly([[-12, -90 + bob], [12, -90 + bob], [3, -66 + bob], [-3, -66 + bob]])); // collar gap
        taper(k, [[0, -66 + bob], [2, -50], [4, -34]], 3, pal.ink, 0.1, 0.4);
        k.fillStyle = pal.ink; k.fill(poly([[-34, -50 + bob], [36, -47 + bob], [37, -40 + bob], [-35, -43 + bob]])); // belt
        k.fillStyle = pal.brass; k.fill(poly([[-5, -51 + bob], [7, -50 + bob], [7, -40 + bob], [-5, -41 + bob]]));
        // bandolier with brass rounds
        k.fillStyle = pal.boot; k.fill(poly([[-26, -90 + bob], [-14, -90 + bob], [34, -52 + bob], [30, -44 + bob]]));
        k.fillStyle = pal.brass;
        for (let i = 0; i < 4; i++) { const u = 0.2 + i * 0.2; k.fillRect(-20 + 52 * u - 2.5, -90 + bob + 42 * u - 3, 5, 9); }
      });

      // head
      c.save(); c.translate(3, -110 + bob);
      const spikes: Pt[] = [[-28, -4], [-46, -16], [-31, -24], [-41, -46], [-20, -38], [-15, -60], [0, -43], [15, -59], [17, -39], [37, -46], [29, -25], [45, -16], [28, -4]];
      cel(c, poly(spikes), { base: pal.hat, shade: pal.hatShade, sd: 8, lw: LW });
      cel(c, oval(0, 4, 22, 20), { base: pal.skin, shade: pal.skinShade, sd: 6, lw: LW * 0.9, rim2: pal.cyan, rim2Dir: [1, 0.3], rw: 2 });
      for (const ex of [-9, 10]) {
        const X = ex + 4;
        c.fillStyle = pal.ink; c.fill(poly([[X - 5.5, 2], [X + 5.5, 3.5 - (ex < 0 ? -1.5 : 1.5)], [X + 4.5, 10], [X - 4.5, 9.5]]));
        c.fillStyle = pal.cyan; c.fillRect(X - 0.5, 4.5, 3.4, 4.2);
        c.fillStyle = pal.white; c.fillRect(X - 2.5, 4, 2.4, 2.4);
        taper(c, [[X - 8 * Math.sign(ex), -3.5], [X + 7 * Math.sign(ex), 1.5]], 3.4, pal.ink, 0.2, 0.2);
      }
      taper(c, [[2, 17], [8, 16]], 2.4, pal.ink, 0.3, 0.3);
      const bangs: Pt[] = [[-27, -2], [-28, -24], [-12, -33], [8, -35], [25, -26], [28, -4], [21, 3], [16, -9], [9, 2], [3, -10], [-4, 3], [-10, -9], [-17, 2], [-22, -7]];
      cel(c, poly(bangs), { base: pal.hat, shade: pal.hatShade, sd: 5, lw: LW * 0.9 }, (k) => {
        taper(k, [[-20, -20], [-6, -27], [10, -25], [21, -17]], 5, pal.cyan, 0.3, 0.3);
        taper(k, [[-8, -25], [4, -27], [12, -23]], 2, pal.white, 0.3, 0.3);
      });
      // goggles pushed up
      taper(c, [[-27, -15], [0, -21], [27, -15]], 6, pal.ink, 0.1, 0.1);
      for (const gx of [-10, 11]) {
        cel(c, oval(gx + 2, -20, 9, 7.5), { base: pal.brass, shade: pal.brassShade, sd: 3, lw: LW * 0.75 });
        c.fillStyle = pal.cyan; c.fill(oval(gx + 2, -20, 5.6, 4.4));
        c.fillStyle = pal.white; c.fill(poly([[gx - 2, -22], [gx + 2, -23.5], [gx - 1, -19]]));
      }
      c.restore();
    },
  };
}

/** The starter pistol from above, grip at the origin, muzzle along +x, in the gunsmith's gloved hand. Rotates: flat tones. */
function pistolDef(): Def {
  return {
    b: [-0.16, -0.13, 0.5, 0.13],
    draw(c) {
      units(c, HERO_U);
      cel(c, poly([[26, -4.5], [47, -4], [47, 4], [26, 4.5]]), { base: pal.steelDark, hi: pal.steel, hw: 1.5, lw: LW * 0.75 });
      cel(c, poly([[-9, -7.5], [30, -6.5], [32, 0], [30, 6.5], [-9, 7.5], [-12, 0]]), { base: pal.brass, hi: pal.brassLight, hw: 2, lw: LW * 0.8 });
      c.fillStyle = pal.ink; c.fillRect(6, -2.2, 13, 4.4);
      c.fillStyle = pal.brassShade; c.fillRect(-6, 3.4, 30, 2.2);
      cel(c, oval(-3, 0, 8.5, 8), { base: pal.boot, hi: pal.steel, hw: 2, lw: LW * 0.8 });
    },
  };
}

/** The gun arm: a jacket sleeve from the shoulder (origin) along +x. Stretched and turned to reach the hand. */
function armDef(): Def {
  return {
    b: [-0.08, -0.1, ARM_LEN + 0.06, 0.1],
    draw(c) {
      units(c, HERO_U);
      const L = ARM_LEN * HERO_U;
      c.lineCap = "round";
      const p = new Path2D(); p.moveTo(0, 0); p.lineTo(L, 0);
      c.strokeStyle = pal.ink; c.lineWidth = 13 + LW * 2.2; c.stroke(p);
      c.strokeStyle = pal.coat; c.lineWidth = 12; c.stroke(p);
    },
  };
}

// ───────────── the horde ─────────────

function wisps(c: Ctx, pts: Pt[], ph: number, h = 30, w = 13): void {
  pts.forEach(([wx, wy], i) => {
    const p = ph + i * 1.9, k = 0.7 + 0.3 * Math.sin(p * 0.7);
    taper(c, [[wx, wy + 6], [wx + Math.sin(p) * 6, wy - h * 0.5 * k], [wx + Math.sin(p + 1) * 11, wy - h * k]], w, pal.soot, 0.02, 0.9);
  });
}
function slitEyes(c: Ctx, x: number, y: number, s = 1): void {
  for (const e of [-1, 1]) {
    const X = x + e * 6.5 * s;
    c.fillStyle = pal.ink;
    c.fill(poly([[X + e * 5 * s, y - 4.5 * s], [X - e * 4.5 * s, y + 0.5 * s], [X - e * 3.5 * s, y + 4 * s], [X + e * 4 * s, y + 3.5 * s]]));
    c.fillStyle = pal.magenta; c.fillRect(X - 0.2 * s, y - 0.5 * s, 2.6 * s, 3 * s);
  }
}
const sootCel = (lw: number, hw: number, rw: number) => ({
  base: pal.soot, ink: pal.sootShade, lw, hi: pal.sootHi, hw,
  rim: pal.magenta, rimDir: [-1, -0.25] as Pt, rw, rim2: pal.cyan, rim2Dir: [1, 0.15] as Pt,
});

/** Drudge: the body of the horde. A hunched soot heap behind a pale mask. */
function drudge(frame: number): Def {
  return {
    b: [-0.66, -1.5, 0.66, 0.16],
    draw(c) {
      units(c, 90);
      const sway = frame ? 3 : -3, step = frame ? 1 : -1, ph = frame * 2.6 + 1;
      const tp: Pt[] = [[-46, -22], [-47, -40], [-36, -70], [-15 + sway, -94], [7 + sway, -102], [29 + sway * 0.5, -86], [44, -52], [45, -30], [44, -22]];
      const body = new Path2D();
      body.moveTo(tp[0]![0], tp[0]![1]);
      for (let i = 1; i < tp.length - 1; i++) { const q = tp[i]!, n = tp[i + 1]!; body.quadraticCurveTo(q[0], q[1], i === tp.length - 2 ? n[0] : (q[0] + n[0]) / 2, i === tp.length - 2 ? n[1] : (q[1] + n[1]) / 2); }
      const hem: Pt[] = frame
        ? [[40, 6], [29, -3], [20, 9], [9, -2], [-3, 8], [-14, -3], [-25, 9], [-34, -3], [-47, 5]]
        : [[40, 8], [28, -1], [19, 10], [8, -1], [-4, 9], [-15, -1], [-26, 10], [-34, -2], [-47, 6]];
      for (const [qx, qy] of hem) body.lineTo(qx, qy);
      body.closePath();
      // arms drag behind the body's ink
      for (const e of [-1, 1]) {
        const a: Pt[] = [[e * 30, -58], [e * 47, -30 + step * e * 3], [e * 40 + 10, -4 + step * e * 2]];
        taper(c, a, 24, pal.sootShade, 0.05, 0.25); taper(c, a, 17, pal.soot, 0.05, 0.3);
        taper(c, a.map(([px, py]) => [px + e * 5, py - 1] as Pt), 3.2, sideRim(e), 0.2, 0.5);
        for (let k = -1; k <= 1; k++) taper(c, [[a[2]![0], a[2]![1] - 4], [a[2]![0] + 8 + k * 6, a[2]![1] + 9]], 5, pal.mark, 0.1, 0.8);
      }
      wisps(c, [[-16 + sway, -86], [4 + sway, -96], [22 + sway, -82]], ph);
      cel(c, body, sootCel(LW, 9, 3.4));
      const mx = 11 + sway * 0.5, my = -60;
      cel(c, oval(mx, my, 15, 19.5, 0.14), { base: pal.mark, shade: pal.markShade, sd: 6, lw: LW * 0.85, light: [-0.5, -0.85] });
      slitEyes(c, mx + 2, my - 2);
      taper(c, [[mx - 3, my + 8], [mx + 2, my + 12], [mx - 1, my + 18]], 2, pal.ink, 0.2, 0.6);
    },
  };
}
/** The rim colour on side e of a body drawn in local space: magenta on the screen's left, cyan on its right. */
let mirrored = false;
function sideRim(e: number): string { return (e < 0) !== mirrored ? pal.magenta : pal.cyan; }

/** Skitter: low, fast, six legs and one pale fang-eye. */
function skitter(frame: number): Def {
  return {
    b: [-0.46, -0.48, 0.42, 0.1],
    draw(c) {
      units(c, 92);
      c.translate(0, frame ? -3 : 0);
      for (let i = 0; i < 3; i++) for (const e of [-1, 1]) {
        const ph = Math.sin(frame * 3.1 + i * 2 + (e > 0 ? 1.5 : 0)) * 5;
        const bx = -12 + i * 12;
        const leg: Pt[] = [[bx, -10], [bx + e * 4 + ph * 0.4, -24 + (e > 0 ? 6 : 0)], [bx + (i - 1) * 9 + ph, 3 + (e > 0 ? 3 : -3)]];
        taper(c, leg, 6.5, pal.sootShade, 0.2, 0.75);
      }
      const body = poly([[-27, -3], [-36, -20], [-22, -17], [-19, -34], [-8, -22], [0, -37], [8, -23], [19, -30], [20, -17], [31, -12], [25, 0], [-18, 2]]);
      cel(c, body, sootCel(LW * 0.9, 5, 2.8));
      cel(c, oval(15, -11, 7.5, 6.5), { base: pal.mark, shade: pal.markShade, sd: 3, lw: LW * 0.7 });
      c.fillStyle = pal.ink; c.fill(poly([[11, -13], [20, -11], [18, -8], [12, -9]]));
      c.fillStyle = pal.magenta; c.fillRect(15, -12, 2.4, 2.6);
    },
  };
}

/** Ramhorn: a soot boulder with two pale horns. mode 0, 1 walk; 2 wind-up (leans back, snorts, the eye flares); 3 the charge. */
function ramhorn(mode: 0 | 1 | 2 | 3): Def {
  return {
    b: [-0.98, -1.3, 1.42, 0.12],
    draw(c) {
      units(c, 112);
      const wind = mode === 2 ? 1 : mode === 3 ? -0.9 : 0;
      c.transform(1, 0, 0.16 * wind, 1, -8 * wind, 0);
      const lift = mode === 0 ? [0, -4, 0, -4] : mode === 1 ? [-4, 0, -4, 0] : [0, 0, 0, 0];
      const spread = mode === 3 ? 10 : 0;
      [-52, -14, 30, 62].forEach((fx, i) => cel(c, oval(fx + (i < 2 ? -spread : spread), -6 + lift[i]!, 17, 12), { base: pal.soot, ink: pal.sootShade, lw: LW * 0.85, hi: pal.sootHi, hw: 4 }));
      wisps(c, [[-46, -84], [-18, -102], [12, -100], [38, -86]], mode * 1.7 + 3, mode === 3 ? 22 : 36, 17);
      const body = blob([[-70, 0], [-90, -40], [-70, -88], [-22, -110], [30, -100], [66, -74], [82, -36], [70, 0]]);
      cel(c, body, sootCel(LW * 1.15, 13, 4.4), (k) => {
        for (let i = 0; i < 4; i++) taper(k, [[-58 + i * 26, -82 + i * 3], [-50 + i * 26, -58], [-56 + i * 26, -36]], 5, pal.sootShade, 0.2, 0.7);
      });
      // lowered head; far horn, head, near horn
      const drop = mode === 2 ? 8 : mode === 3 ? 12 : 0;
      c.translate(0, drop);
      const head = blob([[46, -8], [38, -40], [56, -64], [86, -62], [104, -40], [98, -12], [74, -2]]);
      const horn = (o: number, dark: boolean): void => {
        const h: Pt[] = [[58, -56 + o], [84, -86 + o], [122, -80 + o], [146, -52 + o], [150, -22 + o]];
        taper(c, h, 23 + LW * 2.6, pal.ink, 0.02, 0.8);
        taper(c, h, 23, dark ? pal.markShade : pal.mark, 0.02, 0.8);
        if (!dark) taper(c, h.map(([a, b]) => [a - 3, b + 6] as Pt), 9, pal.markShade, 0.05, 0.7);
        for (let i = 1; i < 4; i++) { const q = h[i]!; taper(c, [[q[0] - 8, q[1] - 9], [q[0] - 2, q[1] + 8]], 2.4, pal.ink, 0.2, 0.5); }
      };
      horn(-12, true);
      cel(c, head, { base: pal.soot, ink: pal.sootShade, lw: LW, hi: pal.sootHi, hw: 7, rim2: pal.cyan, rim2Dir: [1, 0.3], rw: 3 });
      horn(6, false);
      c.fillStyle = pal.mark; c.fill(poly([[76, -40], [94, -34], [92, -27], [78, -31]]));
      c.fillStyle = pal.vermilion; c.fillRect(84, -36, 5, 5.5);
      if (mode >= 2) {
        // the eye flares: this will hurt you
        c.fillStyle = pal.vermilion; c.fill(star(86, -33, 17, 5, 4, 0.3));
        c.fillStyle = pal.white; c.fill(star(86, -33, 8, 2.5, 4, 0.3));
      }
      if (mode === 2) {
        for (let i = 0; i < 3; i++) {
          const ph = i / 3 + 0.15;
          c.fillStyle = pal.ink; c.fill(oval(106 + ph * 40, -14 + i * 5 - ph * 12, 9 + ph * 11, 7 + ph * 8, 0, 7));
          c.fillStyle = pal.steam; c.fill(oval(104 + ph * 40, -15 + i * 5 - ph * 12, 7 + ph * 10, 5 + ph * 7, 0, 7));
        }
      }
    },
  };
}

/** Cinderpot: a soot kettle on two feet under a pale lid. mode 0, 1 walk; 2 swelling: the seams go vermilion and the lid lifts. */
function cinder(mode: 0 | 1 | 2): Def {
  return {
    b: [-0.78, -1.46, 0.78, 0.12],
    draw(c) {
      units(c, 92);
      const hot = mode === 2;
      [-22, 22].forEach((fx, i) => cel(c, oval(fx, -4 + (mode === i ? -5 : 0), 15, 10), { base: pal.soot, ink: pal.sootShade, lw: LW * 0.85, hi: pal.sootHi, hw: 4 }));
      c.save();
      if (hot) { c.translate(0, -40); c.scale(1.14, 1.1); c.translate(0, 40); }
      const sway = mode === 1 ? 2 : mode === 0 ? -2 : 0;
      wisps(c, [[-10 + sway, -100], [12 + sway, -98]], mode * 2.2, hot ? 40 : 26, 12);
      const pot = blob([[-44, -4], [-60, -40], [-42, -78], [-16 + sway, -92], [16 + sway, -92], [42, -78], [60, -40], [44, -4], [0, 2]]);
      cel(c, pot, sootCel(LW, 10, 3.6), (k) => {
        // seams: banked embers, or about to go
        const seam = hot ? pal.vermilion : pal.sootHi;
        const seams: Pt[][] = [
          [[-40, -62], [-26, -48], [-32, -30], [-18, -16]], [[38, -64], [22, -46], [32, -28], [20, -14]],
          [[2, -78], [8, -58], [-2, -42], [6, -24]],
        ];
        for (const s of seams) {
          const pts = s.map(([a, b]) => [a + sway * 0.4, b] as Pt);
          if (hot) taper(k, pts, 15, pal.vermilionShade, 0.1, 0.3);
          taper(k, pts, hot ? 9 : 5, seam, 0.1, 0.4);
          if (hot) taper(k, pts, 3.4, pal.white, 0.15, 0.5);
        }
        // the grate: two ember eyes and a toothed mouth
        k.fillStyle = hot ? pal.white : pal.ember;
        k.fill(poly([[-24, -56], [-10, -52], [-12, -44], [-22, -46]])); k.fill(poly([[24, -56], [10, -52], [12, -44], [22, -46]]));
        k.fillStyle = hot ? pal.vermilion : pal.brassShade;
        k.fill(poly([[-20, -32], [-12, -26], [-6, -32], [0, -26], [6, -32], [12, -26], [20, -32], [14, -20], [-14, -20]]));
      });
      // the mark: a pale lid with a knob
      const ly = hot ? -108 : -92;
      if (hot) {
        c.fillStyle = pal.vermilion; c.fill(poly([[-30 + sway, -90], [30 + sway, -90], [36 + sway, ly + 4], [-36 + sway, ly + 4]]));
        c.fillStyle = pal.white; c.fill(poly([[-14 + sway, -90], [14 + sway, -90], [18 + sway, ly + 4], [-18 + sway, ly + 4]]));
      }
      cel(c, oval(sway, ly, 34, 11, hot ? -0.12 : 0), { base: pal.mark, shade: pal.markShade, sd: 5, lw: LW * 0.9, light: [-0.5, -0.85] });
      cel(c, oval(sway, ly - 12, 9, 7), { base: pal.mark, shade: pal.markShade, sd: 3, lw: LW * 0.8 });
      c.restore();
    },
  };
}

// ───────────── marks, pickups, juice ─────────────

function splat(seed: number): Def {
  return {
    b: [-0.9, -0.5, 0.9, 0.5],
    draw(c) {
      units(c, 60);
      const r = rng(seed * 7919 + 13), R = 20 + r() * 6;
      c.fillStyle = pal.splat;
      const pts: Pt[] = [];
      for (let i = 0; i < 14; i++) {
        const an = (i / 14) * TAU, rr = R * (0.55 + r() * 0.8) * (i % 2 ? 1 : 0.7);
        pts.push([Math.cos(an) * rr * 1.4, Math.sin(an) * rr * 0.6]);
      }
      c.fill(blob(pts));
      for (let i = 0; i < 7; i++) { const an = r() * TAU, d = R * (1.1 + r() * 0.7); c.fill(oval(Math.cos(an) * d * 1.4, Math.sin(an) * d * 0.6, 2 + r() * 5, 1.5 + r() * 3, 0, 6)); }
      c.fillStyle = pal.splatHi; c.fill(oval(-R * 0.4, -R * 0.12, R * 0.3, R * 0.08, -0.2, 6));
    },
  };
}

/** A comet: a tapered trail back along −x, a white-hot head at the origin. Tint space. */
function comet(len: number, w: number): Def {
  return {
    b: [-len - 0.04, -w * 0.5 - 0.05, 0.2, w * 0.5 + 0.05], tint: true,
    draw(c) {
      taper(c, [[-len, 0], [-len * 0.4, 0], [0.1, 0]], w + 0.09, T.ink, 0.6, 0.02);
      taper(c, [[-len + 0.06, 0], [-len * 0.4, 0], [0.07, 0]], w, T.tint, 0.6, 0.02);
      taper(c, [[-len * 0.6, 0], [0.02, 0]], w * 0.42, T.pale, 0.6, 0.02);
      c.fillStyle = T.hot; c.fill(poly([[-w * 1.1, -w * 0.48], [w * 0.6, -w * 0.36], [w * 1.3, 0], [w * 0.6, w * 0.36], [-w * 1.1, w * 0.48]]));
    },
  };
}

/** Ink outside, a tint band, a pale band, a hot core: the same star at four sizes. Tint space. */
function tintStar(c: Ctx, R: number, r: number, n: number, rot: number, seed: number, lw: number): void {
  const mk = (k: number, rr: number): Path2D => star(0, 0, R * k, r * k, n, rot + rr, rng(seed));
  c.lineJoin = "miter"; c.miterLimit = 8;
  c.strokeStyle = T.ink; c.lineWidth = lw; c.stroke(mk(1, 0));
  c.fillStyle = T.tint; c.fill(mk(1, 0));
  c.fillStyle = T.pale; c.fill(mk(0.72, 0.1));
  c.fillStyle = T.hot; c.fill(mk(0.48, 0));
}
/** The house impact: ink, magenta, acid, white-hot. */
function hotStar(c: Ctx, R: number, r: number, n: number, rot: number, seed: number, lw: number): void {
  const mk = (k: number, rr: number): Path2D => star(0, 0, R * k, r * k, n, rot + rr, rng(seed));
  c.lineJoin = "miter"; c.miterLimit = 8;
  c.strokeStyle = pal.ink; c.lineWidth = lw; c.stroke(mk(1, 0));
  c.fillStyle = pal.magenta; c.fill(mk(1, 0));
  c.fillStyle = pal.acid; c.fill(mk(0.73, 0.1));
  c.fillStyle = pal.white; c.fill(mk(0.49, 0));
}

function sfx(i: number): Def {
  return {
    b: [-1.75, -0.95, 1.75, 0.5],
    draw(c) {
      units(c, 60);
      text(c, SFX_WORDS[i]!, 0, 8, 34, { fill: pal.acid, hi: pal.white, shadow: pal.magenta, weight: 8.5, lw: 3, rot: -0.2, bounce: 0.1, seed: i, align: "c" });
    },
  };
}
function digit(i: number): Def {
  return {
    b: [-0.2, -0.46, 0.26, 0.08], tint: true,
    draw(c) {
      units(c, 60);
      text(c, String(i), 0, 0, 21, { fill: T.tint, ink: T.ink, weight: 5, lw: 2.4, align: "c", skew: 0.2 });
    },
  };
}

function fire(frame: number): Def {
  return {
    b: [-1.02, -1.02, 1.02, 1.02], tint: true,
    draw(c) {
      // burning ground: a scorched patch, flame tongues standing on it (back to front). Tint space.
      const r = rng(101);
      const patch: Pt[] = [];
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, rr = 0.86 + (r() - 0.5) * 0.24; patch.push([Math.cos(a) * rr, Math.sin(a) * rr * 0.78]); }
      c.fillStyle = T.ink; c.fill(blob(patch));
      c.fillStyle = T.shade; c.fill(blob(patch.map(([x, y]) => [x * 0.84, y * 0.84] as Pt)));
      const pts: Pt[] = [];
      for (let i = 0; i < 9; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.58; pts.push([Math.cos(a) * d, Math.sin(a) * d * 0.7]); }
      pts.sort((p, q) => p[1] - q[1]);
      pts.forEach(([x, y0], i) => {
        const y = y0 + 0.12, h = 0.3 + ((i * 37) % 10) * 0.02, w = 0.11 + ((i * 13) % 5) * 0.01;
        const lean = ((i + frame) & 1 ? 0.07 : -0.07);
        const tongue = (k: number): Path2D => blob([[x - w * k, y], [x - w * 0.9 * k, y - h * 0.5 * k], [x + lean * k, y - h * k], [x + w * 0.9 * k, y - h * 0.45 * k], [x + w * k, y]]);
        c.lineJoin = "round"; c.strokeStyle = T.ink; c.lineWidth = 0.05; c.stroke(tongue(1));
        c.fillStyle = T.tint; c.fill(tongue(1));
        c.fillStyle = T.pale; c.fill(tongue(0.66));
        c.fillStyle = T.hot; c.fill(tongue(0.36));
      });
    },
  };
}

function stair(open: boolean): Def {
  return {
    b: [-0.62, -0.72, 0.62, 0.6],
    draw(c) {
      units(c, 60);
      // a hatch in the floor: a heavy frame round steps going down
      cel(c, poly([[-34, -34], [34, -34], [36, 34], [-36, 34]]), { base: pal.door, shade: pal.doorShade, sd: 6, hi: pal.doorHi, hw: 2.4, lw: LW });
      const well = poly([[-26, -26], [26, -26], [26, 26], [-26, 26]]);
      cel(c, well, { base: pal.vent, lw: LW * 0.8 }, (k) => {
        const steps = [pal.wallFaceB, pal.wallFace, pal.wallFaceShade, pal.floorLo];
        for (let i = 0; i < 4; i++) {
          k.fillStyle = steps[i]!; k.fillRect(-26, -26 + i * 13, 52, 13);
          k.fillStyle = open ? pal.brass : pal.wallFaceHi; k.fillRect(-26, -26 + i * 13, 52, open ? 3 : 2);
        }
        if (!open) for (let i = -2; i <= 2; i++) { k.fillStyle = pal.steelDark; k.fillRect(i * 11 - 2.5, -26, 5, 52); k.fillStyle = pal.steel; k.fillRect(i * 11 - 2.5, -26, 1.6, 52); }
      });
      if (open) {
        // brass is for you: the way down, lit
        for (const sx of [-1, 1]) cel(c, poly([[sx * 28, -38], [sx * 37, -38], [sx * 38, 36], [sx * 29, 36]]), { base: pal.brass, shade: pal.brassShade, sd: 3, hi: pal.brassLight, hw: 1.6, lw: LW * 0.8 });
        c.fillStyle = pal.ink; c.fill(poly([[-9, -43], [9, -43], [0, -31]]));
        c.fillStyle = pal.brass; c.fill(poly([[-6, -42], [6, -42], [0, -34]]));
      } else {
        cel(c, oval(0, 0, 8, 8, 0, 8), { base: pal.steelDark, hi: pal.steel, hw: 2, lw: LW * 0.8 });
      }
    },
  };
}

type Box = [number, number, number, number];
const tintDef = (b: Box, draw: (c: Ctx) => void): Def => ({ b, draw, tint: true });
/** line weight for effect sprites drawn straight in tiles */
const EW = 0.05;

const DEFS: Record<(typeof PLAIN)[number], () => Def> = {
  solid: () => ({ b: [0, 0, 0.1, 0.1], solid: true, draw: (c) => { c.fillStyle = "#ffffff"; c.fillRect(-1, -1, 3, 3); } }),
  arm: armDef,
  pistol: pistolDef,
  bRound: () => comet(0.85, 0.13),
  bPellet: () => comet(0.5, 0.1),
  bSlug: () => comet(1.25, 0.2),
  bBell: () => tintDef([-0.3, -0.3, 0.3, 0.3], (c) => {
    // a bell shot: a ringing orb, hot inside, with a ring round it
    c.strokeStyle = T.ink; c.lineWidth = 0.1; c.stroke(oval(0, 0, 0.23, 0.23, 0, 12));
    c.strokeStyle = T.tint; c.lineWidth = 0.05; c.stroke(oval(0, 0, 0.23, 0.23, 0, 12));
    c.fillStyle = T.ink; c.fill(oval(0, 0, 0.17, 0.17, 0, 10));
    c.fillStyle = T.tint; c.fill(oval(0, 0, 0.13, 0.13, 0, 10));
    c.fillStyle = T.hot; c.fill(oval(-0.02, -0.02, 0.07, 0.07, 0, 8));
  }),
  bShard: () => tintDef([-0.3, -0.13, 0.3, 0.13], (c) => {
    const p = poly([[0.24, 0], [-0.16, -0.09], [-0.06, 0], [-0.2, 0.08]]);
    c.lineJoin = "miter"; c.strokeStyle = T.ink; c.lineWidth = 0.07; c.stroke(p);
    c.fillStyle = T.tint; c.fill(p);
    c.fillStyle = T.hot; c.fill(poly([[0.2, 0], [-0.08, -0.045], [-0.02, 0]]));
  }),
  bClot: () => tintDef([-0.26, -0.24, 0.26, 0.24], (c) => {
    // a lobbed clot: theirs, so it is drawn to be tinted vermilion
    const p = blob([[-0.18, 0.02], [-0.12, -0.16], [0.06, -0.19], [0.19, -0.06], [0.16, 0.13], [-0.02, 0.18]]);
    c.strokeStyle = T.ink; c.lineWidth = 0.09; c.lineJoin = "round"; c.stroke(p);
    c.fillStyle = T.tint; c.fill(p);
    c.fillStyle = T.shade; c.fill(blob([[0.0, 0.04], [0.14, -0.02], [0.14, 0.12], [0, 0.16]]));
    c.fillStyle = T.hot; c.fill(oval(-0.05, -0.06, 0.06, 0.045, -0.5, 6));
  }),
  bMag: () => ({
    b: [-0.24, -0.17, 0.24, 0.17],
    draw(c) {
      units(c, 60);
      cel(c, poly([[-11, -7], [11, -7], [11, 7], [-11, 7]]), { base: pal.brass, hi: pal.brassLight, hw: 1.6, lw: LW * 0.8 });
      c.fillStyle = pal.ink; c.fillRect(-11, -1, 22, 2); c.fillStyle = pal.brassShade; c.fillRect(-8, 3, 16, 2);
    },
  }),
  brass: () => ({
    b: [-0.26, -0.3, 0.26, 0.24],
    draw(c) {
      units(c, 60);
      // a brass hex nut with a glint: for you
      cel(c, star(0, 0, 10.5, 9, 6, 0.4), { base: pal.brass, shade: pal.brassShade, sd: 4, hi: pal.brassLight, hw: 1.5, lw: LW * 0.75 });
      c.fillStyle = pal.ink; c.fill(oval(0, 0, 3.6, 3.2, 0, 6));
      c.fillStyle = pal.white; c.fill(star(-6, -8, 7, 1.1, 4, 0));
    },
  }),
  pip: () => ({
    b: [-0.3, -0.34, 0.3, 0.28],
    draw(c) {
      units(c, 60);
      // a life pip: the slanted pink tile off your belt
      const p = poly([[-8, -11], [13, -11], [8, 11], [-13, 11]]);
      cel(c, p, { base: pal.magenta, shade: pal.magentaShade, sd: 5, hi: pal.pink, hw: 2, rim2: pal.cyan, rim2Dir: [1, 0.2], rw: 2, lw: LW * 0.85 });
      c.fillStyle = pal.white; c.fill(poly([[-5, -8], [2, -8], [0, -2], [-7, -2]]));
      c.fillStyle = pal.white; c.fill(star(9, -12, 7, 1.1, 4, 0));
    },
  }),
  shadow: () => ({ b: [-0.5, -0.18, 0.5, 0.18], draw: (c) => { c.fillStyle = pal.shadow; c.fill(oval(0, 0, 0.5, 0.17, 0, 12)); } }),
  // tells (tint space; the ground batch gives them their fixed alpha)
  tellRing: () => tintDef([-2.02, -2.02, 2.02, 2.02], (c) => {
    // a dashed ring with ticks pointing in: hard-edged, turning slowly
    for (let i = 0; i < 16; i++) {
      const a0 = (i / 16) * TAU, a1 = a0 + (TAU / 16) * 0.66;
      c.beginPath(); c.arc(0, 0, 1.98, a0, a1); c.arc(0, 0, 1.8, a1, a0, true); c.closePath();
      c.fillStyle = T.tint; c.fill();
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.13;
      c.fillStyle = T.tint;
      c.fill(poly([[Math.cos(a - 0.05) * 1.8, Math.sin(a - 0.05) * 1.8], [Math.cos(a + 0.05) * 1.8, Math.sin(a + 0.05) * 1.8], [Math.cos(a) * 1.5, Math.sin(a) * 1.5]]));
    }
  }),
  tellDisc: () => tintDef([-2, -2, 2, 2], (c) => { c.fillStyle = T.tint; c.beginPath(); c.arc(0, 0, 1.98, 0, TAU); c.fill(); }),
  tellDash: () => tintDef([0, -0.06, DASH_LEN, 0.06], (c) => {
    c.fillStyle = T.tint;
    for (let d = 0; d < DASH_LEN; d += 0.75) c.fillRect(d, -0.045, 0.5, 0.09);
  }),
  tellChevron: () => tintDef([-0.05, -0.5, 0.7, 0.5], (c) => {
    c.fillStyle = T.tint;
    c.fill(poly([[0, -0.42], [0.25, -0.42], [0.62, 0], [0.25, 0.42], [0, 0.42], [0.37, 0]]));
  }),
  tellHead: () => tintDef([-0.02, -0.8, 0.9, 0.8], (c) => { c.fillStyle = T.tint; c.fill(poly([[0, -0.76], [0.86, 0], [0, 0.76]])); }),
  blastStar: () => tintDef([-1.06, -1.06, 1.06, 1.06], (c) => tintStar(c, 0.98, 0.5, 9, 0.2, 5, 0.09)),
  muzzleStar: () => ({
    b: [-0.2, -0.62, 1.6, 0.62],
    draw(c) {
      units(c, 60);
      // the muzzle flash: a spiked tongue along +x. Ink, magenta, acid, white-hot.
      const sh = (s: number): Path2D => poly([[-8 * s, 0], [4 * s, -10 * s], [-2 * s, -34 * s], [20 * s, -14 * s], [34 * s, -30 * s], [38 * s, -9 * s], [92 * s, 0], [38 * s, 9 * s], [34 * s, 30 * s], [20 * s, 14 * s], [-2 * s, 34 * s], [4 * s, 10 * s]]);
      c.lineJoin = "miter"; c.strokeStyle = pal.ink; c.lineWidth = 6; c.stroke(sh(1));
      c.fillStyle = pal.magenta; c.fill(sh(1));
      c.translate(3, 0); c.fillStyle = pal.acid; c.fill(sh(0.8)); c.fillStyle = pal.white; c.fill(sh(0.5));
    },
  }),
  impactStar: () => ({ b: [-1.1, -1.1, 1.1, 1.1], draw: (c) => hotStar(c, 0.98, 0.3, 9, 0.4, 41, 0.1) }),
  glint: () => tintDef([-0.5, -0.5, 0.5, 0.5], (c) => {
    c.lineJoin = "miter"; c.strokeStyle = T.ink; c.lineWidth = 0.07; c.stroke(star(0, 0, 0.44, 0.09, 4, 0));
    c.fillStyle = T.tint; c.fill(star(0, 0, 0.44, 0.09, 4, 0));
    c.fillStyle = T.hot; c.fill(star(0, 0, 0.27, 0.05, 4, 0));
  }),
  ring: () => tintDef([-1.06, -1.06, 1.06, 1.06], (c) => {
    // a shock ring: a jagged band, ink outside, hot inside
    const r = rng(77), outer: Pt[] = [], inner: Pt[] = [];
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU, k = i % 2 ? 1 : 0.93 + r() * 0.04;
      outer.push([Math.cos(a) * 0.98 * k, Math.sin(a) * 0.98 * k]);
      inner.push([Math.cos(a) * 0.84 * k, Math.sin(a) * 0.84 * k]);
    }
    const band = (o: Pt[], i: Pt[], col: string): void => {
      const p = new Path2D(); p.addPath(poly(o)); p.addPath(poly(i));
      c.fillStyle = col; c.fill(p, "evenodd");
    };
    band(outer.map(([x, y]) => [x * 1.04, y * 1.04] as Pt), inner.map(([x, y]) => [x * 0.95, y * 0.95] as Pt), T.ink);
    band(outer, inner, T.tint);
    band(outer.map(([x, y]) => [x * 0.95, y * 0.95] as Pt), inner.map(([x, y]) => [x * 1.02, y * 1.02] as Pt), T.hot);
  }),
  splat0: () => splat(0), splat1: () => splat(1), splat2: () => splat(2), splat3: () => splat(3),
  droplet: () => tintDef([-0.14, -0.12, 0.14, 0.12], (c) => { c.fillStyle = T.tint; c.fill(poly([[-0.1, -0.03], [0.12, -0.08], [0.02, 0.1]])); }),
  spark: () => tintDef([-0.2, -0.05, 0.2, 0.05], (c) => {
    taper(c, [[-0.18, 0], [0, 0], [0.18, 0]], 0.08, T.tint, 0.7, 0.1);
    taper(c, [[-0.06, 0], [0.16, 0]], 0.034, T.hot, 0.6, 0.1);
  }),
  streak: () => tintDef([-0.9, -0.05, 0.9, 0.05], (c) => taper(c, [[-0.88, 0], [0, 0], [0.88, 0]], 0.075, T.hot, 0.8, 0.15)),
  casing: () => ({
    b: [-0.11, -0.07, 0.11, 0.07],
    draw(c) { units(c, 60); cel(c, rect(-4.5, -2.2, 9, 4.4), { base: pal.brass, hi: pal.brassLight, hw: 1, lw: LW * 0.55 }); },
  }),
  puff: () => ({
    b: [-0.78, -0.42, 0.78, 0.26],
    draw(c) {
      units(c, 90);
      // the soot they rise out of (and go back to): a pool with wisps
      wisps(c, [[-30, -10], [-6, -16], [22, -10]], 2, 24, 14);
      cel(c, blob([[-56, 4], [-50, -12], [-20, -20], [14, -20], [48, -14], [58, 2], [36, 14], [-30, 14]]), sootCel(LW * 0.9, 5, 3));
    },
  }),
  fire0: () => fire(0), fire1: () => fire(1),
  stun: () => ({
    b: [-0.5, -0.2, 0.5, 0.2],
    draw(c) {
      units(c, 60);
      for (let i = 0; i < 3; i++) {
        const p = star(-17 + i * 17, i === 1 ? -3 : 2, 8, 3, 4, i * 0.4);
        c.lineJoin = "miter"; c.strokeStyle = pal.ink; c.lineWidth = 4; c.stroke(p);
        c.fillStyle = i === 1 ? pal.white : pal.acid; c.fill(p);
      }
    },
  }),
  stairClosed: () => stair(false), stairOpen: () => stair(true),
  doorFace: () => ({
    // one tile of a shut door in a wall that runs across: its top, and below it the barred shutter you see from the south
    b: [-0.52, -0.52, 0.52, 0.52],
    draw(c) {
      units(c, 60);
      cel(c, rect(-30, -30, 60, 60), { base: pal.floorLo, lw: LW * 0.9 }, (k) => {
        for (let y = -6; y < 30; y += 9) { k.fillStyle = pal.steelDark; k.fillRect(-30, y, 60, 6); k.fillStyle = pal.door; k.fillRect(-30, y, 60, 2); }
        // hazard lip: locked
        k.fillStyle = pal.ink; k.fillRect(-30, 19, 60, 11);
        k.save(); k.beginPath(); k.rect(-30, 21, 60, 7); k.clip();
        k.fillStyle = pal.acid;
        for (let x = -44; x < 40; x += 16) k.fill(poly([[x, 28], [x + 8, 28], [x + 16, 21], [x + 8, 21]]));
        k.restore();
        k.fillStyle = pal.door; k.fillRect(-30, -30, 60, 22);
        k.fillStyle = pal.doorHi; k.fillRect(-30, -30, 60, 2.4);
        k.fillStyle = pal.doorShade; k.fillRect(-30, -13, 60, 5);
        k.fillStyle = pal.ink; k.fillRect(-30, -8.5, 60, 2.5);
      });
    },
  }),
  doorTop: () => ({
    // one tile of a shut door seen from above (in a side wall, or in a wall whose face you cannot see)
    b: [-0.52, -0.52, 0.52, 0.52],
    draw(c) {
      units(c, 60);
      cel(c, rect(-30, -30, 60, 60), { base: pal.door, shade: pal.doorShade, sd: 6, hi: pal.doorHi, hw: 2.2, lw: LW * 0.9 }, (k) => {
        k.fillStyle = pal.ink; k.fillRect(-30, -8, 60, 16);
        k.save(); k.beginPath(); k.rect(-30, -6, 60, 12); k.clip();
        k.fillStyle = pal.acid;
        for (let x = -44; x < 40; x += 16) k.fill(poly([[x, 6], [x + 8, 6], [x + 20, -6], [x + 12, -6]]));
        k.restore();
      });
    },
  }),
  bench: () => ({
    b: [-1.05, -1.3, 1.05, 0.1],
    draw(c) {
      units(c, 60);
      // the smith's bench: brass is for you
      for (const lx of [-46, 40]) cel(c, rect(lx, -30, 9, 30), { base: pal.doorShade, lw: LW * 0.8 });
      cel(c, poly([[-54, -46], [54, -46], [52, -22], [-52, -22]]), { base: pal.door, shade: pal.doorShade, sd: 7, hi: pal.doorHi, hw: 2, rim2: pal.cyan, rim2Dir: [1, 0], rw: 2.4, lw: LW });
      cel(c, poly([[-58, -56], [58, -56], [56, -46], [-56, -46]]), { base: pal.brass, shade: pal.brassShade, sd: 4, hi: pal.brassLight, hw: 2, lw: LW });
      cel(c, poly([[14, -74], [38, -74], [36, -56], [16, -56]]), { base: pal.brass, shade: pal.brassShade, sd: 5, hi: pal.brassLight, hw: 2, lw: LW * 0.9 }); // vise
      cel(c, rect(-36, -66, 12, 10), { base: pal.steel, hi: pal.white, hw: 1.4, lw: LW * 0.8 });   // a part waiting
      c.fillStyle = pal.white; c.fill(star(-34, -70, 9, 1.4, 4, 0));
      taper(c, [[-12, -58], [0, -66], [8, -58]], 3.4, pal.ink, 0.2, 0.2);
    },
  }),

  // ───────────── the loud parts (tint space unless they carry their own colours) ─────────────
  bSaw: () => tintDef([-0.4, -0.4, 0.4, 0.4], (c) => {
    const teeth = 12, r0 = 0.34, r1 = 0.24, pts: Pt[] = [];
    for (let i = 0; i < teeth; i++) {
      const a0 = (i / teeth) * TAU, a1 = a0 + (0.62 / teeth) * TAU;
      pts.push([Math.cos(a0) * r1, Math.sin(a0) * r1], [Math.cos(a1) * r0, Math.sin(a1) * r0]);
    }
    const blade = poly(pts);
    c.lineJoin = "miter"; c.strokeStyle = T.ink; c.lineWidth = 0.08; c.stroke(blade);
    c.fillStyle = T.tint; c.fill(blade);
    c.fillStyle = T.hot; c.beginPath(); c.arc(0, 0, 0.2, 0, TAU); c.arc(0, 0, 0.15, 0, TAU, true); c.fill("evenodd");
    c.fillStyle = T.ink; c.beginPath(); c.arc(0, 0, 0.09, 0, TAU); c.fill();
    c.fillStyle = T.shade; c.beginPath(); c.arc(0, 0, 0.05, 0, TAU); c.fill();
  }),
  bMissile: () => tintDef([-0.4, -0.2, 0.36, 0.2], (c) => {
    const fins = poly([[-0.3, -0.16], [-0.12, -0.05], [-0.12, 0.05], [-0.3, 0.16], [-0.24, 0]]);
    const body = new Path2D(); body.moveTo(-0.24, -0.075); body.lineTo(0.12, -0.075); body.quadraticCurveTo(0.31, 0, 0.12, 0.075); body.lineTo(-0.24, 0.075); body.closePath();
    c.lineJoin = "round"; c.strokeStyle = T.ink; c.lineWidth = 0.08; c.stroke(fins); c.stroke(body);
    c.fillStyle = T.shade; c.fill(fins);
    c.fillStyle = T.tint; c.fill(body);
    c.fillStyle = T.hot; c.fillRect(-0.2, -0.06, 0.28, 0.035);
    c.fillStyle = T.ink; c.fillRect(0.03, -0.075, 0.04, 0.15);
  }),
  bFlame: () => tintDef([-0.4, -0.32, 0.42, 0.32], (c) => {
    // a lick of flame along +x: ink, tint, pale, a hot core
    const tongue = (k: number): Path2D => blob([[0.38 * k, 0], [0.1 * k, -0.26 * k], [-0.26 * k, -0.18 * k], [-0.34 * k, 0], [-0.24 * k, 0.2 * k], [0.12 * k, 0.24 * k]]);
    c.lineJoin = "round"; c.strokeStyle = T.ink; c.lineWidth = 0.07; c.stroke(tongue(1));
    c.fillStyle = T.tint; c.fill(tongue(1));
    c.fillStyle = T.pale; c.fill(tongue(0.6));
    c.fillStyle = T.hot; c.fill(tongue(0.26));
  }),
  bRing: () => tintDef([-0.34, -0.34, 0.34, 0.34], (c) => {
    // a chakram: a ring with six hooked blades
    const blades = new Path2D();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      blades.addPath(poly([[Math.cos(a) * 0.19, Math.sin(a) * 0.19], [Math.cos(a + 0.55) * 0.3, Math.sin(a + 0.55) * 0.3], [Math.cos(a + 0.75) * 0.19, Math.sin(a + 0.75) * 0.19]]));
    }
    c.lineJoin = "miter"; c.strokeStyle = T.ink; c.lineWidth = 0.07; c.stroke(blades);
    c.beginPath(); c.arc(0, 0, 0.165, 0, TAU); c.lineWidth = 0.15; c.stroke();
    c.fillStyle = T.tint; c.fill(blades);
    c.beginPath(); c.arc(0, 0, 0.165, 0, TAU); c.strokeStyle = T.tint; c.lineWidth = 0.09; c.stroke();
    c.beginPath(); c.arc(0, 0, 0.165, 0, TAU); c.strokeStyle = T.hot; c.lineWidth = 0.03; c.stroke();
  }),
  bShell: () => tintDef([-0.28, -0.34, 0.28, 0.28], (c) => {
    c.strokeStyle = T.ink; c.lineWidth = 0.08; c.beginPath(); c.arc(0, 0, 0.21, 0, TAU); c.stroke(); c.strokeRect(-0.05, -0.29, 0.1, 0.1);
    c.fillStyle = T.tint; c.beginPath(); c.arc(0, 0, 0.21, 0, TAU); c.fill();
    c.fillStyle = T.shade; c.fillRect(-0.21, -0.03, 0.42, 0.08); c.fillRect(-0.05, -0.29, 0.1, 0.1);
    c.fillStyle = T.hot; c.fill(oval(-0.08, -0.1, 0.06, 0.035, -0.6, 6));
  }),
  bBomblet: () => tintDef([-0.17, -0.2, 0.17, 0.17], (c) => {
    c.strokeStyle = T.ink; c.lineWidth = 0.06; c.beginPath(); c.arc(0, 0, 0.11, 0, TAU); c.stroke();
    c.fillStyle = T.tint; c.beginPath(); c.arc(0, 0, 0.11, 0, TAU); c.fill();
    c.fillStyle = T.hot; c.fill(star(0.05, -0.12, 0.07, 0.02, 4, 0.3));
  }),
  bMine: () => tintDef([-0.42, -0.42, 0.42, 0.42], (c) => {
    const spikes = star(0, 0, 0.36, 0.2, 6, 0);
    c.lineJoin = "miter"; c.strokeStyle = T.ink; c.lineWidth = 0.08; c.stroke(spikes);
    c.fillStyle = T.shade; c.fill(spikes);
    c.beginPath(); c.arc(0, 0, 0.22, 0, TAU); c.fillStyle = T.ink; c.fill();
    c.beginPath(); c.arc(0, 0, 0.18, 0, TAU); c.fillStyle = T.tint; c.fill();
    c.beginPath(); c.arc(0, 0, 0.08, 0, TAU); c.fillStyle = T.hot; c.fill();
  }),
  bBee: () => ({
    b: [-0.26, -0.24, 0.28, 0.24],
    draw(c) {
      units(c, 60);
      // wings (ice), a striped brass body, a sting (+x is forward)
      for (const s of [-1, 1]) { c.fillStyle = pal.ink; c.fill(oval(-1, s * 7, 7.5, 5, s * 0.5, 7)); c.fillStyle = pal.ice; c.fill(oval(-1, s * 7, 5.5, 3.2, s * 0.5, 7)); }
      cel(c, oval(0, 0, 9, 5.4), { base: pal.brass, hi: pal.brassLight, hw: 1.2, lw: LW * 0.6 });
      c.fillStyle = pal.ink; c.fillRect(-3.6, -5, 2.2, 10); c.fillRect(1.6, -5, 2.2, 10);
      c.fill(poly([[-9, -1.4], [-14, 0], [-9, 1.4]])); c.fill(oval(9, 0, 3.2, 3.2, 0, 6));
    },
  }),
  bDrone: () => ({
    b: [-0.5, -0.46, 0.5, 0.36],
    draw(c) {
      units(c, 60);
      // a brass clockwork drone: two rotors on a bar, a body with a cyan lens
      taper(c, [[-20, -8], [0, -9], [20, -8]], 5, pal.ink, 0, 0);
      for (const x of [-20, 20]) {
        cel(c, oval(x, -13, 8, 2.6), { base: pal.steel, lw: LW * 0.6 });
        cel(c, rect(x - 2, -11, 4, 5), { base: pal.brassShade, lw: LW * 0.5 });
      }
      cel(c, oval(0, 1, 12, 9.5), { base: pal.brass, shade: pal.brassShade, sd: 4, hi: pal.brassLight, hw: 1.6, rim2: pal.cyan, rim2Dir: [1, 0.2], rw: 1.8, lw: LW * 0.8 });
      c.fillStyle = pal.ink; c.fill(oval(2.5, 3.5, 5, 5, 0, 8));
      c.fillStyle = pal.cyan; c.fill(oval(2.5, 3.5, 3.2, 3.2, 0, 8));
      c.fillStyle = pal.white; c.fillRect(0.6, 1.6, 1.8, 1.8);
      taper(c, [[-5, 10], [-7, 16]], 2.6, pal.ink, 0.1, 0.5); taper(c, [[5, 10], [7, 16]], 2.6, pal.ink, 0.1, 0.5);
    },
  }),
  bGhost: () => tintDef([-0.16, -0.13, 0.5, 0.13], (c) => {
    // the pistol's outline, hollow: the ghost of your gun
    units(c, HERO_U);
    const gun = new Path2D();
    gun.addPath(poly([[26, -4.5], [47, -4], [47, 4], [26, 4.5]]));
    gun.addPath(poly([[-9, -7.5], [30, -6.5], [32, 0], [30, 6.5], [-9, 7.5], [-12, 0]]));
    c.lineJoin = "round"; c.strokeStyle = T.ink; c.lineWidth = 5; c.stroke(gun);
    c.fillStyle = T.tint; c.fill(gun);
    c.fillStyle = T.hot; c.fillRect(-4, -4.5, 30, 2.2);
    c.fillStyle = T.ink; c.fillRect(6, -1.6, 13, 3.2);
  }),
  reticle: () => tintDef([-0.52, -0.52, 0.52, 0.52], (c) => {
    c.lineCap = "butt"; c.lineJoin = "miter";
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
      const p = poly([[sx * 0.44, sy * 0.16], [sx * 0.44, sy * 0.44], [sx * 0.16, sy * 0.44]], false);
      c.strokeStyle = T.ink; c.lineWidth = 0.15; c.stroke(p);
      c.strokeStyle = T.tint; c.lineWidth = 0.075; c.stroke(p);
    }
    c.fillStyle = T.ink; c.fill(star(0, 0, 0.13, 0.05, 4, 0));
    c.fillStyle = T.hot; c.fill(star(0, 0, 0.09, 0.03, 4, 0));
  }),
  vortex: () => tintDef([-1.04, -1.04, 1.04, 1.04], (c) => {
    // a dark eye and four tapered spiral arms
    for (let arm = 0; arm < 4; arm++) {
      const a0 = (arm / 4) * TAU, pts: Pt[] = [];
      for (let i = 0; i <= 10; i++) { const t = i / 10, a = a0 + t * 2.6, r = 0.16 + t * 0.8; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
      taper(c, pts, 0.3, T.ink, 0.05, 0.9);
      taper(c, pts, 0.2, T.tint, 0.05, 0.9);
      taper(c, pts.slice(0, 7), 0.07, T.hot, 0.1, 0.9);
    }
    c.fillStyle = T.ink; c.beginPath(); c.arc(0, 0, 0.24, 0, TAU); c.fill();
    c.strokeStyle = T.hot; c.lineWidth = 0.035; c.beginPath(); c.arc(0, 0, 0.15, 0, TAU); c.stroke();
  }),
  cone: () => tintDef([-0.05, -0.8, 1.06, 0.8], (c) => {
    // a shockwave front: jagged arc bands opening along +x, the apex at the origin
    const half = 0.62;
    const band = (r0: number, r1: number, col: string, jag: number): void => {
      const pts: Pt[] = [];
      for (let i = 0; i <= 12; i++) { const a = -half + (i / 12) * half * 2, k = i % 2 ? 1 : 1 + jag; pts.push([Math.cos(a) * r1 * k, Math.sin(a) * r1 * k]); }
      for (let i = 12; i >= 0; i--) { const a = -half + (i / 12) * half * 2; pts.push([Math.cos(a) * r0, Math.sin(a) * r0]); }
      c.fillStyle = col; c.fill(poly(pts));
    };
    band(0.74, 1.0, T.ink, 0.04); band(0.78, 0.96, T.tint, 0.04); band(0.8, 0.87, T.hot, 0);
    band(0.52, 0.6, T.ink, 0); band(0.54, 0.58, T.pale, 0);
  }),
  smoke: () => tintDef([-0.34, -0.34, 0.34, 0.34], (c) => {
    const p = blob([[-0.24, 0.06], [-0.2, -0.16], [0, -0.26], [0.2, -0.18], [0.27, 0.04], [0.12, 0.22], [-0.1, 0.22]]);
    c.lineJoin = "round"; c.strokeStyle = T.ink; c.lineWidth = 0.05; c.stroke(p);
    c.fillStyle = T.tint; c.fill(p);
    c.fillStyle = T.pale; c.fill(oval(-0.06, -0.08, 0.13, 0.1, 0.3, 7));
  }),
  flameP: () => tintDef([-0.17, -0.34, 0.17, 0.08], (c) => {
    const f = (k: number): Path2D => blob([[-0.11 * k, 0], [-0.1 * k, -0.14 * k], [0.02 * k, -0.3 * k], [0.1 * k, -0.13 * k], [0.11 * k, 0]]);
    c.lineJoin = "round"; c.strokeStyle = T.ink; c.lineWidth = 0.05; c.stroke(f(1));
    c.fillStyle = T.tint; c.fill(f(1)); c.fillStyle = T.pale; c.fill(f(0.66)); c.fillStyle = T.hot; c.fill(f(0.36));
  }),
  orb: () => tintDef([-0.34, -0.34, 0.34, 0.34], (c) => {
    c.fillStyle = T.ink; c.fill(star(0, 0, 0.32, 0.24, 8, 0.2));
    c.fillStyle = T.tint; c.fill(star(0, 0, 0.27, 0.2, 8, 0.2));
    c.fillStyle = T.pale; c.fill(oval(0, 0, 0.17, 0.17, 0, 8));
    c.fillStyle = T.hot; c.fill(oval(0, 0, 0.1, 0.1, 0, 8));
  }),

  // ───────────── juice ─────────────
  burstLines: () => ({ b: [-1.6, -1.6, 1.6, 1.6], draw: (c) => speedLines(c, 0, 0, 0.62, 1.58, 22, rng(40), pal.white, 0.07) }),
  sfx0: () => sfx(0), sfx1: () => sfx(1), sfx2: () => sfx(2), sfx3: () => sfx(3), sfx4: () => sfx(4), sfx5: () => sfx(5),
  d0: () => digit(0), d1: () => digit(1), d2: () => digit(2), d3: () => digit(3), d4: () => digit(4),
  d5: () => digit(5), d6: () => digit(6), d7: () => digit(7), d8: () => digit(8), d9: () => digit(9),
};
void EW; void hatch; void jit;

const BODY_DEFS: Record<BodyName, () => Def> = {
  hero0: () => hero(0), hero1: () => hero(1), hero2: () => hero(2),
  drudge0: () => drudge(0), drudge1: () => drudge(1),
  skitter0: () => skitter(0), skitter1: () => skitter(1),
  ramhorn0: () => ramhorn(0), ramhorn1: () => ramhorn(1), ramhornWindup: () => ramhorn(2), ramhornAttack: () => ramhorn(3),
  cinder0: () => cinder(0), cinder1: () => cinder(1), cinderWindup: () => cinder(2),
};

/** The same body mirrored: the box flips, and ink.ts mirrors the light and the rims back. */
function mirror(def: Def): Def {
  const [x0, y0, x1, y1] = def.b;
  return {
    b: [-x1, y0, -x0, y1],
    draw(c) {
      c.scale(-1, 1);
      setFlip(true); mirrored = true;
      try { def.draw(c); } finally { setFlip(false); mirrored = false; }
    },
  };
}

// ───────────── packing and drawing ─────────────

let canvas: HTMLCanvasElement | null = null;

/** Draw (or redraw) the whole sheet from config.render. Returns the canvas; SPR is rewritten. */
export function drawSheet(): HTMLCanvasElement {
  pal = config.render.palette;
  setInk(pal.ink);
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.width = SHEET_SIZE;
    canvas.height = SHEET_SIZE;
  }
  const defs: Def[] = [];
  for (const n of PLAIN) defs.push(DEFS[n]());
  for (const n of BODIES) { const d = BODY_DEFS[n](); defs.push(d, mirror(d)); }
  packAtlas(canvas, defs, config.render.pxPerTile, Math.ceil(config.render.inkPx * 1.2) + 3, SPR);
  for (let i = 0; i < defs.length; i++) TINTED[i] = defs[i]!.tint ? 1 : 0;
  return canvas;
}

const lastKey: (string | number)[] = [];
let keyI = 0, keyChanged = false;
function check(v: string | number): void {
  if (lastKey[keyI] !== v) { lastKey[keyI] = v; keyChanged = true; }
  keyI++;
}

/** True when anything the sheets are drawn from changed since the last call. Allocates nothing. */
export function sheetChanged(): boolean {
  const r = config.render, p = r.palette as Record<string, string>;
  keyI = 0; keyChanged = false;
  check(r.pxPerTile); check(r.inkPx);
  for (const n in p) check(p[n]!);
  return keyChanged;
}
