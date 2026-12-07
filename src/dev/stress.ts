// STUB (A): top the pools up to 300 enemies and 600 bullets on random floor tiles. For `?scene=stress`.
import { BF, EnemyKind, Tile, type SimState } from "../core/types";
import { spawnEnemy } from "../sim/enemies/api";
import { spawnBullet } from "../sim/gun/bullets";

const ENEMIES = 300, BULLETS = 600;

export function fillStress(s: SimState): void {
  const f = s.floor, rng = s.rng.fx;
  let tries = 0;
  while (s.enemies.n < ENEMIES && tries++ < 5000) {
    const tx = rng.int(f.w), ty = rng.int(f.h);
    if (f.tiles[ty * f.w + tx] !== Tile.Floor) continue;
    spawnEnemy(s, rng.int(4) as (typeof EnemyKind)[keyof typeof EnemyKind], tx + 0.5, ty + 0.5, false);
  }
  while (s.bullets.n < BULLETS) {
    const b = spawnBullet(s, f.w / 2 + rng.range(-8, 8), f.h / 2 + rng.range(-6, 6), rng.range(0, Math.PI * 2), 10, 0, BF.NoHooks, 0);
    if (b < 0) break;
    s.bullets.bounce[b] = 100;
    s.bullets.pierce[b] = 100;
    s.bullets.life[b] = 30;
  }
}
