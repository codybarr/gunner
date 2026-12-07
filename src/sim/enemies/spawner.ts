import { EnemyKind, type Room, type SimState } from "../../core/types";
import { config } from "../../config";
import { aliveCount, spawnEnemy } from "./api";

/** STUB (C): `budget` Drudges at the room's vents, never above maxAlive. */
export function spawnWave(s: SimState, room: Room, budget: number): void {
  const rng = s.rng.spawn;
  const n = Math.floor(budget);
  let alive = aliveCount(s);
  for (let k = 0; k < n && alive < config.enemies.maxAlive; k++) {
    const v = room.vents.length > 0 ? rng.pick(room.vents) : { x: room.cx, y: room.cy };
    spawnEnemy(s, EnemyKind.Drudge, v.x + 0.5 + rng.range(-1, 1), v.y + 0.5 + rng.range(-1, 1), false);
    alive++;
  }
}
