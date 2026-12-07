// The engines the loud parts share: novas, rockets, lobbed shells, mines, orbiters, singularities and called strikes.
// Everything a part spawns here is a real bullet or zone, so it carries the round's element and every flag behaviour.
// Nothing here allocates.
import { emit } from "../../core/events";
import { BF, BLAST_FROM_GUN, BulletLook, Element, Ev, Team, ZoneKind, type SimState } from "../../core/types";
import { config } from "../../config";
import { damageEnemy, queryEnemies } from "../enemies/api";
import { spawnZone } from "../enemies/zones";
import { blast } from "./blast";
import { spawnFree, XF_ACCEL, XF_GHOST, XF_ORBIT, XF_RADIUS, XF_SEEK } from "./bullets";
import { fireEcho } from "./gun";
import { applyStatus } from "../status";

const near = new Int32Array(256);

/**
 * A ring of `n` of the gun's own rounds from (x, y): each a real bullet of the gun (element, flags, pierce, onBullet).
 * Must not be called from inside onFire or onBullet (it reuses the trigger's Shot).
 */
export function nova(s: SimState, x: number, y: number, n: number, dmgMult: number, angle0 = 0): number {
  const st = s.gun.stats;
  n = Math.max(1, n | 0);
  // the fan is centred opposite, so the first bullet flies exactly along angle0 and the rest every 2π/n
  return fireEcho(s, x, y, angle0 + Math.PI - Math.PI / n, n, (Math.PI * 2 * (n - 1)) / n, 0, dmgMult, 1, 1, st.flags, st.pierce);
}

/** A rocket: seeks (marked first), accelerates, blasts with its own radius where it stops. */
export function spawnRocket(
  s: SimState, x: number, y: number, angle: number, speed: number, dmg: number, life: number, radius: number,
): number {
  const b = spawnFree(s, x, y, angle, speed, dmg, BF.BlastOnEnd | BF.Child | XF_SEEK | XF_ACCEL | XF_RADIUS, 1, life);
  if (b < 0) return -1;
  const bl = s.bullets;
  bl.look[b] = BulletLook.Missile;
  bl.element[b] = s.gun.stats.element;
  bl.aux[b] = radius;
  bl.r[b] = 0.16;
  return b;
}

/**
 * A shell lobbed from (x, y) to (tx, ty) over walls and heads, landing in `flight` s in a blast of `radius` and `dmg`.
 * A brass ring marks where it will land. Its onEnd hooks run (a cluster or a singularity rides it).
 */
export function lobShell(
  s: SimState, x: number, y: number, tx: number, ty: number, flight: number, dmg: number, radius: number, look: number,
): number {
  const dx = tx - x, dy = ty - y, d = Math.hypot(dx, dy) || 1e-3;
  const b = spawnFree(s, x, y, Math.atan2(dy, dx), d / flight, dmg, BF.Lob | BF.BlastOnEnd | BF.Child, 1, flight);
  if (b < 0) return -1;
  const bl = s.bullets;
  bl.tx[b] = tx; bl.ty[b] = ty; bl.aux[b] = radius; bl.look[b] = look; bl.r[b] = 0.22;
  bl.element[b] = s.gun.stats.element;
  if (s.zones.n < config.gun.zoneSoftCap) spawnZone(s, ZoneKind.Tell, Team.HurtsEnemies, tx, ty, radius, flight, 0, 0, Element.None);
  return b;
}

/** Count live bullets with this look (bees, mines). */
export function countLook(s: SimState, look: number): number {
  const b = s.bullets;
  let n = 0;
  for (let i = 0; i < b.n; i++) if (!b.dead[i] && b.look[i] === look && !(b.flags[i]! & BF.Enemy)) n++;
  return n;
}

/** A mine at (x, y): waits `life` s; whatever touches it sets it off in a blast of `radius`. */
export function spawnMine(s: SimState, x: number, y: number, dmg: number, life: number, radius: number, element: number): number {
  const cg = config.gun;
  if (countLook(s, BulletLook.Mine) >= cg.maxMines) return -1;
  const b = spawnFree(s, x, y, 0, 0, dmg, BF.Hang | BF.Hanging | BF.BlastOnEnd | BF.Child | XF_RADIUS, 1, life);
  if (b < 0) return -1;
  const bl = s.bullets;
  bl.vx[b] = 0; bl.vy[b] = 0;
  bl.look[b] = BulletLook.Mine; bl.r[b] = cg.mineR; bl.aux[b] = radius; bl.element[b] = element;
  return b;
}

/** A clockwork bee that hunts the horde. Refused past cfg.maxBees. */
export function spawnBee(s: SimState, x: number, y: number, angle: number, dmg: number, life: number, element: number): number {
  const cg = config.gun;
  if (countLook(s, BulletLook.Bee) >= cg.maxBees) return -1;
  const b = spawnFree(s, x, y, angle, cg.beeSpeed, dmg, BF.Child | BF.NoHooks | XF_SEEK, 1, life);
  if (b < 0) return -1;
  const bl = s.bullets;
  bl.look[b] = BulletLook.Bee; bl.r[b] = 0.14; bl.pierce[b] = cg.beePierce; bl.element[b] = element;
  return b;
}

// ── orbiters: bullets that circle the player (kind in aux, radius in tx, phase in ty) ──

/** How many live orbiters of `kind`. */
export function countOrbit(s: SimState, kind: number): number {
  const b = s.bullets;
  let n = 0;
  for (let i = 0; i < b.n; i++) if (!b.dead[i] && b.flags[i]! & XF_ORBIT && b.aux[i] === kind) n++;
  return n;
}

/** The first live orbiter of `kind`, or -1. */
export function findOrbit(s: SimState, kind: number): number {
  const b = s.bullets;
  for (let i = 0; i < b.n; i++) if (!b.dead[i] && b.flags[i]! & XF_ORBIT && b.aux[i] === kind) return i;
  return -1;
}

/** A new orbiter. `ghost`: touches nothing. */
export function spawnOrbit(
  s: SimState, kind: number, radius: number, phase: number, r: number, dmg: number, life: number, look: number, ghost: boolean,
): number {
  const p = s.player;
  const b = spawnFree(s, p.x + Math.cos(phase) * radius, p.y + Math.sin(phase) * radius * 0.8, 0, 0, dmg,
    BF.Child | BF.NoHooks | XF_ORBIT | (ghost ? XF_GHOST : 0), 1, life);
  if (b < 0) return -1;
  const bl = s.bullets;
  bl.vx[b] = 0; bl.vy[b] = 0;
  bl.aux[b] = kind; bl.tx[b] = radius; bl.ty[b] = phase; bl.r[b] = r; bl.look[b] = look;
  bl.pierce[b] = 100; bl.element[b] = ghost ? Element.None : s.gun.stats.element;
  return b;
}

/** Keep `n` orbiters of `kind` alive, evenly spaced; their damage follows the gun. */
export function keepOrbit(s: SimState, kind: number, n: number, radius: number, r: number, dmg: number, look: number, ghost: boolean): void {
  const b = s.bullets;
  let have = 0, phase = 0;
  for (let i = 0; i < b.n; i++) {
    if (b.dead[i] || !(b.flags[i]! & XF_ORBIT) || b.aux[i] !== kind) continue;
    if (have === 0) phase = b.ty[i]!;
    have++;
    b.dmg[i] = dmg; b.life[i] = 1e6;
    if (!ghost) b.element[i] = s.gun.stats.element;
  }
  for (let k = have; k < n; k++) spawnOrbit(s, kind, radius, phase + (k * Math.PI * 2) / n, r, dmg, 1e6, look, ghost);
}

// ── singularities and called strikes (zones the gun owns; C's updateZones ages and removes them) ──

/** Open a singularity at (x, y): pulls for `dur`, then bursts for `dmg` in `popR`. Refused past cfg.maxVortices. */
export function spawnVortex(s: SimState, x: number, y: number, r: number, dur: number, dmg: number, popR: number, element: number): number {
  const z = s.zones, cg = config.gun;
  let n = 0;
  for (let i = 0; i < z.n; i++) if (!z.dead[i] && z.kind[i] === ZoneKind.Vortex) n++;
  if (n >= cg.maxVortices || z.n >= cg.zoneSoftCap) return -1;
  const v = spawnZone(s, ZoneKind.Vortex, Team.HurtsEnemies, x, y, r, 0, dur, dmg, element);
  if (v >= 0) { z.x2[v] = popR; emit(s.events, Ev.Nova, x, y, r, Element.Mark); }
  return v;
}

/** Call a strike on (x, y): a brass ring for `delay`, then a lance from the sky (blast, shock, burning ground). */
export function callStrike(s: SimState, x: number, y: number, delay: number, r: number, dmg: number, element: number): number {
  if (s.zones.n >= config.gun.zoneSoftCap) return -1;
  return spawnZone(s, ZoneKind.Strike, Team.HurtsEnemies, x, y, r, delay, 0.12, dmg, element);
}

/** Pull and burst singularities; land called strikes. Runs in updateGun, before C ages the zones. */
export function updateGunZones(s: SimState, dt: number): void {
  const z = s.zones, en = s.enemies, cg = config.gun;
  for (let i = 0; i < z.n; i++) {
    if (z.dead[i] || z.done[i]) continue;
    const kind = z.kind[i]!;
    if (kind === ZoneKind.Vortex) {
      const x = z.x[i]!, y = z.y[i]!, r = z.r[i]!, reach = r * cg.vortexReach;
      const n = queryEnemies(s, x, y, reach, near);
      for (let k = 0; k < n; k++) {
        const e = near[k]!;
        if (en.dead[e]) continue;
        const dx = x - en.x[e]!, dy = y - en.y[e]!, d = Math.hypot(dx, dy);
        if (d < 0.3) continue;
        // strongest at the rim, easing at the eye, so the knot holds instead of overshooting
        const pull = cg.vortexPull * Math.min(1, d / r);
        en.kx[e] = (dx / d) * pull; en.ky[e] = (dy / d) * pull;
      }
      if (z.t[i]! + dt >= z.delay[i]! + z.dur[i]!) {
        z.done[i] = 1;
        emit(s.events, Ev.Nova, x, y, z.x2[i]!, Element.Mark);
        blast(s, x, y, z.x2[i]!, z.dmg[i]!, z.element[i]!, false);
      }
    } else if (kind === ZoneKind.Strike) {
      if (z.t[i]! + dt < z.delay[i]!) continue;
      z.done[i] = 1;
      const x = z.x[i]!, y = z.y[i]!, r = z.r[i]!;
      // the lance: two crooked bolts out of the sky
      emit(s.events, Ev.Arc, x - 0.6, y - 9, x, y);
      emit(s.events, Ev.Arc, x + 0.5, y - 9, x, y);
      emit(s.events, Ev.Nova, x, y, r, Element.Shock);
      blast(s, x, y, r, z.dmg[i]!, z.element[i]! || Element.Shock, false);
      if (cg.strikeFire > 0 && s.zones.n < cg.zoneSoftCap)
        spawnZone(s, ZoneKind.Fire, Team.HurtsEnemies, x, y, r * 0.8, 0, cg.strikeFire, cg.burnDps * 0.5, Element.Burn);
    }
  }
}

/** A ring that hurls back and stuns everything within `r` of (x, y) (a stomp, a vent). */
export function shockwave(s: SimState, x: number, y: number, r: number, dmg: number, knock: number, stun: number, element: number): number {
  const en = s.enemies;
  emit(s.events, Ev.Nova, x, y, r, element);
  emit(s.events, Ev.Blast, x, y, r, Team.HurtsEnemies | BLAST_FROM_GUN);
  const n = queryEnemies(s, x, y, r, near);
  let hit = 0;
  for (let k = 0; k < n; k++) {
    const e = near[k]!;
    if (en.dead[e]) continue;
    const dx = en.x[e]! - x, dy = en.y[e]! - y, d = Math.hypot(dx, dy) || 1;
    en.stun[e] = Math.max(en.stun[e]!, stun);
    damageAndStatus(s, e, dmg, (dx / d) * knock, (dy / d) * knock, element);
    hit++;
  }
  return hit;
}

/** Damage with the mark bonus, then the element if it lived. */
export function damageAndStatus(s: SimState, e: number, dmg: number, kx: number, ky: number, element: number): boolean {
  const en = s.enemies;
  const killed = damageEnemy(s, e, dmg * (en.mark[e]! > 0 ? 1 + config.gun.markBonus : 1), kx, ky, -1);
  if (!killed && element > 0) applyStatus(s, e, element, 1);
  return killed;
}
