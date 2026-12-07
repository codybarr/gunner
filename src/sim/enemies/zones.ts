import { emit } from "../../core/events";
import { alloc } from "../../core/pools";
import { Ev, Team, ZoneKind, type SimState } from "../../core/types";
import { damagePlayer } from "../player";
import { damageEnemy, queryEnemies } from "./api";

const found = new Int32Array(512);

export function spawnZone(
  s: SimState, kind: number, team: number, x: number, y: number, r: number,
  delay: number, dur: number, dmg: number, element: number,
): number {
  const z = s.zones, i = alloc(z);
  if (i < 0) return -1;
  z.kind[i] = kind; z.team[i] = team; z.element[i] = element;
  z.x[i] = x; z.y[i] = y; z.x2[i] = x; z.y2[i] = y; z.r[i] = r;
  z.delay[i] = delay; z.dur[i] = dur; z.dmg[i] = dmg;
  return i;
}

/** STUB (C): a Blast hurts once when t reaches delay; tells only show; everything ends at delay + dur. */
export function updateZones(s: SimState, dt: number): void {
  const z = s.zones, p = s.player;
  for (let i = 0; i < z.n; i++) {
    if (z.dead[i]) continue;
    z.t[i]! += dt;
    if (z.kind[i] === ZoneKind.Blast && !z.done[i] && z.t[i]! >= z.delay[i]!) {
      z.done[i] = 1;
      const x = z.x[i]!, y = z.y[i]!, r = z.r[i]!, team = z.team[i]!;
      emit(s.events, Ev.Blast, x, y, r, team);
      if (team & Team.HurtsEnemies) {
        const n = queryEnemies(s, x, y, r, found);
        for (let k = 0; k < n; k++) damageEnemy(s, found[k]!, z.dmg[i]!, 0, 0, -1);
      }
      if (team & Team.HurtsPlayer) {
        const dx = p.x - x, dy = p.y - y, rr = r + p.r;
        if (dx * dx + dy * dy < rr * rr) damagePlayer(s, 1, x, y);
      }
    }
    if (z.t[i]! >= z.delay[i]! + z.dur[i]!) z.dead[i] = 1;
  }
}
