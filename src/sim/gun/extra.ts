// Derived numbers a part may set that GunStats (a frozen contract) has no field for.
// Reset to defaults by buildGun() before every part's `late(g, gun)`; read by the pipeline.
import type { Gun } from "../../core/types";

export interface GunExtra {
  /** >0: every pellet is fired as two, this far apart side by side (Twinned Barrel) */
  twin: number;
  /** walk speed while reloading (Drum) */
  reloadMove: number;
  /** dash length and its moment of safety (Slide Grip, Knuckle Guard) */
  dashTime: number; dashSafe: number;
  /** heat per shot for a gun with no magazine (Slag Feeder); 0 = fires forever */
  heatPerShot: number; coolRate: number;
  /** every hit arcs, not only hits on a shocked enemy (Galvanic Rounds) */
  alwaysArc: boolean;
  /** damage of a tap on a charge gun (Slow Hand) */
  tapMult: number;
  /** pierce and size at full charge */
  chargePierce: number; chargeSize: number;
  /** fragments a ShatterOnWall bullet breaks into, and their damage */
  shards: number; shardMult: number;
  /** a direct hit with damage below this share of max life kills (Executioner's Leaf); 0 = off */
  executeBelow: number;
  /** the magazine never reloads (Magpie Clip) */
  noReload: boolean;
  /** seconds hanging bullets wait (Lingerer) */
  hangTime: number;
  /** horde speed multiplier this tick, written by a part's onTick (Grudge Token); runtime, not a build value */
  hordeSlow: number;
  /** brass flies to the player from anywhere (no part sets it today; kept for later parts) */
  magnetAll: boolean;
  /** rerolls at the bench cost this many times as much */
  rerollMult: number;
  /** steam bursts are this many times as big and as hot (Steam Engine) */
  steamMult: number;
}

function defaults(x: GunExtra): GunExtra {
  x.twin = 0; x.reloadMove = 1; x.dashTime = 1; x.dashSafe = 1;
  x.heatPerShot = 0; x.coolRate = 0.6; x.alwaysArc = false;
  x.tapMult = 1; x.chargePierce = 0; x.chargeSize = 1;
  x.shards = 0; x.shardMult = 0.45; x.executeBelow = 0;
  x.noReload = false; x.hangTime = 4; x.hordeSlow = 1;
  x.magnetAll = false; x.rerollMult = 1; x.steamMult = 1;
  return x;
}

const EXTRA = new WeakMap<Gun, GunExtra>();

/** This gun's extra numbers (one object per gun, made once). */
export function gunX(gun: Gun): GunExtra {
  let x = EXTRA.get(gun);
  if (!x) EXTRA.set(gun, (x = defaults({} as GunExtra)));
  return x;
}

export function resetGunX(gun: Gun): void {
  defaults(gunX(gun));
}

const BIG = new WeakMap<Gun, Map<string, Float32Array>>();

/** A larger scratch buffer a part keeps per gun (Second Hand's echo queue). Allocated once. */
export function bigMem(gun: Gun, key: string, size: number): Float32Array {
  let m = BIG.get(gun);
  if (!m) BIG.set(gun, (m = new Map()));
  let a = m.get(key);
  if (!a) m.set(key, (a = new Float32Array(size)));
  return a;
}
