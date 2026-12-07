// Waves: spend a threat budget on a weighted mix, rise at the room's vents, hold back what's over maxAlive.
import { EnemyKind, Pose, type Room, type SimState } from "../../core/types";
import { config } from "../../config";
import { isSolid } from "../floor/tiles";
import { St, spawnEnemy } from "./api";
import { clearHeld, frontHeld, heldOf, heldSize, liveHeld, pushHeld } from "./held";

const weights = new Float32Array(16);

/** Spend `budget` on kinds with firstFloor ≤ depth, by weight. Skitters come in packs. Spawns what fits, holds the rest. */
export function spawnWave(s: SimState, room: Room, budget: number): void {
  const rng = s.rng.spawn, ce = config.enemies, kinds = ce.kinds, depth = s.run.depth;
  const h = heldOf(s);
  if (h.room !== room || liveHeld(s) === null) { clearHeld(h); h.room = room; }
  const slagP = ce.slagChance + ce.slagPerFloor * Math.max(0, depth - 1);
  const nk = Math.min(kinds.length, weights.length);
  let left = budget;
  for (let guard = 0; guard < 4096; guard++) {
    let any = false;
    for (let k = 0; k < nk; k++) {
      const c = kinds[k]!;
      const ok = c.firstFloor <= depth && c.cost <= left + 1e-6 && c.cost > 0 && c.weight > 0;
      weights[k] = ok ? c.weight : 0;
      if (ok) any = true;
    }
    if (!any) break;
    const k = rng.weighted(weights, nk);
    if (k < 0) break;
    const c = kinds[k]!;
    let count = 1;
    if (k === EnemyKind.Skitter && c.packMin) {
      const lo = c.packMin, hi = Math.max(lo, c.packMax ?? lo);
      count = Math.min(lo + rng.int(hi - lo + 1), Math.floor((left + 1e-6) / c.cost));
    }
    for (let j = 0; j < count; j++) {
      pushHeld(h, k, rng.chance(slagP) ? 1 : 0);
      left -= c.cost;
    }
  }
  releaseHeld(s);
}

/** Spawn held bodies at the room's vents while there's room under maxAlive. Called by spawnWave and every tick. */
export function releaseHeld(s: SimState): void {
  const h = liveHeld(s);
  if (!h) return;
  const room = h.room!, en = s.enemies, rng = s.rng.spawn;
  let alive = 0;
  for (let i = 0; i < en.n; i++) if (!en.dead[i]) alive++;
  const max = Math.min(config.enemies.maxAlive, en.cap);
  const rise = config.floor.riseTime;
  let packVent = -1, lastKind = -1;
  while (heldSize(h) > 0 && alive < max) {
    const f = frontHeld(h), kind = h.kind[f]!, slag = h.slag[f]!;
    // a pack (consecutive Skitters) rises from one vent
    let vx: number, vy: number;
    const nv = room.vents.length;
    if (nv > 0) {
      if (kind !== EnemyKind.Skitter || lastKind !== EnemyKind.Skitter || packVent < 0) packVent = rng.int(nv);
      const v = room.vents[packVent]!;
      vx = v.x + 0.5; vy = v.y + 0.5;
    } else { vx = room.cx + 0.5; vy = room.cy + 0.5; }
    let x = vx + rng.range(-0.7, 0.7), y = vy + rng.range(-0.7, 0.7);
    if (isSolid(s.floor, x, y)) { x = vx; y = vy; }
    const e = spawnEnemy(s, kind, x, y, slag);
    if (e < 0) break;
    en.pose[e] = Pose.Rise;
    en.state[e] = St.Rise;
    en.timer[e] = rise;
    en.aux[e] = rng.next() * 6.283; // weave phase, per body
    h.head++;
    alive++;
    lastKind = kind;
  }
  if (heldSize(h) === 0) clearHeld(h);
}
