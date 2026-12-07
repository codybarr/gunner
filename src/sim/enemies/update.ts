import type { SimState } from "../../core/types";
import { config } from "../../config";
import { moveCircle } from "../floor/tiles";
import { damagePlayer } from "../player";

const pos = { x: 0, y: 0 };

/** STUB (C): walk straight at the player; touch hurts. */
export function updateEnemies(s: SimState, dt: number): void {
  const en = s.enemies, p = s.player, kinds = config.enemies.kinds, f = s.floor;
  const decay = Math.exp(-8 * dt);
  for (let i = 0; i < en.n; i++) {
    if (en.dead[i]) continue;
    if (en.flash[i]! > 0) en.flash[i]! -= dt;
    const dx = p.x - en.x[i]!, dy = p.y - en.y[i]!, d = Math.hypot(dx, dy) || 1;
    const k = kinds[en.kind[i]!]!;
    let vx = 0, vy = 0;
    if (en.stun[i]! > 0) en.stun[i]! -= dt;
    else { vx = (dx / d) * k.speed * en.slow[i]!; vy = (dy / d) * k.speed * en.slow[i]!; }
    en.vx[i] = vx; en.vy[i] = vy;
    if (vx !== 0) en.face[i] = vx < 0 ? -1 : 1;
    pos.x = en.x[i]!; pos.y = en.y[i]!;
    moveCircle(f, pos, (vx + en.kx[i]!) * dt, (vy + en.ky[i]!) * dt, en.r[i]!);
    en.x[i] = pos.x; en.y[i] = pos.y;
    en.kx[i]! *= decay; en.ky[i]! *= decay;
    if (k.touch > 0 && d < en.r[i]! + p.r) damagePlayer(s, k.touch, en.x[i]!, en.y[i]!);
  }
}
