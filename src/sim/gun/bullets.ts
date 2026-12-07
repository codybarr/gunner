// Bullets: flight, walls, bodies, and every behaviour a bullet carries as a flag.
// A bullet is data. Anything a part spawns is a real bullet that inherits the parent's element, flags,
// bounce and pierce (spawnChild), so behaviours stack without knowing about each other.
// Player bullets keep their shot id in `aux` (children share it): that is how maxChildrenPerShot is enforced,
// here and only here. A Lob bullet keeps its blast radius in `aux` instead. Homing keeps its target in (tx, ty).
import { emit } from "../../core/events";
import { alloc } from "../../core/pools";
import { BF, BulletLook, Element, Ev, Team, ZoneKind, type SimState } from "../../core/types";
import { config } from "../../config";
import { damageEnemy, nearestEnemy, queryEnemies } from "../enemies/api";
import { spawnZone } from "../enemies/zones";
import { castTiles } from "../floor/tiles";
import { damagePlayer } from "../player";
import { applyStatus, arc, spreadMark } from "../status";
import { blast } from "./blast";
import { gunX } from "./extra";
import { runOnDamage, runOnEnd, runOnHit, runOnWall } from "./hooks";

/** Private bullet bit (the contract's BF stops at bit 12): on-hit effects run twice (Last Word). Not inherited. */
export const XF_TWICE = 1 << 20;
/** Bits a child never inherits. */
const NOT_INHERITED = BF.Hanging | BF.Bell | BF.Crit | BF.Lob | XF_TWICE;

const hit = { x: 0, y: 0, nx: 0, ny: 0 };
const found = new Int32Array(512);

// ── shot ids and the per-shot child budget ──
const SHOT_RING = 256;
const childCount = new Uint16Array(SHOT_RING);
let shotSeq = 0;

/** A new shot id for a trigger pull (or an echo); its child budget starts at zero. */
export function newShotId(): number {
  shotSeq = (shotSeq + 1) % SHOT_RING;
  childCount[shotSeq] = 0;
  return shotSeq;
}

/** The id of the latest shot. */
export function lastShotId(): number {
  return shotSeq;
}

/** Children spawned so far by shot `id`. */
export function childrenOfShotId(id: number): number {
  return childCount[id % SHOT_RING]!;
}

/** Children spawned so far by the shot bullet `b` belongs to. */
export function childrenOfShot(s: SimState, b: number): number {
  return childCount[s.bullets.aux[b]! | 0]!;
}

/** Fill a bullet row from gun.stats; with BF.Enemy, from the arguments alone. -1 when the pool is full. */
export function spawnBullet(
  s: SimState, x: number, y: number, angle: number, speed: number, dmg: number, flags: number, gen: number,
): number {
  const b = s.bullets;
  const enemy = (flags & BF.Enemy) !== 0;
  if (!enemy && b.n >= config.gun.bulletSoftCap) return -1;
  const i = alloc(b);
  if (i < 0) return -1;
  const st = s.gun.stats;
  b.x[i] = x; b.y[i] = y;
  b.vx[i] = Math.cos(angle) * speed; b.vy[i] = Math.sin(angle) * speed;
  b.dmg[i] = dmg;
  b.flags[i] = flags;
  b.gen[i] = gen;
  if (enemy) {
    b.r[i] = 0.25; b.life[i] = 4; b.look[i] = BulletLook.Clot;
  } else {
    b.r[i] = st.bulletR;
    b.life[i] = speed > 0 ? st.range / speed : 1;
    b.look[i] = st.look; b.element[i] = st.element;
    b.pierce[i] = st.pierce; b.bounce[i] = st.bounce;
  }
  return i;
}

/** A player bullet that is no part of a shot (shards, thrown magazines): no children budget, given life. */
export function spawnFree(
  s: SimState, x: number, y: number, angle: number, speed: number, dmg: number, flags: number, gen: number, life: number,
): number {
  const i = spawnBullet(s, x, y, angle, speed, dmg, flags, gen);
  if (i < 0) return -1;
  const b = s.bullets;
  b.life[i] = life; b.element[i] = Element.None; b.pierce[i] = 0; b.bounce[i] = 0;
  b.aux[i] = 0;
  return i;
}

/**
 * A child of bullet `p`: inherits element, flags, bounce, pierce and the last enemy hit; gen + 1.
 * Refused (-1) when `p` has NoHooks, the shot's child budget is spent, or the pool is near full.
 * At gen ≥ maxGen the child gets NoHooks: it hits, but spawns nothing and runs no part hooks.
 */
export function spawnChild(
  s: SimState, p: number, x: number, y: number, angle: number, speed: number, dmg: number, life: number,
): number {
  const b = s.bullets, cg = config.gun;
  const pf = b.flags[p]!;
  if (pf & (BF.NoHooks | BF.Enemy)) return -1;
  const shot = b.aux[p]! | 0;
  if (childCount[shot]! >= cg.maxChildrenPerShot) return -1;
  const gen = b.gen[p]! + 1;
  let flags = (pf & ~NOT_INHERITED) | BF.Child;
  if (gen >= cg.maxGen) flags |= BF.NoHooks;
  const i = spawnBullet(s, x, y, angle, speed, dmg, flags, gen);
  if (i < 0) return -1;
  childCount[shot]!++;
  b.element[i] = b.element[p]!;
  b.pierce[i] = Math.max(0, b.pierce[p]!);
  b.bounce[i] = b.bounce[p]!;
  b.lastHit[i] = b.lastHit[p]!;
  b.r[i] = Math.max(0.07, s.gun.stats.bulletR * 0.75);
  b.look[i] = BulletLook.Pellet;
  b.life[i] = life;
  b.aux[i] = shot;
  return i;
}

/** The bullet stops (0 wall, 1 range, 2 enemy): onEnd hooks, then its blast if it carries one. */
export function endBullet(s: SimState, i: number, why: 0 | 1 | 2): void {
  const b = s.bullets;
  if (b.dead[i]) return;
  b.dead[i] = 1;
  const f = b.flags[i]!;
  if (f & BF.Enemy) {
    if (f & BF.Lob) enemyLobLands(s, i);
    return;
  }
  if (!(f & BF.NoHooks)) runOnEnd(s, i, why);
  if (f & BF.BlastOnEnd) {
    const cg = config.gun;
    const lob = (f & BF.Lob) !== 0;
    blast(s, b.x[i]!, b.y[i]!, lob ? b.aux[i]! : cg.blastR, lob ? b.dmg[i]! : b.dmg[i]! * cg.blastDmg, b.element[i]!, true);
  }
}

/** A horde lob (Lobber clot) lands: burning ground that hurts the player, and a hit if it lands on them. */
function enemyLobLands(s: SimState, i: number): void {
  const b = s.bullets, p = s.player, x = b.tx[i]!, y = b.ty[i]!, r = 1.2;
  spawnZone(s, ZoneKind.Fire, Team.HurtsPlayer, x, y, r, 0, 3, 1, Element.Burn);
  const dx = p.x - x, dy = p.y - y;
  if (dx * dx + dy * dy < (r + p.r) * (r + p.r)) damagePlayer(s, 1, x, y);
}

/** Bullet `i` touches enemy `e`: the whole hit pipeline. Returns true if the bullet stopped. */
function hitEnemy(s: SimState, i: number, e: number): boolean {
  const b = s.bullets, en = s.enemies, cg = config.gun, st = s.gun.stats;
  const hooks = (b.flags[i]! & BF.NoHooks) === 0;
  const marked = en.mark[e]! > 0;
  let dmg = b.dmg[i]!;
  // onDamage first: a part may make this hit a crit (Notch Sight) by setting BF.Crit
  if (hooks) dmg = runOnDamage(s, i, e, dmg);
  const f = b.flags[i]!;
  const crit = (f & BF.Crit) !== 0;
  if (crit) dmg *= st.critMult;
  if (marked) dmg *= 1 + cg.markBonus;
  const x = en.x[e]!, y = en.y[e]!;
  const ex = gunX(s.gun).executeBelow;
  if (ex > 0 && en.hp[e]! < en.maxHp[e]! * ex) dmg = Math.max(dmg, en.hp[e]!);
  const times = f & (BF.Bell | XF_TWICE) ? 2 : 1;
  const shocked = en.shock[e]! > 0;
  if (shocked) en.shock[e] = 0;
  emit(s.events, Ev.BulletHit, b.x[i]!, b.y[i]!, dmg, crit ? 1 : 0);
  b.lastHit[i] = en.uid[e]!;
  const sp = Math.hypot(b.vx[i]!, b.vy[i]!) || 1;
  const kb = st.knockback * (f & BF.Bell ? 2 : 1) * (f & BF.Child ? 0.4 : 1);
  const killed = damageEnemy(s, e, dmg, (b.vx[i]! / sp) * kb, (b.vy[i]! / sp) * kb, i);
  const el = b.element[i]!;
  for (let t = 0; t < times; t++) {
    if (el && !en.dead[e]) applyStatus(s, e, el, st.elementPower);
    if (shocked || gunX(s.gun).alwaysArc) arc(s, e, cg.shockArcs, cg.shockRange, dmg * cg.arcMult);
    if (crit && marked) spreadMark(s, e);
    if (hooks) runOnHit(s, i, e, dmg, killed);
    if (f & BF.SplitOnHit) splitBullet(s, i, x, y);
  }
  if (f & BF.Bell) return false;
  if (b.pierce[i]! > 0) { b.pierce[i]!--; return false; }
  endBullet(s, i, 2);
  return true;
}

/** Seedshot: three smaller children fly on in a fan from the point of the hit. */
function splitBullet(s: SimState, i: number, x: number, y: number): void {
  const b = s.bullets, cg = config.gun;
  const a = Math.atan2(b.vy[i]!, b.vx[i]!), sp = Math.hypot(b.vx[i]!, b.vy[i]!);
  const n = cg.seedCount, dmg = s.gun.stats.damage * cg.seedDmg;
  const life = Math.max(0.3, Math.min(b.life[i]!, s.gun.stats.range / sp));
  for (let k = 0; k < n; k++) {
    const off = n > 1 ? -cg.seedFan / 2 + (cg.seedFan * k) / (n - 1) : 0;
    const c = spawnChild(s, i, x, y, a + off, sp, dmg, life);
    if (c < 0) return;
    b.look[c] = BulletLook.Pellet;
  }
}

/** Hollow Glass: fragments spray back off the wall. */
function shatter(s: SimState, i: number, nx: number, ny: number): void {
  const b = s.bullets, gx = gunX(s.gun);
  const n = gx.shards;
  if (n <= 0) return;
  const out = Math.atan2(ny, nx), sp = Math.hypot(b.vx[i]!, b.vy[i]!) * 0.8;
  const dmg = s.gun.stats.damage * gx.shardMult, life = Math.max(0.3, s.gun.stats.range * 0.5 / (sp || 1));
  for (let k = 0; k < n; k++) {
    const a = out + (-0.6 + (1.2 * k) / Math.max(1, n - 1)) * 1.2;
    const c = spawnChild(s, i, hit.x + nx * 0.05, hit.y + ny * 0.05, a, sp, dmg, life);
    if (c < 0) return;
    b.look[c] = BulletLook.Shard;
    b.bounce[c] = Math.max(1, b.bounce[c]!);
    b.flags[c] = b.flags[c]! & ~BF.ShatterOnWall;
  }
}

function steerHoming(s: SimState, i: number, dt: number): void {
  const b = s.bullets, en = s.enemies, cg = config.gun;
  if ((s.tick + i) % cg.homingRetarget === 0) {
    const x = b.x[i]!, y = b.y[i]!;
    // prefer a marked enemy in range, else the nearest
    let t = -1, bestD = cg.homingRange * cg.homingRange;
    for (let j = 0; j < en.n; j++) {
      if (en.dead[j] || en.mark[j]! <= 0) continue;
      const dx = en.x[j]! - x, dy = en.y[j]! - y, d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; t = j; }
    }
    if (t < 0) t = nearestEnemy(s, x, y, cg.homingRange);
    if (t >= 0 && en.uid[t] !== b.lastHit[i]) { b.tx[i] = en.x[t]!; b.ty[i] = en.y[t]!; }
    else { b.tx[i] = 0; b.ty[i] = 0; }
  }
  if (b.tx[i] === 0 && b.ty[i] === 0) return;
  const vx = b.vx[i]!, vy = b.vy[i]!, sp = Math.hypot(vx, vy);
  if (sp <= 0) return;
  const want = Math.atan2(b.ty[i]! - b.y[i]!, b.tx[i]! - b.x[i]!);
  const cur = Math.atan2(vy, vx);
  let d = want - cur;
  if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
  const maxTurn = Math.max(s.gun.stats.homing, 3) * dt;
  const a = cur + (d > maxTurn ? maxTurn : d < -maxTurn ? -maxTurn : d);
  b.vx[i] = Math.cos(a) * sp; b.vy[i] = Math.sin(a) * sp;
}

/** Move every bullet; walls; bodies; flag behaviours; range. */
/** Hookbore: the angle off the aim a returning bullet leaves at, so its teardrop closes on the aim line (solved numerically). */
export const HOOK_ALPHA = 0.604;

export function updateBullets(s: SimState, dt: number): void {
  const b = s.bullets, en = s.enemies, f = s.floor, p = s.player, st = s.gun.stats;
  // bullets spawned during this pass (children, shards) are moved from the next tick
  const n0 = b.n;
  for (let i = 0; i < n0; i++) {
    if (b.dead[i]) continue;
    const fl = b.flags[i]!;
    b.age[i]! += dt;
    b.life[i]! -= dt;
    if (fl & BF.Lob) {
      b.x[i]! += b.vx[i]! * dt; b.y[i]! += b.vy[i]! * dt;
      if (b.life[i]! <= 0) { b.x[i] = b.tx[i]!; b.y[i] = b.ty[i]!; endBullet(s, i, 1); }
      continue;
    }
    if (fl & BF.Hanging) {
      // a mine: it waits, and whatever walks into it is hit
      if (b.life[i]! <= 0) { endBullet(s, i, 1); continue; }
      const n = queryEnemies(s, b.x[i]!, b.y[i]!, b.r[i]!, found);
      for (let k = 0; k < n; k++) {
        const e = found[k]!;
        if (en.dead[e] || en.uid[e] === b.lastHit[i]) continue;
        if (hitEnemy(s, i, e)) break;
      }
      continue;
    }
    if (b.life[i]! <= 0) {
      if (fl & BF.Hang) {
        b.flags[i] = fl | BF.Hanging; b.vx[i] = 0; b.vy[i] = 0; b.life[i] = gunX(s.gun).hangTime;
      } else endBullet(s, i, 1);
      continue;
    }
    if (fl & BF.Homing) steerHoming(s, i, dt);
    if (fl & BF.Return) {
      // a teardrop: nearly straight out, a hard turn at the far end, nearly straight home. The turn rate goes as
      // sin²(πu) over the bullet's life u ∈ [0, 1] and totals π + 2·HOOK_ALPHA (it leaves HOOK_ALPHA off the aim)
      const total = b.age[i]! + Math.max(0, b.life[i]!), u = total > 0 ? b.age[i]! / total : 0, sq = Math.sin(Math.PI * u);
      const w = ((Math.PI + 2 * HOOK_ALPHA) / Math.max(1e-3, total)) * 2 * sq * sq * (b.gen[i]! & 1 ? -1 : 1);
      const c = Math.cos(w * dt), sn = Math.sin(w * dt), vx = b.vx[i]!, vy = b.vy[i]!;
      b.vx[i] = vx * c - vy * sn; b.vy[i] = vx * sn + vy * c;
      const half = st.range / st.bulletSpeed / 2;
      if (b.life[i]! < half && b.life[i]! + dt >= half) b.lastHit[i] = 0;
    }
    const x = b.x[i]!, y = b.y[i]!, nx = x + b.vx[i]! * dt, ny = y + b.vy[i]! * dt;
    if (castTiles(f, x, y, nx, ny, hit)) {
      emit(s.events, Ev.BulletWall, hit.x, hit.y, Math.atan2(hit.ny, hit.nx));
      if (fl & BF.Enemy) { endBullet(s, i, 0); continue; }
      if (!(fl & BF.NoHooks)) runOnWall(s, i, hit.nx, hit.ny);
      if (fl & BF.ShatterOnWall) shatter(s, i, hit.nx, hit.ny);
      if (b.bounce[i]! > 0) {
        b.bounce[i]!--;
        if (hit.nx !== 0) b.vx[i] = -b.vx[i]!;
        if (hit.ny !== 0) b.vy[i] = -b.vy[i]!;
        b.x[i] = hit.x + hit.nx * 0.02; b.y[i] = hit.y + hit.ny * 0.02;
        b.dmg[i]! *= 1 + st.bounceGain;
        b.lastHit[i] = 0;
      } else {
        b.x[i] = hit.x + hit.nx * 0.05; b.y[i] = hit.y + hit.ny * 0.05;
        endBullet(s, i, 0);
      }
      continue;
    }
    b.x[i] = nx; b.y[i] = ny;
    const r = b.r[i]!;
    if (fl & BF.Enemy) {
      const dx = p.x - nx, dy = p.y - ny, rr = p.r + r;
      if (dx * dx + dy * dy < rr * rr) { damagePlayer(s, 1, nx, ny); b.dead[i] = 1; }
      continue;
    }
    const n = queryEnemies(s, nx, ny, r, found);
    for (let k = 0; k < n; k++) {
      const e = found[k]!;
      if (en.dead[e] || en.uid[e] === b.lastHit[i]) continue;
      if (hitEnemy(s, i, e)) break;
    }
  }
}

