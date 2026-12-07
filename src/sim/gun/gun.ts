// The gun: building it from parts, and the trigger (semi, auto, burst, charge), magazine, reload and heat.
import { emit } from "../../core/events";
import { BF, BulletLook, Ev, SLOTS, type Gun, type Hallmark, type Part, type PartHooks, type PartId, type Shot, type SimState } from "../../core/types";
import { config } from "../../config";
import { newShotId, spawnBullet } from "./bullets";
import { gunX, resetGunX } from "./extra";
import { hookCtx, runOnEmpty, runOnReloadEnd, runOnReloadStart, runOnTick } from "./hooks";
import { HALLMARKS } from "./parts";
import { resetChains } from "../status";
import { updateGunZones } from "./weapons";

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

/** A part's mem on this gun (tests and the UI may read it). */
export function partMem(gun: Gun, id: PartId): Float32Array {
  return memFor(gun, id);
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

function clamp(v: number, lo: number, hi: number): number {
  return v !== v ? lo : v < lo ? lo : v > hi ? hi : v;
}

/** Rebuild stats, hallmarks and hook lists from the fitted parts, in SLOTS order. Not per frame. */
export function buildGun(gun: Gun): void {
  const g = gun.stats;
  Object.assign(g, config.gun.base);
  resetGunX(gun);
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
  // sane ranges, whatever the parts did
  g.damage = clamp(g.damage, 0.5, 1e4);
  g.interval = clamp(g.interval, 0.03, 5);
  g.burst = Math.round(clamp(g.burst, 1, 8));
  g.burstInterval = clamp(g.burstInterval, 0.02, 1);
  g.charge = clamp(g.charge, 0, 5);
  g.pellets = Math.round(clamp(g.pellets, 1, 12));
  g.fan = clamp(g.fan, 0, Math.PI);
  g.spread = clamp(g.spread, 0, 1);
  g.bulletSpeed = clamp(g.bulletSpeed, 2, 60);
  g.range = clamp(g.range, 1, 40);
  g.bulletR = clamp(g.bulletR, 0.04, 1.5);
  g.mag = Math.round(clamp(g.mag, 0, 99));
  g.reload = clamp(g.reload, 0.1, 6);
  g.perShot = Math.round(clamp(g.perShot, 1, 8));
  g.pierce = Math.round(clamp(g.pierce, 0, 100));
  g.bounce = Math.round(clamp(g.bounce, 0, 8));
  g.critChance = clamp(g.critChance, 0, 1);
  g.moveMult = clamp(g.moveMult, 0.3, 2);
  g.dashCdMult = clamp(g.dashCdMult, 0.2, 3);
  g.maxHp = Math.round(clamp(g.maxHp, 1, 12));
  g.armour = Math.round(clamp(g.armour, 0, 6));
  if (gun.ammo > g.mag) gun.ammo = g.mag;
  if (g.charge <= 0) gun.charge = 0;
  gun.burstLeft = 0;
}

function struck(gun: Gun, h: Hallmark): boolean {
  for (const id of h.parts) {
    let found = false;
    for (const slot of SLOTS) if (gun.parts[slot]?.id === id) found = true;
    if (!found) return false;
  }
  return true;
}

/** True while the hallmark `id` is struck. Allocation-free. */
export function hasHallmark(gun: Gun, id: string): boolean {
  const h = gun.hallmarks;
  for (let i = 0; i < h.length; i++) if (h[i]!.id === id) return true;
  return false;
}

/** Hallmark ids struck now. */
export function hallmarkIds(gun: Gun): string[] {
  return gun.hallmarks.map((h) => h.id);
}

// ── the trigger ──

const shot: Shot = {
  x: 0, y: 0, angle: 0, pellets: 1, fan: 0, spread: 0, dmgMult: 1, speedMult: 1, sizeMult: 1,
  flags: 0, pierce: 0, charge: 0, last: false, cancel: false,
};

let sinceShot = 0;

function startReload(s: SimState): void {
  const gun = s.gun, st = gun.stats;
  if (gun.reloadT > 0 || st.mag === 0 || gun.ammo >= st.mag || gunX(gun).noReload) return;
  gun.burstLeft = 0;
  gun.charge = 0;
  gun.reloadT = st.reload;
  emit(s.events, Ev.ReloadStart, s.player.x, s.player.y, st.reload);
  runOnReloadStart(s, gun.ammo);
}

/** A magazine-less gun ran too hot: it locks for `reload` seconds (Slag Feeder's vent runs from onReloadStart). */
function overheat(s: SimState): void {
  const gun = s.gun, st = gun.stats;
  gun.burstLeft = 0;
  gun.charge = 0;
  gun.reloadT = st.reload;
  emit(s.events, Ev.ReloadStart, s.player.x, s.player.y, st.reload);
  runOnReloadStart(s, 0);
}

/**
 * The gun locks for `seconds` as if reloading (an overdrive vent): ReloadStart, the magazine parts' onReloadStart,
 * and a full magazine when it ends.
 */
export function lockAndReload(s: SimState, seconds: number): void {
  const gun = s.gun;
  if (gun.reloadT > 0) return;
  gun.burstLeft = 0;
  gun.charge = 0;
  gun.reloadT = Math.max(0.05, seconds);
  emit(s.events, Ev.ReloadStart, s.player.x, s.player.y, gun.reloadT);
  runOnReloadStart(s, gun.ammo);
}

/** Bullets for `shot` (already edited by onFire), each run through onBullet. Returns how many spawned. */
function spawnShot(s: SimState, gen: number): number {
  const gun = s.gun, st = gun.stats, b = s.bullets, x = gunX(gun), rng = s.rng.gun;
  const id = newShotId();
  const onBullet = gun.hooks.onBullet;
  const bell = (shot.flags & BF.Bell) !== 0;
  const sides = x.twin > 0 ? 2 : 1;
  let spawned = 0;
  for (let k = 0; k < shot.pellets; k++) {
    const off = shot.pellets > 1 ? -shot.fan / 2 + (shot.fan * k) / (shot.pellets - 1) : 0;
    const a = shot.angle + off + rng.range(-shot.spread, shot.spread);
    for (let side = 0; side < sides; side++) {
      const lat = sides === 2 ? (side === 0 ? -x.twin : x.twin) : 0;
      const px = shot.x - Math.sin(a) * lat, py = shot.y + Math.cos(a) * lat;
      let flags = shot.flags;
      if (st.critChance > 0 && rng.chance(st.critChance)) flags |= BF.Crit;
      const i = spawnBullet(s, px, py, a, st.bulletSpeed * shot.speedMult, st.damage * shot.dmgMult, flags, gen);
      if (i < 0) continue;
      spawned++;
      b.aux[i] = id;
      b.r[i] = st.bulletR * shot.sizeMult;
      b.pierce[i] = bell ? 100 : Math.min(100, shot.pierce);
      if (bell) b.look[i] = BulletLook.Bell;
      if (onBullet.length > 0) {
        const c = hookCtx(s);
        for (let h = 0; h < onBullet.length; h++) { const hk = onBullet[h]!; c.mem = hk.mem; hk.fn(c, i, shot); }
      }
    }
  }
  return spawned;
}

/** One round leaves the gun: build the Shot, onFire, spawn, onBullet, ammo, recoil, heat. */
function fireRound(s: SimState, charge: number): void {
  const gun = s.gun, st = gun.stats, p = s.player, x = gunX(gun);
  shot.x = p.x + Math.cos(p.aim) * 0.5;
  shot.y = p.y + Math.sin(p.aim) * 0.5;
  shot.angle = p.aim;
  shot.pellets = st.pellets; shot.fan = st.fan; shot.spread = st.spread;
  shot.dmgMult = 1; shot.speedMult = 1; shot.sizeMult = 1;
  shot.flags = st.flags; shot.pierce = st.pierce; shot.charge = charge;
  shot.last = st.mag > 0 && gun.ammo <= st.perShot;
  shot.cancel = false;
  if (st.charge > 0) {
    if (charge < 0.15) charge = 0; // a tap
    shot.charge = charge;
    shot.dmgMult = x.tapMult + (st.chargeMult - x.tapMult) * charge;
    if (charge >= 0.999) {
      // a full charge is a crit worth chargeMult in all
      shot.pierce += x.chargePierce; shot.sizeMult *= x.chargeSize;
      shot.flags |= BF.Crit; shot.dmgMult /= st.critMult;
    }
    else shot.pierce += Math.floor(charge * x.chargePierce);
  }
  const onFire = gun.hooks.onFire;
  if (onFire.length > 0) {
    const c = hookCtx(s);
    for (let i = 0; i < onFire.length; i++) { const h = onFire[i]!; c.mem = h.mem; h.fn(c, shot); }
  }
  if (shot.cancel) return;
  const n = spawnShot(s, 0);
  if (st.mag > 0) gun.ammo = Math.max(0, gun.ammo - st.perShot);
  gun.shots++;
  sinceShot = 0;
  if (st.recoil !== 0) { p.kickX -= Math.cos(shot.angle) * st.recoil; p.kickY -= Math.sin(shot.angle) * st.recoil; }
  emit(s.events, Ev.Fire, shot.x, shot.y, shot.angle, n);
  if (st.mag === 0 && x.heatPerShot > 0) {
    gun.heat += x.heatPerShot * st.perShot;
    if (gun.heat >= 1) { gun.heat = 1; overheat(s); }
  }
  if (st.mag > 0 && gun.ammo <= 0) startReload(s);
}

/**
 * An echo of a shot (Second Hand): the same shape from (x, y), without onFire, without ammo.
 * Its bullets still run onBullet and every flag behaviour.
 */
export function fireEcho(
  s: SimState, x: number, y: number, angle: number, pellets: number, fan: number, spread: number,
  dmgMult: number, speedMult: number, sizeMult: number, flags: number, pierce: number,
): number {
  shot.x = x; shot.y = y; shot.angle = angle;
  shot.pellets = Math.max(1, pellets | 0); shot.fan = fan; shot.spread = spread;
  shot.dmgMult = dmgMult; shot.speedMult = speedMult; shot.sizeMult = sizeMult;
  shot.flags = flags | 0; shot.pierce = pierce | 0; shot.charge = 0; shot.last = false; shot.cancel = false;
  const n = spawnShot(s, 0);
  emit(s.events, Ev.Fire, x, y, angle, n);
  return n;
}

/**
 * A part pulls the trigger itself (Heartbeat Action, Walking Sear): one round, with ammo, onFire and the burst,
 * if the gun can fire now. Returns true if it fired.
 */
export function fireFromHook(s: SimState): boolean {
  const gun = s.gun, st = gun.stats;
  if (gun.reloadT > 0 || gun.cooldown > 0 || gun.burstLeft > 0) return false;
  if (!canFire(s)) { dryFire(s); return false; }
  gun.burstLeft = st.burst - 1;
  fireRound(s, 0);
  gun.cooldown = gun.burstLeft > 0 ? st.burstInterval : st.interval;
  return true;
}

function canFire(s: SimState): boolean {
  const gun = s.gun;
  return gun.stats.mag === 0 || gun.ammo > 0;
}

function dryFire(s: SimState): void {
  emit(s.events, Ev.Empty, s.player.x, s.player.y);
  runOnEmpty(s);
  startReload(s);
}

/** Trigger, magazine, reload, heat; spawns bullets; onTick hooks. */
export function updateGun(s: SimState, dt: number): void {
  const gun = s.gun, st = gun.stats, p = s.player, input = s.input, x = gunX(gun);
  resetChains();
  updateGunZones(s, dt);
  runOnTick(s, dt);
  if (gun.cooldown > 0) gun.cooldown = Math.max(0, gun.cooldown - dt);
  sinceShot += dt;
  if (st.mag === 0 && gun.heat > 0 && gun.reloadT <= 0 && sinceShot > st.interval * 1.5)
    gun.heat = Math.max(0, gun.heat - x.coolRate * dt);

  if (gun.reloadT > 0) {
    gun.reloadT -= dt;
    if (gun.reloadT <= 0) {
      gun.reloadT = 0;
      if (st.mag > 0) gun.ammo = st.mag;
      else gun.heat = 0;
      emit(s.events, Ev.ReloadEnd, p.x, p.y);
      runOnReloadEnd(s);
    }
    return;
  }
  if (input.reload && st.mag > 0 && gun.ammo < st.mag) { startReload(s); return; }

  if (gun.burstLeft > 0) {
    if (gun.cooldown > 0) return;
    if (!canFire(s)) { gun.burstLeft = 0; startReload(s); return; }
    gun.burstLeft--;
    fireRound(s, 0);
    gun.cooldown = gun.burstLeft > 0 ? st.burstInterval : st.interval;
    return;
  }

  if (st.charge > 0) {
    if (input.fire) {
      if (gun.cooldown > 0) return;
      if (!canFire(s)) { if (input.firePressed) dryFire(s); return; }
      gun.charge = Math.min(1, gun.charge + dt / st.charge);
    } else if (gun.charge > 0) {
      const c = gun.charge;
      gun.charge = 0;
      fireRound(s, c);
      gun.cooldown = st.interval;
    }
    return;
  }

  const trigger = st.auto ? input.fire : input.firePressed;
  if (!trigger || gun.cooldown > 0) return;
  if (!canFire(s)) { if (input.firePressed || st.auto) dryFire(s); return; }
  gun.burstLeft = st.burst - 1;
  fireRound(s, 0);
  gun.cooldown = gun.burstLeft > 0 ? st.burstInterval : st.interval;
}
