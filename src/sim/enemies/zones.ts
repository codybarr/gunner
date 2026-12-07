// Ground marks and areas: tells and line tells (show only), blasts (hurt once at `delay`), fire (hurts every fireEvery).
import { emit } from "../../core/events";
import { Element, Ev, Team, ZoneKind, type SimState } from "../../core/types";
import { config } from "../../config";
import { damagePlayer } from "../player";
import { applyStatus } from "../status";
import { damageEnemy, queryEnemies } from "./api";

export { spawnZone } from "./api";

const found = new Int32Array(512);

/** Hurt everything the zone's team allows inside the circle. Blasts also knock enemies outward. */
function hurtCircle(s: SimState, i: number, knock: number): void {
  const z = s.zones, p = s.player, en = s.enemies;
  const x = z.x[i]!, y = z.y[i]!, r = z.r[i]!, team = z.team[i]!, dmg = z.dmg[i]!, el = z.element[i]!;
  if (team & Team.HurtsEnemies) {
    const n = queryEnemies(s, x, y, r, found);
    for (let k = 0; k < n; k++) {
      const e = found[k]!;
      if (en.dead[e]) continue;
      let kx = 0, ky = 0;
      if (knock > 0) {
        const dx = en.x[e]! - x, dy = en.y[e]! - y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        kx = (dx / d) * knock; ky = (dy / d) * knock;
      }
      const killed = damageEnemy(s, e, dmg, kx, ky, -1);
      if (!killed && el !== Element.None) applyStatus(s, e, el, 1);
    }
  }
  if (team & Team.HurtsPlayer) {
    const dx = p.x - x, dy = p.y - y, rr = r + p.r;
    if (dx * dx + dy * dy < rr * rr) damagePlayer(s, config.enemies.blastPips, x, y);
  }
}

export function updateZones(s: SimState, dt: number): void {
  const z = s.zones;
  const every = config.enemies.fireEvery, knock = config.enemies.kinds[3]?.blastKnock ?? 6;
  for (let i = 0; i < z.n; i++) {
    if (z.dead[i]) continue;
    const t0 = z.t[i]!, t = t0 + dt;
    z.t[i] = t;
    const kind = z.kind[i]!, delay = z.delay[i]!;
    if (kind === ZoneKind.Blast) {
      if (!z.done[i] && t >= delay) {
        z.done[i] = 1;
        emit(s.events, Ev.Blast, z.x[i]!, z.y[i]!, z.r[i]!, z.team[i]!);
        hurtCircle(s, i, knock);
      }
    } else if (kind === ZoneKind.Fire) {
      // hurts on entering its active time, then every `every` seconds
      if (t >= delay && (t0 < delay || Math.floor((t - delay) / every) > Math.floor((t0 - delay) / every))) hurtCircle(s, i, 0);
    }
    if (t >= delay + z.dur[i]!) z.dead[i] = 1;
  }
}
