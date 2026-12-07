import { type HookCtx, PickupKind, type SimState } from "../../core/types";
import { spawnPickup } from "../pickups";

const EMPTY_MEM = new Float32Array(8);
/** The one HookCtx, reused for every call. */
const ctx: HookCtx = { s: null!, gun: null!, rng: null!, mem: EMPTY_MEM };

export function hookCtx(s: SimState): HookCtx {
  ctx.s = s;
  ctx.gun = s.gun;
  ctx.rng = s.rng.gun;
  ctx.mem = EMPTY_MEM;
  return ctx;
}

/** An enemy died (from anything). Called by C's damageEnemy. bullet = -1 if no bullet. */
export function onEnemyKilled(s: SimState, e: number, bullet: number): void {
  s.run.kills++;
  spawnPickup(s, PickupKind.Brass, s.enemies.x[e]!, s.enemies.y[e]!, 1);
  const l = s.gun.hooks.onKill;
  if (l.length === 0) return;
  const c = hookCtx(s);
  for (let i = 0; i < l.length; i++) {
    const h = l[i]!;
    c.mem = h.mem;
    h.fn(c, e, bullet);
  }
}

export function runOnTick(s: SimState, dt: number): void {
  const l = s.gun.hooks.onTick;
  if (l.length === 0) return;
  const c = hookCtx(s);
  for (let i = 0; i < l.length; i++) {
    const h = l[i]!;
    c.mem = h.mem;
    h.fn(c, dt);
  }
}

/** Returns the pips to lose after every onHurt hook. */
export function runOnHurt(s: SimState, pips: number): number {
  const l = s.gun.hooks.onHurt;
  if (l.length === 0) return pips;
  const c = hookCtx(s);
  for (let i = 0; i < l.length; i++) {
    const h = l[i]!;
    c.mem = h.mem;
    pips = h.fn(c, pips);
  }
  return pips;
}
