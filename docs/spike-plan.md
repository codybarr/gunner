# Spike plan: a playable slice, built in parallel

For the orchestrator. Read `docs/design.md` first: it says what the game is. This file says
how to get a playable vertical slice of it quickly, with one scaffold agent, five parallel
workstreams in their own git worktrees, and one integration pass.

**The slice, in one line:** start a run with the plain pistol → clear horde rooms on a
procedural floor → take the stair to a bench → pick one of three parts → die → fit a stamped
part at the smithy → start a new run in which that part is never offered. At 60 fps with 300
enemies alive.

## How the work is shaped

```
Step 0  scaffold        1 agent, on master      a walking skeleton + frozen contracts
Step 1  5 workstreams   parallel, worktrees     each replaces stubs in files it owns
Step 2  integration     1 agent, on master      wire, end-to-end check, perf check
```

Three decisions make the fan-out safe:

1. **The scaffold is a walking skeleton, not an empty tree.** After step 0 the game already
   runs end to end, badly: one rectangular room, circles drawn by a debug canvas, a pistol,
   enemies that walk at you, a bench that offers three placeholder parts, a smithy with two
   buttons. Every module a workstream owns exists as a **small working stub with its final
   signature**. A workstream makes its stub real. Nobody waits on anybody.
2. **The simulation is plain TypeScript with no DOM and no three.js.** `src/sim/**`,
   `src/meta/**` and `src/game.ts` import nothing from the browser. So every rule of the game
   is checked with `bun test`, headless, in milliseconds, and the renderer and UI only read
   state.
3. **No two workstreams own the same file.** Config is one file per workstream under
   `src/config/`. The contracts in `src/core/types.ts` are frozen after step 0.

Rules for every agent (put these in each prompt):

* Read `AGENTS.md`, `docs/design.md`, and this file's "Contracts" plus your own section.
* Touch only the files you own. If you need a contract changed, make the smallest *additive*
  change and put it first in your report. The orchestrator resolves it at merge.
* No per-frame allocation in `src/sim/**` or `src/render/**`: no object or array literals,
  closures, spreads or string building inside `update`/`draw`. Scratch objects at module
  scope.
* Every number that shapes feel goes in your `src/config/<name>.ts`.
* `bun check` and `bun test` pass before you report. Commit with Conventional Commits
  (`feat(render): ...`). **No Claude attribution** in commits (no `Co-Authored-By`, no
  "Generated with" line).
* Run `bun install` in your worktree first. If you start a dev server, use your own port
  (`PORT=3001 bun --hot server.ts`; ports are listed per workstream) and stop it when done.
  Close every headless browser the moment a check finishes.
* Original work only: no names, art or UI from any other game.

Worktrees: the user's rule is "commit to `master`, no feature branches; subagents may work
in their own git worktrees, then merge back into `master`". Use the Agent tool's
`isolation: "worktree"`. Each worktree's temporary branch is merged into `master` and
deleted. Nothing is pushed and no PR is opened.

## Step 0: scaffold (one agent, committed to master before fan-out)

### File tree

`[S]` scaffold owns it and it stays as written. `[A]`..`[E]` the scaffold writes a working
stub and that workstream then owns the file. `[I]` finished at integration.

```
AGENTS.md                      [S] house rules, adapted from Echoes (see below)
README.md                      [S] how to run; the query flags; the budgets table (numbers filled at integration)
package.json  tsconfig.json  .gitignore  bun.lock      [S]
server.ts                      [S]
index.html                     [S]
docs/design.md  docs/spike-plan.md                      (exist)
src/
  main.ts                      [S→I] browser entry: canvas, input, loop, renderer, UI, tuning
  game.ts                      [S→I] the Game object: screens, run flow, bench, smithy (no DOM)
  config.ts                    [S] barrel: export const config = { player, gun, enemies, floor, render, meta }
  config/
    player.ts  gun.ts          [B]
    enemies.ts                 [C]
    floor.ts                   [D]
    render.ts                  [A]
    meta.ts                    [E]
  tuning.ts                    [S] lil-gui panel built by walking `config`; saves to localStorage
  styles.css                   [S] page, canvas
  core/
    types.ts                   [S] every contract below. Frozen.
    rng.ts  events.ts  input.ts  math.ts  pools.ts      [S]
  sim/
    state.ts                   [S] createSimState(), resetForRun()
    step.ts                    [S] the fixed order of systems (below)
    floor/
      tiles.ts                 [S] isSolid, moveCircle, castTiles. Used by B and C. Frozen.
      gen.ts                   [D] generateFloor()        stub: one 40×28 room, a stair at the far end
      rooms.ts                 [D] updateFloor()          stub: one wave on entry; stair opens when clear
    player.ts                  [B] updatePlayer(), damagePlayer()
    pickups.ts                 [B] spawnPickup(), updatePickups()
    status.ts                  [B] applyStatus(), updateStatus()   stub: burn only
    gun/
      gun.ts                   [B] newGun(), installPart(), buildGun(), updateGun()
      bullets.ts               [B] spawnBullet(), updateBullets()
      hooks.ts                 [B] onEnemyKilled() and the hook dispatch
      parts/index.ts           [B] PARTS, PART_BY_ID, HALLMARKS    stub: 3 placeholder parts in 3 slots
    enemies/
      api.ts                   [C] queryEnemies(), nearestEnemy(), damageEnemy(), spawnEnemy(), aliveCount()   stub: brute force
      update.ts                [C] updateEnemies()        stub: walk straight at the player, touch hurts
      spawner.ts               [C] spawnWave()            stub: N drudges on random floor tiles of the room
      zones.ts                 [C] spawnZone(), updateZones()      stub: a blast that hurts after a delay
  meta/
    save.ts                    [E] SaveStore, loadMeta(), saveMeta(), newMeta()      stub: memory + localStorage, no validation
    offers.ts                  [E] rollOffers()           stub: first eligible part of the first three slots
    smith.ts                   [E] canFit(), fit(), stamp()
  render/
    index.ts                   [A] createRenderer()       stub: returns the debug renderer
    debugDraw.ts               [S] Canvas2D circles and tiles. Stays as the `?debug=1` overlay.
  ui/
    index.ts                   [E] createUi()             stub: three unstyled buttons per screen
    ui.css                     [E]
  dev/
    bot.ts                     [S→I] fills InputState: aim at the nearest enemy, fire, back away
    stress.ts                  [A] fillStress(s): 300 enemies, 600 bullets, wandering. For `?scene=stress`.
scripts/
  browser.ts                   [S] launch headless Chromium (as Echoes' scripts do; /usr/sbin/chromium on Linux)
  smoke.ts                     [S] load a URL, wait, fail on any console error, screenshot, print window.__game.stats
  bench.ts                     [A] stub by S: median rAF interval over 5 s. A makes it the real bench.
  e2e.ts                       [I]
tests/
  helpers.ts                   [S] makeGame(seed), runTicks(game, n, bot?), memory SaveStore
  skeleton.test.ts             [S] the walking skeleton plays a run headless (below)
  gun.test.ts [B]  enemies.test.ts [C]  floor.test.ts [D]  meta.test.ts [E]  e2e.test.ts [I]
```

### package.json, server.ts, index.html, tsconfig

`tsconfig.json`: copy `/home/cody/projects/echoes/tsconfig.json` unchanged. `.gitignore`:
copy Echoes' (it already ignores `.claude/`, `node_modules`, `dist`, `.cache`).

```json
{
  "name": "brass-and-soot",
  "type": "module",
  "private": true,
  "scripts": {
    "dev": "bun --hot server.ts",
    "start": "NODE_ENV=production bun server.ts",
    "typecheck": "bun check",
    "test": "bun test",
    "smoke": "bun scripts/smoke.ts",
    "bench": "bun scripts/bench.ts",
    "e2e": "bun scripts/e2e.ts"
  },
  "dependencies": { "lil-gui": "^0.21.0", "three": "^0.187.0" },
  "devDependencies": { "@types/bun": "latest", "@types/three": "^0.187.0", "playwright-core": "^1.65.2" },
  "peerDependencies": { "typescript": "^7" }
}
```

```ts
// server.ts
import index from "./index.html";

const server = Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  hostname: process.env.HOST ?? "0.0.0.0",
  routes: { "/": index },
  development: process.env.NODE_ENV !== "production" && { hmr: false, console: true },
});
console.log(`Brass & Soot → http://localhost:${server.port}/`);
```

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Brass &amp; Soot — spike</title>
    <link rel="icon" href="data:," />
    <link rel="stylesheet" href="./src/styles.css" />
    <link rel="stylesheet" href="./src/ui/ui.css" />
  </head>
  <body>
    <canvas id="game"></canvas>
    <canvas id="debug"></canvas>   <!-- debugDraw.ts; hidden unless ?debug=1 or the renderer is the stub -->
    <div id="ui"></div>            <!-- src/ui builds everything inside this -->
    <script type="module" src="./src/main.ts"></script>
  </body>
</html>
```

No fonts from the network in the spike. No workstream edits `index.html`.

**Query flags** (read in `main.ts`): `?autostart=1` skips the smithy and starts a run;
`seed=<n>`; `bot=1` plays with `dev/bot.ts`; `scene=stress` fills the pools with
`dev/stress.ts` and freezes run flow; `debug=1` shows the debug canvas over the game;
`god=1`; `nogui=1` hides the tuning panel; `proofEvery=<n>` overrides `config.meta.proofEvery`.
`main.ts` sets `window.__game = { game, renderer, config, stats }` where
`stats = { fps, frameMs, simMs, enemies, bullets, calls }`, updated at 4 Hz.

**AGENTS.md**: adapt Echoes' (`/home/cody/projects/echoes/AGENTS.md`). Keep sections 1-3 in
substance: 60 fps is a hard requirement, with the budgets table from design.md ("The frame
budget"); measure with `bun run bench` with no other headless browser alive; no per-frame
allocation; throttle DOM writes to 15 Hz; tell the user the trade-offs; commit to `master`;
Bun + TypeScript strict; `bun check`; everything that shapes feel in `src/config.ts` and
the tuning panel; art is ink & cel and all art is code; design direction in
`docs/design.md`; original work only. Add: the simulation never imports DOM or three.js;
pools are fixed-size typed arrays; rules are tested with `bun test`.

### The frame, and the order of a tick

```ts
// src/main.ts (shape)
const DT = 1 / 60;
function frame(now: number) {
  acc += Math.min(0.1, (now - last) / 1000); last = now;
  s.events.n = 0;                        // presentation events live for one frame
  readInput(s.input, renderer);          // aim is converted to world space here
  let steps = 0;
  while (acc >= DT && steps < 3) { game.step(DT); clearEdges(s.input); acc -= DT; steps++; }
  renderer.draw(s, acc / DT, dtReal);    // reads s.events for juice
  ui.update(game, dtReal);               // reads s.events and game.screen; DOM writes ≤ 15 Hz
  requestAnimationFrame(frame);
}
```

```ts
// src/sim/step.ts : the only place that knows the order
export function step(s: SimState, dt: number): void {
  updateFloor(s, dt);     // D  room entered? lock doors, call spawnWave; room clear? open; stair used? run.phase = "bench"
  updatePlayer(s, dt);    // B  move, dash, collide with tiles
  updateGun(s, dt);       // B  trigger, magazine, reload, spawn bullets, onTick hooks
  updateEnemies(s, dt);   // C  rebuild hash, flow field (throttled), AI, separation, touch damage
  updateBullets(s, dt);   // B  move, walls, enemies (queryEnemies + damageEnemy), hooks
  updateZones(s, dt);     // C  tells, blasts, burning ground
  updateStatus(s, dt);    // B  burn, chill, shock, mark; reactions
  updatePickups(s, dt);   // B  magnet, collect
  endTick(s, dt);         // S  compact dead rows out of every pool; player dead → run.phase = "dead"; tick++, time += dt
}
```

**World space:** 1 unit = 1 tile. `+x` right, `+y` **down** (row index grows downward, as
on screen). The renderer flips y. Angles are `Math.atan2(dy, dx)`. The player's radius is
0.35.

**Pool rule:** rows `[0, n)` are alive and dense. An index is valid **only within the
current tick**. To kill a row, set its `dead` byte; `endTick` swap-removes. Nothing stores
an index across ticks (re-query instead; enemies have a `uid` for the rare case).

## Contracts (paste into `src/core/types.ts`)

```ts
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
  Blast: 13,        // x,y               a radius       b team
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
} as const;
export type EvType = (typeof Ev)[keyof typeof Ev];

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

export const BulletLook = { Round: 0, Pellet: 1, Slug: 2, Bell: 3, Shard: 4, Clot: 5, Mag: 6 } as const;

export interface BulletPool extends Pool {         // cap 1024
  x: F32; y: F32; vx: F32; vy: F32; r: F32;
  dmg: F32; life: F32; age: F32;                   // life: seconds left
  flags: U32; look: U8; element: U8;
  pierce: I8; bounce: I8; gen: U8;                 // gen: 0 from the trigger; children +1; config.gun.maxGen
  lastHit: U32;                                    // uid of the last enemy hit, so a piercing bullet doesn't hit it twice
  tx: F32; ty: F32;                                // Lob target
  aux: F32;
}

export const ZoneKind = { Tell: 0, LineTell: 1, Blast: 2, Fire: 3 } as const;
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
// localStorage keys: "brass-soot.meta.v1" (save), "brass-soot.tuning.v1" (tuning panel)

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
```

### Functions other workstreams call

The scaffold writes each with a simple, correct body. The owner makes it good without
changing the signature.

| Function | Owner | Called by | Stub does |
| --- | --- | --- | --- |
| `queryEnemies(s, x, y, r, out: Int32Array): number` | C | B | Loops every enemy. |
| `nearestEnemy(s, x, y, maxR): number` | C | B, bot | Loops every enemy. `-1` if none. |
| `damageEnemy(s, e, dmg, kx, ky, bullet): boolean` | C | B, C | Takes hp, sets flash and knockback, emits `EnemyHurt`. On death: `dead[e]=1`, emits `EnemyDie`, calls `onEnemyKilled`. Returns killed. |
| `spawnEnemy(s, kind, x, y, slagged): number` | C | C, D | Fills a row from `config.enemies.kinds[kind]`. |
| `spawnWave(s, room: Room, budget: number): void` | C | D | `budget` Drudges at the room's vents. |
| `aliveCount(s): number` | C | D | `enemies.n` plus any wave still held back. |
| `spawnZone(s, kind, team, x, y, r, delay, dur, dmg, element): number` | C | B, C | Fills a row. |
| `damagePlayer(s, pips, fromX, fromY): boolean` | B | C | Respects `safe` and `god`; runs `onHurt`; emits `PlayerHurt`. |
| `onEnemyKilled(s, e, bullet): void` | B | C | `run.kills++`, drops brass, runs `onKill`. |
| `spawnBullet(s, x, y, angle, speed, dmg, flags, gen): number` | B | B, C | Fills a row from `gun.stats`; with `BF.Enemy`, from the arguments alone. |
| `applyStatus(s, e, element, power): void` | B | B, C | Sets the timer, emits `Status`. |
| `spawnPickup(s, kind, x, y, value): number` | B | B, D | Fills a row. |
| `newGun(): Gun`, `installPart(gun, part): Part \| null`, `buildGun(gun): void` | B | game.ts, tests | Fit, rebuild stats and hook lists, find hallmarks. Returns the part replaced. |
| `PARTS: readonly Part[]`, `PART_BY_ID`, `HALLMARKS` | B | E, game.ts | Three placeholder parts. |
| `generateFloor(s, depth): void` | D | game.ts | Fills `s.floor`, puts the player at the start, clears the pools. |
| `rollOffers(run, gun, meta, rng, proof, out: Offer[]): number` | E | game.ts | See "E". |
| `stamp(meta, id)`, `canFit(meta, slot, id)`, `fit(meta, slot, id)` | E | game.ts | Edit the save object. |

### `src/config.ts`

```ts
// src/config.ts : the one object the tuning panel walks. Each section is a file owned by one workstream.
import { player } from "./config/player";
import { gun } from "./config/gun";
import { enemies } from "./config/enemies";
import { floor } from "./config/floor";
import { render } from "./config/render";
import { meta } from "./config/meta";
export const config = { player, gun, enemies, floor, render, meta };
export const TUNING_KEY = "brass-soot.tuning.v1";   // bump when changed defaults must override saved tuning
```

Starting values the scaffold writes (owners extend them):

```ts
export const player = { speed: 6.5, radius: 0.35, maxHp: 6, safeAfterHurt: 1.0,
  dashSpeed: 18, dashTime: 0.16, dashCd: 0.9, dashSafe: 0.2, pickupRadius: 2.2 };

export const gun = {
  base: { damage: 10, interval: 0.22, auto: false, burst: 1, burstInterval: 0.07, charge: 0, chargeMult: 1,
    pellets: 1, fan: 0, spread: 0.03, bulletSpeed: 22, range: 14, bulletR: 0.14,
    mag: 8, reload: 1.1, perShot: 1, pierce: 0, bounce: 0, bounceGain: 0, homing: 0,
    knockback: 4, recoil: 0, critChance: 0, critMult: 2, element: 0, elementPower: 0, flags: 0, look: 0,
    moveMult: 1, dashCdMult: 1, maxHp: 6, armour: 0 },
  maxGen: 2, maxChildrenPerShot: 24,
  burnDps: 6, burnTime: 3, chillSlow: 0.15, chillStacksToFreeze: 4, freezeTime: 1.5, shockArcs: 2, shockRange: 3.5, markBonus: 0.5 };

export const enemies = { maxAlive: 300, maxProjectiles: 8, hpPerFloor: 0.1, flowHz: 6, separation: 0.6, slagChance: 0.03,
  kinds: [ /* index = EnemyKind */
    { name: "Drudge",    hp: 30,  speed: 2.6, r: 0.42, cost: 1,   touch: 1, firstFloor: 1 },
    { name: "Skitter",   hp: 8,   speed: 5.4, r: 0.28, cost: 0.5, touch: 1, firstFloor: 1 },
    { name: "Ramhorn",   hp: 90,  speed: 2.0, r: 0.6,  cost: 4,   touch: 1, firstFloor: 2, windup: 0.7, chargeSpeed: 15 },
    { name: "Cinderpot", hp: 40,  speed: 3.0, r: 0.5,  cost: 3,   touch: 0, firstFloor: 2, fuse: 0.8, blastR: 2.4 },
    /* Bulwark, Lobber, Broodsack, Bellwether: rows present, not spawned in the spike */ ] };

export const floor = { budgetBase: 14, budgetPerFloor: 8, wavesBase: 2, waveGap: 2.0, riseTime: 0.8,
  roomsBase: 3, roomsPerFloor: 0.5, roomMinW: 24, roomMinH: 16, roomMaxW: 40, roomMaxH: 28, cell: 44 };

export const render = { viewTiles: 17, pxPerTile: 64, inkPx: 3, maxDpr: 2, lookAhead: 0.18, camLag: 0.12,
  shake: 1, hitFlash: 0.07, splats: true, maxParticles: 1024 };

export const meta = { proofEvery: 3, fitCap: 2, fitCapMax: 4, patchUpPips: 2, rerollCost: 15, rerollGrowth: 10,
  rarityNear: [70, 25, 5], rarityFar: [40, 40, 20], farDepth: 9, emptySlotWeight: 2, declinedWeight: 0.5 };
```

### Scaffold acceptance

* `bun check` and `bun test` pass. `tests/skeleton.test.ts`: `makeGame(7)`; `startRun()`;
  run the bot for up to 3,000 ticks; assert enemies died, `run.phase` became `"bench"` (use
  `debug.killAll()` + `debug.gotoStair()` if the bot is slow), `takeOffer(0)` fits a part
  and `run.depth === 2`; `debug.hurt(99)` → `"dead"`; `toSmith()`; `debug.stamp(id)`;
  `fit(slot, id)`; `startRun()` → the gun has the part and `run.excluded` holds its id.
* `bun run smoke -- --url "http://localhost:3000/?autostart=1&bot=1&seed=7" --out <dir>`:
  no console errors, and the screenshot shows circles in a room.
* Committed to `master` as `chore: scaffold walking skeleton and contracts`.

## Step 1: five workstreams in parallel

Start all five at once, each from the scaffold commit. Each is two to four hours of agent
work. If one runs long, cut its "stretch" list, not its acceptance.

### A. Renderer and the ink & cel look

**Owns:** `src/render/**` (except `debugDraw.ts`), `src/config/render.ts`,
`src/dev/stress.ts`, `scripts/bench.ts`. **Port 3001.**
**May import:** `three`, `src/core/**`, `src/config.ts`. Reads `SimState`; never writes it.

Builds (design.md, "Ink & cel in 2D"):

* `sheet.ts`: the sprite sheet, drawn at boot with Canvas2D into one 2048² texture: flat
  base, hard shade shape on the lower right, ink stroke of `render.inkPx`. Sprites: the
  player (idle, two walk frames), the pistol, four enemy kinds × the poses they use, bullet
  looks, brass, pip, shadow ellipse, tell ring, tell line, blast star, muzzle star, splats
  (four), stair, vent, bench. A `SPRITES` table of rectangles. Changing ink or palette in
  the panel redraws it.
* `batch.ts`: one `InstancedBufferGeometry` quad and one `ShaderMaterial` per layer, with
  per-instance `(x, y, rot)`, `(w, h, flipX)`, sheet rect, `(tint rgb, flash)`. Alpha-tested,
  depth from y, no blending, no sorting. Buffers allocated once at pool capacity.
* `floorMesh.ts`: one merged mesh per floor from `floor.tiles`: floor tiles in two close
  bands (a dither by tile hash, not noise), wall tops, an ink quad along every floor/wall
  edge, doors, stair, vents. Rebuilt only when `floor.version` changes.
* `index.ts`: orthographic camera showing `render.viewTiles` tiles of height; follows the
  player with lag and a look-ahead toward the aim; shake as decaying trauma. Layers back to
  front: floor, splats, shadows + zones, bodies (enemies, player, gun, pickups), bullets,
  particles.
* `fx.ts`: a particle pool (render-side, typed arrays) fed by `s.events`: muzzle star on
  `Fire`, ink burst and a permanent splat on `EnemyDie` (splats are instances that stay for
  the room, capped, oldest replaced), sparks on `BulletWall`, casings, blast ring on `Blast`,
  shake on `PlayerHurt` and `Blast`. Enemies flash white from `enemies.flash`, the player
  from `player.flash`. Enemies in `Pose.Rise` are drawn rising out of a soot puff.
* Palette for one act (the Ashpits): cold blue-grey floor bands, near-black soot bodies with
  one pale mark each, brass for everything of the player's, vermilion for tells and fire.
* `dev/stress.ts` and the real `scripts/bench.ts`: load `?scene=stress&nogui=1` at
  1440×900, deviceScaleFactor 2; report median rAF interval, `stats.simMs`, draw calls, and
  GPU time for 60 frames rendered back to back with one `readPixels` at the end (as
  Echoes' bench does). Exit non-zero over budget.

**Acceptance:** `bun check`. `bun run smoke -- --url "http://localhost:3001/?scene=stress&nogui=1" --out <dir>`
with no console errors; read the screenshot and confirm outlines, two-tone bodies, brass
bullets, vermilion tells, readable kinds. `bun run bench` (alone on the machine): rAF median
≤ 16.7 ms, ≤ 16 draw calls, numbers in the report. A second screenshot from
`?autostart=1&bot=1` shows the stub room drawn as a real floor.
**Stretch:** hit-stop hook for main.ts, paper grain pass (measured), gun sprite that
changes with the barrel.

### B. Player, shooting, the part pipeline and the parts

**Owns:** `src/sim/player.ts`, `src/sim/pickups.ts`, `src/sim/status.ts`, `src/sim/gun/**`,
`src/config/player.ts`, `src/config/gun.ts`, `tests/gun.test.ts`. **Port 3002.**
**May import:** `src/core/**`, `src/config.ts`, `src/sim/floor/tiles.ts`, and the C
functions in the table (`queryEnemies`, `nearestEnemy`, `damageEnemy`, `spawnZone`).

Builds:

* **Player:** movement with `moveCircle`, the dash (speed, time, cooldown, safety), `safe`
  after a hit, recoil kick, `still`, `room`. `damagePlayer` with armour and `onHurt`.
* **The gun** (`gun.ts`): `buildGun` copies `config.gun.base`, runs every part's `stats` in
  `SLOTS` order, then every `late`, then struck hallmarks; clamps to sane ranges; rebuilds
  the hook lists in place. `updateGun`: semi/auto/burst/charge triggers, magazine, reload
  (manual and on empty), heat for `mag === 0` guns, builds a `Shot` (module-scope scratch),
  runs `onFire`, spawns the pellets, runs `onBullet`, emits `Fire`.
* **Bullets** (`bullets.ts`): move; `castTiles` for walls (bounce with the normal, or
  stop); `queryEnemies` for bodies; `onDamage` → `damageEnemy` → `onHit`; pierce with
  `lastHit`; range; homing (re-target every 6 ticks, staggered by index); `Hang`, `Return`,
  `Lob`; `onWall`, `onEnd`. Enemy bullets (`BF.Enemy`) hit only the player. Children
  inherit element, flags, bounce and pierce from the parent; `gen` and
  `maxChildrenPerShot` are enforced here, in one place.
* **Statuses** (`status.ts`): burn (damage over time, spreads on death), chill (slow, freeze
  at four, shatter), shock (next hit arcs), mark; the Quench reaction. Writes
  `enemies.slow` and `stun`.
* **Pickups:** brass and pips drop from `onEnemyKilled`, fly to the player inside
  `pickupRadius`, `onPickup`.
* **Parts for the spike: 24, three per slot** (text in design.md, "Starting parts"):
  Scattermouth, Longbore, Twinned Barrel · Fan Hammer, Three-Tap, Slow Hand · Drum, Thrown
  Mag, Last Word · Cinder Rounds, Galvanic Rounds, Seedshot · Ricochet Crown, Whistler, Blast
  Cap · Bead of Calm, Crowd Reader, Soot Mark · Slide Grip, Kicker Stock, Knuckle Guard · Bell
  Charm, Second Hand, Glass Charm. One file per slot under `parts/`. A part is data plus at
  most a few short hooks. If a part needs more than about 30 lines, the pipeline is missing
  a flag or a hook: add that instead.
* **Hallmarks:** Carillon (Bell Charm + Three-Tap) and Powder Trail (Cinder Rounds + Blast
  Cap).

**Acceptance:** `bun test tests/gun.test.ts`, headless, using `makeGame` and enemies placed
by hand with `spawnEnemy`:

* the plain pistol: 8 shots, then a reload of `reload` seconds, then it fires again;
* `buildGun` is the same whatever order parts were installed in; replacing a part returns
  the old one;
* each of the 24 parts: one test that its visible effect happens (Scattermouth spawns 5
  bullets; Longbore's bullet hits two enemies in a line; Ricochet Crown's bullet is alive
  after a wall; Seedshot makes 3 children carrying the round's element; Last Word's eighth
  shot does 4×; and so on);
* the emergent case: Longbore + Seedshot + Galvanic into a line of 6 enemies damages all 6
  and never exceeds `maxChildrenPerShot`;
* both hallmarks are struck when their parts are fitted and gone when one is replaced;
* **a soak:** every pair of the 24 parts in different slots, 600 ticks of the bot against 40
  enemies each, never throws, never fills the bullet pool, no `NaN` in any pool column.

`bun check`. A smoke screenshot from `?autostart=1&bot=1&debug=1` with no console errors.
**Stretch:** the other 16 parts and three hallmarks; tempers.

### C. Enemies, the horde, collisions

**Owns:** `src/sim/enemies/**`, `src/config/enemies.ts`, `tests/enemies.test.ts`. **Port 3003.**
**May import:** `src/core/**`, `src/config.ts`, `src/sim/floor/tiles.ts`, and the B
functions in the table (`damagePlayer`, `onEnemyKilled`, `applyStatus`, `spawnBullet`).

Builds:

* `spatial.ts`: a uniform grid hash over enemies (cell 2 tiles), rebuilt each tick with a
  counting sort into two preallocated `Int32Array`s. `queryEnemies` and `nearestEnemy` use
  it.
* `enemies/flow.ts`: one flow field for the player's room: a breadth-first
  flood from the player's tile over non-solid tiles into a preallocated `Uint16Array`,
  redone at `enemies.flowHz` and when `floor.version` changes. An enemy reads the gradient
  at its tile; within sight and 3 tiles it steers straight at the player.
* `update.ts`: movement = (flow direction × speed × `slow`) + separation from neighbours in
  the hash + knockback, through `moveCircle`. `Pose.Rise` for `floor.riseTime` (harmless,
  untouchable). Touch damage through `damagePlayer`. `stun`, `flash` decay.
* **Four kinds for the spike:** Drudge, Skitter (packs, a sideways weave), Ramhorn (stop →
  `LineTell` for `windup` → charge along `aim`, hurting enemies it passes → stunned by a
  wall), Cinderpot (close in → swelling `Tell` → `Blast` with `Team.HurtsAll` and burn; dies
  into the same blast).
* `spawner.ts`: `spawnWave` spends the budget on kinds with `firstFloor ≤ depth` by weight,
  places them at the room's vents with a rise tell, never above `maxAlive` (the rest is held
  and released as bodies die), scales hp by depth, rolls slagged.
* `zones.ts`: tells, line tells, blasts (once, at `delay`, to enemies and/or the player by
  `team`), fire (every 0.5 s). Emits `Blast`.

**Acceptance:** `bun test tests/enemies.test.ts`:

* `queryEnemies` returns exactly what a brute-force loop returns, for 1,000 random queries
  over 300 enemies;
* 50 Drudges in a room with a pillar between them and the player all reach the player (the
  flow field routes round it) within N ticks;
* 300 enemies released on one point spread so that no two overlap by more than 30% after
  120 ticks, and none ends inside a wall;
* a Ramhorn shows a `LineTell` for at least 0.6 s before it moves fast, damages a Drudge in
  its path, and is stunned by the wall;
* a Cinderpot killed among 5 Drudges damages and burns them;
* `spawnWave` with budget 200 never exceeds `maxAlive`, and `aliveCount` reaches 0 when
  everything is dead;
* **timing:** `updateEnemies` with 300 enemies alive, mean over 600 ticks, **≤ 1.5 ms**
  (`performance.now()` in the test; print the number).

`bun check`. Smoke screenshot from `?autostart=1&bot=1&debug=1`.
**Stretch:** Bulwark and Lobber (the Lobber uses `spawnBullet` with `BF.Enemy | BF.Lob` and
respects `maxProjectiles`).

### D. Procedural floors, rooms, the climb

**Owns:** `src/sim/floor/gen.ts`, `src/sim/floor/rooms.ts`, new files under `src/sim/floor/`
(not `tiles.ts`), `src/config/floor.ts`, `tests/floor.test.ts`. **Port 3004.**
**May import:** `src/core/**`, `src/config.ts`, `tiles.ts`, and `spawnWave`, `aliveCount`,
`spawnPickup`.

Builds (design.md, "Procedural floors"):

* `gen.ts`: `generateFloor(s, depth)` from `s.rng.floor`. A random walk on a coarse grid of
  cells (`floor.cell` tiles each, 4 × 4 at most) from start to stair; `roomsBase +
  roomsPerFloor × depth` rooms on the main path plus one or two side rooms. Each room from
  one of **three generators for the spike**: open hall, pillared hall, cellular cave
  (random fill, 4 smoothing steps, keep the largest region, guarantee the doors connect).
  Doorways 3 tiles wide between neighbours. Vents placed on floor tiles at least 6 tiles
  from every door. Fills `tiles`, `solid`, `rooms`, `doors`, start and stair, `version`.
  Clears the pools and places the player.
* `rooms.ts`: `updateFloor(s, dt)`. The player steps into an `unseen` horde room (fully
  inside, not in the doorway): doors shut (`solid` updated, `version++`), `RoomLock`,
  `spawnWave` for wave 1. When `aliveCount` is 0: wait `waveGap`, next wave, or `RoomClear`
  and the doors open. Budget per room from `budgetBase + budgetPerFloor × depth`, side rooms
  ×1.5 with a brass cache and a pip dropped on clear. When the stair room is clear:
  `stairOpen`, `StairOpen`. The player on the stair with `interact` (or standing on it for
  0.5 s): `run.phase = "bench"`. Nothing else: `game.ts` opens the bench and calls
  `generateFloor` for the next depth.
* `nav.ts`: `nextGoal(s, out: Vec2)`: where a player who wants to progress should walk now
  (the nearest unseen room on the main path through open doors, else the stair). For the
  bot and, later, a minimap arrow.

**Acceptance:** `bun test tests/floor.test.ts`:

* for seeds 1..500 × depths 1, 5, 9: the stair is reachable from the start (flood fill
  with all doors open); every room has at least one door and two vents; no room is smaller
  than the minimum; the same seed gives byte-identical `tiles`; generation takes < 20 ms;
* a scripted walk into a horde room shuts its doors (a flood fill from the player no longer
  leaves the room), calls `spawnWave` the right number of times as the test kills each
  wave, then opens the doors; clearing the stair room opens the stair; using it sets
  `"bench"`;
* `nextGoal` leads a straight-line walker with wall sliding from start to stair when the
  test clears each room on entry.

`bun check`. A script (in the test file or `scripts/`) that prints one floor as ASCII, with
three examples in the report. Smoke screenshot from `?autostart=1&debug=1&seed=7`.
**Stretch:** ring and cross generators; slag tiles; side-room variety.

### E. UI, the bench, the smithy, the save

**Owns:** `src/ui/**`, `src/meta/**`, `src/config/meta.ts`, `tests/meta.test.ts`. **Port 3005.**
**May import:** `src/core/**`, `src/config.ts`, `PARTS` / `PART_BY_ID` / `HALLMARKS`, and
the `Game` interface. The UI never touches `SimState` except to read it.

Builds:

* `offers.ts`: `rollOffers(run, gun, meta, rng, proof, out)`, exactly as design.md, "The
  offer of three" and "Fitted parts leave the pool":
  1. eligible = `PARTS` − `run.excluded` − parts on the gun − (if `proof`: `meta.stamped`);
     a signed part is not eligible at depth 1;
  2. draw three **different** slots among slots with something eligible, an empty slot on
     the gun weighing `emptySlotWeight`;
  3. in each, roll rarity between `rarityNear` and `rarityFar` by depth (fall to the nearest
     rarity that has a part), then a part, a declined one weighing `declinedWeight`;
  4. fewer than three slots → fewer than three offers (the UI shows "patch up" in the gap;
     tempers are out of the spike); a proof bench with nothing unstamped falls back to rule
     1 without the proof exclusion, with `proof: false`.
  Writes into `out`, returns the count, allocates nothing but the `Offer` objects it reuses.
* `save.ts`: `newMeta()`, a `localStorage` store and a memory store, a version check and a
  tolerant load (unknown part ids are dropped, `fitted` entries not in `stamped` are
  cleared, more fitted than `fitCap` is trimmed). `smith.ts`: `stamp`, `canFit`, `fit`.
* **The HUD** (DOM, written at ≤ 15 Hz and only on change): life pips, the magazine as a
  row of rounds with the reload as a sweep, brass, "Floor 2 · bench 2 of 3 to proof", the
  eight slots as a strip along the bottom with the fitted parts' names, a toast when a
  hallmark is struck, the dash cooldown.
* **The bench:** three cards. Each shows slot, name, rarity (stock plain, tooled inked,
  signed brass-ruled), `does`, `cost` in a second colour, and "replaces: …" when the slot
  is full. Keys 1/2/3 or a click. "Patch up (+2)" and "Reroll (15 brass)". A proof bench
  is visibly different and says the pick is kept for good. Calls `game.takeOffer`,
  `game.patchUp`, `game.reroll`.
* **Death:** floor reached, kills, parts carried, what was stamped this run. One button to
  the smithy.
* **The smithy:** the eight slots, the rack of stamped parts grouped by slot (unstamped as
  blank outlines with a count), fit and clear with `game.fit`, "2 of 2 fitted", the ledger
  (hallmarks struck, best floor), **Climb** (`game.startRun()`).
* The look: ink & cel in CSS. Flat panels, a hard 3 px ink border, hard offset shadows,
  brass for what's yours, vermilion only for costs and danger, a system serif. No
  gradients, no blur, no rounded-soft anything. Slot icons as inline SVG, one per slot.
  Every screen works at 1280×720.

**Acceptance:** `bun test tests/meta.test.ts`:

* 10,000 rolls across random guns and saves: always three different slots when three are
  available; never a part in `run.excluded`, never one on the gun; no signed at depth 1; on
  a proof bench never a stamped part while an unstamped eligible one exists;
* the same seed and state give the same offers;
* the rarity share at depths 1 and 9 is within 3 points of the config over 20,000 rolls;
* a pool cut down to two slots gives two offers; down to nothing gives none, without
  throwing;
* save round trip; a corrupt or old save loads as a new one; `fit` refuses an unstamped
  part and a third part at `fitCap` 2.

`bun check`. Screenshots (a small playwright script under `scripts/` owned by E, or `smoke`
with `page.evaluate` on `window.__game.game`) of: the HUD in play, a bench, a proof bench,
the death screen, the smithy with two parts stamped. Read each and check it against the
list above. No console errors.
**Stretch:** the seen/unseen rack, per-part run counts, key hints, a pause screen.

### Merge order

No two workstreams share a file, so any order merges cleanly. Merge as each finishes, and
after every merge run `bun install && bun check && bun test` on `master`. If two finish
together, prefer **B → C → D → E → A**: B's functions have the most callers, and A touches
nothing the tests see. A contract change reported by a workstream is applied by the
orchestrator on `master` first, and the workstreams still running are told.

## Step 2: integration (one agent, on master)

**Owns everything**, but changes inside a workstream's files should be bug fixes only.

1. **`src/game.ts`:** check the run flow against the real modules. `"bench"`: `benches++`,
   `proof = benches % proofEvery === 0`, `rollOffers`, emit `Bench`. `takeOffer`:
   `installPart`, `buildGun`, emit `PartFitted` (and `Hallmark` if a new one is struck, and
   record it in the save), stamp and save if proof, `depth++`, `generateFloor`. `"dead"`:
   bank stats into the save. `startRun`: `newGun`, install `meta.fitted`, `excluded` =
   those ids, life from `gun.stats.maxHp`.
2. **`src/main.ts`:** real renderer by default, debug canvas only with `?debug=1`; input
   (WASD, mouse, R, Space, E; pointer to world through `renderer.screenToWorld`); pause when
   the tab is hidden; the tuning panel; `window.__game`; hit-stop of a few frames on
   `PlayerHurt` and on a kill by a bell shot or a blast (a time scale on `acc`, in
   `config.render`).
3. **`src/dev/bot.ts`:** walks to `nextGoal` when the room is clear; in a fight, aims at
   the nearest enemy, fires, reloads, backs away from the centre of the nearest few, dashes
   when touched. Good enough to clear floor 1 on most seeds.
4. **Tune the first five minutes by hand in the panel** and write the values into the
   config files: the pistol should kill a Drudge in three shots, floor 1 should take about
   two minutes, and a first-time player should usually see the first bench.

### End-to-end acceptance

Headless, `tests/e2e.test.ts` (`bun test`, a memory save, `proofEvery` set to 1):

1. `startRun(7)`: the gun is the plain pistol, every slot empty; `run.excluded` is empty.
2. The bot plays until floor 1's first horde room is clear without debug help: enemies
   died, `RoomClear` was emitted, the player is alive.
3. `debug.killAll()` / `debug.gotoStair()` to the stair → `run.phase === "bench"`, three
   offers in three different slots, `run.proof === true`.
4. `takeOffer(0)` → that part is on the gun, `gun.stats` differs from the base, the id is
   in `meta.stamped` and already saved, `run.depth === 2`, a new floor exists.
5. `debug.hurt(99)` → `"dead"`. `toSmith()` → `screen === "smith"`, `meta.stats.runs === 1`.
6. `fit(slot, id)` → true. Fitting a part that isn't stamped → false.
7. `startRun(8)`: the gun starts with the part; `run.excluded` holds its id.
8. **The rule:** over the next 200 benches of that run (drive `"bench"` → `patchUp()`
   with debug shortcuts, and separately call `rollOffers` 5,000 times on that state), the
   fitted part is never offered.
9. Replace the fitted part with an offer in its slot; the fitted part is still never
   offered for the rest of the run.

In a real browser, `scripts/e2e.ts` (playwright-core, headless Chromium,
`?seed=7&proofEvery=1&nogui=1`): the same journey through the real UI. Click **Climb**;
let `bot=1` fight for 20 s; shortcut to the stair; click the first bench card; hurt to
death; click through to the smithy; click the stamped part onto the pistol; click
**Climb**; shortcut to three benches and read the card names from the DOM: none is the
fitted part. A screenshot at each step into the output folder, read by the agent. No
console errors anywhere.

### Perf check

With no other headless browser alive (`AGENTS.md`):

* `bun run bench` on `?scene=stress` (300 enemies, 600 bullets, particles on): rAF median
  ≤ 16.7 ms, simulation ≤ 4 ms, GPU ≤ 4 ms, ≤ 16 draw calls.
* `bun run bench -- --url "...?autostart=1&bot=1&seed=7&god=1"` for 60 s of real play with
  the worst gun the spike has (Scattermouth + Fan Hammer + Seedshot + Galvanic + Drum,
  given with `debug.give`): the same budgets, and no frame over 33 ms after the first
  second.
* A heap check: in that run, take `performance.memory.usedJSHeapSize` every second for
  30 s. It should saw-tooth slowly or stay flat. A steady climb of more than about
  1 MB/s means something allocates per frame: find it.
* Put the numbers in the README's budgets table. A budget that's over is reported to the
  user with the cheaper options, not left.

Commit as the work lands. The spike is done when the end-to-end checks and the perf check
pass on `master`, and the report to the user says what feels good, what doesn't, and what
the open questions in design.md look like after playing it.

## Out of scope for the spike

Leave these out, even if they look quick:

* Bosses (the Stoker), acts two and three, and the enemies marked for them (Bulwark, Lobber,
  Broodsack, Bellwether) unless a stretch is reached.
* The other 16 parts, three of the five hallmarks, tempers, the master's bench.
* Sound and music of any kind.
* Controller and touch input. Rebinding.
* A title screen, settings, pause menu, a minimap.
* Per-part icons and a gun sprite that shows its parts.
* A post pass, more than one palette, animation beyond two walk frames and the poses.
* The fitting limit growing (it stays 2), brass uses beyond the reroll, run seeds in the UI.
* A production build, deployment, mise/pitchfork tasks.
* Balance past the first three floors.
