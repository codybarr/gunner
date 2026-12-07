// Workstream B acceptance (docs/spike-plan.md, "B"): the gun, the parts, statuses, hallmarks, and a soak.
// Every test builds its own open arena and places enemies by hand, so nothing here depends on the floor
// generator. Enemies stand still unless a test runs their AI.
import { describe, expect, test } from "bun:test";
import { clearEdges } from "../src/core/input";
import { clearPool } from "../src/core/pools";
import {
  BF, Element, EnemyKind, Ev, PickupKind, Pose, SLOTS, Tile, ZoneKind, type Part, type Room, type SimState,
} from "../src/core/types";
import { config } from "../src/config";
import { fillBotInput } from "../src/dev/bot";
import { spawnEnemy } from "../src/sim/enemies/api";
import { updateEnemies } from "../src/sim/enemies/update";
import { updateZones } from "../src/sim/enemies/zones";
import { refreshSolid } from "../src/sim/floor/tiles";
import { childrenOfShot, childrenOfShotId, lastShotId, updateBullets, XF_TWICE } from "../src/sim/gun/bullets";
import { gunX } from "../src/sim/gun/extra";
import { runOnRoomClear } from "../src/sim/gun/hooks";
import { buildGun, installPart, newGun, partMem, updateGun } from "../src/sim/gun/gun";
import { HALLMARKS, PART_BY_ID, PARTS, SPIKE_PARTS } from "../src/sim/gun/parts";
import { spawnPickup, updatePickups } from "../src/sim/pickups";
import { rerollCost } from "../src/meta/offers";
import { damagePlayer, updatePlayer } from "../src/sim/player";
import { endTick } from "../src/sim/step";
import { updateStatus } from "../src/sim/status";
import { DT, makeGame } from "./helpers";

// ───────────────────────── the arena ─────────────────────────

const W = 48, H = 32;

/** A fresh game whose floor is one open walled room W×H, the player at (8, 16), pools empty. */
function arena(seed = 1): SimState {
  const game = makeGame(seed);
  game.startRun(seed);
  const s = game.s;
  const f = s.floor;
  f.w = W; f.h = H;
  f.tiles = new Uint8Array(W * H);
  f.solid = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) f.tiles[y * W + x] = x === 0 || y === 0 || x === W - 1 || y === H - 1 ? Tile.Wall : Tile.Floor;
  const room: Room = {
    id: 0, kind: "start", state: "clear", x: 0, y: 0, w: W, h: H, cx: W >> 1, cy: H >> 1,
    doors: [], vents: [{ x: 4, y: 4 }, { x: W - 5, y: H - 5 }], budget: 0, waves: 0, wave: 0, onPath: true,
  };
  f.rooms = [room]; f.doors = [];
  f.stairOpen = false; f.stairX = W - 3; f.stairY = 3;
  refreshSolid(f);
  clearPool(s.enemies); clearPool(s.bullets); clearPool(s.zones); clearPool(s.pickups);
  const p = s.player;
  p.x = 8; p.y = 16; p.kickX = 0; p.kickY = 0; p.vx = 0; p.vy = 0; p.dashT = 0; p.dashCd = 0; p.safe = 0;
  s.input.aimX = p.x + 10; s.input.aimY = p.y;
  resetEvents();
  return s;
}

/** Fit exactly these parts to a new gun, full magazine, life from the gun. */
function equip(s: SimState, ...ids: string[]): void {
  s.gun = newGun();
  for (const id of ids) {
    const part = PART_BY_ID[id];
    if (!part) throw new Error("no part " + id);
    installPart(s.gun, part);
  }
  s.gun.ammo = s.gun.stats.mag;
  s.player.maxHp = s.gun.stats.maxHp;
  s.player.hp = s.player.maxHp;
  s.player.armour = s.gun.stats.armour;
}

/** An enemy standing at (x, y), awake (not rising), with `hp` life. */
function enemy(s: SimState, x: number, y: number, hp = 1000): number {
  const e = spawnEnemy(s, EnemyKind.Drudge, x, y, false);
  const en = s.enemies;
  en.pose[e] = Pose.Walk; en.state[e] = 0; en.timer[e] = 0;
  en.hp[e] = hp; en.maxHp[e] = hp;
  return e;
}

function lost(s: SimState, e: number): number {
  return s.enemies.maxHp[e]! - s.enemies.hp[e]!;
}

// events seen since the last reset, by type, and every BulletHit
const evCount = new Map<number, number>();
const hits: { dmg: number; crit: boolean }[] = [];
const statuses: { el: number; reaction: number }[] = [];
function resetEvents(): void { evCount.clear(); hits.length = 0; statuses.length = 0; }
function seen(type: number): number { return evCount.get(type) ?? 0; }

interface TickOpts { ai?: boolean }
/** One tick of B's systems in the real order (no floor flow; enemies' AI only if asked). */
function tick(s: SimState, o: TickOpts = {}): void {
  s.events.n = 0;
  updatePlayer(s, DT);
  updateGun(s, DT);
  if (o.ai) updateEnemies(s, DT);
  updateBullets(s, DT);
  updateZones(s, DT);
  updateStatus(s, DT);
  updatePickups(s, DT);
  endTick(s, DT);
  const q = s.events;
  for (let i = 0; i < q.n; i++) {
    const t = q.type[i]!;
    evCount.set(t, (evCount.get(t) ?? 0) + 1);
    if (t === Ev.BulletHit) hits.push({ dmg: q.a[i]!, crit: q.b[i] === 1 });
    if (t === Ev.Status) statuses.push({ el: q.a[i]!, reaction: q.b[i]! });
  }
  clearEdges(s.input);
}

function ticks(s: SimState, n: number, o?: TickOpts, each?: (t: number) => void): void {
  for (let t = 0; t < n; t++) { each?.(t); tick(s, o); }
}

/** Click once (press edge + held for one tick) and let the bullets fly `after` ticks. */
function click(s: SimState, after = 0): void {
  s.input.fire = true; s.input.firePressed = true;
  tick(s);
  s.input.fire = false; s.input.fireReleased = true;
  ticks(s, after);
}

function aim(s: SimState, x: number, y: number): void { s.input.aimX = x; s.input.aimY = y; }

function liveBullets(s: SimState, mask = 0): number {
  const b = s.bullets;
  let n = 0;
  for (let i = 0; i < b.n; i++) if (!b.dead[i] && (mask === 0 || b.flags[i]! & mask)) n++;
  return n;
}

/** Trigger bullets fired this tick (rows move at compaction, so find them by age). */
function fresh(s: SimState): number[] {
  const out: number[] = [];
  const b = s.bullets;
  for (let i = 0; i < b.n; i++) if (!b.dead[i] && !(b.flags[i]! & BF.Child) && b.age[i]! <= DT * 1.01) out.push(i);
  return out;
}

function firstBullet(s: SimState): number {
  for (let i = 0; i < s.bullets.n; i++) if (!s.bullets.dead[i]) return i;
  return -1;
}

const base = config.gun.base;
const cg = config.gun;

// ───────────────────────── the pistol and the pipeline ─────────────────────────

describe("the gun", () => {
  test("the plain pistol: 8 shots, a reload of `reload` seconds, then it fires again", () => {
    const s = arena();
    equip(s);
    resetEvents();
    let shots = 0, reloadStart = -1, reloadEnd = -1, firstAfter = -1;
    for (let t = 0; t < 200; t++) {
      s.input.fire = true; s.input.firePressed = true;
      const before = seen(Ev.Fire);
      tick(s);
      if (seen(Ev.Fire) > before) { shots++; if (reloadEnd >= 0 && firstAfter < 0) firstAfter = t; }
      if (reloadStart < 0 && seen(Ev.ReloadStart) > 0) { reloadStart = t; expect(shots).toBe(8); }
      if (reloadEnd < 0 && seen(Ev.ReloadEnd) > 0) reloadEnd = t;
    }
    expect(reloadStart).toBeGreaterThan(0);
    expect((reloadEnd - reloadStart) * DT).toBeCloseTo(base.reload, 1);
    expect(firstAfter).toBeGreaterThan(reloadEnd);
    expect(firstAfter - reloadEnd).toBeLessThan(3);
    expect(shots).toBeGreaterThan(8);
  });

  test("a manual reload refills the magazine", () => {
    const s = arena();
    equip(s);
    click(s, 14); click(s, 14);
    expect(s.gun.ammo).toBe(6);
    s.input.reload = true;
    ticks(s, Math.ceil(base.reload / DT) + 2);
    expect(s.gun.ammo).toBe(8);
  });

  test("buildGun is the same whatever order parts went in; replacing returns the old part", () => {
    const ids = ["scattermouth", "fan-hammer", "drum", "seedshot", "whistler", "crowd-reader", "kicker-stock", "bell-charm"];
    const a = newGun(), b = newGun();
    for (const id of ids) installPart(a, PART_BY_ID[id]!);
    for (const id of [...ids].reverse()) installPart(b, PART_BY_ID[id]!);
    expect(JSON.stringify(a.stats)).toBe(JSON.stringify(b.stats));
    for (const k of Object.keys(a.hooks) as (keyof typeof a.hooks)[]) {
      expect(a.hooks[k].map((h) => h.fn)).toEqual(b.hooks[k].map((h) => h.fn));
    }
    const old = installPart(a, PART_BY_ID["longbore"]!);
    expect(old?.id).toBe("scattermouth");
    expect(a.parts.barrel?.id).toBe("longbore");
    expect(installPart(a, PART_BY_ID["galvanic-rounds"]!)?.id).toBe("seedshot");
    // and rebuilding twice changes nothing
    const before = JSON.stringify(a.stats);
    buildGun(a); buildGun(a);
    expect(JSON.stringify(a.stats)).toBe(before);
  });

  test("every part is well formed, and the spike's 24 are three per slot", () => {
    const ids = new Set<string>();
    for (const p of PARTS) {
      expect(ids.has(p.id)).toBe(false);
      ids.add(p.id);
      expect(p.id).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(p.does.length).toBeGreaterThan(5);
      expect(p.cost.length).toBeGreaterThan(5);
    }
    expect(SPIKE_PARTS.length).toBe(24);
    for (const slot of SLOTS) expect(SPIKE_PARTS.filter((id) => PART_BY_ID[id]!.slot === slot).length).toBe(3);
    for (const h of HALLMARKS) for (const id of h.parts) expect(PART_BY_ID[id]).toBeDefined();
  });

  test("an enemy bullet hurts only the player", async () => {
    const s = arena();
    equip(s);
    const e = enemy(s, 12, 16);
    const { spawnBullet } = await import("../src/sim/gun/bullets");
    spawnBullet(s, 11, 16, Math.PI, 10, 1, BF.Enemy, 0);
    ticks(s, 30);
    expect(lost(s, e)).toBe(0);
    expect(s.player.hp).toBe(s.player.maxHp - 1);
  });
});

// ───────────────────────── one test per part ─────────────────────────

describe("barrel", () => {
  test("Scattermouth spawns 5 pellets of 40%", () => {
    const s = arena(); equip(s, "scattermouth");
    click(s);
    expect(liveBullets(s)).toBe(5);
    expect(s.bullets.dmg[firstBullet(s)]).toBeCloseTo(base.damage * 0.4, 4);
  });

  test("Longbore's bullet hits two enemies in a line (the pistol's only one)", () => {
    for (const [ids, want] of [[["longbore"], 2], [[], 1]] as const) {
      const s = arena(); equip(s, ...ids);
      const a = enemy(s, 12, 16), b = enemy(s, 14, 16), c = enemy(s, 16, 16);
      click(s, 40);
      const struck = [a, b, c].filter((e) => lost(s, e) > 0).length;
      expect(struck).toBe(want);
    }
  });

  test("Twinned Barrel fires two parallel bullets and uses two rounds", () => {
    const s = arena(); equip(s, "twinned-barrel");
    click(s);
    expect(liveBullets(s)).toBe(2);
    const b = s.bullets;
    expect(Math.abs(b.y[0]! - b.y[1]!)).toBeCloseTo(2 * cg.twinGap, 1);
    expect(b.vy[0]).toBeCloseTo(b.vy[1]!, 1);
    expect(s.gun.ammo).toBe(6);
  });

  test("Hookbore's bullet curves out and comes home, hitting on the way back", () => {
    const s = arena(); equip(s, "hookbore");
    s.player.x = 24; s.player.y = 16; aim(s, 34, 16);
    click(s);
    const b = s.bullets;
    let turnedBack = false, minEnd = 99, farX = 0, farOff = 99;
    for (let t = 0; t < 120 && liveBullets(s) > 0; t++) {
      if (b.vx[0]! < 0) turnedBack = true;
      minEnd = Math.hypot(b.x[0]! - 24, b.y[0]! - 16);
      if (b.x[0]! - 24 > farX) { farX = b.x[0]! - 24; farOff = Math.abs(b.y[0]! - 16); }
      tick(s);
    }
    expect(turnedBack).toBe(true);
    expect(minEnd).toBeLessThan(2.5);
    // the far point of the teardrop lies on the aim, 0.4 × range out
    const reach = base.range * cg.hookboreRange * 0.4;
    expect(farX).toBeGreaterThan(reach * 0.9);
    expect(farOff).toBeLessThan(0.8);
  });

  test("Organ Pipes adds a barrel per unbroken shot, and a pause resets it", () => {
    const s = arena(); equip(s, "organ-pipes", "drum");
    const counts: number[] = [];
    for (let k = 0; k < 6; k++) {
      s.input.fire = true; s.input.firePressed = true;
      tick(s);
      counts.push(fresh(s).length);
      s.input.fire = false;
      ticks(s, Math.ceil(base.interval / DT));
      clearPool(s.bullets);
    }
    expect(counts.slice(0, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(counts[5]).toBe(5);
    ticks(s, 60);
    clearPool(s.bullets);
    click(s);
    expect(liveBullets(s)).toBe(1);
  });
});

describe("action", () => {
  test("Fan Hammer fires while held, and the spread opens the longer you hold", () => {
    const s = arena(); equip(s, "fan-hammer", "drum");
    resetEvents();
    const angles: number[] = [];
    s.input.fire = true;
    for (let t = 0; t < 150; t++) {
      tick(s);
      for (const i of fresh(s)) angles.push(Math.atan2(s.bullets.vy[i]!, s.bullets.vx[i]!));
    }
    expect(seen(Ev.Fire)).toBeGreaterThan(15);
    const early = Math.max(...angles.slice(0, 4).map(Math.abs));
    const late = Math.max(...angles.slice(-8).map(Math.abs));
    expect(late).toBeGreaterThan(early * 2);
    expect(late).toBeLessThanOrEqual(base.spread + cg.fanOpenMax + 1e-3);
  });

  test("Three-Tap fires three rounds per click, then a beat of nothing", () => {
    const s = arena(); equip(s, "three-tap");
    resetEvents();
    click(s, 12);
    expect(seen(Ev.Fire)).toBe(3);
    expect(s.gun.ammo).toBe(5);
    click(s, 2);
    expect(seen(Ev.Fire)).toBe(3); // still in the beat
  });

  test("Slow Hand: a tap does half; a full charge does 4×, bigger, piercing two", () => {
    const s = arena(); equip(s, "slow-hand");
    click(s, 1);
    let b = firstBullet(s);
    expect(s.bullets.dmg[b]).toBeCloseTo(base.damage * cg.slowHandTap, 1);
    clearPool(s.bullets);
    ticks(s, 30);
    s.input.fire = true;
    ticks(s, Math.ceil(cg.slowHandCharge / DT) + 5);
    expect(liveBullets(s)).toBe(0);
    s.input.fire = false;
    tick(s);
    b = firstBullet(s);
    expect(s.bullets.flags[b]! & BF.Crit).toBeTruthy(); // a full charge is a crit worth 4× in all
    expect(s.bullets.dmg[b]! * base.critMult).toBeCloseTo(base.damage * cg.slowHandMult, 3);
    expect(s.bullets.pierce[b]).toBe(2);
    expect(s.bullets.r[b]).toBeGreaterThan(base.bulletR * 1.5);
  });

  test("Heartbeat Action fires on its own beat while held; every fourth beat hits 3×; a click alone does nothing", () => {
    const s = arena(); equip(s, "heartbeat-action");
    resetEvents();
    s.input.firePressed = true; s.input.fire = false;
    ticks(s, 30);
    expect(seen(Ev.Fire)).toBe(0);
    const dmgs: number[] = [];
    s.input.fire = true;
    for (let t = 0; t < 140; t++) {
      tick(s);
      for (const i of fresh(s)) dmgs.push(s.bullets.dmg[i]!);
    }
    expect(dmgs.length).toBeGreaterThanOrEqual(4);
    expect(dmgs[3]).toBeCloseTo(dmgs[0]! * 3, 3);
    expect(dmgs.length).toBeLessThanOrEqual(Math.ceil((140 * DT) / cg.heartbeatBeat) + 1);
  });

  test("Walking Sear fires while you walk and is silent when you stand", () => {
    const s = arena(); equip(s, "walking-sear", "drum");
    resetEvents();
    ticks(s, 60);
    expect(seen(Ev.Fire)).toBe(0);
    s.input.moveY = 1;
    ticks(s, 60);
    expect(seen(Ev.Fire)).toBeGreaterThanOrEqual(3);
  });
});

describe("magazine", () => {
  test("Drum: three times the rounds, twice the reload, slower walking while reloading", () => {
    const s = arena(); equip(s, "drum");
    expect(s.gun.stats.mag).toBe(24);
    expect(s.gun.stats.reload).toBeCloseTo(base.reload * 2, 5);
    click(s);
    s.input.reload = true; tick(s);
    expect(s.gun.reloadT).toBeGreaterThan(0);
    s.input.moveX = 1; const x0 = s.player.x; tick(s);
    expect((s.player.x - x0) / DT).toBeCloseTo(config.player.speed * cg.drumMove, 1);
  });

  test("Thrown Mag throws a bomb at the cursor on reload; more rounds left, bigger blast", () => {
    const radius = (left: number): number => {
      const s = arena(); equip(s, "thrown-mag");
      expect(s.gun.stats.mag).toBe(5);
      aim(s, 14, 16);
      const near = enemy(s, 14, 16);
      while (s.gun.ammo > Math.max(1, left)) click(s, Math.ceil(base.interval / DT));
      ticks(s, 60);
      clearPool(s.bullets); clearPool(s.zones);
      s.enemies.hp[near] = 1000;
      resetEvents();
      if (left > 0) { s.input.reload = true; tick(s); }
      else click(s); // the last round: the reload is automatic
      const b = s.bullets;
      let lob = -1;
      for (let i = 0; i < b.n; i++) if (b.flags[i]! & BF.Lob) lob = i;
      expect(lob).toBeGreaterThanOrEqual(0);
      const r = b.aux[lob]!;
      ticks(s, 40);
      expect(seen(Ev.Blast)).toBe(1);
      expect(lost(s, near)).toBeGreaterThan(base.damage * cg.thrownDmg0 * 0.9);
      return r;
    };
    expect(radius(4)).toBeGreaterThan(radius(0) + 1);
  });

  test("Last Word: the eighth shot does 4× and runs on-hit effects twice; the others 85%", () => {
    const s = arena(); equip(s, "last-word");
    const dmgs: number[] = [], flags: number[] = [];
    for (let k = 0; k < 8; k++) {
      click(s);
      const i = fresh(s)[0]!;
      dmgs.push(s.bullets.dmg[i]!); flags.push(s.bullets.flags[i]!);
      ticks(s, Math.ceil(base.interval / DT));
      clearPool(s.bullets);
    }
    expect(dmgs[0]).toBeCloseTo(base.damage * 0.85, 4);
    expect(dmgs[7]! * base.critMult).toBeCloseTo(base.damage * 4, 4);
    expect(flags[7]! & XF_TWICE).toBeTruthy();
    expect(flags[7]! & BF.Crit).toBeTruthy();
    expect(flags[6]! & XF_TWICE).toBeFalsy();
  });

  test("Slag Feeder: no magazine; overheats, locks, and vents a ring of fire", () => {
    const s = arena(); equip(s, "slag-feeder");
    expect(s.gun.stats.mag).toBe(0);
    const e = enemy(s, 10, 17);
    resetEvents();
    let t = 0;
    while (s.gun.reloadT <= 0 && t++ < 600) click(s, Math.ceil(base.interval / DT));
    expect(seen(Ev.Fire)).toBeGreaterThan(8);
    expect(s.gun.reloadT).toBeGreaterThan(0);
    expect(s.enemies.burn[e]).toBeGreaterThan(0);
    let fire = 0;
    for (let i = 0; i < s.zones.n; i++) if (s.zones.kind[i] === ZoneKind.Fire) fire++;
    expect(fire).toBe(1);
    const f0 = seen(Ev.Fire);
    click(s);
    expect(seen(Ev.Fire)).toBe(f0); // locked
    ticks(s, Math.ceil(cg.slagLock / DT) + 2);
    expect(s.gun.heat).toBe(0);
    click(s);
    expect(seen(Ev.Fire)).toBe(f0 + 1);
  });

  test("Magpie Clip never reloads; a kill loads two rounds", () => {
    const s = arena(); equip(s, "magpie-clip");
    const mag = s.gun.stats.mag;
    while (s.gun.ammo > 0) click(s, Math.ceil(base.interval / DT));
    s.input.reload = true; ticks(s, 120);
    expect(s.gun.ammo).toBe(0);
    expect(s.gun.reloadT).toBe(0);
    const e = enemy(s, 20, 16, 5);
    s.gun.ammo = 1;
    click(s, 40);
    expect(s.enemies.n === 0 || s.enemies.dead[e] === 1 || lost(s, e) >= 5).toBe(true);
    expect(s.gun.ammo).toBe(2);
    expect(mag).toBeGreaterThan(8);
  });
});

describe("round", () => {
  test("Cinder Rounds burn; a burning enemy that dies lights its neighbours", () => {
    const s = arena(); equip(s, "cinder-rounds");
    const a = enemy(s, 12, 16, 9), b = enemy(s, 12.8, 16.6);
    click(s, 10);
    // the hit killed nothing (8 dmg < 9): a burns
    expect(s.enemies.burn[a]).toBeGreaterThan(0);
    ticks(s, 120);
    // a burned to death; b caught fire from it
    expect(s.enemies.dead[a] === 1 || s.enemies.n === 1).toBe(true);
    const bi = s.enemies.n === 1 ? 0 : b;
    expect(s.enemies.burn[bi]! + lost(s, bi)).toBeGreaterThan(0);
  });

  test("Rime Rounds: four stacks freeze; the frozen shatter into chilling shards", () => {
    const s = arena(); equip(s, "rime-rounds");
    const e = enemy(s, 12, 16, 45);
    for (let k = 0; k < 4; k++) click(s, 14);
    expect(s.enemies.chill[e]).toBeGreaterThanOrEqual(cg.chillStacksToFreeze);
    expect(s.enemies.stun[e]).toBeGreaterThan(0);
    expect(s.enemies.pose[e]).toBe(Pose.Frozen);
    tick(s);
    expect(s.enemies.slow[e]).toBe(0);
    s.enemies.hp[e] = 1;
    clearPool(s.bullets);
    click(s, 10);
    let shards = 0;
    for (let i = 0; i < s.bullets.n; i++) if (s.bullets.element[i] === Element.Chill && s.bullets.flags[i]! & BF.Child) shards++;
    expect(shards).toBeGreaterThanOrEqual(cg.shardCount - 1);
  });

  test("Galvanic Rounds shock and arc to two neighbours; a lone enemy takes less", () => {
    const s = arena(); equip(s, "galvanic-rounds");
    const a = enemy(s, 12, 16), b = enemy(s, 13, 18), c = enemy(s, 14, 14), far = enemy(s, 30, 16);
    click(s, 10);
    expect(s.enemies.shock[a]).toBeGreaterThan(0);
    expect(lost(s, b)).toBeGreaterThan(0);
    expect(lost(s, c)).toBeGreaterThan(0);
    expect(lost(s, far)).toBe(0);
    expect(lost(s, a)).toBeCloseTo(base.damage * cg.galvanicDmg, 3);
  });

  test("Seedshot: a hit makes 3 children that carry the parent's element and the muzzle's flags", () => {
    const s = arena(); equip(s, "seedshot", "whistler");
    s.gun.stats.element = Element.Burn; // as if another part lent a second element
    enemy(s, 12, 16);
    click(s, 12);
    const b = s.bullets;
    const kids: number[] = [];
    for (let i = 0; i < b.n; i++) if (!b.dead[i] && b.flags[i]! & BF.Child) kids.push(i);
    expect(kids.length).toBe(3);
    for (const k of kids) {
      expect(b.element[k]).toBe(Element.Burn);
      expect(b.gen[k]).toBe(1);
      expect(b.flags[k]! & BF.Homing).toBeTruthy();
      expect(b.dmg[k]).toBeCloseTo(s.gun.stats.damage * cg.seedDmg, 3);
    }
  });

  test("Hollow Glass shatters on a wall into four ricocheting fragments; a direct hit does 30% less", () => {
    const s = arena(); equip(s, "hollow-glass");
    s.player.x = 40; aim(s, 50, 16);
    click(s, 30);
    const b = s.bullets;
    let frags = 0;
    for (let i = 0; i < b.n; i++) if (!b.dead[i] && b.flags[i]! & BF.Child) { frags++; expect(b.bounce[i]).toBeGreaterThanOrEqual(0); }
    expect(frags + seen(Ev.BulletWall) - 1).toBeGreaterThanOrEqual(4);
    const s2 = arena(); equip(s2, "hollow-glass");
    const e = enemy(s2, 12, 16);
    click(s2, 10);
    expect(lost(s2, e)).toBeCloseTo(base.damage * cg.glassDmg, 3);
  });
});

describe("muzzle", () => {
  test("Ricochet Crown's bullet is alive after a wall, and gains 25% per bounce", () => {
    const s = arena(); equip(s, "ricochet-crown");
    s.player.x = 42; aim(s, 50, 16);
    click(s, 20);
    expect(seen(Ev.BulletWall)).toBeGreaterThanOrEqual(1);
    const b = firstBullet(s);
    expect(b).toBeGreaterThanOrEqual(0);
    expect(s.bullets.vx[b]).toBeLessThan(0);
    expect(s.bullets.dmg[b]).toBeCloseTo(base.damage * cg.ricochetDmg * 1.25, 3);
  });

  test("Bellows shoves back what stands close in front, and you too", () => {
    const s = arena(); equip(s, "bellows");
    const e = enemy(s, 9.3, 16);
    click(s);
    expect(s.enemies.kx[e]).toBeGreaterThan(cg.bellowsShove * 0.5);
    expect(s.player.kickX).toBeLessThan(0);
  });

  test("Whistler bends a bullet into an enemy off the line (the pistol misses it)", () => {
    for (const [ids, want] of [[["whistler"], true], [[], false]] as const) {
      const s = arena(); equip(s, ...ids);
      const e = enemy(s, 15, 18.2);
      click(s, 60);
      expect(lost(s, e) > 0).toBe(want);
    }
  });

  test("Blast Cap: a stopping bullet blasts, hurting what's near; a blast at your feet hurts you", () => {
    const s = arena(); equip(s, "blast-cap");
    s.player.x = 40; aim(s, 50, 16);
    const e = enemy(s, 46, 17); // beside the bullet's path, by the wall
    click(s, 30);
    expect(seen(Ev.Blast)).toBe(1);
    expect(lost(s, e)).toBeGreaterThan(0);
    expect(s.player.hp).toBe(s.player.maxHp);
    const s2 = arena(); equip(s2, "blast-cap");
    s2.player.x = 45.8; aim(s2, 50, 16);
    click(s2, 10);
    expect(s2.player.hp).toBe(s2.player.maxHp - 1);
  });

  test("Lingerer: bullets hang at the end of range as mines; reload sends them to the cursor", () => {
    const s = arena(); equip(s, "lingerer");
    s.player.x = 4;
    click(s, 60);
    const b = firstBullet(s);
    expect(s.bullets.flags[b]! & BF.Hanging).toBeTruthy();
    expect(s.bullets.vx[b]).toBe(0);
    const mx = s.bullets.x[b]!;
    // a mine hits what walks into it
    const e = enemy(s, mx, 16);
    tick(s);
    expect(lost(s, e)).toBeGreaterThan(0);
    // reload: the next one flies to the cursor
    clearPool(s.bullets); clearPool(s.enemies);
    click(s, 60);
    aim(s, 4, 6);
    s.input.reload = true; tick(s);
    const c = firstBullet(s);
    expect(s.bullets.flags[c]! & BF.Hanging).toBeFalsy();
    expect(s.bullets.vy[c]).toBeLessThan(0);
  });
});

describe("sight", () => {
  test("Bead of Calm: half a second still makes a straight 2.5× crit; the next shot is normal", () => {
    const s = arena(); equip(s, "bead-of-calm");
    const e = enemy(s, 14, 16), f = enemy(s, 14, 16);
    void f;
    ticks(s, 40);
    resetEvents();
    click(s, 14);
    expect(hits[0]!.crit).toBe(true);
    expect(hits[0]!.dmg).toBeCloseTo(base.damage * cg.calmMult, 3);
    click(s, 14);
    expect(hits[1]!.crit).toBe(false);
    expect(hits[1]!.dmg).toBeCloseTo(base.damage, 3);
    void e;
  });

  test("Crowd Reader: +8% per enemy within four tiles; alone, -20%", () => {
    const s = arena(); equip(s, "crowd-reader");
    click(s);
    expect(s.bullets.dmg[firstBullet(s)]).toBeCloseTo(base.damage * cg.crowdAlone, 4);
    clearPool(s.bullets);
    for (let k = 0; k < 5; k++) enemy(s, 7 + k * 0.5, 13.5);
    ticks(s, 15);
    click(s);
    expect(s.bullets.dmg[firstBullet(s)]).toBeCloseTo(base.damage * (1 + 5 * cg.crowdPer), 3);
  });

  test("Soot Mark marks the enemy by the cursor: +50% to it, -15% to others; the mark passes on at death", () => {
    const s = arena(); equip(s, "soot-mark");
    const a = enemy(s, 14, 16), b = enemy(s, 14, 20);
    aim(s, 14, 16);
    tick(s);
    expect(s.enemies.mark[a]).toBeGreaterThan(0);
    expect(s.enemies.mark[b]).toBe(0);
    click(s, 24);
    expect(lost(s, a)).toBeCloseTo(base.damage * (1 + cg.markBonus), 3);
    const s2 = arena(); equip(s2, "soot-mark");
    const c = enemy(s2, 14, 16);
    aim(s2, 22, 16); // the cursor is too far from it to mark it, but the shot passes through it
    click(s2, 24);
    expect(lost(s2, c)).toBeCloseTo(base.damage * cg.sootUnmarked, 3);
    // the mark passes on
    const s3 = arena(); equip(s3, "soot-mark");
    const d = enemy(s3, 14, 16, 5), g = enemy(s3, 14, 20.5); // g is too far from the cursor to be marked by it
    aim(s3, 14, 16); tick(s3);
    expect(s3.enemies.mark[d]).toBeGreaterThan(0);
    expect(s3.enemies.mark[g]).toBe(0);
    click(s3, 24);
    const gi = s3.enemies.n === 1 ? 0 : g;
    expect(s3.enemies.mark[gi]).toBeGreaterThan(0);
  });

  test("Notch Sight: a hit in the last third of range is a crit; close hits do 20% less", () => {
    const s = arena(); equip(s, "notch-sight");
    enemy(s, 9.5, 16); enemy(s, 8 + base.range * 0.85, 16);
    resetEvents();
    click(s, 50);
    expect(hits.length).toBe(1);
    expect(hits[0]!.dmg).toBeCloseTo(base.damage * cg.notchClose, 3);
    clearPool(s.enemies);
    enemy(s, 8 + base.range * 0.85, 16);
    ticks(s, 20);
    click(s, 50);
    expect(hits[1]!.crit).toBe(true);
    expect(hits[1]!.dmg).toBeCloseTo(base.damage * base.critMult, 3);
  });

  test("Executioner's Leaf: any hit kills under a quarter; above three quarters takes half", () => {
    const s = arena(); equip(s, "executioners-leaf");
    const e = enemy(s, 12, 16, 100);
    click(s, 14);
    expect(lost(s, e)).toBeCloseTo(base.damage * 0.5, 3);
    s.enemies.hp[e] = 20;
    click(s, 14);
    expect(s.enemies.n).toBe(0);
  });
});

describe("grip", () => {
  test("Slide Grip: the dash comes back sooner, is shorter, and loads three rounds", () => {
    const s = arena(); equip(s, "slide-grip");
    for (let k = 0; k < 5; k++) click(s, Math.ceil(base.interval / DT));
    expect(s.gun.ammo).toBe(3);
    s.input.dash = true; s.input.moveY = 1;
    tick(s);
    expect(s.gun.ammo).toBe(6);
    expect(s.player.dashCd).toBeCloseTo(config.player.dashCd * cg.slideCd, 3);
    s.input.moveY = 0;
    const y0 = 16;
    ticks(s, 20);
    expect(s.player.y - y0).toBeLessThan(config.player.dashSpeed * config.player.dashTime * 0.85);
  });

  test("Kicker Stock: +20% damage, and each shot kicks you backward", () => {
    const s = arena(); equip(s, "kicker-stock");
    const x0 = s.player.x;
    click(s, 10);
    expect(s.player.x).toBeLessThan(x0 - 0.3);
    expect(s.gun.stats.damage).toBeCloseTo(base.damage * cg.kickerDmg, 4);
  });

  test("Knuckle Guard: a dash through enemies hurts them and throws them aside; less safety", () => {
    const s = arena(); equip(s, "knuckle-guard");
    const e = enemy(s, 9.5, 16.2);
    s.input.dash = true; s.input.moveX = 1;
    tick(s);
    expect(s.player.safe).toBeCloseTo(config.player.dashSafe * cg.knuckleSafe, 3);
    ticks(s, 6);
    expect(lost(s, e)).toBeCloseTo(cg.knuckleDmg, 3);
    expect(s.enemies.ky[e]).toBeGreaterThan(cg.knuckleThrow * 0.5);
    expect(s.enemies.stun[e]).toBeGreaterThan(0);
  });

  test("Anchor Grip: a plate that soaks a hit and comes back when a room is cleared; slower walking", () => {
    const s = arena(); equip(s, "anchor-grip");
    expect(s.gun.stats.moveMult).toBeCloseTo(cg.anchorMove, 4);
    tick(s);
    expect(s.player.armour).toBe(1);
    damagePlayer(s, 1, 0, 16);
    expect(s.player.hp).toBe(s.player.maxHp);
    expect(s.player.armour).toBe(0);
    runOnRoomClear(s); // rooms.ts clearRoom calls it (tests/e2e.test.ts checks the real flow)
    expect(s.player.armour).toBe(1);
  });

  test("Smith's Glove: reload pressed at the right moment is instant and +50%; a miss jams", () => {
    const s = arena(); equip(s, "smiths-glove");
    click(s, 1);
    s.input.reload = true; tick(s);
    const total = s.gun.stats.reload;
    ticks(s, Math.round((total * 0.55) / DT) - 1);
    s.input.reload = true; tick(s); tick(s);
    expect(s.gun.reloadT).toBe(0);
    expect(s.gun.ammo).toBe(8);
    clearPool(s.bullets);
    click(s);
    expect(s.bullets.dmg[firstBullet(s)]).toBeCloseTo(base.damage * 1.5, 3);
    // a miss
    s.input.reload = true; tick(s);
    ticks(s, 3);
    const before = s.gun.reloadT;
    s.input.reload = true; tick(s);
    expect(s.gun.reloadT).toBeGreaterThan(before + cg.gloveJam - 0.1);
  });
});

describe("charm", () => {
  test("Bell Charm: every fifth shot is a big bell that pierces everything; the four between do 10% less", () => {
    const s = arena(); equip(s, "bell-charm");
    const line = [12, 13.5, 15, 16.5].map((x) => enemy(s, x, 16));
    for (let k = 0; k < 4; k++) {
      click(s);
      expect(s.bullets.dmg[fresh(s)[0]!]).toBeCloseTo(base.damage * cg.bellOthers, 4);
      clearPool(s.bullets);
      ticks(s, 14);
    }
    for (const e of line) { s.enemies.hp[e] = 1000; }
    click(s, 1);
    const b = firstBullet(s);
    expect(s.bullets.flags[b]! & BF.Bell).toBeTruthy();
    expect(s.bullets.r[b]).toBeCloseTo(base.bulletR * cg.bellSize, 3);
    ticks(s, 40);
    for (const e of line) expect(lost(s, e)).toBeGreaterThan(0);
  });

  test("Second Hand repeats every shot 0.4 s later at half damage", () => {
    const s = arena(); equip(s, "second-hand");
    resetEvents();
    click(s);
    const own = s.bullets.dmg[firstBullet(s)]!;
    expect(own).toBeCloseTo(base.damage * cg.secondOwn, 4);
    clearPool(s.bullets);
    ticks(s, Math.round(cg.secondDelay / DT) + 1);
    expect(seen(Ev.Fire)).toBe(2);
    expect(s.bullets.dmg[firstBullet(s)]).toBeCloseTo(own * cg.secondMult, 4);
    expect(s.gun.ammo).toBe(7);
  });

  test("Glass Charm: double damage, two pips of life", () => {
    const s = arena(); equip(s, "glass-charm");
    expect(s.gun.stats.damage).toBe(base.damage * 2);
    expect(s.player.maxHp).toBe(2);
  });

  test("Grudge Token: a hurt slows the horde and doubles the next magazine; one pip less", () => {
    const s = arena(); equip(s, "grudge-token");
    expect(s.player.maxHp).toBe(base.maxHp - 1);
    const e = enemy(s, 30, 30);
    damagePlayer(s, 1, 0, 16);
    tick(s);
    expect(s.enemies.slow[e]).toBe(cg.grudgeSlow);
    click(s, 14);
    s.input.reload = true; tick(s);
    ticks(s, Math.ceil(base.reload / DT) + 2);
    clearPool(s.bullets);
    click(s);
    expect(s.bullets.dmg[firstBullet(s)]).toBeCloseTo(base.damage * 2, 3);
    ticks(s, 120);
    expect(s.enemies.slow[e]).toBe(1);
  });

  test("Lodestone: brass flies from anywhere; every 25 brass fires a ring of twelve; rerolls cost double", () => {
    const s = arena(); equip(s, "lodestone");
    const far = spawnPickup(s, PickupKind.Brass, 40, 25, 10);
    s.pickups.vx[far] = 0; s.pickups.vy[far] = 0;
    tick(s);
    expect(Math.hypot(s.pickups.vx[0]!, s.pickups.vy[0]!)).toBeGreaterThan(5);
    ticks(s, 200);
    expect(s.run.brass).toBe(10);
    expect(s.bullets.n).toBe(0);
    for (let k = 0; k < 2; k++) spawnPickup(s, PickupKind.Brass, s.player.x, s.player.y, 10);
    clearPool(s.bullets);
    tick(s);
    expect(s.bullets.n).toBe(cg.lodestoneRing);
    const run = s.run;
    run.rerolls = 0;
    expect(rerollCost(run, s.gun)).toBe(config.meta.rerollCost * cg.lodestoneReroll);
    equip(s);
    expect(rerollCost(run, s.gun)).toBe(config.meta.rerollCost);
  });
});

// ───────────────────────── combinations ─────────────────────────

describe("combinations", () => {
  // Seedshot and Galvanic are both rounds, so they can't be fitted together; the split is lent from outside the
  // slot here (as a hallmark or another part could) to check that the behaviours stack without knowing of each other.
  test("the wire: Longbore + Galvanic + a split into a line of 6 damages all 6, within the child cap", () => {
    const s = arena(); equip(s, "longbore", "galvanic-rounds");
    s.gun.stats.flags |= BF.SplitOnHit;
    const line = [12, 13.2, 14.4, 15.6, 16.8, 18].map((x) => enemy(s, x, 16));
    let maxKids = 0, maxChildBullets = 0;
    click(s);
    const b0 = firstBullet(s);
    for (let t = 0; t < 60; t++) {
      tick(s);
      if (s.bullets.n > 0) maxKids = Math.max(maxKids, childrenOfShot(s, 0));
      maxChildBullets = Math.max(maxChildBullets, liveBullets(s, BF.Child));
    }
    void b0;
    for (const e of line) expect(lost(s, e)).toBeGreaterThan(0);
    expect(maxKids).toBeLessThanOrEqual(cg.maxChildrenPerShot);
    expect(maxChildBullets).toBeLessThanOrEqual(cg.maxChildrenPerShot);
  });

  test("a child of a child stops splitting (generation cap), and a bell of seeds stays under the child cap", () => {
    const s = arena(); equip(s, "seedshot", "bell-charm");
    for (let x = 11; x < 30; x += 0.9) enemy(s, x, 16 + ((x * 7) % 3) - 1);
    partMem(s.gun, "bell-charm")[0] = cg.bellEvery - 1;
    let maxGen = 0, kids = 0;
    click(s);
    for (let t = 0; t < 60; t++) {
      tick(s);
      const b = s.bullets;
      for (let i = 0; i < b.n; i++) {
        maxGen = Math.max(maxGen, b.gen[i]!);
        if (b.gen[i]! >= cg.maxGen) expect(b.flags[i]! & BF.NoHooks).toBeTruthy();
      }
      kids = Math.max(kids, liveBullets(s, BF.Child));
    }
    expect(maxGen).toBe(cg.maxGen);
    expect(kids).toBeLessThanOrEqual(cg.maxChildrenPerShot);
  });

  test("Blast Cap + Seedshot: every child carries the blast", () => {
    const s = arena(); equip(s, "seedshot", "blast-cap");
    enemy(s, 12, 16);
    resetEvents();
    click(s, 60);
    expect(seen(Ev.Blast)).toBeGreaterThanOrEqual(4);
  });

  test("the quench engine: Slag Feeder's fire + Rime Rounds' chill end in steam bursts", () => {
    const s = arena(); equip(s, "slag-feeder", "rime-rounds");
    const a = enemy(s, 10.5, 16), bystander = enemy(s, 11.5, 17.5);
    // overheat on purpose to light the horde
    let t = 0;
    while (s.gun.reloadT <= 0 && t++ < 400) { aim(s, 8, 30); click(s, Math.ceil(base.interval / DT)); }
    expect(s.enemies.burn[a]).toBeGreaterThan(0);
    ticks(s, Math.ceil(cg.slagLock / DT) + 2);
    // let the fire ring fade, then shoot the burning enemy with chill
    s.enemies.burn[a] = 2;
    const before = lost(s, bystander);
    resetEvents();
    aim(s, 10.5, 16);
    click(s, 10);
    expect(statuses.some((x) => x.reaction === 1)).toBe(true);
    expect(seen(Ev.Blast)).toBeGreaterThanOrEqual(1);
    expect(s.enemies.burn[a]).toBe(0);
    expect(s.enemies.chill[a]).toBe(0);
    expect(lost(s, bystander) - before).toBeGreaterThanOrEqual(cg.steamDmg);
  });

  test("Soot Mark + Galvanic: arcs prefer the marked enemy over a nearer one", () => {
    const s = arena(); equip(s, "galvanic-rounds", "soot-mark");
    const a = enemy(s, 12, 16), near1 = enemy(s, 12, 17.2), near2 = enemy(s, 12, 14.8), marked = enemy(s, 14.5, 18.5);
    aim(s, 14.5, 18.5); tick(s);
    expect(s.enemies.mark[marked]).toBeGreaterThan(0);
    aim(s, 12, 16);
    s.enemies.mark[marked] = 3; // keep it marked as the cursor moves
    click(s, 10);
    expect(lost(s, a)).toBeGreaterThan(0);
    expect(lost(s, marked)).toBeGreaterThan(0);
    expect(lost(s, near1) > 0 && lost(s, near2) > 0).toBe(false);
  });

  test("Soot Mark + Last Word: the last round is a crit, and a crit on a marked enemy spreads the mark", () => {
    const s = arena(); equip(s, "last-word", "soot-mark");
    const a = enemy(s, 14, 16), b = enemy(s, 15, 17), c = enemy(s, 15, 15);
    aim(s, 14, 16);
    s.gun.ammo = 1;
    click(s, 20);
    expect(s.enemies.mark[b]).toBeGreaterThan(0);
    expect(s.enemies.mark[c]).toBeGreaterThan(0);
    void a;
  });

  test("shock on a frozen enemy jumps twice as far", () => {
    const s = arena(); equip(s, "galvanic-rounds");
    const a = enemy(s, 12, 16), far = enemy(s, 12, 16 + cg.shockRange * 1.6);
    s.enemies.chill[a] = cg.chillStacksToFreeze + 1;
    click(s, 10);
    expect(lost(s, far)).toBeGreaterThan(0);
  });

  test("Last Word + Seedshot: the last round runs its split twice", () => {
    const s = arena(); equip(s, "last-word", "seedshot");
    s.gun.ammo = 1;
    enemy(s, 12, 16);
    click(s, 8);
    expect(liveBullets(s, BF.Child)).toBe(6);
  });
});

// ───────────────────────── hallmarks ─────────────────────────

describe("hallmarks", () => {
  const sets: [string, string[], string][] = [
    ["carillon", ["bell-charm", "three-tap"], "fan-hammer"],
    ["powder-trail", ["cinder-rounds", "blast-cap"], "whistler"],
    ["kaleidoscope", ["hollow-glass", "ricochet-crown"], "blast-cap"],
    ["metronome", ["heartbeat-action", "last-word"], "drum"],
    ["minefield", ["lingerer", "thrown-mag"], "drum"],
  ];
  for (const [id, parts, replacement] of sets) {
    test(`${id} is struck with its parts and gone when one is replaced`, () => {
      const gun = newGun();
      installPart(gun, PART_BY_ID[parts[0]!]!);
      expect(gun.hallmarks.length).toBe(0);
      installPart(gun, PART_BY_ID[parts[1]!]!);
      expect(gun.hallmarks.map((h) => h.id)).toEqual([id]);
      const old = installPart(gun, PART_BY_ID[replacement]!);
      expect(parts).toContain(old!.id);
      expect(gun.hallmarks.length).toBe(0);
    });
  }

  test("Carillon: the third round of every burst is a bell", () => {
    const s = arena(); equip(s, "bell-charm", "three-tap");
    const flags: number[] = [];
    for (let k = 0; k < 2; k++) {
      for (let t = 0; t < 50; t++) {
        if (t === 0) { s.input.fire = true; s.input.firePressed = true; } else s.input.fire = false;
        tick(s);
        for (const i of fresh(s)) flags.push(s.bullets.flags[i]!);
      }
    }
    expect(flags.length).toBe(6);
    expect(flags.map((f) => (f & BF.Bell ? 1 : 0))).toEqual([0, 0, 1, 0, 1, 1]);
  });

  test("Powder Trail: blasts leave burning ground that lights what walks in", () => {
    const s = arena(); equip(s, "cinder-rounds", "blast-cap");
    s.player.x = 30; aim(s, 50, 16);
    click(s, 40);
    let fire = -1;
    for (let i = 0; i < s.zones.n; i++) if (s.zones.kind[i] === ZoneKind.Fire) fire = i;
    expect(fire).toBeGreaterThanOrEqual(0);
    expect(s.zones.dur[fire]).toBe(cg.powderTime);
    const e = enemy(s, s.zones.x[fire]!, s.zones.y[fire]!);
    ticks(s, 30);
    expect(s.enemies.burn[e]! + lost(s, e)).toBeGreaterThan(0);
  });

  test("Kaleidoscope: fragments bounce, and each bounce splits once more", () => {
    // into a corner, where fragments meet the second wall
    const count = (ids: string[]): number => {
      const s = arena(); equip(s, ...ids);
      s.player.x = 43; s.player.y = 27; aim(s, 47, 30);
      click(s);
      const id = lastShotId();
      ticks(s, 90);
      return childrenOfShotId(id);
    };
    const alone = count(["hollow-glass", "blast-cap"]);
    const struck = count(["hollow-glass", "ricochet-crown"]);
    expect(struck).toBeGreaterThan(alone);
    expect(struck).toBeLessThanOrEqual(cg.maxChildrenPerShot);
  });

  test("Metronome: every heavy beat is a last word, and kills quicken the beat", () => {
    const s = arena(); equip(s, "heartbeat-action", "last-word");
    const flags: number[] = [];
    s.input.fire = true;
    for (let t = 0; t < 120; t++) {
      tick(s);
      for (const i of fresh(s)) flags.push(s.bullets.flags[i]!);
    }
    expect(flags[3]! & XF_TWICE).toBeTruthy();
    expect(flags[3]! & BF.Crit).toBeTruthy();
    expect(flags[2]! & XF_TWICE).toBeFalsy();
    const e = enemy(s, 10, 16, 1);
    void e;
    ticks(s, 30);
    expect(partMem(s.gun, "heartbeat-action")[2]).toBeLessThan(1);
  });

  test("Minefield: the thrown magazine sets off the hanging bullets it passes", () => {
    const s = arena(); equip(s, "lingerer", "thrown-mag");
    s.player.x = 4;
    click(s, 50);
    expect(liveBullets(s, BF.Hanging)).toBe(1);
    const mine = firstBullet(s);
    s.player.x += 4; // walk up to the mines: a magazine can't be thrown as far as a bullet flies
    const e = enemy(s, s.bullets.x[mine]! + 0.8, 17.2);
    aim(s, s.bullets.x[mine]! + 1, 16);
    resetEvents();
    s.input.reload = true;
    ticks(s, 40);
    expect(seen(Ev.Blast)).toBeGreaterThanOrEqual(2);
    expect(lost(s, e)).toBeGreaterThan(0);
  });
});

// ───────────────────────── the soak ─────────────────────────

function hasNaN(s: SimState): string | null {
  for (const [name, pool] of [["enemies", s.enemies], ["bullets", s.bullets], ["zones", s.zones], ["pickups", s.pickups]] as const) {
    for (const col of pool.cols) for (let i = 0; i < pool.n; i++) if (Number.isNaN(col[i])) return name;
  }
  const p = s.player;
  for (const v of [p.x, p.y, p.vx, p.vy, p.kickX, p.kickY, p.hp, s.gun.ammo, s.gun.heat, s.gun.cooldown]) if (Number.isNaN(v)) return "player/gun";
  return null;
}

function soak(ids: string[], tickCount: number, enemies: number, seed: number): { maxBullets: number } {
  const s = arena(seed);
  equip(s, ...ids);
  s.god = true;
  const rng = s.rng.spawn;
  for (let k = 0; k < enemies; k++) enemy(s, rng.range(14, W - 3), rng.range(3, H - 3), 30);
  let maxBullets = 0;
  for (let t = 0; t < tickCount; t++) {
    fillBotInput(s, s.input);
    if (t % 97 === 50) s.input.reload = true;
    if (t % 131 === 7) s.input.dash = true;
    if (t % 200 === 199) for (let k = 0; k < 10; k++) enemy(s, rng.range(3, W - 3), rng.range(3, H - 3), 30);
    tick(s, { ai: true });
    maxBullets = Math.max(maxBullets, s.bullets.n);
    if (s.bullets.n >= s.bullets.cap) throw new Error(`bullet pool full with ${ids.join(" + ")}`);
  }
  const bad = hasNaN(s);
  if (bad) throw new Error(`NaN in ${bad} with ${ids.join(" + ")}`);
  return { maxBullets };
}

describe("soak", () => {
  test("every pair of the spike's 24 in different slots: 600 bot ticks against 40 enemies", () => {
    let pairs = 0, worst = 0;
    for (let i = 0; i < SPIKE_PARTS.length; i++) {
      for (let j = i + 1; j < SPIKE_PARTS.length; j++) {
        const a = PART_BY_ID[SPIKE_PARTS[i]!]!, b = PART_BY_ID[SPIKE_PARTS[j]!]!;
        if (a.slot === b.slot) continue;
        worst = Math.max(worst, soak([a.id, b.id], 600, 40, 1000 + pairs).maxBullets);
        pairs++;
      }
    }
    expect(pairs).toBe(24 * 21 / 2);
    expect(worst).toBeLessThan(config.gun.bulletSoftCap + 1);
    console.log(`soak: ${pairs} pairs, most bullets alive at once ${worst}`);
  }, 120_000);

  test("full guns from every part (stretch included): random eight-slot builds never break", () => {
    const rng = arena(77).rng.gun;
    for (let k = 0; k < 40; k++) {
      const ids: string[] = [];
      for (const slot of SLOTS) {
        const options: Part[] = PARTS.filter((p) => p.slot === slot);
        ids.push(rng.pick(options).id);
      }
      soak(ids, 400, 60, 5000 + k);
    }
  }, 120_000);

  test("the worst gun's simulation cost with 300 enemies around the player (B's systems)", () => {
    // the spike plan's worst gun, with the split lent to it (Seedshot and Galvanic share the round slot)
    const s = arena(9);
    equip(s, "scattermouth", "fan-hammer", "drum", "galvanic-rounds", "blast-cap", "bell-charm");
    s.gun.stats.flags |= BF.SplitOnHit;
    s.god = true;
    const p = s.player;
    p.x = 24; p.y = 16;
    const rng = s.rng.spawn;
    const ring = (): void => {
      const a = rng.range(0, Math.PI * 2), d = rng.range(2, 12);
      enemy(s, Math.min(W - 2, Math.max(2, 24 + Math.cos(a) * d)), Math.min(H - 2, Math.max(2, 16 + Math.sin(a) * d)), 60);
    };
    for (let k = 0; k < 300; k++) ring();
    let total = 0, n = 0, worst = 0, maxB = 0;
    for (let t = 0; t < 600; t++) {
      while (s.enemies.n < 300) ring();
      const e = (t * 7) % s.enemies.n;
      aim(s, s.enemies.x[e]!, s.enemies.y[e]!);
      s.input.fire = true;
      const a = performance.now();
      tick(s);
      const ms = performance.now() - a;
      if (t >= 60) { total += ms; n++; worst = Math.max(worst, ms); }
      maxB = Math.max(maxB, s.bullets.n);
    }
    const mean = total / n;
    console.log(`worst gun: ${mean.toFixed(3)} ms/tick mean, ${worst.toFixed(2)} ms worst, up to ${maxB} bullets, 300 enemies (B's systems + C's queries as they stand)`);
    expect(mean).toBeLessThan(4);
  }, 60_000);
});
