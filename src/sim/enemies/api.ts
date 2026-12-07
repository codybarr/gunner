// The enemy functions other workstreams call. Queries go through the spatial hash (spatial.ts).
import { emit } from "../../core/events";
import { alloc } from "../../core/pools";
import { Element, EnemyKind, Ev, Pose, Team, ZoneKind, type SimState } from "../../core/types";
import { config } from "../../config";
import { onEnemyKilled } from "../gun/hooks";
import { heldSize, liveHeld } from "./held";
import { ensureHash, hash } from "./spatial";

/** The AI's own states (EnemyPool.state). Private to C; the renderer reads `pose`. */
export const St = { Rise: 0, Walk: 1, Windup: 2, Charge: 3, Recover: 4, Fuse: 5 } as const;

let nextUid = 1;

/**
 * Indices of live, touchable enemies whose bodies overlap the circle (x, y, r), written to `out`. Returns the count.
 * Rising bodies are untouchable and never returned.
 */
export function queryEnemies(s: SimState, x: number, y: number, r: number, out: Int32Array): number {
  ensureHash(s);
  const en = s.enemies, items = hash.items, start = hash.start, inv = hash.inv, gw = hash.gw, gh = hash.gh;
  const reach = r + hash.maxR;
  let x0 = Math.floor((x - reach) * inv), x1 = Math.floor((x + reach) * inv);
  let y0 = Math.floor((y - reach) * inv), y1 = Math.floor((y + reach) * inv);
  if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0;
  if (x1 >= gw) x1 = gw - 1; if (y1 >= gh) y1 = gh - 1;
  const cap = out.length;
  let n = 0;
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      const c = cy * gw + cx;
      for (let k = start[c]!, end = start[c + 1]!; k < end; k++) {
        const i = items[k]!;
        if (en.dead[i] || en.pose[i] === Pose.Rise) continue;
        const dx = en.x[i]! - x, dy = en.y[i]! - y, rr = r + en.r[i]!;
        if (dx * dx + dy * dy <= rr * rr) {
          out[n++] = i;
          if (n >= cap) return n;
        }
      }
    }
  }
  return n;
}

/** The nearest live, touchable enemy centre within maxR, or -1. Searches outward ring by ring. */
export function nearestEnemy(s: SimState, x: number, y: number, maxR: number): number {
  ensureHash(s);
  const en = s.enemies, items = hash.items, start = hash.start, inv = hash.inv, gw = hash.gw, gh = hash.gh, cell = hash.cell;
  let ccx = Math.floor(x * inv), ccy = Math.floor(y * inv);
  ccx = ccx < 0 ? 0 : ccx >= gw ? gw - 1 : ccx;
  ccy = ccy < 0 ? 0 : ccy >= gh ? gh - 1 : ccy;
  const maxRing = Math.min(Math.max(gw, gh), Math.ceil(maxR * inv) + 1);
  let best = -1, bestD = maxR * maxR;
  for (let ring = 0; ring <= maxRing; ring++) {
    const y0 = ccy - ring, y1 = ccy + ring, x0 = ccx - ring, x1 = ccx + ring;
    for (let cy = y0; cy <= y1; cy++) {
      if (cy < 0 || cy >= gh) continue;
      const edgeRow = cy === y0 || cy === y1;
      for (let cx = x0; cx <= x1; cx += edgeRow || cx === x1 ? 1 : x1 - x0) {
        if (cx < 0 || cx >= gw) continue;
        const c = cy * gw + cx;
        for (let k = start[c]!, end = start[c + 1]!; k < end; k++) {
          const i = items[k]!;
          if (en.dead[i] || en.pose[i] === Pose.Rise) continue;
          const dx = en.x[i]! - x, dy = en.y[i]! - y, d = dx * dx + dy * dy;
          if (d <= bestD) { bestD = d; best = i; }
        }
      }
    }
    // every cell in ring + 1 is at least `ring` cells away from the point's cell
    const near = ring * cell;
    if (best >= 0 && bestD <= near * near) break;
  }
  return best;
}

/** Take hp, flash, knock back, emit EnemyHurt; on death mark dead, emit EnemyDie, call onEnemyKilled. Returns killed. */
export function damageEnemy(s: SimState, e: number, dmg: number, kx: number, ky: number, bullet: number): boolean {
  const en = s.enemies;
  if (en.dead[e] || en.hp[e]! <= 0) return false;
  en.hp[e]! -= dmg;
  en.flash[e] = config.render.hitFlash;
  if (en.state[e] !== St.Charge) {           // a charging Ramhorn shrugs knockback off
    en.kx[e]! += kx;
    en.ky[e]! += ky;
  }
  const x = en.x[e]!, y = en.y[e]!, kind = en.kind[e]!;
  emit(s.events, Ev.EnemyHurt, x, y, dmg, kind);
  if (en.hp[e]! > 0) return false;
  en.dead[e] = 1;
  emit(s.events, Ev.EnemyDie, x, y, kind, en.slagged[e]!);
  if (kind === EnemyKind.Cinderpot) cinderBurst(s, e, config.enemies.kinds[kind]!.deathFuse ?? 0.6);
  onEnemyKilled(s, e, bullet);
  return true;
}

/** A Cinderpot's blast where it stands: a tell ring for `delay`, then a burning blast that hurts everyone. */
export function cinderBurst(s: SimState, e: number, delay: number): void {
  const en = s.enemies, k = config.enemies.kinds[EnemyKind.Cinderpot]!;
  const x = en.x[e]!, y = en.y[e]!;
  const r = (k.blastR ?? 2.4) * (en.slagged[e] ? config.enemies.slagSize : 1);
  if (delay > 0) spawnZone(s, ZoneKind.Tell, Team.HurtsAll, x, y, r, delay, 0, 0, Element.None);
  spawnZone(s, ZoneKind.Blast, Team.HurtsAll, x, y, r, delay, 0.15, k.blastDmg ?? 35, Element.Burn);
}

/** Fill a row from config.enemies.kinds[kind]. -1 when full. Spawns walking; the spawner sets the rise. */
export function spawnEnemy(s: SimState, kind: number, x: number, y: number, slagged: boolean | number): number {
  const en = s.enemies, ce = config.enemies;
  const k = ce.kinds[kind];
  if (!k) return -1;
  const i = alloc(en);
  if (i < 0) return -1;
  const hp = k.hp * (1 + ce.hpPerFloor * Math.max(0, s.run.depth - 1)) * (slagged ? ce.slagHp : 1);
  en.uid[i] = nextUid++;
  en.kind[i] = kind;
  en.pose[i] = Pose.Walk;
  en.state[i] = St.Walk;
  en.slagged[i] = slagged ? 1 : 0;
  en.face[i] = 1;
  en.x[i] = x; en.y[i] = y;
  en.r[i] = k.r * (slagged ? ce.slagSize : 1);
  en.hp[i] = hp; en.maxHp[i] = hp;
  en.slow[i] = 1;
  emit(s.events, Ev.EnemySpawn, x, y, kind);
  return i;
}

/** Enemies alive plus any still held back by the spawner. */
export function aliveCount(s: SimState): number {
  const en = s.enemies;
  let n = 0;
  for (let i = 0; i < en.n; i++) if (!en.dead[i]) n++;
  const h = liveHeld(s);
  return h ? n + heldSize(h) : n;
}

/** Fill a zone row. -1 when the pool is full. */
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
