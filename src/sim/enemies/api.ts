// STUB (C): brute-force queries. C replaces the loops with the spatial hash; the signatures stay.
import { emit } from "../../core/events";
import { alloc } from "../../core/pools";
import { Ev, Pose, type SimState } from "../../core/types";
import { config } from "../../config";
import { onEnemyKilled } from "../gun/hooks";

let nextUid = 1;

/** Indices of live enemies whose bodies overlap the circle (x, y, r), written to `out`. Returns the count. */
export function queryEnemies(s: SimState, x: number, y: number, r: number, out: Int32Array): number {
  const en = s.enemies;
  let n = 0;
  for (let i = 0; i < en.n && n < out.length; i++) {
    if (en.dead[i]) continue;
    const dx = en.x[i]! - x, dy = en.y[i]! - y, rr = r + en.r[i]!;
    if (dx * dx + dy * dy <= rr * rr) out[n++] = i;
  }
  return n;
}

/** The nearest live enemy centre within maxR, or -1. */
export function nearestEnemy(s: SimState, x: number, y: number, maxR: number): number {
  const en = s.enemies;
  let best = -1, bestD = maxR * maxR;
  for (let i = 0; i < en.n; i++) {
    if (en.dead[i]) continue;
    const dx = en.x[i]! - x, dy = en.y[i]! - y, d = dx * dx + dy * dy;
    if (d <= bestD) { bestD = d; best = i; }
  }
  return best;
}

/** Take hp, flash, knock back, emit EnemyHurt; on death mark dead, emit EnemyDie, call onEnemyKilled. Returns killed. */
export function damageEnemy(s: SimState, e: number, dmg: number, kx: number, ky: number, bullet: number): boolean {
  const en = s.enemies;
  if (en.dead[e] || en.hp[e]! <= 0) return false;
  en.hp[e]! -= dmg;
  en.flash[e] = config.render.hitFlash;
  en.kx[e]! += kx;
  en.ky[e]! += ky;
  emit(s.events, Ev.EnemyHurt, en.x[e]!, en.y[e]!, dmg, en.kind[e]!);
  if (en.hp[e]! > 0) return false;
  en.dead[e] = 1;
  emit(s.events, Ev.EnemyDie, en.x[e]!, en.y[e]!, en.kind[e]!, en.slagged[e]!);
  onEnemyKilled(s, e, bullet);
  return true;
}

/** Fill a row from config.enemies.kinds[kind]. -1 when full. */
export function spawnEnemy(s: SimState, kind: number, x: number, y: number, slagged: boolean | number): number {
  const en = s.enemies;
  const k = config.enemies.kinds[kind];
  if (!k) return -1;
  const i = alloc(en);
  if (i < 0) return -1;
  const hp = k.hp * (1 + config.enemies.hpPerFloor * (s.run.depth - 1)) * (slagged ? 3 : 1);
  en.uid[i] = nextUid++;
  en.kind[i] = kind;
  en.pose[i] = Pose.Walk;
  en.slagged[i] = slagged ? 1 : 0;
  en.face[i] = 1;
  en.x[i] = x; en.y[i] = y;
  en.r[i] = k.r * (slagged ? 1.3 : 1);
  en.hp[i] = hp; en.maxHp[i] = hp;
  en.slow[i] = 1;
  emit(s.events, Ev.EnemySpawn, x, y, kind);
  return i;
}

/** Enemies alive plus any still held back by the spawner. */
export function aliveCount(s: SimState): number {
  const en = s.enemies;
  let n = 0;
  for (let i = 0; i < en.n; i++) if (!en.dead[i]) n++;
  return n;
}
