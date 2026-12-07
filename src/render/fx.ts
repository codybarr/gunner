// Juice, render side: a particle pool and the room's ink splats, fed by s.events. Typed arrays, allocated once.
// Never writes SimState and never touches s.rng (that would change the simulation): it has its own generator.
import { BLAST_FROM_GUN, Element, Ev, Team, type SimState } from "../core/types";
import { config } from "../config";
import { put, type Batch } from "./batch";
import { COL } from "./colors";
import { S, SPR } from "./sheet";

const Z_PARTICLES = 8, Z_SPLATS = 1, Z_TOP = 9, Z_TOP_CORE = 9.02, Z_TOP_HOT = 9.04;

/** Lightning, rails and shockwave cones: short-lived shapes drawn on top of everything. Fixed pools. */
const ARC_CAP = 128, BEAM_CAP = 24, CONE_CAP = 16;

export interface Fx {
  /** trauma 0..1; the camera reads it for shake */
  trauma: number;
  /** particles alive */
  count(): number;
  splatCount(): number;
  /** read this frame's events, age everything by dt */
  update(s: SimState, dt: number): void;
  draw(particles: Batch, splats: Batch): void;
  /** lightning, rails, cones */
  drawTop(top: Batch): void;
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
      const i = spawn(id, px, py, Math.cos(a) * sp, Math.sin(a) * sp * 0.75, 0.25 + rnd() * 0.25, sz * (0.7 + rnd() * 0.7), 0, col);
      drag[i] = 7;
    }
  }

  function fromEvents(s: SimState): void {
    const q = s.events, kinds = config.enemies.kinds;
    for (let e = 0; e < q.n; e++) {
      const t = q.type[e]!, ex = q.x[e]!, ey = q.y[e]!, a = q.a[e]!, b = q.b[e]!;
      switch (t) {
        case Ev.Fire: {
          const m = spawn(S.muzzleStar, ex, ey, 0, 0, 0.03, 0.75 + Math.min(0.75, b * 0.08), 1, COL.brass);
          rot[m] = -a;
          if (config.render.casings) {
            const side = Math.cos(a) >= 0 ? -1 : 1, ea = a + side * (Math.PI / 2 + (rnd() - 0.5) * 0.6);
            const sp = 2.5 + rnd() * 1.5;
            const c = spawn(S.casing, ex - Math.cos(a) * 0.3, ey - Math.sin(a) * 0.3, Math.cos(ea) * sp, Math.sin(ea) * sp, 0.9, 1, 1, COL.brass);
            vh[c] = 3 + rnd() * 1.5; grav[c] = 22; vrot[c] = (rnd() - 0.5) * 30; drag[c] = 3;
          }
          break;
        }
        case Ev.BulletHit: {
          const m = spawn(S.muzzleStar, ex, ey, 0, 0, 0.05, b ? 1.3 : 0.7, 0.6, COL.brassLight);
          rot[m] = rnd() * 6.28;
          break;
        }
        case Ev.BulletWall: {
          for (let k = 0; k < 3; k++) {
            const sa = a + (rnd() - 0.5) * 2.2, sp = 5 + rnd() * 5;
            const i = spawn(S.spark, ex, ey, Math.cos(sa) * sp, Math.sin(sa) * sp, 0.12 + rnd() * 0.08, 0.9, 0.3, COL.brassLight);
            stretch[i] = 1; drag[i] = 8;
          }
          break;
        }
        case Ev.EnemyDie: {
          const kr = (kinds[a | 0]?.r ?? 0.42) / 0.42;
          burst(ex, ey - 0.3 * kr, config.render.inkBurst, 5.5 * Math.sqrt(kr), COL.ink, S.droplet, 1.1 * kr);
          const p = spawn(S.puff, ex, ey + 0.1, 0, -0.6, 0.3, 0.9 * kr, 0.2, COL.mark);
          cr[p] = 1; cg[p] = 1; cb[p] = 1;   // the puff is drawn in soot already
          splat(ex, ey + 0.1, kr);
          break;
        }
        case Ev.PlayerHurt:
          fx.trauma = Math.min(1, fx.trauma + config.render.shakeHurt);
          burst(ex, ey - 0.4, 5, 4, COL.ink, S.droplet, 1);
          break;
        case Ev.Blast: {
          const hurtsYou = (b & Team.HurtsPlayer) !== 0 && (b & BLAST_FROM_GUN) === 0;   // your own blasts are brass, even the ones that can catch you
          const i = spawn(S.ring, ex, ey, 0, 0, 0.22, (a * 0.3) / 0.92, 1 / 0.3, hurtsYou ? COL.vermilion : COL.brass);
          void i;
          if (b & BLAST_FROM_GUN) {
            // your blast: a hard brass star and a few puffs (the horde's own blasts stay plain vermilion rings)
            const st = spawn(S.blastStar, ex, ey, 0, 0, 0.08, a * 0.7, 1.1, COL.brassLight);
            rot[st] = rnd() * 6.28;
            for (let k = 0; k < 2; k++) {
              const sa = rnd() * 6.28, sp = a * (1 + rnd());
              const j = spawn(S.smoke, ex, ey, Math.cos(sa) * sp, Math.sin(sa) * sp * 0.7 - 0.6, 0.35 + rnd() * 0.15, a * 0.35, 1.4, COL.steam);
              drag[j] = 4;
            }
          }
          fx.trauma = Math.min(1, fx.trauma + config.render.shakeBlast * (hurtsYou ? 1 : 0.5));
          break;
        }
        case Ev.Dash:
          for (let k = 0; k < 3; k++) {
            const i = spawn(S.puff, ex + (rnd() - 0.5) * 0.4, ey + 0.2, -Math.cos(a) * 2, -Math.sin(a) * 2, 0.25, 0.35, 0.1, COL.mark);
            cr[i] = 1.9; cg[i] = 1.9; cb[i] = 1.9;
            drag[i] = 5;
          }
          break;
        case Ev.Pickup: {
          const m = spawn(S.muzzleStar, ex, ey, 0, 0, 0.08, 0.6, 0.2, COL.brassLight);
          rot[m] = rnd() * 6.28;
          break;
        }
        case Ev.FloorStart:
          fx.clearSplats();
          an = 0; bn = 0; cn = 0;
          break;
        case Ev.Arc: {
          const len = Math.hypot(a - ex, b - ey);
          addArc(ex, ey, a, b, len > 6 ? 0.2 : 0.13, 0.16);
          const i = spawn(S.muzzleStar, a, b, 0, 0, 0.06, 0.8, 0.4, COL.voltCore);
          rot[i] = rnd() * 6.28;
          for (let k = 0; k < 2; k++) {
            const sa = rnd() * 6.28, sp = 4 + rnd() * 5;
            const j = spawn(S.spark, a, b, Math.cos(sa) * sp, Math.sin(sa) * sp, 0.12 + rnd() * 0.1, 0.8, 0.3, COL.volt);
            stretch[j] = 1; drag[j] = 6;
          }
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
            const j = spawn(S.spark, px, py, Math.cos(d) * sp, Math.sin(d) * sp, 0.16 + rnd() * 0.1, 1, 0.3, k === 0 ? COL.voltCore : COL.volt);
            stretch[j] = 1; drag[j] = 6;
          }
          const m = spawn(S.muzzleStar, ex, ey, 0, 0, 0.06, 1.6, 0.8, COL.voltCore);
          rot[m] = -a;
          fx.trauma = Math.min(1, fx.trauma + 0.12);
          break;
        }
        case Ev.Nova: {
          const col = elementColor(b);
          const i = spawn(S.ring, ex, ey, 0, 0, 0.26, (a * 0.25) / 0.92, 1 / 0.25, col);
          void i;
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
      const i = spawn(S.droplet, px + Math.cos(sa) * d, py + Math.sin(sa) * d, -Math.cos(sa + 0.5) * sp, -Math.sin(sa + 0.5) * sp, 0.36, 1.2, 0.2, COL.grav);
      void i;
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
      fromEvents(s);
    },
    drawTop(tb) {
      const o = S.solid * 8, u0 = SPR[o]!, v0 = SPR[o + 1]!, u1 = SPR[o + 2]!, v1 = SPR[o + 3]!;
      const ink = COL.ink, volt = COL.volt, core = COL.voltCore;
      // lightning: each arc a crooked line of segments, re-jagged every few frames. Ink under, volt over, a hot core.
      for (let pass = 0; pass < 3; pass++) {
        const z = pass === 0 ? Z_TOP : pass === 1 ? Z_TOP_CORE : Z_TOP_HOT;
        const c = pass === 0 ? ink : pass === 1 ? volt : core;
        for (let i = 0; i < an; i++) {
          const t = aAge[i]! / aLife[i]!;
          if (t >= 1) continue;
          const x0 = ax0[i]!, y0 = ay0[i]!, dx = ax1[i]! - x0, dy = ay1[i]! - y0, len = Math.sqrt(dx * dx + dy * dy);
          if (len < 0.05) continue;
          const segs = len < 1.2 ? 3 : len > 8 ? 10 : Math.round(len / 0.8) + 2;
          const nx = -dy / len, ny = dx / len, amp = Math.min(0.45, len * 0.16);
          const w0 = aW[i]! * (1 - t * 0.6);
          const w = pass === 0 ? w0 + 0.09 : pass === 1 ? w0 : w0 * 0.35;
          let h = (aSeed[i]! + (((aAge[i]! * 30) | 0) * 2654435761)) >>> 0;
          let px = x0, py = y0;
          for (let k = 1; k <= segs; k++) {
            h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
            const f = k / segs, j = k === segs ? 0 : ((h & 1023) / 1023 - 0.5) * 2 * amp;
            const qx = x0 + dx * f + nx * j, qy = y0 + dy * f + ny * j;
            const sx = qx - px, sy = qy - py, sl = Math.sqrt(sx * sx + sy * sy) + w * 0.5;
            put(tb, (px + qx) * 0.5, (py + qy) * 0.5, z, -Math.atan2(sy, sx), sl, w, 0.5, 0.5, u0, v0, u1, v1, c[0]!, c[1]!, c[2]!, 0);
            px = qx; py = qy;
          }
        }
      }
      // rails: a straight beam that thins out
      for (let i = 0; i < bn; i++) {
        const t = bAge[i]! / bLife[i]!;
        if (t >= 1) continue;
        const w = 0.34 * (1 - t) + 0.04, len = bLen[i]!, ca = Math.cos(bAng[i]!), sa = Math.sin(bAng[i]!);
        const mx = bx[i]! + ca * len * 0.5, my = by[i]! + sa * len * 0.5, r = -bAng[i]!;
        put(tb, mx, my, Z_TOP, r, len, w + 0.12, 0.5, 0.5, u0, v0, u1, v1, ink[0]!, ink[1]!, ink[2]!, 0);
        put(tb, mx, my, Z_TOP_CORE, r, len, w, 0.5, 0.5, u0, v0, u1, v1, volt[0]!, volt[1]!, volt[2]!, 0);
        put(tb, mx, my, Z_TOP_HOT, r, len, w * 0.4, 0.5, 0.5, u0, v0, u1, v1, core[0]!, core[1]!, core[2]!, 0);
      }
      // shockwave cones: a band racing out from the muzzle
      const co = S.cone * 8;
      for (let i = 0; i < cn; i++) {
        const t = cAge[i]! / CONE_LIFE;
        if (t >= 1) continue;
        const sc = cR[i]! * (0.35 + 0.65 * t), b = COL.brassLight;
        put(tb, cx[i]!, cy[i]!, Z_TOP, -cAng[i]!, SPR[co + 4]! * sc, SPR[co + 5]! * sc * (1 - t * 0.3), SPR[co + 6]!, SPR[co + 7]!,
          SPR[co]!, SPR[co + 1]!, SPR[co + 2]!, SPR[co + 3]!, b[0]!, b[1]!, b[2]!, 0);
      }
    },
    draw(pb, sb) {
      for (let i = 0; i < n; i++) {
        const o = spr[i]! * 8, t = age[i]! / life[i]!;
        const sc = size[i]! * (1 + (endScale[i]! - 1) * t);
        if (sc <= 0.001) continue;
        let r = rot[i]!;
        if (stretch[i]) r = -Math.atan2(vy[i]!, vx[i]!);
        put(pb, x[i]!, y[i]! - h[i]!, Z_PARTICLES, r,
          SPR[o + 4]! * sc, SPR[o + 5]! * sc, SPR[o + 6]!, SPR[o + 7]!,
          SPR[o]!, SPR[o + 1]!, SPR[o + 2]!, SPR[o + 3]!, cr[i]!, cg[i]!, cb[i]!, 0);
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
