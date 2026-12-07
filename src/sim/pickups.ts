// Brass and life pips: they burst from a kill, drift, fly to the player inside pickupRadius, and are collected.
import { emit } from "../core/events";
import { alloc } from "../core/pools";
import { Ev, PickupKind, type SimState } from "../core/types";
import { config } from "../config";
import { moveCircle } from "./floor/tiles";
import { gunX } from "./gun/extra";
import { runOnPickup } from "./gun/hooks";

const pos = { x: 0, y: 0 };

export function spawnPickup(s: SimState, kind: number, x: number, y: number, value: number): number {
  const p = s.pickups, i = alloc(p);
  if (i < 0) return -1;
  const rng = s.rng.drops;
  p.kind[i] = kind; p.x[i] = x; p.y[i] = y; p.value[i] = value;
  p.vx[i] = rng.range(-2.5, 2.5); p.vy[i] = rng.range(-2.5, 2.5);
  return i;
}

/** Drift, magnet inside pickupRadius, collect on touch, fade after pickupLife. */
export function updatePickups(s: SimState, dt: number): void {
  const p = s.pickups, pl = s.player, cp = config.player, all = gunX(s.gun).magnetAll, R = all ? 1e9 : cp.pickupRadius;
  const friction = Math.exp(-4 * dt);
  for (let i = 0; i < p.n; i++) {
    if (p.dead[i]) continue;
    p.age[i]! += dt;
    if (p.age[i]! > cp.pickupLife) { p.dead[i] = 1; continue; }
    const dx = pl.x - p.x[i]!, dy = pl.y - p.y[i]!, d = Math.hypot(dx, dy);
    if (pl.hp > 0 && d < pl.r + 0.3) {
      const kind = p.kind[i]!, value = p.value[i]!;
      if (kind === PickupKind.Brass) s.run.brass += value;
      else if (kind === PickupKind.Pip) pl.hp = Math.min(pl.maxHp, pl.hp + value);
      emit(s.events, Ev.Pickup, p.x[i]!, p.y[i]!, kind, value);
      p.dead[i] = 1;
      runOnPickup(s, kind, value);
      continue;
    }
    const sp = all && p.kind[i] === PickupKind.Brass ? Math.max(cp.magnetSpeed, config.gun.lodestoneMagnet) : cp.magnetSpeed;
    if (pl.hp > 0 && d < R && d > 0 && (d < cp.pickupRadius || p.kind[i] === PickupKind.Brass)) { p.vx[i] = (dx / d) * sp; p.vy[i] = (dy / d) * sp; }
    else { p.vx[i]! *= friction; p.vy[i]! *= friction; }
    if (Math.abs(p.vx[i]!) + Math.abs(p.vy[i]!) < 0.02) continue;
    pos.x = p.x[i]!; pos.y = p.y[i]!;
    moveCircle(s.floor, pos, p.vx[i]! * dt, p.vy[i]! * dt, 0.12);
    p.x[i] = pos.x; p.y[i] = pos.y;
  }
}
