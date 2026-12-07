// Workstream C acceptance (docs/spike-plan.md, "C. Enemies, the horde, collisions").
import { describe, expect, test } from "bun:test";
import { createRng } from "../src/core/rng";
import { compact } from "../src/core/pools";
import { EnemyKind, Pose, Tile, ZoneKind, type Room, type SimState } from "../src/core/types";
import { config } from "../src/config";
import { aliveCount, damageEnemy, nearestEnemy, queryEnemies, spawnEnemy } from "../src/sim/enemies/api";
import { rebuildHash } from "../src/sim/enemies/spatial";
import { spawnWave } from "../src/sim/enemies/spawner";
import { updateEnemies } from "../src/sim/enemies/update";
import { updateZones } from "../src/sim/enemies/zones";
import { isSolid, refreshSolid } from "../src/sim/floor/tiles";
import { createSimState } from "../src/sim/state";
import { DT } from "./helpers";

/** A walled w×h room; `pillar` = [x0, y0, x1, y1] tiles made wall (inclusive). The player is god at (px, py). */
function arena(w: number, h: number, px: number, py: number, pillar?: [number, number, number, number]): SimState {
  const s = createSimState(11);
  const f = s.floor;
  f.w = w; f.h = h; f.depth = 1;
  f.tiles = new Uint8Array(w * h);
  f.solid = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
      const inPillar = pillar && x >= pillar[0] && x <= pillar[2] && y >= pillar[1] && y <= pillar[3];
      f.tiles[y * w + x] = edge || inPillar ? Tile.Wall : Tile.Floor;
    }
  const vents = [{ x: w - 6, y: 4 }, { x: w - 6, y: h - 5 }, { x: w >> 1, y: 4 }];
  for (const v of vents) f.tiles[v.y * w + v.x] = Tile.Vent;
  const room: Room = {
    id: 0, kind: "horde", state: "active", x: 0, y: 0, w, h, cx: w >> 1, cy: h >> 1,
    doors: [], vents, budget: 0, waves: 1, wave: 1, onPath: true,
  };
  f.rooms = [room];
  f.doors = [];
  refreshSolid(f);
  s.player.x = px; s.player.y = py;
  s.god = true;
  return s;
}

/** The enemy half of a tick: what step.ts runs for C, plus compaction. */
function tick(s: SimState): void {
  s.events.n = 0;
  updateEnemies(s, DT);
  updateZones(s, DT);
  compact(s.enemies);
  compact(s.zones);
  s.tick++;
  s.time += DT;
}

describe("spatial hash", () => {
  test("queryEnemies matches brute force over 1,000 random queries, 300 enemies", () => {
    const s = arena(64, 48, 32, 24);
    const rng = createRng(5);
    for (let i = 0; i < 300; i++) {
      const e = spawnEnemy(s, rng.int(4), rng.range(1, 63), rng.range(1, 47), rng.chance(0.1));
      if (rng.chance(0.05)) s.enemies.dead[e] = 1;   // dead rows mid-tick must be skipped
    }
    rebuildHash(s);
    const out = new Int32Array(512);
    const en = s.enemies;
    for (let q = 0; q < 1000; q++) {
      const x = rng.range(-2, 66), y = rng.range(-2, 50), r = rng.range(0, 6);
      const n = queryEnemies(s, x, y, r, out);
      const got = Array.from(out.subarray(0, n)).sort((a, b) => a - b);
      const want: number[] = [];
      for (let i = 0; i < en.n; i++) {
        if (en.dead[i]) continue;
        const dx = en.x[i]! - x, dy = en.y[i]! - y, rr = r + en.r[i]!;
        if (dx * dx + dy * dy <= rr * rr) want.push(i);
      }
      expect(got).toEqual(want);
      // nearestEnemy agrees with brute force too
      const maxR = rng.range(0, 20);
      let best = -1, bestD = maxR * maxR;
      for (let i = 0; i < en.n; i++) {
        if (en.dead[i]) continue;
        const d = (en.x[i]! - x) ** 2 + (en.y[i]! - y) ** 2;
        if (d <= bestD) { bestD = d; best = i; }
      }
      const near = nearestEnemy(s, x, y, maxR);
      if (best < 0) expect(near).toBe(-1);
      else expect((en.x[near]! - x) ** 2 + (en.y[near]! - y) ** 2).toBeCloseTo(bestD, 5);
    }
  });
});

describe("the horde moves", () => {
  test("50 Drudges route round a pillar to reach the player", () => {
    // player left, Drudges right, a tall pillar between
    const s = arena(44, 28, 5.5, 14, [20, 5, 23, 22]);
    const rng = createRng(3);
    for (let i = 0; i < 50; i++) spawnEnemy(s, EnemyKind.Drudge, rng.range(30, 40), rng.range(10, 18), false);
    const minD = new Float32Array(50).fill(1e9);
    const uidToSlot = new Map<number, number>();
    for (let i = 0; i < 50; i++) uidToSlot.set(s.enemies.uid[i]!, i);
    // 50 bodies can't all touch one player at once: "reached" = came within REACH tiles (a packed crowd's radius)
    const REACH = 5;
    let ticks = 0;
    const N = 1500;
    for (; ticks < N; ticks++) {
      tick(s);
      const en = s.enemies;
      let all = true;
      for (let i = 0; i < en.n; i++) {
        const slot = uidToSlot.get(en.uid[i]!)!;
        const d = Math.hypot(en.x[i]! - s.player.x, en.y[i]! - s.player.y);
        if (d < minD[slot]!) minD[slot] = d;
        if (minD[slot]! > REACH) all = false;
      }
      if (all) break;
    }
    console.log(`pillar: all 50 Drudges within ${REACH} tiles of the player after ${ticks} ticks`);
    expect(s.enemies.n).toBe(50);
    for (let i = 0; i < 50; i++) expect(minD[i]!).toBeLessThanOrEqual(REACH);
    for (let i = 0; i < 50; i++) expect(s.enemies.x[i]!).toBeLessThan(20);   // nobody is stuck behind the pillar
    expect(ticks).toBeLessThan(N);
  });

  test("300 enemies released on one point spread out, none overlaps > 30%, none in a wall", () => {
    const s = arena(48, 36, 40, 18);
    for (let i = 0; i < 300; i++) spawnEnemy(s, i % 5 === 0 ? EnemyKind.Skitter : EnemyKind.Drudge, 12.5, 18.5, false);
    for (let t = 0; t < 120; t++) tick(s);
    const en = s.enemies;
    expect(en.n).toBe(300);
    let worst = 0;
    for (let i = 0; i < en.n; i++) {
      for (let j = i + 1; j < en.n; j++) {
        const rr = en.r[i]! + en.r[j]!;
        const d = Math.hypot(en.x[i]! - en.x[j]!, en.y[i]! - en.y[j]!);
        worst = Math.max(worst, (rr - d) / rr);
      }
      // the centre is never in a solid tile, and the body clears every wall
      const x = en.x[i]!, y = en.y[i]!, r = en.r[i]! - 1e-3;
      expect(isSolid(s.floor, x, y)).toBe(false);
      expect(isSolid(s.floor, x - r, y) || isSolid(s.floor, x + r, y) || isSolid(s.floor, x, y - r) || isSolid(s.floor, x, y + r)).toBe(false);
    }
    console.log(`spread: worst overlap after 120 ticks ${(worst * 100).toFixed(1)}%`);
    expect(worst).toBeLessThanOrEqual(0.3);
  });
});

describe("kinds", () => {
  test("Ramhorn: line tell ≥ 0.6 s, then a charge that tramples a Drudge and ends stunned at the wall", () => {
    const s = arena(40, 20, 30, 10);
    const ram = spawnEnemy(s, EnemyKind.Ramhorn, 26, 10, false);
    const ramUid = s.enemies.uid[ram]!;
    // a Drudge in the path, just ahead of the Ramhorn; give it hp to survive so we can see the hurt
    const dr = spawnEnemy(s, EnemyKind.Drudge, 28.5, 10, false);
    const drUid = s.enemies.uid[dr]!;
    s.enemies.hp[dr] = 1000;
    s.enemies.stun[dr] = 10;   // hold it in the path
    // move the player out of the line once the tell is up, so the Ramhorn runs on into the east wall
    let tellAt = -1, fastAt = -1, stunnedAt = -1, drudgeHurt = false;
    const find = (uid: number) => { for (let i = 0; i < s.enemies.n; i++) if (s.enemies.uid[i] === uid) return i; return -1; };
    for (let t = 0; t < 240; t++) {
      tick(s);
      const z = s.zones;
      for (let i = 0; i < z.n; i++) if (z.kind[i] === ZoneKind.LineTell && tellAt < 0) tellAt = s.time;
      const r = find(ramUid);
      expect(r).toBeGreaterThanOrEqual(0);
      const speed = Math.hypot(s.enemies.vx[r]!, s.enemies.vy[r]!);
      if (speed > 6 && fastAt < 0) fastAt = s.time;
      if (tellAt >= 0 && fastAt < 0) s.player.y = 3; // step aside
      const d = find(drUid);
      if (d >= 0 && s.enemies.hp[d]! < 1000) drudgeHurt = true;
      if (fastAt >= 0 && s.enemies.stun[r]! > 0 && s.enemies.pose[r] === Pose.Stun && stunnedAt < 0) stunnedAt = s.time;
      if (stunnedAt >= 0) break;
    }
    console.log(`ramhorn: tell at ${tellAt.toFixed(2)} s, fast at ${fastAt.toFixed(2)} s (${(fastAt - tellAt).toFixed(2)} s), stunned at ${stunnedAt.toFixed(2)} s`);
    expect(tellAt).toBeGreaterThanOrEqual(0);
    expect(fastAt - tellAt).toBeGreaterThanOrEqual(0.6 - 1e-6);
    expect(drudgeHurt).toBe(true);
    expect(stunnedAt).toBeGreaterThan(fastAt);
    const r = find(ramUid);
    expect(s.enemies.x[r]!).toBeGreaterThan(37);    // it ran into the east wall
  });

  test("a Cinderpot killed among 5 Drudges damages and burns them", () => {
    const s = arena(40, 24, 4, 12);
    const pot = spawnEnemy(s, EnemyKind.Cinderpot, 25, 12, false);
    const uids: number[] = [];
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const d = spawnEnemy(s, EnemyKind.Drudge, 25 + Math.cos(a) * 1.0, 12 + Math.sin(a) * 1.0, false);
      s.enemies.hp[d] = 500;
      uids.push(s.enemies.uid[d]!);
    }
    expect(damageEnemy(s, pot, 1e6, 0, 0, -1)).toBe(true);
    // the tell must be up before any blast lands
    let sawTell = false;
    for (let i = 0; i < s.zones.n; i++) if (s.zones.kind[i] === ZoneKind.Tell) sawTell = true;
    expect(sawTell).toBe(true);
    for (let t = 0; t < 60; t++) tick(s);
    const en = s.enemies;
    let hurt = 0, burning = 0;
    for (let i = 0; i < en.n; i++) {
      if (!uids.includes(en.uid[i]!)) continue;
      if (en.hp[i]! < 500) hurt++;
      if (en.burn[i]! > 0) burning++;
    }
    expect(hurt).toBe(5);
    expect(burning).toBe(5);
  });
});

describe("spawner", () => {
  test("spawnWave(200) never exceeds maxAlive; aliveCount reaches 0 when everything is dead", () => {
    const s = arena(48, 36, 6, 18);
    s.run.depth = 3;
    const room = s.floor.rooms[0]!;
    // a room already busy: 150 bodies up, so the wave must hold some back
    for (let i = 0; i < 150; i++) spawnEnemy(s, EnemyKind.Drudge, 20 + (i % 15), 10 + Math.floor(i / 15), false);
    spawnWave(s, room, 200);
    const max = config.enemies.maxAlive;
    expect(s.enemies.n).toBeLessThanOrEqual(max);
    expect(s.enemies.n).toBe(max);
    expect(aliveCount(s)).toBeGreaterThan(s.enemies.n);  // the rest is held back
    let peak = 0, kinds = new Set<number>();
    for (let t = 0; t < 4000 && aliveCount(s) > 0; t++) {
      // kill a few every tick, as a gun would
      const en = s.enemies;
      let killed = 0;
      for (let i = 0; i < en.n && killed < 3; i++) {
        kinds.add(en.kind[i]!);
        if (en.pose[i] !== Pose.Rise && !en.dead[i]) { damageEnemy(s, i, 1e9, 0, 0, -1); killed++; }
      }
      tick(s);
      peak = Math.max(peak, s.enemies.n);
    }
    expect(peak).toBeLessThanOrEqual(max);
    expect(aliveCount(s)).toBe(0);
    expect(kinds.size).toBeGreaterThanOrEqual(3);   // depth 3: a mix, not just Drudges
  });
});

describe("timing", () => {
  test("updateEnemies with 300 alive: mean over 600 ticks ≤ 1.5 ms", () => {
    const s = arena(64, 48, 32, 24, [28, 10, 30, 16]);
    const rng = createRng(9);
    const top = () => {
      while (s.enemies.n < 300) {
        const x = rng.range(2, 62), y = rng.range(2, 46);
        if (isSolid(s.floor, x, y)) continue;
        const r = rng.next();
        spawnEnemy(s, r < 0.6 ? EnemyKind.Drudge : r < 0.9 ? EnemyKind.Skitter : r < 0.95 ? EnemyKind.Ramhorn : EnemyKind.Cinderpot, x, y, false);
      }
    };
    top();
    for (let t = 0; t < 60; t++) { tick(s); top(); }  // warm up the JIT
    let total = 0;
    for (let t = 0; t < 600; t++) {
      s.events.n = 0;
      // the player strafes so the field keeps changing
      s.player.x = 32 + Math.cos(t * 0.02) * 12; s.player.y = 24 + Math.sin(t * 0.02) * 8;
      const t0 = performance.now();
      updateEnemies(s, DT);
      total += performance.now() - t0;
      updateZones(s, DT);
      compact(s.enemies); compact(s.zones);
      s.tick++; s.time += DT;
      top();
    }
    const mean = total / 600;
    console.log(`timing: updateEnemies mean ${mean.toFixed(3)} ms at 300 enemies`);
    expect(mean).toBeLessThanOrEqual(1.5);
  });
});
