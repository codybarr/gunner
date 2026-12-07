// Juice, render side: a particle pool, the room's ink splats, lightning, rails, shockwaves, impact bursts, sound-effect
// lettering and damage numbers, fed by s.events. Typed arrays, allocated once; every pool has a cap in config.render.
// Never writes SimState and never touches s.rng (that would change the simulation): it has its own generator.
import { BLAST_FROM_GUN, Element, Ev, Team, type SimState } from "../core/types";
import { config } from "../config";
import { TINT, put, type Batch } from "./batch";
import { COL } from "./colors";
import { S, SPR, TINTED } from "./sheet";

const Z_PARTICLES = 8, Z_SPLATS = 1, Z_TOP = 9;

/** Lightning, rails and shockwave cones: short-lived shapes drawn on top of everything. Fixed pools. */
const ARC_CAP = 128, BEAM_CAP = 24, CONE_CAP = 16;
/** Speed-line bursts, lettering and numbers: the pools; config.render caps what is alive at once. */
const BURST_CAP = 16, SFX_CAP = 16, NUM_CAP = 64;
const BURST_LIFE = 0.11;
/** sfx sprites by meaning (sheet.ts SFX_WORDS) */
const KRAK = 0, BLAM = 1, POW = 2, THOOM = 3, ZAP = 4, KRSH = 5;

export interface Fx {
  /** trauma 0..1; the camera reads it for shake */
  trauma: number;
  /** particles alive */
  count(): number;
  splatCount(): number;
  /** read this frame's events, age everything by dt */
  update(s: SimState, dt: number): void;
  draw(particles: Batch, splats: Batch): void;
  /** lightning, rails, cones, bursts, lettering, numbers, the flash frame; the view is centred on (vx, vy), vw × vh tiles */
  drawTop(top: Batch, vx: number, vy: number, vw: number, vh: number): void;
  clearSplats(): void;
  /** rocket smoke at (x, y) */
  trail(x: number, y: number, big: boolean): void;
  /** a lick of flame rising off a burning body */
  flameAt(x: number, y: number): void;
  /** sparks drawn in toward a charging muzzle; k 0..1 */
  charge(x: number, y: number, k: number): void;
  /** specks pulled into a singularity */
  suck(x: number, y: number, r: number): void;
  /** a puff of steam (an overheated gun) */
  steam(x: number, y: number): void;
  /** a small crackle of lightning on a shocked body */
  crackle(x: number, y: number): void;
}

/** Tint for an element id (Ev.Nova's b): -1 steam, 0 brass, 1 flame, 2 frost, 3 volt, 4 grav. */
export function elementColor(el: number): Float32Array {
  return el === Element.Burn ? COL.flame : el === Element.Chill ? COL.frost : el === Element.Shock ? COL.volt
    : el === Element.Mark ? COL.grav : el < 0 ? COL.steam : COL.brass;
}

export function createFx(): Fx {
  const cap = Math.max(16, config.render.maxParticles | 0);
  const x = new Float32Array(cap), y = new Float32Array(cap), h = new Float32Array(cap);
  const vx = new Float32Array(cap), vy = new Float32Array(cap), vh = new Float32Array(cap);
  const age = new Float32Array(cap), life = new Float32Array(cap);
  const rot = new Float32Array(cap), vrot = new Float32Array(cap);
  const size = new Float32Array(cap), endScale = new Float32Array(cap);
  const drag = new Float32Array(cap), grav = new Float32Array(cap);
  const spr = new Uint16Array(cap), stretch = new Uint8Array(cap);
  const cr = new Float32Array(cap), cg = new Float32Array(cap), cb = new Float32Array(cap);
  let n = 0;

  const sCap = Math.max(1, config.render.maxSplats | 0);
  const sx = new Float32Array(sCap), sy = new Float32Array(sCap), srot = new Float32Array(sCap), sscale = new Float32Array(sCap);
  const sspr = new Uint16Array(sCap), sflip = new Int8Array(sCap);
  let sn = 0, sHead = 0;

  // lightning: from (x0, y0) to (x1, y1); width; age/life
  const ax0 = new Float32Array(ARC_CAP), ay0 = new Float32Array(ARC_CAP), ax1 = new Float32Array(ARC_CAP), ay1 = new Float32Array(ARC_CAP);
  const aAge = new Float32Array(ARC_CAP), aLife = new Float32Array(ARC_CAP), aW = new Float32Array(ARC_CAP), aSeed = new Uint32Array(ARC_CAP);
  let an = 0, aHead = 0;
  // rails: from (x, y) along angle for len
  const bx = new Float32Array(BEAM_CAP), by = new Float32Array(BEAM_CAP), bAng = new Float32Array(BEAM_CAP), bLen = new Float32Array(BEAM_CAP);
  const bAge = new Float32Array(BEAM_CAP), bLife = new Float32Array(BEAM_CAP);
  let bn = 0, bHead = 0;
  // shockwave cones
  const cx = new Float32Array(CONE_CAP), cy = new Float32Array(CONE_CAP), cAng = new Float32Array(CONE_CAP), cR = new Float32Array(CONE_CAP);
  const cAge = new Float32Array(CONE_CAP);
  let cn = 0, cHead = 0;
  const CONE_LIFE = 0.16, BEAM_LIFE = 0.2;
  // speed-line bursts (age ≥ BURST_LIFE = free)
  const uX = new Float32Array(BURST_CAP), uY = new Float32Array(BURST_CAP), uAge = new Float32Array(BURST_CAP).fill(9), uRot = new Float32Array(BURST_CAP), uSize = new Float32Array(BURST_CAP);
  // lettering (age ≥ life = free)
  const lX = new Float32Array(SFX_CAP), lY = new Float32Array(SFX_CAP), lAge = new Float32Array(SFX_CAP).fill(9), lLife = new Float32Array(SFX_CAP);
  const lRot = new Float32Array(SFX_CAP), lSize = new Float32Array(SFX_CAP), lWord = new Uint8Array(SFX_CAP);
  let sfxCool = 0;
  // damage numbers (age ≥ life = free)
  const nX = new Float32Array(NUM_CAP), nY = new Float32Array(NUM_CAP), nAge = new Float32Array(NUM_CAP).fill(9), nVal = new Uint16Array(NUM_CAP), nCrit = new Uint8Array(NUM_CAP);
  let numHead = 0, numsThisFrame = 0;
  let flashT = 0, flashCool = 0;

  function addArc(x0: number, y0: number, x1: number, y1: number, w: number, life: number): void {
    const i = aHead;
    aHead = (aHead + 1) % ARC_CAP;
    if (an < ARC_CAP) an++;
    ax0[i] = x0; ay0[i] = y0; ax1[i] = x1; ay1[i] = y1; aW[i] = w; aAge[i] = 0; aLife[i] = life;
    aSeed[i] = (rnd() * 4294967295) >>> 0;
  }

  let seed = 0x9e3779b9;
  function rnd(): number {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function spawn(id: number, px: number, py: number, pvx: number, pvy: number, lf: number, sz: number, end: number, col: Float32Array): number {
    let i = n;
    if (i >= cap) i = (rnd() * cap) | 0;   // full: replace one at random
    else n++;
    x[i] = px; y[i] = py; h[i] = 0; vx[i] = pvx; vy[i] = pvy; vh[i] = 0;
    age[i] = 0; life[i] = lf; rot[i] = 0; vrot[i] = 0; size[i] = sz; endScale[i] = end;
    drag[i] = 0; grav[i] = 0; spr[i] = id; stretch[i] = 0;
    cr[i] = col[0]!; cg[i] = col[1]!; cb[i] = col[2]!;
    return i;
  }

  function splat(px: number, py: number, scale: number): void {
    if (!config.render.splats) return;
    const i = sHead;
    sHead = (sHead + 1) % sCap;
    if (sn < sCap) sn++;
    sx[i] = px; sy[i] = py; srot[i] = (rnd() - 0.5) * 0.6; sscale[i] = scale * (0.85 + rnd() * 0.3);
    sspr[i] = S.splat0 + ((rnd() * 4) | 0); sflip[i] = rnd() < 0.5 ? -1 : 1;
  }

  function burst(px: number, py: number, count: number, speed: number, col: Float32Array, id: number, sz: number): void {
    for (let k = 0; k < count; k++) {
      const a = rnd() * Math.PI * 2, sp = speed * (0.4 + rnd() * 0.8);
      const i = spawn(id, px, py, Math.cos(a) * sp, Math.sin(a) * sp * 0.75, 0.25 + rnd() * 0.25, sz * (0.7 + rnd() * 0.7), 0.3, col);
      drag[i] = 7; rot[i] = rnd() * 6.28; vrot[i] = (rnd() - 0.5) * 14;
    }
  }

  /** The house impact: a magenta, acid and white star for a frame or two. */
  function impact(px: number, py: number, sz: number): void {
    if (!config.render.impactStars) return;
    const m = spawn(S.impactStar, px, py, 0, 0, 0.07, sz, 1.25, COL.white);
    cr[m] = 1; cg[m] = 1; cb[m] = 1;
    rot[m] = rnd() * 6.28;
  }

  /** Radial speed lines round a hit. Capped: with the pool busy, the hit goes without. */
  function lines(px: number, py: number, sz: number): void {
    const max = Math.min(BURST_CAP, config.render.burstMax | 0);
    let live = 0, free = -1;
    for (let i = 0; i < BURST_CAP; i++) { if (uAge[i]! < BURST_LIFE) live++; else if (free < 0) free = i; }
    if (live >= max || free < 0) return;
    uX[free] = px; uY[free] = py; uAge[free] = 0; uRot[free] = rnd() * 6.28; uSize[free] = sz;
  }

  /** Sound-effect lettering. Capped on screen and spaced in time, or a kill chain turns to noise. */
  function word(w: number, px: number, py: number, sz: number): void {
    const rc = config.render;
    if (!rc.sfx || sfxCool > 0) return;
    const max = Math.min(SFX_CAP, rc.sfxMax | 0);
    let live = 0, free = -1;
    for (let i = 0; i < SFX_CAP; i++) { if (lAge[i]! < lLife[i]!) live++; else if (free < 0) free = i; }
    if (live >= max || free < 0) return;
    sfxCool = rc.sfxGap;
    lX[free] = px + (rnd() - 0.5) * 0.8; lY[free] = py - 1.1 - rnd() * 0.5; lAge[free] = 0; lLife[free] = rc.sfxLife;
    lRot[free] = (rnd() - 0.5) * 0.3; lSize[free] = sz * rc.sfxScale; lWord[free] = w;
  }

  function number(px: number, py: number, dmg: number, crit: boolean): void {
    const rc = config.render;
    if (!rc.dmgNumbers || dmg < rc.dmgMin || numsThisFrame >= rc.dmgPerFrame) return;
    const max = Math.min(NUM_CAP, rc.dmgMax | 0);
    if (max <= 0) return;
    numsThisFrame++;
    const i = numHead;
    numHead = (numHead + 1) % max;   // the oldest is replaced
    nX[i] = px + (rnd() - 0.5) * 0.5; nY[i] = py - 0.7; nAge[i] = 0; nVal[i] = Math.min(9999, Math.round(dmg)); nCrit[i] = crit ? 1 : 0;
  }

  function flash(): void {
    const rc = config.render;
    if (rc.screenFlash <= 0 || flashCool > 0) return;
    flashT = rc.screenFlashTime; flashCool = rc.screenFlashGap;
  }

  function fromEvents(s: SimState): void {
    const q = s.events, kinds = config.enemies.kinds, rc = config.render;
    for (let e = 0; e < q.n; e++) {
      const t = q.type[e]!, ex = q.x[e]!, ey = q.y[e]!, a = q.a[e]!, b = q.b[e]!;
      switch (t) {
        case Ev.Fire: {
          const m = spawn(S.muzzleStar, ex, ey, 0, 0, 0.045, 0.5 + Math.min(0.5, b * 0.06), 1.15, COL.white);
          cr[m] = 1; cg[m] = 1; cb[m] = 1;
          rot[m] = -a;
          if (rc.casings) {
            const side = Math.cos(a) >= 0 ? -1 : 1, ea = a + side * (Math.PI / 2 + (rnd() - 0.5) * 0.6);
            const sp = 2.5 + rnd() * 1.5;
            const c = spawn(S.casing, ex - Math.cos(a) * 0.3, ey - Math.sin(a) * 0.3, Math.cos(ea) * sp, Math.sin(ea) * sp, 0.9, 1, 1, COL.white);
            cr[c] = 1; cg[c] = 1; cb[c] = 1;
            vh[c] = 3 + rnd() * 1.5; grav[c] = 22; vrot[c] = (rnd() - 0.5) * 30; drag[c] = 3;
          }
          break;
        }
        case Ev.BulletHit: {
          impact(ex, ey, b ? 0.75 : 0.36);
          number(ex, ey, a, b > 0);
          if (b) { lines(ex, ey, 1.1); word(POW, ex, ey, 0.8); }
          break;
        }
        case Ev.BulletWall: {
          for (let k = 0; k < 3; k++) {
            const sa = a + (rnd() - 0.5) * 2.2, sp = 5 + rnd() * 5;
            const i = spawn(S.spark, ex, ey, Math.cos(sa) * sp, Math.sin(sa) * sp, 0.12 + rnd() * 0.08, 0.9, 0.3, k ? COL.acid : COL.white);
            stretch[i] = 1; drag[i] = 8;
          }
          break;
        }
        case Ev.EnemyDie: {
          const kr = (kinds[a | 0]?.r ?? 0.42) / 0.42;
          burst(ex, ey - 0.3 * kr, rc.inkBurst, 5.5 * Math.sqrt(kr), COL.sootShade, S.droplet, 1.2 * kr);
          const p = spawn(S.puff, ex, ey + 0.1, 0, 0, 0.22, 0.8 * kr, 0.3, COL.white);
          cr[p] = 1; cg[p] = 1; cb[p] = 1;   // the puff is drawn in soot already
          splat(ex, ey + 0.1, kr);
          impact(ex, ey - 0.35 * kr, 0.6 * kr);
          lines(ex, ey - 0.35 * kr, 0.9 * kr);
          word(rnd() < 0.7 ? KRAK : KRSH, ex, ey, 0.75 + 0.2 * kr);
          break;
        }
        case Ev.PlayerHurt:
          fx.trauma = Math.min(1, fx.trauma + rc.shakeHurt);
          burst(ex, ey - 0.4, 6, 4.5, COL.vermilion, S.droplet, 1);
          impact(ex, ey - 0.5, 0.9);
          lines(ex, ey - 0.5, 1.5);
          flash();
          break;
        case Ev.Blast: {
          const hurtsYou = (b & Team.HurtsPlayer) !== 0 && (b & BLAST_FROM_GUN) === 0;   // your own blasts are brass, even the ones that can catch you
          spawn(S.ring, ex, ey, 0, 0, 0.2, (a * 0.35) / 0.98, 1 / 0.35, hurtsYou ? COL.vermilion : COL.brass);
          if (b & BLAST_FROM_GUN) {
            // your blast: a hard star and a few puffs (the horde's own blasts stay plain vermilion rings)
            const st = spawn(S.blastStar, ex, ey, 0, 0, 0.08, a * 0.7, 1.15, COL.brass);
            rot[st] = rnd() * 6.28;
            for (let k = 0; k < 2; k++) {
              const sa = rnd() * 6.28, sp = a * (1 + rnd());
              const j = spawn(S.smoke, ex, ey, Math.cos(sa) * sp, Math.sin(sa) * sp * 0.7 - 0.6, 0.35 + rnd() * 0.15, a * 0.35, 1.4, COL.steam);
              drag[j] = 4;
            }
            if (a >= 1.5) word(a >= 2.6 ? THOOM : BLAM, ex, ey, 0.8 + Math.min(0.5, a * 0.12));
            if (a >= 3) flash();
          } else if (hurtsYou) {
            const st = spawn(S.blastStar, ex, ey, 0, 0, 0.07, a * 0.6, 1.15, COL.vermilion);
            rot[st] = rnd() * 6.28;
          }
          fx.trauma = Math.min(1, fx.trauma + rc.shakeBlast * (hurtsYou ? 1 : 0.5));
          break;
        }
        case Ev.Dash: {
          // speed lines thrown back along the dash, and the dust kicked up
          const ca = Math.cos(a), sa = Math.sin(a);
          for (let k = 0, m = rc.dashLines | 0; k < m; k++) {
            const off = (k / Math.max(1, m - 1) - 0.5) * 1.5 + (rnd() - 0.5) * 0.15, back = 0.3 + rnd() * 0.9;
            const i = spawn(S.streak, ex - ca * back - sa * off, ey - 0.45 - sa * back + ca * off * 0.8, -ca * 7, -sa * 7, 0.14 + rnd() * 0.08, 0.7 + rnd() * 0.6, 1.3, k & 1 ? COL.white : COL.cyan);
            rot[i] = -a;
          }
          for (let k = 0; k < 2; k++) {
            const i = spawn(S.smoke, ex + (rnd() - 0.5) * 0.4, ey + 0.2, -ca * 2, -sa * 2, 0.25, 0.6, 1.5, COL.steam);
            drag[i] = 5;
          }
          break;
        }
        case Ev.Pickup: {
          const m = spawn(S.glint, ex, ey - 0.2, 0, 0, 0.09, 0.9, 0.3, COL.brassLight);
          rot[m] = rnd() * 0.6;
          break;
        }
        case Ev.FloorStart:
          fx.clearSplats();
          an = 0; bn = 0; cn = 0;
          break;
        case Ev.Arc: {
          const len = Math.hypot(a - ex, b - ey);
          addArc(ex, ey, a, b, len > 6 ? 0.2 : 0.13, 0.16);
          const i = spawn(S.glint, a, b, 0, 0, 0.06, 1.0, 0.5, COL.volt);
          rot[i] = rnd() * 6.28;
          for (let k = 0; k < 2; k++) {
            const sa = rnd() * 6.28, sp = 4 + rnd() * 5;
            const j = spawn(S.spark, a, b, Math.cos(sa) * sp, Math.sin(sa) * sp, 0.12 + rnd() * 0.1, 0.8, 0.3, COL.volt);
            stretch[j] = 1; drag[j] = 6;
          }
          if (len > 3) word(ZAP, a, b, 0.7);
          break;
        }
        case Ev.Beam: {
          const i = bHead;
          bHead = (bHead + 1) % BEAM_CAP;
          if (bn < BEAM_CAP) bn++;
          bx[i] = ex; by[i] = ey; bAng[i] = a; bLen[i] = b; bAge[i] = 0; bLife[i] = BEAM_LIFE;
          const ca = Math.cos(a), sa = Math.sin(a);
          // sparks off the end and along the line
          for (let k = 0; k < 5; k++) {
            const t = k === 0 ? b : rnd() * b, px = ex + ca * t, py = ey + sa * t, d = a + (rnd() - 0.5) * 2.6 + (k === 0 ? Math.PI : 0);
            const sp = 5 + rnd() * 6;
            const j = spawn(S.spark, px, py, Math.cos(d) * sp, Math.sin(d) * sp, 0.16 + rnd() * 0.1, 1, 0.3, COL.volt);
            stretch[j] = 1; drag[j] = 6;
          }
          const m = spawn(S.glint, ex, ey, 0, 0, 0.06, 1.8, 0.8, COL.volt);
          rot[m] = -a;
          word(ZAP, ex + ca * 2, ey + sa * 2, 1);
          fx.trauma = Math.min(1, fx.trauma + 0.12);
          break;
        }
        case Ev.Nova: {
          const col = elementColor(b);
          spawn(S.ring, ex, ey, 0, 0, 0.26, (a * 0.25) / 0.98, 1 / 0.25, col);
          if (b < 0 || b === Element.Chill) {
            // steam or frost: puffs thrown out round the ring
            for (let k = 0; k < 8; k++) {
              const sa = (k / 8) * 6.28 + rnd() * 0.5, sp = a * (2.2 + rnd() * 1.5);
              const j = spawn(S.smoke, ex, ey, Math.cos(sa) * sp, Math.sin(sa) * sp * 0.8, 0.35 + rnd() * 0.15, 0.9 + rnd() * 0.5, 1.6, col);
              drag[j] = 5; vrot[j] = (rnd() - 0.5) * 4;
            }
          } else if (b === Element.Shock) {
            for (let k = 0; k < 5; k++) {
              const sa = rnd() * 6.28, r = a * (0.5 + rnd() * 0.5);
              addArc(ex, ey, ex + Math.cos(sa) * r, ey + Math.sin(sa) * r * 0.8, 0.1, 0.14);
            }
          }
          break;
        }
        case Ev.Cone: {
          const i = cHead;
          cHead = (cHead + 1) % CONE_CAP;
          if (cn < CONE_CAP) cn++;
          cx[i] = ex; cy[i] = ey; cAng[i] = a; cR[i] = b; cAge[i] = 0;
          fx.trauma = Math.min(1, fx.trauma + 0.08);
          break;
        }
        case Ev.Status: {
          // a freeze: frost chips
          if (b === 1 && a === Element.Chill) {
            for (let k = 0; k < 5; k++) {
              const sa = rnd() * 6.28, sp = 3 + rnd() * 3;
              const j = spawn(S.bShard, ex, ey - 0.4, Math.cos(sa) * sp, Math.sin(sa) * sp, 0.3, 0.6, 0.3, COL.frost);
              stretch[j] = 1; drag[j] = 5;
            }
          }
          break;
        }
      }
    }
  }

  const fx: Fx = {
    trauma: 0,
    count: () => n,
    splatCount: () => sn,
    clearSplats() { sn = 0; sHead = 0; },
    trail(px, py, big) {
      const i = spawn(S.smoke, px + (rnd() - 0.5) * 0.08, py + (rnd() - 0.5) * 0.08, (rnd() - 0.5) * 0.6, -0.4, big ? 0.5 : 0.32, big ? 0.55 : 0.32, 1.9, COL.steam);
      vrot[i] = (rnd() - 0.5) * 3; drag[i] = 2;
    },
    flameAt(px, py) {
      const i = spawn(S.flameP, px + (rnd() - 0.5) * 0.4, py, (rnd() - 0.5) * 0.4, -1.6 - rnd(), 0.3 + rnd() * 0.15, 0.9 + rnd() * 0.5, 0.2, COL.flame);
      drag[i] = 1;
    },
    charge(px, py, k) {
      const sa = rnd() * 6.28, d = 0.6 + rnd() * 0.5;
      const i = spawn(S.spark, px + Math.cos(sa) * d, py + Math.sin(sa) * d, -Math.cos(sa) * d * 7, -Math.sin(sa) * d * 7, 0.13, 0.6 + k * 0.6, 0.2, COL.volt);
      stretch[i] = 1;
    },
    suck(px, py, r) {
      const sa = rnd() * 6.28, d = r * (1 + rnd() * 0.5), sp = d * 2.6;
      const i = spawn(S.spark, px + Math.cos(sa) * d, py + Math.sin(sa) * d, -Math.cos(sa + 0.5) * sp, -Math.sin(sa + 0.5) * sp, 0.36, 1.2, 0.2, COL.grav);
      stretch[i] = 1;
    },
    steam(px, py) {
      const i = spawn(S.smoke, px, py, (rnd() - 0.5) * 0.8, -1.4, 0.45, 0.35, 2, COL.steam);
      vrot[i] = (rnd() - 0.5) * 3;
    },
    crackle(px, py) {
      const sa = rnd() * 6.28, r = 0.35 + rnd() * 0.25;
      addArc(px - Math.cos(sa) * r, py - Math.sin(sa) * r, px + Math.cos(sa) * r, py + Math.sin(sa) * r, 0.06, 0.08);
    },
    update(s, dt) {
      fx.trauma = Math.max(0, fx.trauma - config.render.shakeDecay * dt);
      // age and move; swap-remove the dead
      for (let i = 0; i < n; i++) {
        age[i]! += dt;
        if (age[i]! >= life[i]!) {
          const j = --n;
          x[i] = x[j]!; y[i] = y[j]!; h[i] = h[j]!; vx[i] = vx[j]!; vy[i] = vy[j]!; vh[i] = vh[j]!;
          age[i] = age[j]!; life[i] = life[j]!; rot[i] = rot[j]!; vrot[i] = vrot[j]!; size[i] = size[j]!; endScale[i] = endScale[j]!;
          drag[i] = drag[j]!; grav[i] = grav[j]!; spr[i] = spr[j]!; stretch[i] = stretch[j]!;
          cr[i] = cr[j]!; cg[i] = cg[j]!; cb[i] = cb[j]!;
          i--;
          continue;
        }
        const k = Math.max(0, 1 - drag[i]! * dt);
        vx[i]! *= k; vy[i]! *= k;
        x[i]! += vx[i]! * dt; y[i]! += vy[i]! * dt;
        rot[i]! += vrot[i]! * dt;
        if (grav[i]! > 0) {
          vh[i]! -= grav[i]! * dt;
          h[i]! += vh[i]! * dt;
          if (h[i]! < 0) { h[i] = 0; vh[i] = -vh[i]! * 0.3; vx[i]! *= 0.4; vy[i]! *= 0.4; vrot[i]! *= 0.4; }
        }
      }
      for (let i = 0; i < an; i++) aAge[i]! += dt;
      for (let i = 0; i < bn; i++) bAge[i]! += dt;
      for (let i = 0; i < cn; i++) cAge[i]! += dt;
      for (let i = 0; i < BURST_CAP; i++) uAge[i]! += dt;
      for (let i = 0; i < SFX_CAP; i++) lAge[i]! += dt;
      for (let i = 0; i < NUM_CAP; i++) nAge[i]! += dt;
      if (sfxCool > 0) sfxCool -= dt;
      if (flashT > 0) flashT -= dt;
      if (flashCool > 0) flashCool -= dt;
      numsThisFrame = 0;
      fromEvents(s);
    },
    drawTop(tb, vx0, vy0, vw, vh0) {
      const rc = config.render;
      const o = S.solid * 8, u0 = SPR[o]!, v0 = SPR[o + 1]!, u1 = SPR[o + 2]!, v1 = SPR[o + 3]!;
      const ink = COL.ink, volt = COL.volt, core = COL.white;
      // speed-line bursts under everything else up here: white wedges at a fixed half alpha, a frame or two
      const bo = S.burstLines * 8;
      for (let i = 0; i < BURST_CAP; i++) {
        const t = uAge[i]! / BURST_LIFE;
        if (t >= 1) continue;
        const sc = uSize[i]! * (0.85 + t * 0.5);
        put(tb, uX[i]!, uY[i]!, Z_TOP, uRot[i]!, SPR[bo + 4]! * sc, SPR[bo + 5]! * sc, SPR[bo + 6]!, SPR[bo + 7]!,
          SPR[bo]!, SPR[bo + 1]!, SPR[bo + 2]!, SPR[bo + 3]!, 1, 1, 1, 0.5);
      }
      // lightning: each arc a crooked line of segments, re-jagged every few frames. A flat glow, ink, volt, a hot core.
      for (let pass = 0; pass < 4; pass++) {
        const c = pass === 0 ? volt : pass === 1 ? ink : pass === 2 ? volt : core;
        const al = pass === 0 ? 0.3 : 1;
        for (let i = 0; i < an; i++) {
          const t = aAge[i]! / aLife[i]!;
          if (t >= 1) continue;
          const x0 = ax0[i]!, y0 = ay0[i]!, dx = ax1[i]! - x0, dy = ay1[i]! - y0, len = Math.sqrt(dx * dx + dy * dy);
          if (len < 0.05) continue;
          const segs = len < 1.2 ? 3 : len > 8 ? 10 : Math.round(len / 0.8) + 2;
          const nx = -dy / len, ny = dx / len, amp = Math.min(0.45, len * 0.16);
          const w0 = aW[i]! * (1 - t * 0.6);
          const w = pass === 0 ? w0 * 3 : pass === 1 ? w0 + 0.09 : pass === 2 ? w0 : w0 * 0.35;
          let hh = (aSeed[i]! + (((aAge[i]! * 30) | 0) * 2654435761)) >>> 0;
          let px = x0, py = y0;
          for (let k = 1; k <= segs; k++) {
            hh = Math.imul(hh ^ (hh >>> 15), 2246822519) >>> 0;
            const f = k / segs, j = k === segs ? 0 : ((hh & 1023) / 1023 - 0.5) * 2 * amp;
            const qx = x0 + dx * f + nx * j, qy = y0 + dy * f + ny * j;
            const ex = qx - px, ey = qy - py, sl = Math.sqrt(ex * ex + ey * ey) + w * 0.5;
            put(tb, (px + qx) * 0.5, (py + qy) * 0.5, Z_TOP, -Math.atan2(ey, ex), sl, w, 0.5, 0.5, u0, v0, u1, v1, c[0]!, c[1]!, c[2]!, al);
            px = qx; py = qy;
          }
        }
      }
      // rails: a straight beam that thins out. Two flat glows, ink, volt, a hot core.
      for (let i = 0; i < bn; i++) {
        const t = bAge[i]! / bLife[i]!;
        if (t >= 1) continue;
        const w = 0.34 * (1 - t) + 0.04, len = bLen[i]!, ca = Math.cos(bAng[i]!), sa = Math.sin(bAng[i]!);
        const mx = bx[i]! + ca * len * 0.5, my = by[i]! + sa * len * 0.5, r = -bAng[i]!;
        put(tb, mx, my, Z_TOP, r, len, w * 4.2, 0.5, 0.5, u0, v0, u1, v1, volt[0]!, volt[1]!, volt[2]!, 0.16);
        put(tb, mx, my, Z_TOP, r, len, w * 2.6, 0.5, 0.5, u0, v0, u1, v1, volt[0]!, volt[1]!, volt[2]!, 0.3);
        put(tb, mx, my, Z_TOP, r, len, w + 0.12, 0.5, 0.5, u0, v0, u1, v1, ink[0]!, ink[1]!, ink[2]!, 1);
        put(tb, mx, my, Z_TOP, r, len, w, 0.5, 0.5, u0, v0, u1, v1, volt[0]!, volt[1]!, volt[2]!, 1);
        put(tb, mx, my, Z_TOP, r, len, w * 0.4, 0.5, 0.5, u0, v0, u1, v1, core[0]!, core[1]!, core[2]!, 1);
      }
      // shockwave cones: a band racing out from the muzzle
      const co = S.cone * 8;
      for (let i = 0; i < cn; i++) {
        const t = cAge[i]! / CONE_LIFE;
        if (t >= 1) continue;
        const sc = cR[i]! * (0.35 + 0.65 * t), b = COL.acid;
        put(tb, cx[i]!, cy[i]!, Z_TOP, -cAng[i]!, SPR[co + 4]! * sc, SPR[co + 5]! * sc * (1 - t * 0.3), SPR[co + 6]!, SPR[co + 7]!,
          SPR[co]!, SPR[co + 1]!, SPR[co + 2]!, SPR[co + 3]!, b[0]!, b[1]!, b[2]!, TINT + 1);
      }
      // damage numbers: pop, rise, gone
      const life = rc.dmgLife, dw = 0.3;
      for (let i = 0; i < NUM_CAP; i++) {
        const t = nAge[i]! / life;
        if (t >= 1) continue;
        const crit = nCrit[i]! === 1, sc = (crit ? 1.5 : 1) * (t < 0.15 ? 1.5 - t * 3.3 : 1);
        const c = crit ? COL.acid : COL.white;
        let v = nVal[i]!, digits = v >= 1000 ? 4 : v >= 100 ? 3 : v >= 10 ? 2 : 1;
        const py = nY[i]! - t * 0.7;
        let px = nX[i]! + (digits - 1) * dw * sc * 0.5;
        for (; digits > 0; digits--) {
          const d = (S.d0 + (v % 10)) * 8;
          v = (v / 10) | 0;
          put(tb, px, py, Z_TOP, 0.1, SPR[d + 4]! * sc, SPR[d + 5]! * sc, SPR[d + 6]!, SPR[d + 7]!,
            SPR[d]!, SPR[d + 1]!, SPR[d + 2]!, SPR[d + 3]!, c[0]!, c[1]!, c[2]!, TINT + 1);
          px -= dw * sc;
        }
      }
      // lettering: slams in big, holds, snaps shut
      for (let i = 0; i < SFX_CAP; i++) {
        const t = lAge[i]! / lLife[i]!;
        if (t >= 1) continue;
        const d = (S.sfx0 + lWord[i]!) * 8;
        const sc = lSize[i]! * (t < 0.12 ? 1.6 - t * 5 : t > 0.85 ? 1 - (t - 0.85) * 4 : 1);
        put(tb, lX[i]!, lY[i]! - t * 0.25, Z_TOP, lRot[i]!, SPR[d + 4]! * sc, SPR[d + 5]! * sc, SPR[d + 6]!, SPR[d + 7]!,
          SPR[d]!, SPR[d + 1]!, SPR[d + 2]!, SPR[d + 3]!, 1, 1, 1, 1);
      }
      // the white flash frame
      if (flashT > 0 && rc.screenFlash > 0)
        put(tb, vx0, vy0, Z_TOP, 0, vw + 2, vh0 + 2, 0.5, 0.5, u0, v0, u1, v1, core[0]!, core[1]!, core[2]!, Math.min(1, rc.screenFlash));
    },
    draw(pb, sb) {
      for (let i = 0; i < n; i++) {
        const id = spr[i]!, o = id * 8, t = age[i]! / life[i]!;
        const sc = size[i]! * (1 + (endScale[i]! - 1) * t);
        if (sc <= 0.001) continue;
        let r = rot[i]!;
        if (stretch[i]) r = -Math.atan2(vy[i]!, vx[i]!);
        put(pb, x[i]!, y[i]! - h[i]!, Z_PARTICLES, r,
          SPR[o + 4]! * sc, SPR[o + 5]! * sc, SPR[o + 6]!, SPR[o + 7]!,
          SPR[o]!, SPR[o + 1]!, SPR[o + 2]!, SPR[o + 3]!, cr[i]!, cg[i]!, cb[i]!, TINTED[id]! ? TINT : 0);
      }
      for (let i = 0; i < sn; i++) {
        const o = sspr[i]! * 8, sc = sscale[i]!;
        put(sb, sx[i]!, sy[i]!, Z_SPLATS, srot[i]!,
          SPR[o + 4]! * sc * sflip[i]!, SPR[o + 5]! * sc, SPR[o + 6]!, SPR[o + 7]!,
          SPR[o]!, SPR[o + 1]!, SPR[o + 2]!, SPR[o + 3]!, 1, 1, 1, 0);
      }
    },
  };
  return fx;
}
