// The worst room, for `?scene=stress` and `bun run bench`: 300 enemies, 600 bullets, ~24 ground marks, and enough
// presentation events each frame to keep about 1,000 particles alive. main.ts calls this after every frame's steps.
import { emit } from "../core/events";
import { BF, Ev, EnemyKind, Team, Tile, ZoneKind, type SimState } from "../core/types";
import { spawnEnemy } from "../sim/enemies/api";
import { spawnZone } from "../sim/enemies/zones";
import { spawnBullet } from "../sim/gun/bullets";

const ENEMIES = 300, BULLETS = 600, ZONES = 24;
/** per frame: each kill is ~8 particles for ~0.4 s, each shot a casing for 0.9 s */
const DIES = 5, FIRES = 2, WALLS = 2;

function floorTile(s: SimState, out: { x: number; y: number }): boolean {
  const f = s.floor, rng = s.rng.fx;
  for (let k = 0; k < 50; k++) {
    const tx = rng.int(f.w), ty = rng.int(f.h);
    if (f.tiles[ty * f.w + tx] !== Tile.Floor) continue;
    out.x = tx + 0.5; out.y = ty + 0.5;
    return true;
  }
  return false;
}

const at = { x: 0, y: 0 };
let placedOn: Uint8Array | null = null;

/**
 * `?horde=n` (real play against a big crowd, for the bench and screenshots): keep n enemies alive around the player,
 * rising from open floor 5 to 13 tiles away in the room it stands in. The room's own waves still come.
 */
export function fillHorde(s: SimState, n: number): void {
  const f = s.floor, rng = s.rng.fx, p = s.player;
  if (s.run.phase !== "play" || p.room < 0) return;
  const room = f.rooms[p.room];
  if (!room) return;
  let budget = 6;   // a few a frame, so they arrive as a stream, not a wall
  for (let tries = 0; s.enemies.n < n && budget > 0 && tries < 60; tries++) {
    const a = rng.range(0, Math.PI * 2), d = rng.range(5, 13);
    const tx = Math.floor(p.x + Math.cos(a) * d), ty = Math.floor(p.y + Math.sin(a) * d);
    if (tx <= room.x || ty <= room.y || tx >= room.x + room.w - 1 || ty >= room.y + room.h - 1) continue;
    if (f.tiles[ty * f.w + tx] !== Tile.Floor) continue;
    // the walking horde only: no telegraphs, so the gun is what you see
    const kind = rng.next() < 0.7 ? EnemyKind.Drudge : EnemyKind.Skitter;
    spawnEnemy(s, kind, tx + 0.5, ty + 0.5, false);
    budget--;
  }
}

export function fillStress(s: SimState): void {
  const f = s.floor, rng = s.rng.fx, p = s.player;
  if (placedOn !== f.tiles) {
    // stand in the middle of the room, so the camera sees the crowd rather than the void
    placedOn = f.tiles;
    const room = f.rooms[0];
    if (room) { p.x = room.cx + 0.5; p.y = room.cy + 0.5; }
  }
  let tries = 0;
  while (s.enemies.n < ENEMIES && tries++ < 5000) {
    if (!floorTile(s, at)) break;
    spawnEnemy(s, rng.int(4) as (typeof EnemyKind)[keyof typeof EnemyKind], at.x, at.y, false);
  }
  while (s.bullets.n < BULLETS) {
    // round the player, so the bullets are on screen and the bench pays for drawing them
    const b = spawnBullet(s, p.x + rng.range(-8, 8), p.y + rng.range(-5, 5), rng.range(0, Math.PI * 2), 10, 0, BF.NoHooks, 0);
    if (b < 0) break;
    s.bullets.bounce[b] = 100;
    s.bullets.pierce[b] = 100;
    s.bullets.life[b] = 30;
    if (b % 10 === 0) s.bullets.flags[b]! |= BF.Enemy;   // a few of theirs, in vermilion
    s.bullets.look[b] = b % 7 === 3 ? 2 : b % 5 === 0 ? 1 : 0;
  }
  tries = 0;
  while (s.zones.n < ZONES && tries++ < 100) {
    if (!floorTile(s, at)) break;
    const k = rng.int(3);
    if (k === 0) spawnZone(s, ZoneKind.Tell, Team.HurtsPlayer, at.x, at.y, rng.range(1, 2.4), rng.range(0.8, 2), 0.1, 0, 0);
    else if (k === 1) {
      const z = spawnZone(s, ZoneKind.LineTell, Team.HurtsPlayer, at.x, at.y, 0.5, rng.range(0.6, 1.4), 0.1, 0, 0);
      if (z >= 0) { const a = rng.range(0, Math.PI * 2); s.zones.x2[z] = at.x + Math.cos(a) * 6; s.zones.y2[z] = at.y + Math.sin(a) * 6; }
    } else spawnZone(s, ZoneKind.Fire, Team.HurtsPlayer, at.x, at.y, rng.range(0.8, 1.6), 0, rng.range(1, 3), 0, 0);
  }
  // juice: kills, shots and wall hits near the player, so particles stay on screen
  for (let k = 0; k < DIES; k++) emit(s.events, Ev.EnemyDie, p.x + rng.range(-9, 9), p.y + rng.range(-6, 6), rng.int(4), 0);
  for (let k = 0; k < FIRES; k++) emit(s.events, Ev.Fire, p.x + rng.range(-6, 6), p.y + rng.range(-4, 4), rng.range(0, Math.PI * 2), 1);
  for (let k = 0; k < WALLS; k++) emit(s.events, Ev.BulletWall, p.x + rng.range(-8, 8), p.y + rng.range(-5, 5), rng.range(0, Math.PI * 2), 0);
}
