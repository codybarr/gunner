import { emit } from "../../core/events";
import { alloc } from "../../core/pools";
import { BF, Ev, type SimState } from "../../core/types";
import { damageEnemy, queryEnemies } from "../enemies/api";
import { castTiles } from "../floor/tiles";
import { damagePlayer } from "../player";
import { applyStatus } from "../status";

const hit = { x: 0, y: 0, nx: 0, ny: 0 };
const found = new Int32Array(512);

/** Fill a bullet row from gun.stats; with BF.Enemy, from the arguments alone. -1 when the pool is full. */
export function spawnBullet(
  s: SimState, x: number, y: number, angle: number, speed: number, dmg: number, flags: number, gen: number,
): number {
  const b = s.bullets, i = alloc(b);
  if (i < 0) return -1;
  const st = s.gun.stats;
  const enemy = (flags & BF.Enemy) !== 0;
  b.x[i] = x; b.y[i] = y;
  b.vx[i] = Math.cos(angle) * speed; b.vy[i] = Math.sin(angle) * speed;
  b.dmg[i] = dmg;
  b.flags[i] = flags;
  b.gen[i] = gen;
  if (enemy) {
    b.r[i] = 0.25; b.life[i] = 4;
  } else {
    b.r[i] = st.bulletR;
    b.life[i] = speed > 0 ? st.range / speed : 1;
    b.look[i] = st.look; b.element[i] = st.element;
    b.pierce[i] = st.pierce; b.bounce[i] = st.bounce;
  }
  return i;
}

/** STUB (B): move, walls (bounce or stop), enemies (pierce), range. No hooks beyond damage yet. */
export function updateBullets(s: SimState, dt: number): void {
  const b = s.bullets, en = s.enemies, f = s.floor, p = s.player, kb = s.gun.stats.knockback;
  for (let i = 0; i < b.n; i++) {
    if (b.dead[i]) continue;
    b.age[i]! += dt;
    b.life[i]! -= dt;
    if (b.life[i]! <= 0) { b.dead[i] = 1; continue; }
    const x = b.x[i]!, y = b.y[i]!, nx = x + b.vx[i]! * dt, ny = y + b.vy[i]! * dt;
    if (castTiles(f, x, y, nx, ny, hit)) {
      emit(s.events, Ev.BulletWall, hit.x, hit.y, Math.atan2(hit.ny, hit.nx));
      if (b.bounce[i]! > 0) {
        b.bounce[i]!--;
        if (hit.nx !== 0) b.vx[i] = -b.vx[i]!;
        if (hit.ny !== 0) b.vy[i] = -b.vy[i]!;
        b.x[i] = hit.x + hit.nx * 0.01; b.y[i] = hit.y + hit.ny * 0.01;
      } else b.dead[i] = 1;
      continue;
    }
    b.x[i] = nx; b.y[i] = ny;
    const r = b.r[i]!;
    if (b.flags[i]! & BF.Enemy) {
      const dx = p.x - nx, dy = p.y - ny, rr = p.r + r;
      if (dx * dx + dy * dy < rr * rr) { damagePlayer(s, 1, nx, ny); b.dead[i] = 1; }
      continue;
    }
    const n = queryEnemies(s, nx, ny, r + 1, found);
    for (let k = 0; k < n; k++) {
      const e = found[k]!;
      if (en.dead[e] || en.uid[e] === b.lastHit[i]) continue;
      const dx = en.x[e]! - nx, dy = en.y[e]! - ny, rr = en.r[e]! + r;
      if (dx * dx + dy * dy >= rr * rr) continue;
      const sp = Math.hypot(b.vx[i]!, b.vy[i]!) || 1;
      const dmg = b.dmg[i]!;
      emit(s.events, Ev.BulletHit, nx, ny, dmg, 0);
      b.lastHit[i] = en.uid[e]!;
      const killed = damageEnemy(s, e, dmg, (b.vx[i]! / sp) * kb, (b.vy[i]! / sp) * kb, i);
      if (!killed && b.element[i]) applyStatus(s, e, b.element[i]!, s.gun.stats.elementPower);
      if (b.pierce[i]! > 0) b.pierce[i]!--;
      else { b.dead[i] = 1; break; }
    }
  }
}
