import { emit } from "../core/events";
import { alloc } from "../core/pools";
import { Ev, PickupKind, type SimState } from "../core/types";
import { config } from "../config";
import { hookCtx } from "./gun/hooks";

export function spawnPickup(s: SimState, kind: number, x: number, y: number, value: number): number {
  const p = s.pickups, i = alloc(p);
  if (i < 0) return -1;
  const rng = s.rng.drops;
  p.kind[i] = kind; p.x[i] = x; p.y[i] = y; p.value[i] = value;
  p.vx[i] = rng.range(-2, 2); p.vy[i] = rng.range(-2, 2);
  return i;
}

/** STUB (B): drift, magnet inside pickupRadius, collect on touch. */
export function updatePickups(s: SimState, dt: number): void {
  const p = s.pickups, pl = s.player, R = config.player.pickupRadius;
  for (let i = 0; i < p.n; i++) {
    if (p.dead[i]) continue;
    p.age[i]! += dt;
    const dx = pl.x - p.x[i]!, dy = pl.y - p.y[i]!, d = Math.hypot(dx, dy);
    if (d < pl.r + 0.3) {
      const kind = p.kind[i]!, value = p.value[i]!;
      if (kind === PickupKind.Brass) s.run.brass += value;
      else if (kind === PickupKind.Pip) pl.hp = Math.min(pl.maxHp, pl.hp + value);
      emit(s.events, Ev.Pickup, p.x[i]!, p.y[i]!, kind, value);
      const l = s.gun.hooks.onPickup;
      if (l.length > 0) {
        const c = hookCtx(s);
        for (let k = 0; k < l.length; k++) { const h = l[k]!; c.mem = h.mem; h.fn(c, kind, value); }
      }
      p.dead[i] = 1;
      continue;
    }
    if (d < R && d > 0) { p.vx[i] = (dx / d) * 12; p.vy[i] = (dy / d) * 12; }
    else { const k = Math.exp(-4 * dt); p.vx[i]! *= k; p.vy[i]! *= k; }
    p.x[i]! += p.vx[i]! * dt;
    p.y[i]! += p.vy[i]! * dt;
  }
}
