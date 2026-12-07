import { emit } from "../../core/events";
import { Ev, SLOTS, type Gun, type Hallmark, type Part, type PartHooks, type PartId, type Shot, type SimState } from "../../core/types";
import { config } from "../../config";
import { spawnBullet } from "./bullets";
import { HALLMARKS } from "./parts";
import { hookCtx, runOnTick } from "./hooks";

const HOOK_KEYS = [
  "onTick", "onFire", "onBullet", "onDamage", "onHit", "onKill", "onWall", "onEnd",
  "onReloadStart", "onReloadEnd", "onEmpty", "onDash", "onDashHit", "onHurt", "onPickup", "onRoomClear",
] as const satisfies readonly (keyof PartHooks)[];

type AnyHookList = { fn: unknown; mem: Float32Array }[];

/** Each part's 8 floats of run state, per gun. */
const MEMS = new WeakMap<Gun, Map<PartId, Float32Array>>();

function memFor(gun: Gun, id: PartId): Float32Array {
  let m = MEMS.get(gun);
  if (!m) MEMS.set(gun, (m = new Map()));
  let mem = m.get(id);
  if (!mem) m.set(id, (mem = new Float32Array(8)));
  return mem;
}

/** The plain pistol. */
export function newGun(): Gun {
  const hooks = {} as Record<string, AnyHookList>;
  for (const k of HOOK_KEYS) hooks[k] = [];
  const gun: Gun = {
    parts: { barrel: null, action: null, magazine: null, round: null, muzzle: null, sight: null, grip: null, charm: null },
    hallmarks: [],
    stats: { ...config.gun.base },
    hooks: hooks as unknown as Gun["hooks"],
    ammo: 0, cooldown: 0, reloadT: 0, burstLeft: 0, charge: 0, heat: 0, shots: 0,
  };
  buildGun(gun);
  gun.ammo = gun.stats.mag;
  return gun;
}

/** Fit a part in its slot and rebuild. Returns the part replaced. */
export function installPart(gun: Gun, part: Part): Part | null {
  const old = gun.parts[part.slot];
  gun.parts[part.slot] = part;
  buildGun(gun);
  return old;
}

function addHooks(gun: Gun, hooks: PartHooks | undefined, mem: Float32Array): void {
  if (!hooks) return;
  for (const k of HOOK_KEYS) {
    const fn = hooks[k];
    if (fn) (gun.hooks[k] as AnyHookList).push({ fn, mem });
  }
}

/** Rebuild stats, hallmarks and hook lists from the fitted parts, in SLOTS order. Not per frame. */
export function buildGun(gun: Gun): void {
  const g = gun.stats;
  Object.assign(g, config.gun.base);
  for (const slot of SLOTS) gun.parts[slot]?.stats?.(g);
  for (const slot of SLOTS) gun.parts[slot]?.late?.(g, gun);
  gun.hallmarks.length = 0;
  for (const h of HALLMARKS) if (struck(gun, h)) gun.hallmarks.push(h);
  for (const h of gun.hallmarks) h.stats?.(g);
  for (const k of HOOK_KEYS) (gun.hooks[k] as AnyHookList).length = 0;
  for (const slot of SLOTS) {
    const p = gun.parts[slot];
    if (p) addHooks(gun, p.hooks, memFor(gun, p.id));
  }
  for (const h of gun.hallmarks) addHooks(gun, h.hooks, memFor(gun, "hallmark:" + h.id));
  g.interval = Math.max(0.03, g.interval);
  g.pellets = Math.max(1, Math.round(g.pellets));
  g.mag = Math.max(0, Math.round(g.mag));
  if (gun.ammo > g.mag) gun.ammo = g.mag;
}

function struck(gun: Gun, h: Hallmark): boolean {
  for (const id of h.parts) {
    let found = false;
    for (const slot of SLOTS) if (gun.parts[slot]?.id === id) found = true;
    if (!found) return false;
  }
  return true;
}

const shot: Shot = {
  x: 0, y: 0, angle: 0, pellets: 1, fan: 0, spread: 0, dmgMult: 1, speedMult: 1, sizeMult: 1,
  flags: 0, pierce: 0, charge: 0, last: false, cancel: false,
};

function startReload(s: SimState): void {
  const gun = s.gun;
  if (gun.reloadT > 0 || gun.stats.mag === 0 || gun.ammo >= gun.stats.mag) return;
  gun.reloadT = gun.stats.reload;
  emit(s.events, Ev.ReloadStart, s.player.x, s.player.y, gun.stats.reload);
}

/** STUB (B): semi/auto trigger, magazine, reload. No burst, charge or heat yet. */
export function updateGun(s: SimState, dt: number): void {
  const gun = s.gun, st = gun.stats, p = s.player, input = s.input;
  runOnTick(s, dt);
  if (gun.cooldown > 0) gun.cooldown -= dt;
  if (gun.reloadT > 0) {
    gun.reloadT -= dt;
    if (gun.reloadT <= 0) {
      gun.reloadT = 0;
      gun.ammo = st.mag;
      emit(s.events, Ev.ReloadEnd, p.x, p.y);
    }
    return;
  }
  if (input.reload) { startReload(s); return; }
  const trigger = st.auto ? input.fire : input.firePressed;
  if (!trigger || gun.cooldown > 0) return;
  if (st.mag > 0 && gun.ammo < st.perShot) {
    emit(s.events, Ev.Empty, p.x, p.y);
    startReload(s);
    return;
  }
  shot.x = p.x + Math.cos(p.aim) * 0.5;
  shot.y = p.y + Math.sin(p.aim) * 0.5;
  shot.angle = p.aim;
  shot.pellets = st.pellets; shot.fan = st.fan; shot.spread = st.spread;
  shot.dmgMult = 1; shot.speedMult = 1; shot.sizeMult = 1;
  shot.flags = st.flags; shot.pierce = st.pierce; shot.charge = 0;
  shot.last = st.mag > 0 && gun.ammo === st.perShot;
  shot.cancel = false;
  const onFire = gun.hooks.onFire;
  if (onFire.length > 0) {
    const c = hookCtx(s);
    for (let i = 0; i < onFire.length; i++) { const h = onFire[i]!; c.mem = h.mem; h.fn(c, shot); }
  }
  if (shot.cancel) return;
  const rng = s.rng.gun;
  for (let k = 0; k < shot.pellets; k++) {
    const off = shot.pellets > 1 ? -shot.fan / 2 + (shot.fan * k) / (shot.pellets - 1) : 0;
    const a = shot.angle + off + rng.range(-shot.spread, shot.spread);
    const b = spawnBullet(s, shot.x, shot.y, a, st.bulletSpeed * shot.speedMult, st.damage * shot.dmgMult, shot.flags, 0);
    if (b < 0) continue;
    s.bullets.pierce[b] = shot.pierce;
    const onBullet = gun.hooks.onBullet;
    if (onBullet.length > 0) {
      const c = hookCtx(s);
      for (let i = 0; i < onBullet.length; i++) { const h = onBullet[i]!; c.mem = h.mem; h.fn(c, b, shot); }
    }
  }
  if (st.mag > 0) gun.ammo -= st.perShot;
  gun.shots++;
  gun.cooldown = st.interval;
  emit(s.events, Ev.Fire, shot.x, shot.y, shot.angle, shot.pellets);
  if (st.mag > 0 && gun.ammo <= 0) startReload(s);
}
