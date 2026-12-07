// Juice, render side: a particle pool and the room's ink splats, fed by s.events. Typed arrays, allocated once.
// Never writes SimState and never touches s.rng (that would change the simulation): it has its own generator.
import { Ev, Team, type SimState } from "../core/types";
import { config } from "../config";
import { put, type Batch } from "./batch";
import { COL } from "./colors";
import { S, SPR } from "./sheet";

const Z_PARTICLES = 8, Z_SPLATS = 1;

export interface Fx {
  /** trauma 0..1; the camera reads it for shake */
  trauma: number;
  /** particles alive */
  count(): number;
  splatCount(): number;
  /** read this frame's events, age everything by dt */
  update(s: SimState, dt: number): void;
  draw(particles: Batch, splats: Batch): void;
  clearSplats(): void;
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
          const hurtsYou = (b & Team.HurtsPlayer) !== 0;
          const i = spawn(S.ring, ex, ey, 0, 0, 0.22, (a * 0.3) / 0.92, 1 / 0.3, hurtsYou ? COL.vermilion : COL.brass);
          void i;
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
          break;
      }
    }
  }

  const fx: Fx = {
    trauma: 0,
    count: () => n,
    splatCount: () => sn,
    clearSplats() { sn = 0; sHead = 0; },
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
      fromEvents(s);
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
