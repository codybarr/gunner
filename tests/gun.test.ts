// Workstream B acceptance (docs/spike-plan.md, "B"): the gun, the parts, statuses, hallmarks, and a soak.
// Every test builds its own open arena and places enemies by hand, so nothing here depends on the floor
// generator. Enemies stand still unless a test runs their AI.
import { describe, expect, test } from "bun:test";
import { clearEdges } from "../src/core/input";
import { clearPool } from "../src/core/pools";
import {
  BF, BulletLook, Element, EnemyKind, Ev, Pose, SLOTS, Tile, ZoneKind, type Part, type Room, type SimState,
} from "../src/core/types";
import { config } from "../src/config";
import { fillBotInput } from "../src/dev/bot";
import { spawnEnemy } from "../src/sim/enemies/api";
import { updateEnemies } from "../src/sim/enemies/update";
import { updateZones } from "../src/sim/enemies/zones";
import { refreshSolid } from "../src/sim/floor/tiles";
import { childrenOfShotId, lastShotId, Orbit, updateBullets } from "../src/sim/gun/bullets";
import { gunX } from "../src/sim/gun/extra";
import { buildGun, installPart, newGun, partMem, updateGun } from "../src/sim/gun/gun";
import { HALLMARKS, PART_BY_ID, PART_LOOKS, PARTS, SPIKE_PARTS } from "../src/sim/gun/parts";
import { countOrbit } from "../src/sim/gun/weapons";
import { updatePickups } from "../src/sim/pickups";
import { updatePlayer } from "../src/sim/player";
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

/** The row of the enemy with this uid now (rows move when the dead are compacted out), or -1. */
function row(s: SimState, uid: number): number {
  for (let i = 0; i < s.enemies.n; i++) if (s.enemies.uid[i] === uid) return i;
  return -1;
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
    const ids = ["buckmaw", "gatling", "nova-mag", "seedshot", "tesla-coil", "lock-on", "cinder-heels", "drone"];
    const a = newGun(), b = newGun();
    for (const id of ids) installPart(a, PART_BY_ID[id]!);
    for (const id of [...ids].reverse()) installPart(b, PART_BY_ID[id]!);
    expect(JSON.stringify(a.stats)).toBe(JSON.stringify(b.stats));
    for (const k of Object.keys(a.hooks) as (keyof typeof a.hooks)[]) {
      expect(a.hooks[k].map((h) => h.fn)).toEqual(b.hooks[k].map((h) => h.fn));
    }
    const old = installPart(a, PART_BY_ID["saw-launcher"]!);
    expect(old?.id).toBe("buckmaw");
    expect(a.parts.barrel?.id).toBe("saw-launcher");
    expect(installPart(a, PART_BY_ID["cluster-rounds"]!)?.id).toBe("seedshot");
    // and rebuilding twice changes nothing
    const before = JSON.stringify(a.stats);
    buildGun(a); buildGun(a);
    expect(JSON.stringify(a.stats)).toBe(before);
  });

  test("every part is well formed, and the core 24 are three per slot", () => {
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


/** Bullets alive with this look. */
function withLook(s: SimState, look: number): number[] {
  const out: number[] = [];
  const b = s.bullets;
  for (let i = 0; i < b.n; i++) if (!b.dead[i] && b.look[i] === look) out.push(i);
  return out;
}

function zonesOf(s: SimState, kind: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < s.zones.n; i++) if (!s.zones.dead[i] && s.zones.kind[i] === kind) out.push(i);
  return out;
}

/** Hold the trigger for n ticks with a bottomless magazine. */
function hold(s: SimState, n: number, each?: (t: number) => void): void {
  for (let t = 0; t < n; t++) {
    s.gun.ammo = Math.max(s.gun.ammo, 2);
    s.input.fire = true;
    if (t === 0) s.input.firePressed = true;
    each?.(t);
    tick(s);
  }
  s.input.fire = false;
}

/** Dash along +x (or toward dx, dy) and let it run out. */
function dash(s: SimState, dx = 1, dy = 0, after = 20): void {
  s.input.moveX = dx; s.input.moveY = dy; s.input.dash = true;
  tick(s);
  ticks(s, after);
  s.input.moveX = 0; s.input.moveY = 0;
}

/** Empty the magazine by clicking, then let the automatic reload start. */
function emptyMag(s: SimState): void {
  let guard = 0;
  while (s.gun.ammo > 0 && s.gun.reloadT <= 0 && guard++ < 50) click(s, Math.ceil(s.gun.stats.interval / DT) + 1);
}

describe("the roster", () => {
  test("eight slots of five; every part has a look; hallmarks span different slots", () => {
    for (const slot of SLOTS) expect(PARTS.filter((p) => p.slot === slot).length).toBe(5);
    for (const p of PARTS) expect(typeof p.look).toBe("string");
    expect(Object.keys(PART_LOOKS).length).toBe(40);
    for (const h of HALLMARKS) {
      const slots = h.parts.map((id) => PART_BY_ID[id]!.slot);
      expect(new Set(slots).size).toBe(slots.length);
    }
  });

  test("the elements and multipliers sit in different slots, so every reaction can be built", () => {
    const slotsWith = (tag: string) => new Set(PARTS.filter((p) => (p.tags as readonly string[]).includes(tag)).map((p) => p.slot));
    const pairs: [string, string][] = [["burn", "chill"], ["chill", "shock"], ["split", "shock"], ["burn", "shock"], ["mark", "shock"], ["split", "chill"]];
    for (const [a, b] of pairs) {
      const A = slotsWith(a), B = slotsWith(b);
      let apart = false;
      for (const x of A) for (const y of B) if (x !== y) apart = true;
      expect(apart).toBe(true);
    }
  });
});

// ───────────────────────── one test per part: its visible effect happens ─────────────────────────

describe("barrel", () => {
  test("Buckmaw: six pellets of 42% that knock the front rank back harder", () => {
    const s = arena(); equip(s, "buckmaw");
    const e = enemy(s, 10.5, 16);
    click(s, 6);
    expect(seen(Ev.Fire)).toBe(1);
    expect(hits.length).toBeGreaterThanOrEqual(3);
    expect(hits[0]!.dmg).toBeCloseTo(base.damage * cg.buckDmg, 3);
    const s2 = arena(); equip(s2);
    const e2 = enemy(s2, 10.5, 16);
    click(s2, 6);
    expect(s.enemies.kx[e]!).toBeGreaterThan(s2.enemies.kx[e2]! * 3);
  });

  test("Hookbore: a ring blade cuts through a whole line and comes home", () => {
    const s = arena(); equip(s, "hookbore");
    s.player.x = 24; s.player.y = 16; aim(s, 34, 16);
    click(s);
    const b = s.bullets;
    expect(b.look[0]).toBe(BulletLook.Ring);
    let turnedBack = false, minEnd = 99, farX = 0, farOff = 99;
    for (let t = 0; t < 120 && liveBullets(s) > 0; t++) {
      if (b.vx[0]! < 0) turnedBack = true;
      minEnd = Math.hypot(b.x[0]! - 24, b.y[0]! - 16);
      if (b.x[0]! - 24 > farX) { farX = b.x[0]! - 24; farOff = Math.abs(b.y[0]! - 16); }
      tick(s);
    }
    expect(turnedBack).toBe(true);
    expect(minEnd).toBeLessThan(2.5);
    const reach = base.range * cg.hookboreRange * 0.4;
    expect(farX).toBeGreaterThan(reach * 0.9);
    expect(farOff).toBeLessThan(0.8);
    // through a line of four (the pistol stops at the first)
    const s2 = arena(); equip(s2, "hookbore");
    // along the leg it leaves on (HOOK_ALPHA right of the aim)
    const line = [1.2, 1.9, 2.6, 3.3].map((t) => enemy(s2, 8 + Math.cos(-0.604) * t, 16 + Math.sin(-0.604) * t));
    aim(s2, 18, 16);
    click(s2, 60);
    expect(line.filter((e) => lost(s2, e) > 0).length).toBeGreaterThanOrEqual(3);
  });

  test("Sawmill: a sawblade grinds through a crowd and ricochets off the wall", () => {
    const s = arena(); equip(s, "saw-launcher");
    const line = [12, 13, 14, 15].map((x) => enemy(s, x, 16));
    click(s, 2);
    expect(withLook(s, BulletLook.Saw).length).toBe(1);
    ticks(s, 40);
    expect(line.every((e) => lost(s, e) > 0)).toBe(true);
    // it bounces: from by the wall it is still alive after the wall
    const s2 = arena(); equip(s2, "saw-launcher");
    s2.player.x = 42; aim(s2, 50, 16);
    click(s2, 40);
    expect(seen(Ev.BulletWall)).toBeGreaterThanOrEqual(1);
    expect(withLook(s2, BulletLook.Saw).length).toBe(1);
  });

  test("Rocket Rack: a rocket leaves slow, speeds up, and bursts on impact; two rounds a shot", () => {
    const s = arena(); equip(s, "rocket-rack");
    const a = enemy(s, 20, 16), b = enemy(s, 20.5, 17.1);
    click(s);
    const r = withLook(s, BulletLook.Missile)[0]!;
    const v0 = Math.hypot(s.bullets.vx[r]!, s.bullets.vy[r]!);
    ticks(s, 6);
    expect(Math.hypot(s.bullets.vx[r]!, s.bullets.vy[r]!)).toBeGreaterThan(v0 * 1.25);
    ticks(s, 60);
    expect(seen(Ev.Blast)).toBe(1);
    expect(lost(s, a)).toBeGreaterThan(0);
    expect(lost(s, b)).toBeGreaterThan(0);
    expect(s.gun.ammo).toBe(base.mag - 2);
  });

  test("Thunder Rail: one shot is an instant beam through every body to the wall", () => {
    const s = arena(); equip(s, "thunder-rail");
    const line = [12, 16, 22, 30].map((x) => enemy(s, x, 16));
    click(s);
    expect(seen(Ev.Beam)).toBe(1);
    expect(line.every((e) => lost(s, e) > 0)).toBe(true);
    expect(lost(s, line[3]!)).toBeCloseTo(base.damage * cg.railDmg, 3);
    expect(liveBullets(s)).toBe(0);
    expect(s.gun.stats.mag).toBe(4);
  });
});

describe("action", () => {
  test("Gatling Crank spins up: full spin fires several times as fast as the first half second", () => {
    const s = arena(); equip(s, "gatling");
    const fires: number[] = [];
    hold(s, 150, (t) => { const b = seen(Ev.Fire); void b; fires[t] = seen(Ev.Fire); });
    const early = fires[30]!, late = fires[149]! - fires[119]!;
    expect(late).toBeGreaterThan(early * 3);
    expect(partMem(s.gun, "gatling")[0]).toBeCloseTo(1, 2);
  });

  test("Ripper: a click rips six rounds that sweep across a fan, then nothing", () => {
    const s = arena(); equip(s, "ripper");
    const angles: number[] = [];
    for (let t = 0; t < 40; t++) {
      if (t === 0) { s.input.fire = true; s.input.firePressed = true; } else s.input.fire = false;
      tick(s);
      for (const i of fresh(s)) angles.push(Math.atan2(s.bullets.vy[i]!, s.bullets.vx[i]!));
    }
    expect(angles.length).toBe(cg.ripperBurst);
    expect(Math.max(...angles) - Math.min(...angles)).toBeGreaterThan(cg.ripperSweep * 4);
    expect(angles[5]! - angles[0]!).toBeGreaterThan(0);
  });

  test("Capacitor Coil: a tap does 60%; a full charge is a rail at five times through the line", () => {
    const s = arena(); equip(s, "capacitor");
    const a = enemy(s, 12, 16);
    click(s, 10);
    expect(lost(s, a)).toBeCloseTo(base.damage * cg.capTap, 3);
    const s2 = arena(); equip(s2, "capacitor");
    const line = [12, 15, 19].map((x) => enemy(s2, x, 16));
    s2.input.fire = true;
    ticks(s2, Math.ceil(cg.capCharge / DT) + 4);
    s2.input.fire = false; s2.input.fireReleased = true;
    resetEvents();
    tick(s2);
    expect(seen(Ev.Beam)).toBe(1);
    for (const e of line) expect(lost(s2, e)).toBeCloseTo(base.damage * cg.capMult, 2);
  });

  test("Drumfire fires itself on the beat; every fourth beat rings twelve rounds round you; a click alone does nothing", () => {
    const s = arena(); equip(s, "drumfire");
    click(s, 2);
    expect(seen(Ev.Fire)).toBe(0);
    let most = 0;
    hold(s, Math.ceil((cg.drumBeat * 4.5) / DT), () => { most = Math.max(most, liveBullets(s)); });
    expect(seen(Ev.Fire)).toBe(5); // four beats and one ring
    expect(most).toBeGreaterThanOrEqual(cg.drumNova);
  });

  test("Overdrive Boiler: heat builds to overdrive (faster, piercing), then it vents a nova and locks", () => {
    const s = arena(); equip(s, "overdrive");
    let wentOver = false, heatSeen = 0, mostBullets = 0;
    const shotsToHeat = Math.ceil(1 / cg.odHeatPerShot);
    hold(s, Math.ceil((shotsToHeat * base.interval + cg.odTime) / DT) + 60, () => {
      if (partMem(s.gun, "overdrive")[1]! > 0) wentOver = true;
      heatSeen = Math.max(heatSeen, s.gun.heat);
      mostBullets = Math.max(mostBullets, liveBullets(s));
    });
    expect(heatSeen).toBeGreaterThan(0.9);
    expect(wentOver).toBe(true);
    expect(seen(Ev.Nova)).toBeGreaterThanOrEqual(1);
    expect(seen(Ev.ReloadStart)).toBeGreaterThanOrEqual(1);
    expect(mostBullets).toBeGreaterThanOrEqual(cg.odNova);
  });
});

describe("magazine", () => {
  test("Grenade Mag lobs the old magazine at the cursor on reload; more rounds left, bigger blast", () => {
    const radius = (left: number): number => {
      const s = arena(); equip(s, "thrown-mag");
      expect(s.gun.stats.mag).toBe(6);
      aim(s, 14, 16);
      const near = enemy(s, 14, 16);
      while (s.gun.ammo > Math.max(1, left)) click(s, Math.ceil(base.interval / DT));
      ticks(s, 60);
      clearPool(s.bullets); clearPool(s.zones);
      s.enemies.hp[near] = 1000;
      resetEvents();
      if (left > 0) { s.input.reload = true; tick(s); }
      else click(s);
      const b = s.bullets;
      let lob = -1;
      for (let i = 0; i < b.n; i++) if (b.flags[i]! & BF.Lob) lob = i;
      expect(lob).toBeGreaterThanOrEqual(0);
      expect(zonesOf(s, ZoneKind.Tell).length).toBe(1);   // a brass ring where it lands
      const r = b.aux[lob]!;
      ticks(s, 40);
      expect(seen(Ev.Blast)).toBe(1);
      expect(lost(s, near)).toBeGreaterThan(base.damage * cg.thrownDmg0 * 0.9);
      return r;
    };
    expect(radius(4)).toBeGreaterThan(radius(0) + 1);
  });

  test("Kettle Drum: a reload looses a ring of sixteen rounds; reloads take longer", () => {
    const s = arena(); equip(s, "nova-mag");
    s.player.x = 24; aim(s, 34, 16);
    const ring = [0, 1, 2, 3].map((k) => enemy(s, 24 + Math.cos(k * Math.PI / 2) * 3, 16 + Math.sin(k * Math.PI / 2) * 3));
    s.gun.ammo = 3;
    resetEvents();
    s.input.reload = true; tick(s);
    expect(liveBullets(s)).toBe(cg.novaMagRing);
    ticks(s, 20);
    expect(ring.every((e) => lost(s, e) > 0)).toBe(true);
    expect(s.gun.stats.reload).toBeCloseTo(base.reload * cg.novaMagReload, 4);
  });

  test("Leyden Jar: each round fired is a bolt on reload that chains on", () => {
    const s = arena(); equip(s, "leyden-jar");
    const crowd = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => enemy(s, 11 + (k % 4) * 1.5, 13 + Math.floor(k / 4) * 6));
    aim(s, 8, 2);
    for (let k = 0; k < 5; k++) click(s, Math.ceil(base.interval / DT) + 1);
    resetEvents();
    s.input.reload = true; tick(s);
    expect(seen(Ev.Arc)).toBeGreaterThanOrEqual(5);
    expect(crowd.filter((e) => s.enemies.shock[e]! > 0 || s.enemies.dead[e]).length).toBeGreaterThanOrEqual(5);
  });

  test("Frost Purge: a reload freezes everything within four tiles solid; slow walking while it runs", () => {
    const s = arena(); equip(s, "frost-purge");
    s.player.x = 24;
    const near1 = enemy(s, 26, 16), near2 = enemy(s, 24, 19), far = enemy(s, 30, 16);
    s.gun.ammo = 3;
    s.input.reload = true; tick(s);
    expect(s.enemies.pose[near1]).toBe(Pose.Frozen);
    expect(s.enemies.pose[near2]).toBe(Pose.Frozen);
    expect(s.enemies.pose[far]).not.toBe(Pose.Frozen);
    expect(seen(Ev.Nova)).toBe(1);
    expect(gunX(s.gun).reloadMove).toBe(cg.frostMove);
  });

  test("Salvo Magazine: a reload launches a homing rocket for each round spent, and they burst", () => {
    const s = arena(); equip(s, "salvo-mag");
    const targets = [enemy(s, 18, 10), enemy(s, 18, 22), enemy(s, 22, 16)];
    aim(s, 8, 2);
    for (let k = 0; k < 5; k++) click(s, Math.ceil(base.interval / DT) + 1);
    clearPool(s.bullets);
    resetEvents();
    s.input.reload = true; tick(s);
    expect(withLook(s, BulletLook.Missile).length).toBe(5);
    ticks(s, 150);
    expect(seen(Ev.Blast)).toBeGreaterThanOrEqual(3);
    expect(targets.filter((e) => lost(s, e) > 0).length).toBeGreaterThanOrEqual(2);
  });
});

describe("round", () => {
  test("Cinder Rounds burn; a burning enemy that dies lights its neighbours", () => {
    const s = arena(); equip(s, "cinder-rounds");
    const a = enemy(s, 12, 16, 9), b = enemy(s, 12.8, 16.6);
    click(s, 10);
    expect(s.enemies.burn[a]).toBeGreaterThan(0);
    ticks(s, 120);
    expect(s.enemies.dead[a] === 1 || s.enemies.n === 1).toBe(true);
    const bi = s.enemies.n === 1 ? 0 : b;
    expect(s.enemies.burn[bi]! + lost(s, bi)).toBeGreaterThan(0);
  });

  test("Rime Rounds: four stacks freeze; the frozen shatter into chilling shards", () => {
    const s = arena(); equip(s, "rime-rounds");
    const e = enemy(s, 12, 16, 45);
    for (let k = 0; k < 4; k++) click(s, 14);
    expect(s.enemies.chill[e]).toBeGreaterThanOrEqual(cg.chillStacksToFreeze);
    expect(s.enemies.pose[e]).toBe(Pose.Frozen);
    s.enemies.hp[e] = 1;
    clearPool(s.bullets);
    click(s, 10);
    let shards = 0;
    for (let i = 0; i < s.bullets.n; i++) if (s.bullets.element[i] === Element.Chill && s.bullets.flags[i]! & BF.Child) shards++;
    expect(shards).toBeGreaterThanOrEqual(cg.shardCount - 1);
  });

  test("Seedshot: a hit makes 3 children that carry the parent's element and the sight's homing", () => {
    const s = arena(); equip(s, "seedshot", "seeker-lens");
    s.gun.stats.element = Element.Burn;
    enemy(s, 12, 16);
    click(s, 12);
    const b = s.bullets;
    const kids: number[] = [];
    for (let i = 0; i < b.n; i++) if (!b.dead[i] && b.flags[i]! & BF.Child) kids.push(i);
    expect(kids.length).toBe(3);
    for (const k of kids) {
      expect(b.element[k]).toBe(Element.Burn);
      expect(b.flags[k]! & BF.Homing).toBeTruthy();
      expect(b.dmg[k]).toBeCloseTo(s.gun.stats.damage * cg.seedDmg, 3);
    }
  });

  test("Cluster Rounds: where a bullet stops it scatters four bomblets that each go off", () => {
    const s = arena(); equip(s, "cluster-rounds");
    const a = enemy(s, 12, 16), ring = [enemy(s, 13.2, 16), enemy(s, 12, 17.3), enemy(s, 12, 14.7)];
    click(s, 9);
    expect(withLook(s, BulletLook.Bomblet).length).toBe(cg.clusterCount);
    ticks(s, 40);
    expect(seen(Ev.Blast)).toBe(cg.clusterCount);
    expect(lost(s, a)).toBeGreaterThan(0);
    expect(ring.filter((e) => lost(s, e) > 0).length).toBeGreaterThanOrEqual(2);
  });

  test("Singularity Rounds: a stopped bullet opens a singularity that drags the horde in, then bursts", () => {
    const s = arena(); equip(s, "singularity-rounds");
    const a = enemy(s, 14, 16), b = enemy(s, 14, 18), c = enemy(s, 15.8, 15);
    click(s, 15);
    const v = zonesOf(s, ZoneKind.Vortex);
    expect(v.length).toBe(1);
    const vx = s.zones.x[v[0]!]!, vy = s.zones.y[v[0]!]!;
    tick(s);
    for (const e of [b, c]) {
      const toward = (vx - s.enemies.x[e]!) * s.enemies.kx[e]! + (vy - s.enemies.y[e]!) * s.enemies.ky[e]!;
      expect(toward).toBeGreaterThan(0);
    }
    const before = lost(s, a);
    resetEvents();
    ticks(s, Math.ceil(cg.singTime / DT) + 2);
    expect(seen(Ev.Blast)).toBe(1);
    expect(lost(s, a)).toBeGreaterThan(before);
  });
});

describe("muzzle", () => {
  test("Concussion Bell: a shockwave cone hurls back, staggers and hurts what is close in front; not behind", () => {
    const s = arena(); equip(s, "concussion");
    s.player.x = 24; aim(s, 34, 16);
    const front = enemy(s, 26, 16.5), behind = enemy(s, 22, 16);
    click(s);
    expect(seen(Ev.Cone)).toBe(1);
    expect(s.enemies.kx[front]).toBeGreaterThan(8);
    expect(s.enemies.stun[front]).toBeGreaterThan(0);
    expect(lost(s, front)).toBeGreaterThan(0);
    expect(lost(s, behind)).toBe(0);
    expect(s.player.kickX).toBeLessThan(0);
  });

  test("Blast Cap: a stopping bullet blasts, hurting what's near; a blast at your feet hurts you", () => {
    const s = arena(); equip(s, "blast-cap");
    s.player.x = 40; aim(s, 50, 16);
    const e = enemy(s, 46, 17);
    click(s, 30);
    expect(seen(Ev.Blast)).toBe(1);
    expect(lost(s, e)).toBeGreaterThan(0);
    expect(s.player.hp).toBe(s.player.maxHp);
    const s2 = arena(); equip(s2, "blast-cap");
    s2.player.x = 45.8; aim(s2, 50, 16);
    click(s2, 10);
    expect(s2.player.hp).toBe(s2.player.maxHp - 1);
  });

  test("Flamer Nozzle: every shot roars out a cone of flame that sets alight what it licks", () => {
    const s = arena(); equip(s, "flamer");
    const left = enemy(s, 10.5, 15.2), right = enemy(s, 10.5, 16.8);
    click(s);
    expect(withLook(s, BulletLook.Flame).length).toBe(cg.flameCount);
    ticks(s, 20);
    expect(s.enemies.burn[left]).toBeGreaterThan(0);
    expect(s.enemies.burn[right]).toBeGreaterThan(0);
  });

  test("Tesla Coil: a bolt from the muzzle chains through five, shocking each, none of them on the bullet's line", () => {
    const s = arena(); equip(s, "tesla-coil");
    const chainOf = [enemy(s, 12, 19), enemy(s, 14, 21), enemy(s, 16, 22), enemy(s, 18, 23), enemy(s, 20, 24)];
    click(s);
    expect(seen(Ev.Arc)).toBe(5);
    for (const e of chainOf) {
      expect(lost(s, e)).toBeCloseTo(base.damage * cg.coilDmg, 3);
      expect(s.enemies.shock[e]).toBeGreaterThan(0);
    }
  });

  test("Siege Mortar: every third shot lobs a shell at the cursor that flies over everything and lands in a huge blast", () => {
    const s = arena(); equip(s, "mortar");
    aim(s, 18, 16);
    const between = enemy(s, 12, 16.9), target = enemy(s, 18, 16), aside = enemy(s, 18, 18.2);
    for (let k = 0; k < 2; k++) click(s, Math.ceil(base.interval / DT) + 1);
    expect(withLook(s, BulletLook.Shell).length).toBe(0);
    click(s);
    expect(withLook(s, BulletLook.Shell).length).toBe(1);
    expect(zonesOf(s, ZoneKind.Tell).length).toBe(1);
    resetEvents();
    ticks(s, Math.ceil(cg.mortarFlight / DT) + 2);
    expect(seen(Ev.Blast)).toBeGreaterThanOrEqual(1);
    expect(lost(s, target)).toBeGreaterThan(base.damage * cg.mortarDmg * 0.9);
    expect(lost(s, aside)).toBeGreaterThan(0);
    expect(lost(s, between)).toBe(0);
  });
});

describe("sight", () => {
  test("Seeker Lens bends a bullet into an enemy off the line (the pistol misses it)", () => {
    for (const [ids, want] of [[["seeker-lens"], true], [[], false]] as const) {
      const s = arena(); equip(s, ...ids);
      const e = enemy(s, 15, 18.6);
      click(s, 60);
      expect(lost(s, e) > 0).toBe(want);
    }
  });

  test("Soot Painter paints the three nearest the cursor: +50% to them, -15% to others; paint passes on at death", () => {
    const s = arena(); equip(s, "soot-mark");
    const a = enemy(s, 14, 16), b = enemy(s, 14, 17.5), c = enemy(s, 15.5, 16), d = enemy(s, 14, 19.3);
    aim(s, 14, 16);
    ticks(s, Math.ceil(cg.sootEvery / DT) + 1);
    expect([a, b, c].every((e) => s.enemies.mark[e]! > 0)).toBe(true);
    expect(s.enemies.mark[d]).toBe(0);
    click(s, 24);
    expect(lost(s, a)).toBeCloseTo(base.damage * (1 + cg.markBonus), 3);
    const s2 = arena(); equip(s2, "soot-mark");
    const e = enemy(s2, 14, 16);
    aim(s2, 24, 16);
    click(s2, 24);
    expect(lost(s2, e)).toBeCloseTo(base.damage * cg.sootUnmarked, 3);
  });

  test("Lock-on Pod: sweeping the cursor locks up to four; every fifth shot is a rocket at each lock", () => {
    const s = arena(); equip(s, "lock-on");
    const crowd = [0, 1, 2, 3, 4, 5].map((k) => enemy(s, 14 + k * 1.2, 11 + k * 2));
    for (let k = 0; k < 6; k++) { aim(s, s.enemies.x[crowd[k]!]!, s.enemies.y[crowd[k]!]!); ticks(s, 14); }
    expect(crowd.filter((e) => s.enemies.mark[e]! > 0).length).toBe(cg.lockMax);
    aim(s, 8, 2);
    for (let k = 0; k < cg.lockEvery - 1; k++) click(s, Math.ceil(base.interval / DT) + 1);
    expect(withLook(s, BulletLook.Missile).length).toBe(0);
    click(s);
    expect(withLook(s, BulletLook.Missile).length).toBe(cg.lockMax);
    resetEvents();
    ticks(s, 120);
    expect(seen(Ev.Blast)).toBeGreaterThanOrEqual(3);
  });

  test("Strike Caller: firing calls a strike on the cursor: a brass ring, then a lance from the sky, then fire", () => {
    const s = arena(); equip(s, "strike-caller");
    const e = enemy(s, 30, 10), side = enemy(s, 31.2, 10.5);
    aim(s, 30, 10.4);
    hold(s, Math.ceil(cg.strikeEvery / DT) + 1);
    const z = zonesOf(s, ZoneKind.Strike);
    expect(z.length).toBe(1);
    expect(s.zones.x[z[0]!]).toBeCloseTo(30, 3);
    resetEvents();
    ticks(s, Math.ceil(cg.strikeDelay / DT) + 2);
    expect(seen(Ev.Arc)).toBeGreaterThanOrEqual(2);
    expect(lost(s, e)).toBeGreaterThan(base.damage * cg.strikeDmg * 0.9);
    expect(lost(s, side)).toBeGreaterThan(0);
    expect(zonesOf(s, ZoneKind.Fire).length).toBe(1);
  });

  test("Executioner's Leaf: a hit kills under a quarter and the executed burst into six shards; above three quarters, half", () => {
    const s = arena(); equip(s, "executioners-leaf");
    const e = enemy(s, 12, 16, 100);
    s.enemies.hp[e] = 20;
    click(s, 9);
    expect(s.enemies.n === 0 || s.enemies.dead[e] === 1).toBe(true);
    expect(withLook(s, BulletLook.Shard).length).toBe(cg.executeShards);
    const s2 = arena(); equip(s2, "executioners-leaf");
    const f = enemy(s2, 12, 16, 100);
    click(s2, 10);
    expect(lost(s2, f)).toBeCloseTo(base.damage * 0.5, 3);
  });
});

describe("grip", () => {
  test("Cinder Heels: a dash leaves a trail of burning ground", () => {
    const s = arena(); equip(s, "cinder-heels");
    dash(s);
    const fires = zonesOf(s, ZoneKind.Fire);
    expect(fires.length).toBeGreaterThanOrEqual(4);
    const xs = fires.map((z) => s.zones.x[z]!);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(2.5);
  });

  test("Thunder Stomp: the dash lands in a shockwave that hurls back, stuns and hurts", () => {
    const s = arena(); equip(s, "thunder-stomp");
    const e = enemy(s, 13.2, 17.5);
    dash(s, 1, 0, 30);
    expect(seen(Ev.Nova)).toBe(1);
    expect(lost(s, e)).toBeGreaterThan(0);
    expect(s.enemies.stun[e]! > 0 || s.enemies.ky[e]! > 0).toBe(true);
  });

  test("Blink Coil: the dash is an instant blink five tiles on, with lightning down the line", () => {
    const s = arena(); equip(s, "blink-coil");
    const on = [enemy(s, 10, 16), enemy(s, 12, 16.4)], off = enemy(s, 10, 19);
    s.input.moveX = 1; s.input.dash = true;
    tick(s);
    expect(s.player.x).toBeCloseTo(8 + cg.blinkDist, 0);
    expect(seen(Ev.Arc)).toBeGreaterThanOrEqual(1);
    for (const e of on) { expect(lost(s, e)).toBeGreaterThan(0); expect(s.enemies.shock[e]).toBeGreaterThan(0); }
    expect(lost(s, off)).toBe(0);
  });

  test("Mine Spurs: a dash scatters three shock mines; one touched goes off", () => {
    const s = arena(); equip(s, "mine-spurs");
    s.player.x = 20;
    dash(s);
    const mines = withLook(s, BulletLook.Mine);
    expect(mines.length).toBe(cg.mineCount);
    const e = enemy(s, s.bullets.x[mines[1]!]!, s.bullets.y[mines[1]!]!);
    resetEvents();
    ticks(s, 3);
    expect(seen(Ev.Blast)).toBeGreaterThanOrEqual(1);
    expect(lost(s, e)).toBeGreaterThan(0);
  });

  test("Storm Step: every dash rings twelve rounds out, and comes back twice as fast", () => {
    const s = arena(); equip(s, "storm-step");
    s.input.moveX = 1; s.input.dash = true;
    tick(s);
    expect(liveBullets(s)).toBe(cg.stormRing);
    expect(s.gun.stats.dashCdMult).toBeCloseTo(cg.stormCd, 4);
  });
});

describe("charm", () => {
  test("Orbit Saws: two saws circle you and grind what they touch", () => {
    const s = arena(); equip(s, "orbit-saws");
    s.player.x = 24;
    const e = enemy(s, 24 + cg.sawOrbitR, 16);
    ticks(s, 90);
    expect(withLook(s, BulletLook.Saw).length).toBe(cg.sawOrbitN);
    expect(lost(s, e)).toBeGreaterThan(base.damage * cg.sawOrbitDmg * 1.5);
  });

  test("Tesla Halo: lightning leaps from you to the nearest enemies on its own", () => {
    const s = arena(); equip(s, "tesla-halo");
    const a = enemy(s, 11, 16), b = enemy(s, 8, 19), far = enemy(s, 20, 16);
    ticks(s, Math.ceil(cg.haloEvery / DT) + 2);
    expect(seen(Ev.Arc)).toBeGreaterThanOrEqual(2);
    expect(lost(s, a)).toBeGreaterThan(0);
    expect(lost(s, b)).toBeGreaterThan(0);
    expect(lost(s, far)).toBe(0);
    expect(s.gun.stats.maxHp).toBe(base.maxHp - 1);
  });

  test("Clockwork Drone: it hovers by you and fires your rounds at the nearest enemy while you don't", () => {
    const s = arena(); equip(s, "drone");
    const e = enemy(s, 14, 17);
    ticks(s, 60);
    expect(withLook(s, BulletLook.Drone).length).toBe(1);
    expect(seen(Ev.Fire)).toBeGreaterThanOrEqual(2);
    expect(lost(s, e)).toBeGreaterThan(0);
  });

  test("Brass Hive: a kill lets loose a bee that hunts another enemy", () => {
    const s = arena(); equip(s, "hive");
    enemy(s, 12, 16, 1);
    const other = s.enemies.uid[enemy(s, 15, 22)]!;
    click(s, 9);
    expect(withLook(s, BulletLook.Bee).length).toBe(1);
    ticks(s, 120);
    expect(lost(s, row(s, other))).toBeGreaterThan(0);
  });

  test("Second Hand: its ghost circles you and repeats every shot 0.4 s later at half damage", () => {
    const s = arena(); equip(s, "second-hand");
    resetEvents();
    click(s);
    const own = s.bullets.dmg[fresh(s)[0]!]!;
    expect(own).toBeCloseTo(base.damage * cg.secondOwn, 4);
    expect(withLook(s, BulletLook.Ghost).length).toBe(1);
    ticks(s, Math.round(cg.secondDelay / DT) + 1);
    expect(seen(Ev.Fire)).toBe(2);
    expect(s.gun.ammo).toBe(7);
  });
});

// ───────────────────────── combinations: the reactions are reachable now ─────────────────────────

describe("combinations", () => {
  test("steam: Cinder Rounds set the horde alight, Frost Purge's reload quenches it in steam bursts", () => {
    const s = arena(); equip(s, "cinder-rounds", "frost-purge");
    s.player.x = 24;
    const a = enemy(s, 26, 16), bystander = enemy(s, 26.5, 17.5);
    s.enemies.burn[a] = 2;
    resetEvents();
    s.gun.ammo = 3; s.input.reload = true; tick(s); tick(s);
    expect(statuses.some((x) => x.el === Element.Chill && x.reaction === 1)).toBe(true);
    expect(s.enemies.burn[a]).toBe(0);
    expect(lost(s, bystander)).toBeGreaterThanOrEqual(cg.steamDmg);
  });

  test("conductive frost: Rime Rounds freeze, and the Tesla Coil's bolt jumps twice as far off the frozen", () => {
    const s = arena(); equip(s, "rime-rounds", "tesla-coil");
    const a = enemy(s, 12, 16), far = enemy(s, 12, 16 + cg.coilJump * 1.6);
    s.enemies.chill[a] = cg.chillStacksToFreeze + 1;
    click(s, 2);
    expect(lost(s, far)).toBeGreaterThan(0);
  });

  test("the wire: Thunder Rail + Seedshot + Tesla Coil: the rail splits at every body and the coil arcs", () => {
    const s = arena(); equip(s, "thunder-rail", "seedshot", "tesla-coil");
    const line = [12, 14, 16, 18, 20, 22].map((x) => enemy(s, x, 16));
    const id = lastShotId() + 1;
    click(s, 30);
    expect(line.every((e) => lost(s, e) > 0)).toBe(true);
    expect(childrenOfShotId(id)).toBeGreaterThan(0);
    expect(childrenOfShotId(id)).toBeLessThanOrEqual(cg.maxChildrenPerShot);
    expect(seen(Ev.Arc)).toBeGreaterThanOrEqual(1);
  });

  test("a rail carries the round: Thunder Rail + Cinder Rounds sets the whole line burning", () => {
    const s = arena(); equip(s, "thunder-rail", "cinder-rounds");
    const line = [12, 16, 22].map((x) => enemy(s, x, 16));
    click(s);
    for (const e of line) expect(s.enemies.burn[e]).toBeGreaterThan(0);
  });

  test("a nova carries the round: Storm Step's ring of Rime Rounds chills all round", () => {
    const s = arena(); equip(s, "storm-step", "rime-rounds");
    s.player.x = 24; aim(s, 34, 16);
    const ring = [0, 1, 2].map((k) => enemy(s, 24 + Math.cos(k * Math.PI * 2 / 3) * 2.5, 16 + Math.sin(k * Math.PI * 2 / 3) * 2.5));
    s.input.dash = true; s.input.moveX = 0; tick(s);
    ticks(s, 15);
    for (const e of ring) expect(s.enemies.chill[e]).toBeGreaterThan(0);
  });

  test("paint and crits: a full Capacitor charge is a crit, and a crit on a painted enemy spreads the paint", () => {
    const s = arena(); equip(s, "capacitor", "soot-mark");
    const a = enemy(s, 14, 16), b = enemy(s, 15, 18.5), c = enemy(s, 13, 18.6);
    aim(s, 14, 16);
    s.input.fire = true;
    ticks(s, Math.ceil(cg.capCharge / DT) + 4, undefined, () => { s.enemies.mark[b] = 0; s.enemies.mark[c] = 0; });
    s.input.fire = false; s.input.fireReleased = true;
    tick(s);
    expect(lost(s, a)).toBeGreaterThan(0);
    expect(s.enemies.mark[b]! > 0 || s.enemies.mark[c]! > 0).toBe(true);
  });

  test("chill and lightning: Rime Rounds + Leyden Jar both land on one body", () => {
    const s = arena(); equip(s, "rime-rounds", "leyden-jar");
    const e = enemy(s, 12, 16);
    for (let k = 0; k < 3; k++) click(s, Math.ceil(base.interval / DT) + 1);
    s.input.reload = true; tick(s);
    expect(s.enemies.chill[e]).toBeGreaterThan(0);
    expect(s.enemies.shock[e]).toBeGreaterThan(0);
  });

  test("a child of a child stops splitting (generation cap), and a cluster of seeds stays under the child cap", () => {
    const s = arena(); equip(s, "seedshot", "buckmaw");
    for (let k = 0; k < 12; k++) enemy(s, 11 + (k % 4), 14 + Math.floor(k / 4) * 2);
    const id = lastShotId() + 1;
    click(s, 60);
    expect(childrenOfShotId(id)).toBeLessThanOrEqual(cg.maxChildrenPerShot);
    for (let i = 0; i < s.bullets.n; i++) expect(s.bullets.gen[i]!).toBeLessThanOrEqual(cg.maxGen);
  });

  test("Blast Cap + Seedshot: every child carries the blast", () => {
    const s = arena(); equip(s, "seedshot", "blast-cap");
    enemy(s, 12, 16);
    resetEvents();
    click(s, 60);
    expect(seen(Ev.Blast)).toBeGreaterThanOrEqual(4);
  });
});

// ───────────────────────── hallmarks ─────────────────────────

describe("hallmarks", () => {
  const sets: [string, string[], string][] = [
    ["storm-front", ["thunder-rail", "tesla-coil"], "flamer"],
    ["event-horizon", ["singularity-rounds", "mortar"], "blast-cap"],
    ["sawstorm", ["saw-launcher", "orbit-saws"], "drone"],
    ["steam-engine", ["flamer", "rime-rounds"], "cinder-rounds"],
    ["thunderdome", ["tesla-halo", "thunder-stomp"], "cinder-heels"],
    ["hive-mind", ["hive", "soot-mark"], "seeker-lens"],
    ["overclock", ["overdrive", "tesla-coil"], "gatling"],
  ];
  test("every hallmark is tested here", () => {
    expect(sets.map((x) => x[0]).sort()).toEqual(HALLMARKS.map((h) => h.id).sort());
  });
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

  test("Storm Front: every body a rail pierces throws lightning to its neighbours", () => {
    const count = (ids: string[]): number => {
      const s = arena(); equip(s, ...ids);
      for (const x of [12, 16, 20]) { enemy(s, x, 16); enemy(s, x, 18); enemy(s, x, 14); }
      aim(s, 40, 16);
      click(s);
      return seen(Ev.Arc);
    };
    expect(count(["thunder-rail", "tesla-coil"])).toBeGreaterThanOrEqual(count(["thunder-rail", "flamer"]) + 4);
  });

  test("Event Horizon: a mortar shell opens a singularity three times the size, that bursts for triple", () => {
    const s = arena(); equip(s, "singularity-rounds", "mortar");
    aim(s, 20, 16);
    const far = enemy(s, 20 + cg.singR * 2.2, 16);
    for (let k = 0; k < 3; k++) click(s, Math.ceil(base.interval / DT) + 1);
    clearPool(s.zones);
    ticks(s, Math.ceil(cg.mortarFlight / DT) + 2);
    let big = -1;
    for (const z of zonesOf(s, ZoneKind.Vortex)) if (s.zones.r[z]! > cg.singR * 2) big = z;
    expect(big).toBeGreaterThanOrEqual(0);
    tick(s);
    expect(s.enemies.kx[far]).toBeLessThan(0);
  });

  test("Sawstorm: a fired saw that runs out joins your orbit for a while", () => {
    const s = arena(); equip(s, "saw-launcher", "orbit-saws");
    s.player.x = 24;
    click(s, Math.ceil((base.range * cg.sawRange) / (base.bulletSpeed * cg.sawSpeed) / DT) + 5);
    expect(countOrbit(s, Orbit.TempSaw)).toBe(1);
    ticks(s, Math.ceil(cg.tempSawLife / DT) + 2);
    expect(countOrbit(s, Orbit.TempSaw)).toBe(0);
  });

  test("Steam Engine: steam bursts are twice the size", () => {
    const s = arena(); equip(s, "flamer", "rime-rounds");
    const a = enemy(s, 12, 16), far = enemy(s, 12, 16 + cg.steamR * 1.6);
    s.enemies.burn[a] = 2;
    aim(s, 12, 16);
    click(s, 10);
    expect(lost(s, far)).toBeGreaterThan(0);
  });

  test("Thunderdome: every stomp is a ring of lightning to everything within five tiles", () => {
    const s = arena(); equip(s, "tesla-halo", "thunder-stomp");
    s.player.x = 20;
    const ring = [0, 1, 2, 3, 4, 5].map((k) => enemy(s, 22.5 + Math.cos(k) * 4, 16 + Math.sin(k) * 4));
    dash(s, 1, 0, 2);
    resetEvents();
    ticks(s, 15);
    expect(seen(Ev.Arc)).toBeGreaterThanOrEqual(5);
    expect(ring.filter((e) => lost(s, e) > 0).length).toBeGreaterThanOrEqual(5);
  });

  test("Hive Mind: bees live twice as long and paint what they sting", () => {
    const s = arena(); equip(s, "hive", "soot-mark");
    enemy(s, 12, 16, 1);
    const other = s.enemies.uid[enemy(s, 16, 24)]!;
    click(s, 9);
    const bee = withLook(s, BulletLook.Bee)[0]!;
    expect(s.bullets.life[bee]).toBeGreaterThan(cg.beeLife * 1.5);
    ticks(s, 120);
    expect(s.enemies.mark[row(s, other)]).toBeGreaterThan(0);
  });

  test("Overclock: in overdrive the coil fires with every round", () => {
    const s = arena(); equip(s, "overdrive", "tesla-coil");
    for (let k = 0; k < 40; k++) enemy(s, 11 + (k % 8) * 1.4, 10 + Math.floor(k / 8) * 3, 1e6);
    partMem(s.gun, "overdrive")[1] = cg.odTime;
    s.gun.heat = 1;
    resetEvents();
    hold(s, 40);
    // each round chains: many more arcs than the throttled coil's one bolt per coilEvery
    expect(seen(Ev.Arc)).toBeGreaterThan((40 * DT) / cg.coilEvery * (cg.coilJumps + 1) * 1.3);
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
  test("every pair of the 40 in different slots: 300 bot ticks against 40 enemies", () => {
    let pairs = 0, worst = 0;
    for (let i = 0; i < PARTS.length; i++) {
      for (let j = i + 1; j < PARTS.length; j++) {
        const a = PARTS[i]!, b = PARTS[j]!;
        if (a.slot === b.slot) continue;
        worst = Math.max(worst, soak([a.id, b.id], 300, 40, 1000 + pairs).maxBullets);
        pairs++;
      }
    }
    expect(pairs).toBe(40 * 35 / 2);
    expect(worst).toBeLessThan(config.gun.bulletSoftCap + 1);
    console.log(`soak: ${pairs} pairs, most bullets alive at once ${worst}`);
  }, 240_000);

  test("every pair of the core 24 for longer: 600 bot ticks", () => {
    let pairs = 0;
    for (let i = 0; i < SPIKE_PARTS.length; i++) {
      for (let j = i + 1; j < SPIKE_PARTS.length; j++) {
        const a = PART_BY_ID[SPIKE_PARTS[i]!]!, b = PART_BY_ID[SPIKE_PARTS[j]!]!;
        if (a.slot === b.slot) continue;
        soak([a.id, b.id], 600, 40, 3000 + pairs);
        pairs++;
      }
    }
    expect(pairs).toBe(24 * 21 / 2);
  }, 240_000);

  test("full guns from every part: random eight-slot builds never break", () => {
    const rng = arena(77).rng.gun;
    for (let k = 0; k < 40; k++) {
      const ids: string[] = [];
      for (const slot of SLOTS) {
        const options: Part[] = PARTS.filter((p) => p.slot === slot);
        ids.push(rng.pick(options).id);
      }
      soak(ids, 400, 60, 5000 + k);
    }
  }, 240_000);

  test("the worst stacked guns' simulation cost with 300 enemies around the player", () => {
    const worstGuns = [
      ["buckmaw", "gatling", "nova-mag", "cluster-rounds", "flamer", "lock-on", "storm-step", "drone"],
      ["thunder-rail", "drumfire", "leyden-jar", "seedshot", "tesla-coil", "strike-caller", "mine-spurs", "tesla-halo"],
      ["saw-launcher", "overdrive", "salvo-mag", "singularity-rounds", "mortar", "executioners-leaf", "cinder-heels", "hive"],
      ["rocket-rack", "ripper", "frost-purge", "cinder-rounds", "concussion", "soot-mark", "blink-coil", "second-hand"],
      ["hookbore", "capacitor", "thrown-mag", "rime-rounds", "tesla-coil", "seeker-lens", "thunder-stomp", "orbit-saws"],
      ["buckmaw", "drumfire", "salvo-mag", "cluster-rounds", "tesla-coil", "lock-on", "storm-step", "second-hand"],
      ["buckmaw", "gatling", "nova-mag", "seedshot", "tesla-coil", "seeker-lens", "storm-step", "second-hand"],
    ];
    for (const ids of worstGuns) {
      const s = arena(9);
      equip(s, ...ids);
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
        s.input.fire = (t % 90) < 80;
        if (t % 90 === 85) s.input.fireReleased = true;
        if (t % 120 === 60) s.input.reload = true;
        if (t % 100 === 30) { s.input.dash = true; s.input.moveX = t % 200 < 100 ? 1 : -1; }
        const a = performance.now();
        tick(s, { ai: true });
        const ms = performance.now() - a;
        s.input.moveX = 0;
        if (t >= 60) { total += ms; n++; worst = Math.max(worst, ms); }
        maxB = Math.max(maxB, s.bullets.n);
        p.x = 24; p.y = 16;
      }
      const mean = total / n;
      console.log(`${ids.join("+")}: ${mean.toFixed(3)} ms/tick mean, ${worst.toFixed(2)} ms worst, up to ${maxB} bullets, 300 enemies`);
      expect(mean).toBeLessThan(4);
    }
  }, 120_000);
});
