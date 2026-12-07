// The contracts between workstreams. Frozen after step 0 (docs/spike-plan.md, "Contracts").
// Change only additively, and say so first in your report.

// ───────────────────────── basics ─────────────────────────
export interface Vec2 { x: number; y: number }

/** Seeded, deterministic. mulberry32 in src/core/rng.ts. */
export interface Rng {
  /** [0, 1) */ next(): number;
  /** integer in [0, n) */ int(n: number): number;
  range(a: number, b: number): number;
  chance(p: number): boolean;
  pick<T>(items: readonly T[]): T;
  /** index by weight; allocation-free */ weighted(weights: ArrayLike<number>, count: number): number;
  /** an independent stream; a new consumer never shifts what an older one rolls */ fork(label: string): Rng;
}

/** One stream per consumer, all forked from the run seed. */
export interface RngStreams { floor: Rng; spawn: Rng; gun: Rng; offers: Rng; drops: Rng; fx: Rng }

/** What the simulation reads. Filled by main.ts from the keyboard and mouse, or by a bot. */
export interface InputState {
  moveX: number; moveY: number;      // -1..1 each; the player normalises
  aimX: number; aimY: number;        // world space
  fire: boolean;                     // held
  firePressed: boolean; fireReleased: boolean;   // edges: true for one tick
  reload: boolean; dash: boolean; interact: boolean;   // edges
}

// ───────────────────────── events (simulation → presentation) ─────────────────────────
/** The simulation emits; the renderer, UI and (later) audio read. The simulation never reads them. */
export const Ev = {
  Fire: 1,          // x,y muzzle        a angle        b pellets
  BulletHit: 2,     // x,y               a damage       b 1 if crit
  BulletWall: 3,    // x,y               a normal angle
  EnemyHurt: 4,     // x,y               a damage       b enemy kind
  EnemyDie: 5,      // x,y               a enemy kind   b 1 if slagged
  EnemySpawn: 6,    // x,y               a enemy kind
  PlayerHurt: 7,    // x,y               a pips lost    b pips left
  PlayerDie: 8,     // x,y
  Dash: 9,          // x,y               a angle
  ReloadStart: 10,  // x,y               a seconds
  ReloadEnd: 11,    // x,y
  Empty: 12,        // x,y               (trigger pulled on an empty gun)
  Blast: 13,        // x,y               a radius       b team (+ BLAST_FROM_GUN when the player's gun made it: additive)
  Pickup: 14,       // x,y               a pickup kind  b value
  RoomLock: 15,     // x,y room centre   a room id
  WaveStart: 16,    // x,y room centre   a wave number  b waves in room
  RoomClear: 17,    // x,y room centre   a room id
  StairOpen: 18,    // x,y stair
  FloorStart: 19,   //                   a depth
  Bench: 20,        //                   a bench number b 1 if proof
  PartFitted: 21,   //                   a slot index   b rarity index
  Hallmark: 22,     //                   a hallmark index
  Status: 23,       // x,y               a element      b 1 if reaction
  // additive (the gun-parts redesign): presentation for the loud parts
  Arc: 24,          // x,y from          a to x         b to y          (lightning between two points)
  Beam: 25,         // x,y from          a angle        b length        (a rail beam)
  Nova: 26,         // x,y               a radius       b element       (a ring going off round a point)
  Cone: 27,         // x,y apex          a angle        b radius        (a shockwave cone)
} as const;
export type EvType = (typeof Ev)[keyof typeof Ev];
/** Additive: a bit or-ed into Ev.Blast's b when the blast is the player's own (the renderer draws it as yours). */
export const BLAST_FROM_GUN = 4;

export interface EventQueue {
  n: number; readonly cap: number;                 // cap 512; emit() drops when full
  type: Uint8Array; x: Float32Array; y: Float32Array; a: Float32Array; b: Float32Array;
}
// src/core/events.ts: export function emit(q: EventQueue, type: EvType, x: number, y: number, a?: number, b?: number): void

// ───────────────────────── pools ─────────────────────────
type F32 = Float32Array; type U8 = Uint8Array; type I8 = Int8Array; type U16 = Uint16Array; type U32 = Uint32Array;

/** Every pool: rows [0, n) alive; set dead[i] = 1 to remove at the end of the tick. `cols` lists every column for the generic compactor. */
export interface Pool { n: number; readonly cap: number; dead: U8; readonly cols: (F32 | U8 | I8 | U16 | U32)[] }
// src/core/pools.ts: alloc(p): number (-1 when full; zeroes the row), compact(p): void

export const EnemyKind = { Drudge: 0, Skitter: 1, Ramhorn: 2, Cinderpot: 3, Bulwark: 4, Lobber: 5, Broodsack: 6, Bellwether: 7 } as const;
export type EnemyKindId = (typeof EnemyKind)[keyof typeof EnemyKind];

/** What the renderer draws a body doing. The AI's own state machine is private to C (`state`, `timer`, `aux`). */
export const Pose = { Rise: 0, Walk: 1, Windup: 2, Attack: 3, Stun: 4, Frozen: 5 } as const;

export interface EnemyPool extends Pool {          // cap 512; config.enemies.maxAlive ≤ 400
  uid: U32;
  kind: U8; pose: U8; slagged: U8; face: I8;       // face: -1 left, 1 right
  x: F32; y: F32; vx: F32; vy: F32; r: F32;
  kx: F32; ky: F32;                                // knockback velocity; decays; added to movement by C
  hp: F32; maxHp: F32;
  state: U8; timer: F32; aux: F32; aux2: F32;      // C's
  aim: F32;                                        // direction of a wind-up or a plate (Ramhorn line, Bulwark front)
  flash: F32;                                      // seconds of white hit-flash left (set by damageEnemy, decays in C)
  // statuses: B writes, C honours `slow` and `stun` when moving
  burn: F32; chill: F32; shock: F32; mark: F32;    // seconds left (chill: stacks)
  slow: F32;                                       // speed multiplier this tick, 1 = none (B writes it every tick)
  stun: F32;                                       // seconds; no AI, no movement but knockback
}

export const BF = {                                // bullet flags
  Enemy: 1 << 0,        // hurts the player, not enemies
  Homing: 1 << 1,       // turns toward nearest enemy at stats.homing rad/s
  BlastOnEnd: 1 << 2,   // spawns a blast zone when it stops
  SplitOnHit: 1 << 3,
  ShatterOnWall: 1 << 4,
  Hang: 1 << 5,         // stops at end of range and waits (Lingerer)
  Hanging: 1 << 6,      //   ...is waiting now
  Return: 1 << 7,       // curves home (Hookbore)
  Bell: 1 << 8,         // pierces all, on-hit hooks run twice
  Crit: 1 << 9,
  Child: 1 << 10,       // spawned by a part, not by the trigger
  NoHooks: 1 << 11,     // part hooks skip it (stops loops)
  Lob: 1 << 12,         // flies over everything to (tx, ty) and lands (Lobber clot, Thrown Mag)
} as const;

export const Element = { None: 0, Burn: 1, Chill: 2, Shock: 3, Mark: 4 } as const;
export type ElementId = (typeof Element)[keyof typeof Element];

export const BulletLook = {
  Round: 0, Pellet: 1, Slug: 2, Bell: 3, Shard: 4, Clot: 5, Mag: 6,
  // additive (the gun-parts redesign)
  Saw: 7, Missile: 8, Flame: 9, Ring: 10, Shell: 11, Bomblet: 12, Mine: 13, Bee: 14, Drone: 15, Ghost: 16,
} as const;

export interface BulletPool extends Pool {         // cap 1024
  x: F32; y: F32; vx: F32; vy: F32; r: F32;
  dmg: F32; life: F32; age: F32;                   // life: seconds left
  flags: U32; look: U8; element: U8;
  pierce: I8; bounce: I8; gen: U8;                 // gen: 0 from the trigger; children +1; config.gun.maxGen
  lastHit: U32;                                    // uid of the last enemy hit, so a piercing bullet doesn't hit it twice
  tx: F32; ty: F32;                                // Lob target
  aux: F32;
  /** additive: age at the last hit, for bullets that grind (saws, flames, orbiters) */
  hitT: F32;
}

/** Vortex (additive): pulls enemies in for `dur`, then bursts for `dmg`. Strike (additive): a called strike that lands at `delay`. */
export const ZoneKind = { Tell: 0, LineTell: 1, Blast: 2, Fire: 3, Vortex: 4, Strike: 5 } as const;
export const Team = { HurtsEnemies: 1, HurtsPlayer: 2, HurtsAll: 3 } as const;

/** Ground marks and areas. Tell/LineTell do nothing but show. Blast hurts once when `t` reaches `delay`. Fire hurts every 0.5 s. */
export interface ZonePool extends Pool {           // cap 128
  kind: U8; team: U8; element: U8; done: U8;
  x: F32; y: F32; r: F32;                          // LineTell: from (x, y) to (x2, y2), half-width r
  x2: F32; y2: F32;
  t: F32; delay: F32; dur: F32;                    // removed when t ≥ delay + dur
  dmg: F32;
}

export const PickupKind = { Brass: 0, Pip: 1 } as const;
export interface PickupPool extends Pool {         // cap 256
  kind: U8; x: F32; y: F32; vx: F32; vy: F32; value: F32; age: F32;
}

// ───────────────────────── floor ─────────────────────────
export const Tile = { Void: 0, Floor: 1, Wall: 2, Door: 3, Stair: 4, Vent: 5, Slag: 6 } as const;

export type RoomKind = "start" | "horde" | "side" | "stair";
export type RoomState = "unseen" | "active" | "clear";

export interface Room {
  id: number; kind: RoomKind; state: RoomState;
  x: number; y: number; w: number; h: number;      // tile rectangle, walls included
  cx: number; cy: number;                          // a floor tile near the middle
  doors: number[];                                 // indices into Floor.doors
  vents: Vec2[];                                   // where waves rise
  budget: number; waves: number; wave: number;     // threat budget for the room; waves total; waves started
  onPath: boolean;                                 // on the main path from start to stair
}
export interface Door { x: number; y: number; w: number; h: number; a: number; b: number; open: boolean }

export interface Floor {
  depth: number; seed: number; theme: number;
  w: number; h: number;                            // tiles; ≤ 192 × 160
  tiles: U8;                                       // Tile, row-major
  solid: U8;                                       // 1 = blocks bodies and bullets. Derived from tiles + door state.
  rooms: Room[]; doors: Door[];
  startX: number; startY: number; stairX: number; stairY: number; stairOpen: boolean;
  /** bumped whenever tiles or solid change (a door shut). The renderer rebuilds its mesh; C drops its flow field. */
  version: number;
}
// src/sim/floor/tiles.ts [S, frozen]:
//   isSolid(f, tx, ty): boolean                                         (out of bounds is solid)
//   moveCircle(f, pos: {x,y}, dx, dy, r): number                        slides along walls; returns 1 if it touched one
//   castTiles(f, x0, y0, x1, y1, hit: {x,y,nx,ny}): boolean             first wall on the segment, with its normal
//   roomAt(f, x, y): number                                             room id or -1

// ───────────────────────── player ─────────────────────────
export interface Player {
  x: number; y: number; vx: number; vy: number; r: number;
  hp: number; maxHp: number; armour: number;       // pips
  aim: number; face: number;                       // radians; -1 | 1
  safe: number;                                    // seconds of invulnerability left
  dashT: number; dashCd: number; dashX: number; dashY: number;
  still: number;                                   // seconds since last moved (Bead of Calm)
  kickX: number; kickY: number;                    // recoil velocity
  room: number;                                    // room id the player stands in, -1 in a doorway
  flash: number;
}

// ───────────────────────── the gun ─────────────────────────
export const SLOTS = ["barrel", "action", "magazine", "round", "muzzle", "sight", "grip", "charm"] as const;
export type Slot = (typeof SLOTS)[number];
export const RARITIES = ["stock", "tooled", "signed"] as const;
export type Rarity = (typeof RARITIES)[number];
export type PartId = string;                       // kebab-case, stable for ever: it's in saves
export type Tag =
  | "multi" | "pierce" | "bounce" | "split" | "homing" | "blast" | "burn" | "chill" | "shock" | "mark"
  | "auto" | "burst" | "charge" | "reload" | "nomag" | "dash" | "still" | "moving" | "close" | "far" | "crit" | "kill" | "fragile";

/** The numbers a gun is made of. buildGun() starts from config.gun.base and lets each part edit them. */
export interface GunStats {
  damage: number;            // per bullet
  interval: number;          // seconds between shots
  auto: boolean;             // hold to fire
  burst: number; burstInterval: number;            // rounds per trigger pull (1 = none)
  charge: number;            // seconds to full charge (0 = none)
  chargeMult: number;        // damage at full charge
  pellets: number; fan: number;                    // bullets per shot; total fan angle
  spread: number;            // random half-angle
  bulletSpeed: number; range: number; bulletR: number;   // tiles/s, tiles, tiles
  mag: number; reload: number; perShot: number;    // rounds, seconds, rounds used per shot. mag 0 = no magazine
  pierce: number; bounce: number; bounceGain: number;
  homing: number;            // rad/s
  knockback: number; recoil: number;
  critChance: number; critMult: number;
  element: ElementId; elementPower: number;
  flags: number;             // BF bits every bullet gets
  look: number;              // BulletLook
  moveMult: number; dashCdMult: number; maxHp: number; armour: number;
}

/** What one hook call may use. One object, reused; `mem` is switched to the part being called. */
export interface HookCtx {
  s: SimState;
  gun: Gun;
  rng: Rng;                                        // s.rng.gun
  mem: Float32Array;                               // 8 floats of this part's own state for the run ("shots since the bell")
}

/** One trigger pull, before bullets exist. onFire hooks may edit it. */
export interface Shot {
  x: number; y: number; angle: number;
  pellets: number; fan: number; spread: number;
  dmgMult: number; speedMult: number; sizeMult: number;
  flags: number; pierce: number;
  charge: number;                                  // 0..1
  last: boolean;                                   // the last round in the magazine
  cancel: boolean;
}

/**
 * Where a part plugs in. Each is optional. A hook must not allocate.
 * Hooks run in SLOTS order. Children spawned inside a hook carry BF.Child and gen+1; past config.gun.maxGen they get BF.NoHooks.
 */
export interface PartHooks {
  onTick?(c: HookCtx, dt: number): void;
  onFire?(c: HookCtx, shot: Shot): void;
  onBullet?(c: HookCtx, b: number, shot: Shot): void;                // each bullet of the shot, just spawned
  /** returns the damage to deal (return dmg to leave it alone) */
  onDamage?(c: HookCtx, b: number, e: number, dmg: number): number;
  onHit?(c: HookCtx, b: number, e: number, dmg: number, killed: boolean): void;
  onKill?(c: HookCtx, e: number, b: number): void;                   // b = -1 if no bullet (burn, blast)
  onWall?(c: HookCtx, b: number, nx: number, ny: number): void;      // before a bounce or a stop
  onEnd?(c: HookCtx, b: number, why: 0 | 1 | 2): void;               // 0 wall, 1 range, 2 enemy
  onReloadStart?(c: HookCtx, roundsLeft: number): void;
  onReloadEnd?(c: HookCtx): void;
  onEmpty?(c: HookCtx): void;
  onDash?(c: HookCtx, dx: number, dy: number): void;
  onDashHit?(c: HookCtx, e: number): void;
  /** returns pips to lose */
  onHurt?(c: HookCtx, pips: number): number;
  onPickup?(c: HookCtx, kind: number, value: number): void;
  onRoomClear?(c: HookCtx): void;
}

export interface Part {
  id: PartId; name: string; slot: Slot; rarity: Rarity;
  tags: readonly Tag[];
  /** one line: what it does */ does: string;
  /** one line: what it costs */ cost: string;
  /** additive: a one-word art hint ("coil", "saw", "missilePod"...) the smithy's gun art keys off */
  look?: string;
  /** edit the numbers. Called once per build, in SLOTS order. */
  stats?(g: GunStats): void;
  /** second pass, after every part's stats: may read what the others did. */
  late?(g: GunStats, gun: Gun): void;
  hooks?: PartHooks;
}

/** A named combination. Active while every listed part is fitted. Applied after all parts. */
export interface Hallmark {
  id: string; name: string; parts: readonly PartId[]; does: string;
  stats?(g: GunStats): void;
  hooks?: PartHooks;
}

type HookList<K extends keyof PartHooks> = { fn: NonNullable<PartHooks[K]>; mem: Float32Array }[];

export interface Gun {
  parts: Record<Slot, Part | null>;
  hallmarks: Hallmark[];                           // struck right now
  stats: GunStats;                                 // rebuilt by buildGun() only when parts change
  hooks: { [K in keyof PartHooks]-?: HookList<K> }; // compiled by buildGun(); arrays reused
  // state
  ammo: number; cooldown: number; reloadT: number; burstLeft: number; charge: number; heat: number; shots: number;
}

// ───────────────────────── run, meta, game ─────────────────────────
export interface Offer {
  part: Part;
  replaces: Part | null;
  /** taking it stamps it */ proof: boolean;
}

export type RunPhase = "play" | "bench" | "dead";

export interface RunState {
  seed: number;
  depth: number;             // floor number, from 1
  benches: number;           // benches reached this run
  phase: RunPhase;
  proof: boolean;            // the bench now open is a proof bench
  offers: Offer[];           // length 0..3; valid while phase === "bench"
  excluded: PartId[];        // fitted at the smithy for this run: never offered
  declined: PartId[];        // shown and passed on this run
  stamped: PartId[];         // stamped during this run
  kills: number; brass: number; rerolls: number; time: number;
}

export interface MetaSave {
  v: 1;
  stamped: PartId[];                               // unlocked for good
  fitted: Partial<Record<Slot, PartId>>;           // on the starting pistol
  fitCap: number;                                  // how many may be fitted
  seen: PartId[];                                  // ever offered (the rack shows these by name)
  hallmarks: string[];                             // ever struck
  stats: { runs: number; bestDepth: number; kills: number; benches: number };
}
export interface SaveStore { load(): MetaSave; save(m: MetaSave): void }
// localStorage keys: "brass-soot.meta.v1" (save), "brass-soot.tuning.v3" (tuning panel; bumped when defaults change)

export interface SimState {
  tick: number; time: number;
  rng: RngStreams;
  input: InputState;
  player: Player;
  gun: Gun;
  enemies: EnemyPool; bullets: BulletPool; zones: ZonePool; pickups: PickupPool;
  floor: Floor;
  run: RunState;
  events: EventQueue;
  god: boolean;
}

export type Screen = "smith" | "run";

/** src/game.ts. No DOM. The UI calls these; nothing else changes screens or the save. */
export interface Game {
  readonly s: SimState;
  readonly meta: MetaSave;
  screen: Screen;
  /** steps the simulation when screen === "run" and run.phase === "play"; opens the bench when the floor asks */
  step(dt: number): void;
  startRun(seed?: number): void;       // pistol + meta.fitted; run.excluded = fitted ids; floor 1
  takeOffer(i: number): void;          // fit it, stamp it if proof (saved now), next floor
  patchUp(): void;                     // take nothing: heal, next floor
  reroll(): boolean;                   // spend brass; false if short
  toSmith(): void;                     // from "dead": bank stats, screen = "smith"
  fit(slot: Slot, id: PartId | null): boolean;   // at the smithy; false if not stamped or over fitCap
  debug: { killAll(): void; gotoStair(): void; hurt(pips: number): void; give(id: PartId): void; stamp(id: PartId): void };
}

// ───────────────────────── renderer, UI ─────────────────────────
/** src/render/index.ts: export function createRenderer(canvas: HTMLCanvasElement): Renderer */
export interface Renderer {
  resize(w: number, h: number, dpr: number): void;
  /** `alpha` 0..1: how far into the next tick; draw at x + vx·alpha·DT. Reads s.events for flashes, splats, shake. */
  draw(s: SimState, alpha: number, dtReal: number): void;
  screenToWorld(sx: number, sy: number, out: Vec2): Vec2;
  /** draw calls last frame, for stats */ calls(): number;
  dispose(): void;
}
/** src/ui/index.ts: export function createUi(root: HTMLElement, game: Game): Ui */
export interface Ui { update(game: Game, dtReal: number): void }
