// The player's blasts (Blast Cap, Thrown Mag, steam bursts, the Slag Feeder's vent). Immediate, not a zone,
// so they carry the bullet's element and run the same death reactions as a hit. Nested blasts use their own scratch.
import { emit } from "../../core/events";
import { BLAST_FROM_GUN, Ev, Team, type SimState } from "../../core/types";
import { config } from "../../config";
import { damageEnemy, queryEnemies } from "../enemies/api";
import { damagePlayer } from "../player";
import { applyStatus } from "../status";

const DEPTH = 4;
const scratch: Int32Array[] = [];
for (let d = 0; d < DEPTH; d++) scratch.push(new Int32Array(256));
let depth = 0;

/** Hurt every enemy within r (and the player, if `hurtsPlayer`), knocking them outward. Returns enemies hit. */
export function blast(
  s: SimState, x: number, y: number, r: number, dmg: number, element: number, hurtsPlayer: boolean,
): number {
  if (depth >= DEPTH) return 0;
  const found = scratch[depth++]!;
  const en = s.enemies, cg = config.gun;
  emit(s.events, Ev.Blast, x, y, r, (hurtsPlayer ? Team.HurtsAll : Team.HurtsEnemies) | BLAST_FROM_GUN);
  const n = queryEnemies(s, x, y, r, found);
  for (let k = 0; k < n; k++) {
    const e = found[k]!;
    if (en.dead[e]) continue;
    const dx = en.x[e]! - x, dy = en.y[e]! - y, d = Math.hypot(dx, dy) || 1;
    const mult = en.mark[e]! > 0 ? 1 + cg.markBonus : 1;
    const killed = damageEnemy(s, e, dmg * mult, (dx / d) * cg.blastKnock, (dy / d) * cg.blastKnock, -1);
    if (!killed && element) applyStatus(s, e, element, 1);
  }
  if (hurtsPlayer) {
    const p = s.player, dx = p.x - x, dy = p.y - y, rr = r + p.r;
    if (dx * dx + dy * dy < rr * rr) damagePlayer(s, 1, x, y);
  }
  depth--;
  return n;
}
