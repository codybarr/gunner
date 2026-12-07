import { createEventQueue } from "../core/events";
import { createInputState, resetInput } from "../core/input";
import { clearPool, makePool } from "../core/pools";
import { createStreams } from "../core/rng";
import type { BulletPool, EnemyPool, PickupPool, Player, RunState, SimState, ZonePool } from "../core/types";
import { config } from "../config";
import { createFloor } from "./floor/tiles";
import { newGun } from "./gun/gun";

const F32 = Float32Array, U8 = Uint8Array, I8 = Int8Array, U32 = Uint32Array;

export function createEnemyPool(cap = 512): EnemyPool {
  return makePool(cap, {
    uid: U32, kind: U8, pose: U8, slagged: U8, face: I8,
    x: F32, y: F32, vx: F32, vy: F32, r: F32, kx: F32, ky: F32, hp: F32, maxHp: F32,
    state: U8, timer: F32, aux: F32, aux2: F32, aim: F32, flash: F32,
    burn: F32, chill: F32, shock: F32, mark: F32, slow: F32, stun: F32,
  });
}
export function createBulletPool(cap = 1024): BulletPool {
  return makePool(cap, {
    x: F32, y: F32, vx: F32, vy: F32, r: F32, dmg: F32, life: F32, age: F32,
    flags: U32, look: U8, element: U8, pierce: I8, bounce: I8, gen: U8, lastHit: U32, tx: F32, ty: F32, aux: F32, hitT: F32,
  });
}
export function createZonePool(cap = 128): ZonePool {
  return makePool(cap, {
    kind: U8, team: U8, element: U8, done: U8, x: F32, y: F32, r: F32, x2: F32, y2: F32,
    t: F32, delay: F32, dur: F32, dmg: F32,
  });
}
export function createPickupPool(cap = 256): PickupPool {
  return makePool(cap, { kind: U8, x: F32, y: F32, vx: F32, vy: F32, value: F32, age: F32 });
}

function createPlayer(): Player {
  return {
    x: 0, y: 0, vx: 0, vy: 0, r: config.player.radius,
    hp: config.player.maxHp, maxHp: config.player.maxHp, armour: 0,
    aim: 0, face: 1, safe: 0, dashT: 0, dashCd: 0, dashX: 0, dashY: 0,
    still: 0, kickX: 0, kickY: 0, room: -1, flash: 0,
  };
}

function createRun(seed: number): RunState {
  return {
    seed, depth: 1, benches: 0, phase: "play", proof: false,
    offers: [], excluded: [], declined: [], stamped: [],
    kills: 0, brass: 0, rerolls: 0, time: 0,
  };
}

export function createSimState(seed = 1): SimState {
  return {
    tick: 0, time: 0,
    rng: createStreams(seed),
    input: createInputState(),
    player: createPlayer(),
    gun: newGun(),
    enemies: createEnemyPool(), bullets: createBulletPool(), zones: createZonePool(), pickups: createPickupPool(),
    floor: createFloor(),
    run: createRun(seed),
    events: createEventQueue(),
    god: false,
  };
}

/** Fresh run state for `seed`: new streams, empty pools, a fresh player and run. Keeps `god`, the gun and the floor (game.ts replaces those). */
export function resetForRun(s: SimState, seed: number): void {
  s.tick = 0;
  s.time = 0;
  s.rng = createStreams(seed);
  resetInput(s.input);
  Object.assign(s.player, createPlayer());
  clearPool(s.enemies);
  clearPool(s.bullets);
  clearPool(s.zones);
  clearPool(s.pickups);
  s.run = createRun(seed);
  s.events.n = 0;
}
