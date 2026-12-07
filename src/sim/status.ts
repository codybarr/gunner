// Statuses on enemies and their reactions (docs/design.md, "Statuses react").
//   Burn   damage over time; a burning enemy that dies lights its neighbours.
//          Quench: chill meets burn → both end in a steam burst that hurts everything near.
//   Chill  stacks slow; `chillStacksToFreeze` stacks freeze; the frozen shatter on death into chilling shards.
//          Shock on a frozen enemy jumps twice as far.
//   Shock  the next hit on it arcs to `shockArcs` neighbours. Arcs light burning ground under burning enemies.
//   Mark   takes +markBonus; homing and arcs prefer it; passes on when its bearer dies; a crit on it spreads it.
// `chill` holds stacks below the freeze threshold; at or above it the enemy is frozen and the excess is the time left.
import { emit } from "../core/events";
import { BF, BulletLook, Element, Ev, Pose, Team, ZoneKind, type SimState } from "../core/types";
import { config } from "../config";
import { damageEnemy, nearestEnemy, queryEnemies } from "./enemies/api";
import { spawnZone } from "./enemies/zones";
import { blast } from "./gun/blast";
import { gunX } from "./gun/extra";
import { spawnFree } from "./gun/bullets";

const near = new Int32Array(64);
const arcFound = new Int32Array(64);
const arcPicked = new Int32Array(8);

// Steam bursts are queued and burst at the start of the next status pass, so a reaction never
// runs inside the blast or hit that caused it.
const STEAM_CAP = 32;
const steamX = new Float32Array(STEAM_CAP), steamY = new Float32Array(STEAM_CAP);
let steamN = 0;

export function isFrozen(s: SimState, e: number): boolean {
  return s.enemies.chill[e]! >= config.gun.chillStacksToFreeze;
}

/** Put `element` on enemy `e`. `power` scales the duration (burn, mark) or the stacks (chill). */
export function applyStatus(s: SimState, e: number, element: number, power: number): void {
  const en = s.enemies, cg = config.gun;
  if (en.dead[e] || element === Element.None) return;
  const p = power > 0 ? power : 1;
  let reaction = 0;
  switch (element) {
    case Element.Burn:
      if (en.chill[e]! > 0) { quench(s, e); reaction = 1; }
      else en.burn[e] = Math.max(en.burn[e]!, cg.burnTime * p);
      break;
    case Element.Chill:
      if (en.burn[e]! > 0) { quench(s, e); reaction = 1; break; }
      if (isFrozen(s, e)) break;
      // a partly melted stack still counts as a stack: four hits before the first fully melts freeze
      en.chill[e] = Math.ceil(en.chill[e]! - 1e-6) + p;
      if (en.chill[e]! >= cg.chillStacksToFreeze) {
        en.chill[e] = cg.chillStacksToFreeze + cg.freezeTime;
        en.stun[e] = Math.max(en.stun[e]!, cg.freezeTime);
        en.pose[e] = Pose.Frozen;
        reaction = 1;
      }
      break;
    case Element.Shock:
      en.shock[e] = Math.max(en.shock[e]!, cg.shockTime * p);
      break;
    case Element.Mark:
      en.mark[e] = Math.max(en.mark[e]!, cg.markTime * p);
      break;
    default:
      return;
  }
  emit(s.events, Ev.Status, en.x[e]!, en.y[e]!, element, reaction);
}

function quench(s: SimState, e: number): void {
  const en = s.enemies;
  en.burn[e] = 0;
  if (isFrozen(s, e)) { en.stun[e] = 0; en.pose[e] = Pose.Walk; }
  en.chill[e] = 0;
  if (steamN < STEAM_CAP) { steamX[steamN] = en.x[e]!; steamY[steamN] = en.y[e]!; steamN++; }
}

/**
 * Lightning from enemy `from` to up to `count` others within `range` (marked ones first, then unshocked, then nearest),
 * each taking `dmg`. Doubled range from a frozen enemy. An arc that strikes a burning enemy lights the ground.
 * Returns how many it struck.
 */
export function arc(s: SimState, from: number, count: number, range: number, dmg: number): number {
  const en = s.enemies, cg = config.gun;
  if (isFrozen(s, from)) range *= 2;
  const x = en.x[from]!, y = en.y[from]!, fromUid = en.uid[from]!;
  const n = queryEnemies(s, x, y, range, arcFound);
  let picked = 0;
  for (; picked < count && picked < arcPicked.length; picked++) {
    let best = -1, bestScore = Infinity;
    for (let k = 0; k < n; k++) {
      const j = arcFound[k]!;
      if (en.dead[j] || en.uid[j] === fromUid) continue;
      let taken = false;
      for (let q = 0; q < picked; q++) if (arcPicked[q] === j) taken = true;
      if (taken) continue;
      const dx = en.x[j]! - x, dy = en.y[j]! - y;
      // marked first; then fresh ground over enemies already shocked, so a current runs down a line
      const score = dx * dx + dy * dy - (en.mark[j]! > 0 ? 1e4 : 0) + (en.shock[j]! > 0 ? 9 : 0);
      if (score < bestScore) { bestScore = score; best = j; }
    }
    if (best < 0) break;
    arcPicked[picked] = best;
  }
  for (let q = 0; q < picked; q++) {
    const j = arcPicked[q]!;
    emit(s.events, Ev.Status, en.x[j]!, en.y[j]!, Element.Shock, 1);
    emit(s.events, Ev.Arc, x, y, en.x[j]!, en.y[j]!);
    const burning = en.burn[j]! > 0;
    const jx = en.x[j]!, jy = en.y[j]!;
    damageEnemy(s, j, dmg * (en.mark[j]! > 0 ? 1 + cg.markBonus : 1), 0, 0, -1);
    if (burning && s.zones.n < cg.zoneSoftCap)
      spawnZone(s, ZoneKind.Fire, Team.HurtsEnemies, jx, jy, cg.arcFireR, 0, cg.arcFireTime, cg.burnDps * 0.5, Element.Burn);
  }
  return picked;
}

const chainUid = new Uint32Array(32);
let chainsThisTick = 0;
/** uid of the first body the last chain struck (0 if none): a second chain from the same point can skip it */
export let chainFirstUid = 0;

/** A new tick: the chain budget (cfg.chainsPerTick) starts again. Called by updateGun. */
export function resetChains(): void {
  chainsThisTick = 0;
}

/**
 * Chain lightning from a point: strike the best enemy within `firstR` of (x, y) (marked first; ahead of (dirX, dirY) when
 * that is not 0), then jump `jumps` more times, each to the best unstruck enemy within `jumpR` of the last. Each strike deals
 * `dmg` (+mark bonus), shocks, lights burning ground under a burning body, and a frozen body sends the next jump twice as far.
 * `skipUid` is never struck (the body the chain starts from). Returns how many it struck.
 */
export function chain(
  s: SimState, x: number, y: number, firstR: number, jumps: number, jumpR: number, dmg: number,
  dirX = 0, dirY = 0, skipUid = 0,
): number {
  const en = s.enemies, cg = config.gun;
  chainFirstUid = 0;
  if (chainsThisTick >= cg.chainsPerTick) return 0;
  chainsThisTick++;
  let cx = x, cy = y, struck = 0, range = firstR;
  const total = Math.min(chainUid.length, cg.chainMax, jumps + 1);
  for (let j = 0; j < total; j++) {
    const n = queryEnemies(s, cx, cy, range, arcFound);
    let best = -1, bestScore = Infinity;
    for (let k = 0; k < n; k++) {
      const e = arcFound[k]!;
      if (en.dead[e]) continue;
      const uid = en.uid[e]!;
      if (uid === skipUid) continue;
      let dup = false;
      for (let q = 0; q < struck; q++) if (chainUid[q] === uid) { dup = true; break; }
      if (dup) continue;
      const dx = en.x[e]! - cx, dy = en.y[e]! - cy, d2 = dx * dx + dy * dy;
      let score = d2 - (en.mark[e]! > 0 ? 1e4 : 0);
      if (j === 0 && (dirX !== 0 || dirY !== 0)) {
        const d = Math.sqrt(d2) || 1, ahead = (dx * dirX + dy * dirY) / d;
        score += (1 - ahead) * range * range;
      }
      if (score < bestScore) { bestScore = score; best = e; }
    }
    if (best < 0) break;
    chainUid[struck++] = en.uid[best]!;
    if (j === 0) chainFirstUid = en.uid[best]!;
    const ex = en.x[best]!, ey = en.y[best]!;
    emit(s.events, Ev.Arc, cx, cy, ex, ey);
    const burning = en.burn[best]! > 0, frozen = isFrozen(s, best);
    const killed = damageEnemy(s, best, dmg * (en.mark[best]! > 0 ? 1 + cg.markBonus : 1), 0, 0, -1);
    if (!killed) applyStatus(s, best, Element.Shock, 1);
    if (burning && s.zones.n < cg.zoneSoftCap)
      spawnZone(s, ZoneKind.Fire, Team.HurtsEnemies, ex, ey, cg.arcFireR, 0, cg.arcFireTime, cg.burnDps * 0.5, Element.Burn);
    cx = ex; cy = ey;
    range = frozen ? jumpR * 2 : jumpR;
  }
  return struck;
}

/** Spread a mark from `e` to the enemies near it (a crit on a marked enemy). */
export function spreadMark(s: SimState, e: number): void {
  const en = s.enemies, cg = config.gun;
  const n = queryEnemies(s, en.x[e]!, en.y[e]!, cg.markSpreadR, near);
  for (let k = 0; k < n; k++) {
    const j = near[k]!;
    if (j !== e && !en.dead[j] && en.mark[j]! <= 0) applyStatus(s, j, Element.Mark, 1);
  }
}

/** Death reactions. Called from onEnemyKilled while the row is still readable. */
export function onDeathStatus(s: SimState, e: number): void {
  const en = s.enemies, cg = config.gun;
  const x = en.x[e]!, y = en.y[e]!;
  if (en.burn[e]! > 0) {
    const n = queryEnemies(s, x, y, cg.burnSpreadR, near);
    for (let k = 0; k < n; k++) {
      const j = near[k]!;
      if (j !== e && !en.dead[j] && en.burn[j]! <= 0) applyStatus(s, j, Element.Burn, 1);
    }
  }
  if (isFrozen(s, e)) {
    const off = s.rng.gun.next() * 6.283;
    const life = cg.shardRange / cg.shardSpeed;
    for (let k = 0; k < cg.shardCount; k++) {
      const a = off + (k * 6.283) / cg.shardCount;
      const b = spawnFree(s, x, y, a, cg.shardSpeed, cg.shardDmg, BF.Child | BF.NoHooks, 9, life);
      if (b < 0) break;
      s.bullets.element[b] = Element.Chill;
      s.bullets.look[b] = BulletLook.Shard;
      s.bullets.lastHit[b] = en.uid[e]!;
    }
  }
  if (en.mark[e]! > 0) {
    en.mark[e] = 0;
    // nearestEnemy skips dead rows; e is already marked dead by damageEnemy
    const j = nearestEnemy(s, x, y, cg.markPassR);
    if (j >= 0 && j !== e) applyStatus(s, j, Element.Mark, 1);
  }
}

let groundT = 0;

/** Ticks every status, writes `slow` and `stun`, bursts queued steam, lets burning ground light what stands in it. */
export function updateStatus(s: SimState, dt: number): void {
  const en = s.enemies, cg = config.gun, freezeAt = cg.chillStacksToFreeze;
  const sm = gunX(s.gun).steamMult;
  for (let q = 0; q < steamN; q++) {
    emit(s.events, Ev.Nova, steamX[q]!, steamY[q]!, cg.steamR * sm, -1);
    blast(s, steamX[q]!, steamY[q]!, cg.steamR * sm, cg.steamDmg * sm, Element.None, false);
  }
  steamN = 0;

  groundT += dt;
  if (groundT >= cg.groundIgniteEvery) {
    groundT = 0;
    const z = s.zones;
    for (let i = 0; i < z.n; i++) {
      if (z.dead[i] || z.kind[i] !== ZoneKind.Fire || !(z.team[i]! & Team.HurtsEnemies)) continue;
      const n = queryEnemies(s, z.x[i]!, z.y[i]!, z.r[i]!, near);
      for (let k = 0; k < n; k++) {
        const j = near[k]!;
        if (!en.dead[j] && en.burn[j]! < cg.groundIgniteEvery * 2) applyStatus(s, j, Element.Burn, 0.34);
      }
    }
  }

  const tick = cg.burnDps / 4, base = gunX(s.gun).hordeSlow;
  for (let i = 0; i < en.n; i++) {
    en.slow[i] = base;
    if (en.dead[i]) continue;
    if (en.shock[i]! > 0) en.shock[i] = Math.max(0, en.shock[i]! - dt);
    if (en.mark[i]! > 0) en.mark[i] = Math.max(0, en.mark[i]! - dt);
    const c = en.chill[i]!;
    if (c >= freezeAt) {
      en.slow[i] = 0;
      en.pose[i] = Pose.Frozen;
      const left = c - dt;
      if (left <= freezeAt) { en.chill[i] = 0; en.pose[i] = Pose.Walk; en.stun[i] = 0; }
      else { en.chill[i] = left; en.stun[i] = Math.max(en.stun[i]!, left - freezeAt); }
    } else if (c > 0) {
      en.chill[i] = Math.max(0, c - cg.chillDecay * dt);
      en.slow[i] = base * Math.max(0.25, 1 - cg.chillSlow * Math.ceil(c));
    }
    const b = en.burn[i]!;
    if (b > 0) {
      const nb = Math.max(0, b - dt);
      en.burn[i] = nb;
      // four ticks a second, so 300 burning bodies don't flood the event queue
      if (Math.floor(b * 4) !== Math.floor(nb * 4) || nb === 0) damageEnemy(s, i, tick, 0, 0, -1);
    }
  }
}

/** Forget queued reactions (a new floor or run). */
export function resetStatus(): void {
  steamN = 0;
  groundT = 0;
}
