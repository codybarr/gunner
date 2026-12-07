import { emit } from "../core/events";
import { compact } from "../core/pools";
import { Ev, type SimState } from "../core/types";
import { updateEnemies } from "./enemies/update";
import { updateZones } from "./enemies/zones";
import { updateFloor } from "./floor/rooms";
import { updateBullets } from "./gun/bullets";
import { updateGun } from "./gun/gun";
import { updatePickups } from "./pickups";
import { updatePlayer } from "./player";
import { updateStatus } from "./status";

/** The only place that knows the order of a tick. */
export function step(s: SimState, dt: number): void {
  updateFloor(s, dt);     // D  room entered? lock doors, call spawnWave; room clear? open; stair used? run.phase = "bench"
  updatePlayer(s, dt);    // B  move, dash, collide with tiles
  updateGun(s, dt);       // B  trigger, magazine, reload, spawn bullets, onTick hooks
  updateEnemies(s, dt);   // C  rebuild hash, flow field (throttled), AI, separation, touch damage
  updateBullets(s, dt);   // B  move, walls, enemies (queryEnemies + damageEnemy), hooks
  updateZones(s, dt);     // C  tells, blasts, burning ground
  updateStatus(s, dt);    // B  burn, chill, shock, mark; reactions
  updatePickups(s, dt);   // B  magnet, collect
  endTick(s, dt);         // S  compact dead rows out of every pool; player dead → run.phase = "dead"; tick++, time += dt
}

export function endTick(s: SimState, dt: number): void {
  compact(s.enemies);
  compact(s.bullets);
  compact(s.zones);
  compact(s.pickups);
  if (s.player.hp <= 0 && s.run.phase === "play") {
    s.run.phase = "dead";
    emit(s.events, Ev.PlayerDie, s.player.x, s.player.y);
  }
  s.tick++;
  s.time += dt;
  s.run.time += dt;
}
