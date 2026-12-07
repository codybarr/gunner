// The hook dispatch: one reused HookCtx, one small runner per hook kind. Nothing here allocates.
import { type HookCtx, PickupKind, type SimState } from "../../core/types";
import { config } from "../../config";
import { spawnPickup } from "../pickups";
import { onDeathStatus } from "../status";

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
  const en = s.enemies, cp = config.player, rng = s.rng.drops;
  s.run.kills++;
  const slag = en.slagged[e] === 1;
  spawnPickup(s, PickupKind.Brass, en.x[e]!, en.y[e]!, slag ? cp.slagBrass : cp.brassPerKill);
  if (rng.chance(slag ? cp.slagPipChance : cp.pipChance)) spawnPickup(s, PickupKind.Pip, en.x[e]!, en.y[e]!, 1);
  onDeathStatus(s, e);
  runOnKill(s, e, bullet);
}

export function runOnKill(s: SimState, e: number, b: number): void {
  const l = s.gun.hooks.onKill;
  if (l.length === 0) return;
  const c = hookCtx(s);
  for (let i = 0; i < l.length; i++) { const h = l[i]!; c.mem = h.mem; h.fn(c, e, b); }
}

export function runOnTick(s: SimState, dt: number): void {
  const l = s.gun.hooks.onTick;
  if (l.length === 0) return;
  const c = hookCtx(s);
  for (let i = 0; i < l.length; i++) { const h = l[i]!; c.mem = h.mem; h.fn(c, dt); }
}

/** Returns the pips to lose after every onHurt hook. */
export function runOnHurt(s: SimState, pips: number): number {
  const l = s.gun.hooks.onHurt;
  if (l.length === 0) return pips;
  const c = hookCtx(s);
  for (let i = 0; i < l.length; i++) { const h = l[i]!; c.mem = h.mem; pips = h.fn(c, pips); }
  return pips;
}

export function runOnDamage(s: SimState, b: number, e: number, dmg: number): number {
  const l = s.gun.hooks.onDamage;
  if (l.length === 0) return dmg;
  const c = hookCtx(s);
  for (let i = 0; i < l.length; i++) { const h = l[i]!; c.mem = h.mem; dmg = h.fn(c, b, e, dmg); }
  return dmg;
}

export function runOnHit(s: SimState, b: number, e: number, dmg: number, killed: boolean): void {
  const l = s.gun.hooks.onHit;
  if (l.length === 0) return;
  const c = hookCtx(s);
  for (let i = 0; i < l.length; i++) { const h = l[i]!; c.mem = h.mem; h.fn(c, b, e, dmg, killed); }
}

export function runOnWall(s: SimState, b: number, nx: number, ny: number): void {
  const l = s.gun.hooks.onWall;
  if (l.length === 0) return;
  const c = hookCtx(s);
  for (let i = 0; i < l.length; i++) { const h = l[i]!; c.mem = h.mem; h.fn(c, b, nx, ny); }
}

export function runOnEnd(s: SimState, b: number, why: 0 | 1 | 2): void {
  const l = s.gun.hooks.onEnd;
  if (l.length === 0) return;
  const c = hookCtx(s);
  for (let i = 0; i < l.length; i++) { const h = l[i]!; c.mem = h.mem; h.fn(c, b, why); }
}

export function runOnReloadStart(s: SimState, left: number): void {
  const l = s.gun.hooks.onReloadStart;
  if (l.length === 0) return;
  const c = hookCtx(s);
  for (let i = 0; i < l.length; i++) { const h = l[i]!; c.mem = h.mem; h.fn(c, left); }
}

export function runOnReloadEnd(s: SimState): void {
  const l = s.gun.hooks.onReloadEnd;
  if (l.length === 0) return;
  const c = hookCtx(s);
  for (let i = 0; i < l.length; i++) { const h = l[i]!; c.mem = h.mem; h.fn(c); }
}

export function runOnEmpty(s: SimState): void {
  const l = s.gun.hooks.onEmpty;
  if (l.length === 0) return;
  const c = hookCtx(s);
  for (let i = 0; i < l.length; i++) { const h = l[i]!; c.mem = h.mem; h.fn(c); }
}

export function runOnDash(s: SimState, dx: number, dy: number): void {
  const l = s.gun.hooks.onDash;
  if (l.length === 0) return;
  const c = hookCtx(s);
  for (let i = 0; i < l.length; i++) { const h = l[i]!; c.mem = h.mem; h.fn(c, dx, dy); }
}

export function runOnDashHit(s: SimState, e: number): void {
  const l = s.gun.hooks.onDashHit;
  if (l.length === 0) return;
  const c = hookCtx(s);
  for (let i = 0; i < l.length; i++) { const h = l[i]!; c.mem = h.mem; h.fn(c, e); }
}

export function runOnPickup(s: SimState, kind: number, value: number): void {
  const l = s.gun.hooks.onPickup;
  if (l.length === 0) return;
  const c = hookCtx(s);
  for (let i = 0; i < l.length; i++) { const h = l[i]!; c.mem = h.mem; h.fn(c, kind, value); }
}

export function runOnRoomClear(s: SimState): void {
  const l = s.gun.hooks.onRoomClear;
  if (l.length === 0) return;
  const c = hookCtx(s);
  for (let i = 0; i < l.length; i++) { const h = l[i]!; c.mem = h.mem; h.fn(c); }
}
