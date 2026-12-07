// Procedural floors, rooms and the climb (docs/spike-plan.md, "D").
import { describe, expect, test } from "bun:test";
import { clearPool, compact } from "../src/core/pools";
import { Ev, PickupKind, Tile, type Floor, type Room, type SimState, type Vec2 } from "../src/core/types";
import { config } from "../src/config";
import { generateFloor, lastPlan } from "../src/sim/floor/gen";
import { nextGoal } from "../src/sim/floor/nav";
import { activeRoom, updateFloor } from "../src/sim/floor/rooms";
import { GEN_NAMES, MIN_GAP } from "../src/sim/floor/roomgen";
import { moveCircle, refreshSolid, roomAt } from "../src/sim/floor/tiles";
import { createSimState } from "../src/sim/state";
import { DT, makeGame } from "./helpers";

function floorFor(seed: number, depth: number): SimState {
  const s = createSimState(seed);
  s.run.seed = seed;
  s.run.depth = depth;
  generateFloor(s, depth);
  return s;
}

/** Tiles reachable from (x, y), 4-connected. `pass(i)` says whether tile i can be walked. */
function flood(f: Floor, x: number, y: number, pass: (i: number) => boolean): Uint8Array {
  const seen = new Uint8Array(f.w * f.h);
  const start = Math.floor(y) * f.w + Math.floor(x);
  const q = [start];
  seen[start] = 1;
  while (q.length) {
    const c = q.pop()!, cx = c % f.w;
    const nb = [cx > 0 ? c - 1 : -1, cx < f.w - 1 ? c + 1 : -1, c - f.w, c + f.w];
    for (const n of nb) {
      if (n < 0 || n >= f.w * f.h || seen[n] || !pass(n)) continue;
      seen[n] = 1;
      q.push(n);
    }
  }
  return seen;
}
const walkable = (f: Floor) => (i: number) => { const t = f.tiles[i]!; return t !== Tile.Wall && t !== Tile.Void; };
const open = (f: Floor) => (i: number) => f.solid[i] === 0;
const tileOf = (f: Floor, x: number, y: number) => Math.floor(y) * f.w + Math.floor(x);
const insideRoom = (r: Room, i: number, w: number) => {
  const x = i % w, y = Math.floor(i / w);
  return x > r.x && x < r.x + r.w - 1 && y > r.y && y < r.y + r.h - 1;
};

/** Walkable tiles not covered by any fully walkable MIN_GAP × MIN_GAP square (summed-area table). */
function narrowTiles(f: Floor): number[] {
  const w = f.w, h = f.h, k = MIN_GAP, ok = walkable(f);
  const sat = new Int32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      sat[(y + 1) * (w + 1) + x + 1] = (ok(y * w + x) ? 1 : 0) + sat[y * (w + 1) + x + 1]! + sat[(y + 1) * (w + 1) + x]! - sat[y * (w + 1) + x]!;
  const full = new Uint8Array(w * h);   // the k-square with top-left (x, y) is all walkable
  for (let y = 0; y + k <= h; y++)
    for (let x = 0; x + k <= w; x++)
      full[y * w + x] = sat[(y + k) * (w + 1) + x + k]! - sat[y * (w + 1) + x + k]! - sat[(y + k) * (w + 1) + x]! + sat[y * (w + 1) + x]! === k * k ? 1 : 0;
  const bad: number[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!ok(y * w + x)) continue;
      let covered = false;
      for (let oy = Math.max(0, y - k + 1); oy <= y && !covered; oy++)
        for (let ox = Math.max(0, x - k + 1); ox <= x && !covered; ox++) if (full[oy * w + ox]) covered = true;
      if (!covered) bad.push(y * w + x);
    }
  return bad;
}

describe("generation over many seeds", () => {
  const depths = [1, 5, 9];
  const seeds = 500;
  const genCount = new Map<string, number>();
  const shapes = new Set<string>();
  const stepSets = new Set<string>();
  let worst = 0, total = 0, n = 0;

  test(`seeds 1..${seeds} × depths ${depths.join(", ")}: connected, solvable, well-formed, deterministic, fast`, () => {
    floorFor(999, 1);   // warm up the JIT
    for (let seed = 1; seed <= seeds; seed++) {
      for (const depth of depths) {
        const t0 = performance.now();
        const s = floorFor(seed, depth);
        const dt = performance.now() - t0;
        worst = Math.max(worst, dt); total += dt; n++;
        const f = s.floor, c = config.floor;
        const where = `seed ${seed} depth ${depth}`;

        expect(f.w, where).toBeLessThanOrEqual(192);
        expect(f.h, where).toBeLessThanOrEqual(160);
        expect(f.depth).toBe(depth);
        const pathLen = f.rooms.length;
        expect(pathLen, where).toBe(Math.min(c.pathMax, Math.floor(c.roomsBase + c.roomsPerFloor * depth)));
        expect(f.rooms.every((r) => r.onPath && r.kind !== "side"), where).toBe(true);
        expect(f.rooms[0]!.kind).toBe("start");
        expect(f.rooms[pathLen - 1]!.kind).toBe("stair");
        for (let i = 1; i < pathLen - 1; i++) expect(f.rooms[i]!.kind).toBe("horde");

        // a single path: room i links only to i - 1 and i + 1, so start and stair are the ends and nothing branches
        expect(lastPlan.links.length, where).toBe(pathLen - 1);
        expect(f.doors.length, where).toBe(2 * (pathLen - 1));
        lastPlan.links.forEach((l, i) => { expect(l.a, where).toBe(i); expect(l.b, where).toBe(i + 1); });
        for (const r of f.rooms) {
          const nb = new Set(r.doors.map((di) => f.doors[di]!.b));
          const want = [r.id - 1, r.id + 1].filter((j) => j >= 0 && j < pathLen);
          expect([...nb].sort(), `${where} room ${r.id}`).toEqual(want);
          expect(r.doors.length, `${where} room ${r.id}`).toBe(want.length);
        }
        // and it climbs one way: each room is wholly above the last, or wholly onward on the floor's side, never back
        for (let i = 1; i < pathLen; i++) {
          const a = f.rooms[i - 1]!, b = f.rooms[i]!;
          const up = b.y + b.h <= a.y;
          const onward = lastPlan.dirX > 0 ? b.x >= a.x + a.w : b.x + b.w <= a.x;
          expect(up || onward, `${where} step ${i}`).toBe(true);
          expect(b.y + b.h, `${where} step ${i}: bottom never lower`).toBeLessThanOrEqual(a.y + a.h);
          if (lastPlan.dirX > 0) expect(b.x, `${where} step ${i}: never back`).toBeGreaterThanOrEqual(a.x);
          else expect(b.x + b.w, `${where} step ${i}: never back`).toBeLessThanOrEqual(a.x + a.w);
        }

        // the stair is reachable from the start with every door open; so is every room's middle
        const all = flood(f, f.startX, f.startY, walkable(f));
        expect(all[tileOf(f, f.stairX, f.stairY)], where).toBe(1);
        for (const r of f.rooms) expect(all[r.cy * f.w + r.cx], `${where} room ${r.id}`).toBe(1);
        // and as generated (doors start open), the solid grid agrees
        const now = flood(f, f.startX, f.startY, open(f));
        expect(now[tileOf(f, f.stairX, f.stairY)], where).toBe(1);
        // every walkable tile is reachable (no sealed pockets), and lies in a room or the corridor between two consecutive
        // rooms: nothing off the path
        const inCorr = (i: number) => {
          const x = i % f.w, y = Math.floor(i / f.w);
          return lastPlan.corridors.some((k) => x >= k.x && x < k.x + k.w && y >= k.y && y < k.y + k.h);
        };
        const inRect = (r: Room, i: number) => {
          const x = i % f.w, y = Math.floor(i / f.w);
          return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
        };
        expect(lastPlan.corridors.length).toBe(pathLen - 1);
        for (let i = 0; i < f.w * f.h; i++) {
          if (walkable(f)(i)) expect(all[i], `${where} tile ${i}`).toBe(1);
          if (all[i]) expect(inCorr(i) || f.rooms.some((r) => inRect(r, i)), `${where} tile ${i} off the path`).toBe(true);
        }
        // corridors are short and straight: one door-width wide, gapMin..gapMax long
        for (const k of lastPlan.corridors) {
          expect(k.horiz ? k.h : k.w, where).toBe(c.doorWidth);
          const len = k.horiz ? k.w : k.h;
          expect(len, where).toBeGreaterThanOrEqual(c.gapMin);
          expect(len, where).toBeLessThanOrEqual(c.gapMax);
        }
        // no channel narrower than MIN_GAP anywhere: every walkable tile sits in a fully walkable MIN_GAP square
        expect(narrowTiles(f), `${where}: tiles in narrow channels`).toEqual([]);
        // each room's floor is one open space: most of the interior, connected inside the room's own walls
        for (const r of f.rooms) {
          const inside = (i: number) => insideRoom(r, i, f.w) && walkable(f)(i);
          const blob = flood(f, r.cx, r.cy, inside);
          let open = 0, reached = 0;
          for (let i = 0; i < f.w * f.h; i++) if (inside(i)) { open++; if (blob[i]) reached++; }
          expect(reached, `${where} room ${r.id} split`).toBe(open);
          expect(open / ((r.w - 2) * (r.h - 2)), `${where} room ${r.id} cramped`).toBeGreaterThanOrEqual(0.5);
        }

        expect(f.tiles[tileOf(f, f.stairX, f.stairY)]).toBe(Tile.Stair);
        expect(roomAt(f, f.stairX, f.stairY)).toBe(pathLen - 1);
        expect(roomAt(f, f.startX, f.startY)).toBe(0);
        expect(f.stairOpen).toBe(false);

        for (const r of f.rooms) {
          const rw = `${where} room ${r.id}`;
          expect(r.w, rw).toBeGreaterThanOrEqual(c.roomMinW);
          expect(r.h, rw).toBeGreaterThanOrEqual(c.roomMinH);
          expect(r.w, rw).toBeLessThanOrEqual(c.roomMaxW);
          expect(r.h, rw).toBeLessThanOrEqual(c.roomMaxH);
          expect(r.vents.length, rw).toBeGreaterThanOrEqual(2);
          expect(r.state).toBe(r.kind === "start" ? "clear" : "unseen");
          for (const v of r.vents) {
            expect(f.tiles[v.y * f.w + v.x], rw).toBe(Tile.Vent);
            expect(roomAt(f, v.x + 0.5, v.y + 0.5), rw).toBe(r.id);
            for (const d of f.doors)
              for (let y = d.y; y < d.y + d.h; y++)
                for (let x = d.x; x < d.x + d.w; x++)
                  expect(Math.hypot(x - v.x, y - v.y), rw).toBeGreaterThanOrEqual(c.ventDoorDist);
          }
          for (const di of r.doors) {
            const d = f.doors[di]!;
            expect(d.a).toBe(r.id);
            expect(d.open).toBe(true);
            expect(f.tiles[d.y * f.w + d.x]).toBe(Tile.Door);
          }
        }
        // rooms don't overlap
        for (let i = 0; i < f.rooms.length; i++)
          for (let j = i + 1; j < f.rooms.length; j++) {
            const a = f.rooms[i]!, b = f.rooms[j]!;
            const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
            expect(apart, where).toBe(true);
          }

        for (const g of lastPlan.gens) genCount.set(GEN_NAMES[g]!, (genCount.get(GEN_NAMES[g]!) ?? 0) + 1);
        shapes.add(`${f.w}x${f.h}:${lastPlan.dirX}${lastPlan.steps.join("")}:${f.rooms.map((r) => `${r.x},${r.y}`).join(";")}`);
        stepSets.add(`${depth}:${lastPlan.dirX}${lastPlan.steps.join("")}`);

        // the same seed gives byte-identical tiles
        if (seed % 5 === 0) {
          const again = floorFor(seed, depth).floor;
          expect(Buffer.from(again.tiles).equals(Buffer.from(f.tiles)), where).toBe(true);
        }
      }
    }
    console.log(`  ${n} floors: mean ${(total / n).toFixed(2)} ms, worst ${worst.toFixed(2)} ms; ${shapes.size} distinct layouts;`,
      Object.fromEntries(genCount));
    expect(worst).toBeLessThan(20);
  }, 120_000);

  test("floors vary: every generator is used, layouts rarely repeat, depth d of a seed doesn't depend on the run", () => {
    for (const name of GEN_NAMES) expect(genCount.get(name) ?? 0).toBeGreaterThan(50);
    expect(shapes.size).toBeGreaterThan(seeds * depths.length * 0.95);
    // both climbing sides and many turn patterns at each depth
    for (const d of depths) expect([...stepSets].filter((k) => k.startsWith(`${d}:`)).length).toBeGreaterThanOrEqual(d === 1 ? 6 : 12);
    // floor 3 generated after floors 1 and 2 matches floor 3 generated fresh
    const s = createSimState(42);
    s.run.seed = 42;
    generateFloor(s, 1);
    generateFloor(s, 2);
    generateFloor(s, 3);
    expect(Buffer.from(s.floor.tiles).equals(Buffer.from(floorFor(42, 3).floor.tiles))).toBe(true);
    // different seeds give different floors
    expect(Buffer.from(floorFor(1, 1).floor.tiles).equals(Buffer.from(floorFor(2, 1).floor.tiles))).toBe(false);
  });

  test("bigger floors deeper: more rooms and more waves", () => {
    const a = floorFor(11, 1).floor, b = floorFor(11, 9).floor;
    expect(b.rooms.length).toBeGreaterThan(a.rooms.length);
    expect(b.rooms[1]!.waves).toBeGreaterThan(a.rooms[1]!.waves);
    expect(b.rooms[1]!.budget).toBeGreaterThan(a.rooms[1]!.budget);
    expect(b.theme).toBe(2);
  });
});

/** Step the game one tick with the events cleared first; returns how many events of `type` it emitted. */
function tick(game: ReturnType<typeof makeGame>, type: number): number {
  const s = game.s;
  s.events.n = 0;
  game.step(DT);
  let k = 0;
  for (let i = 0; i < s.events.n; i++) if (s.events.type[i] === type) k++;
  return k;
}

function placeIn(s: SimState, r: Room): void {
  s.player.x = r.cx + 0.5;
  s.player.y = r.cy + 0.5;
  s.player.vx = 0; s.player.vy = 0;
}

/** Fight `room` with the test killing each wave: returns waves seen and ticks between them. */
function fightRoom(game: ReturnType<typeof makeGame>, room: Room): { waves: number; gaps: number[] } {
  const s = game.s;
  let waves = 0, sinceWave = 0;
  const gaps: number[] = [];
  placeIn(s, room);
  for (let t = 0; t < 60 * 60 && room.state !== "clear"; t++) {
    placeIn(s, room);
    const w = tick(game, Ev.WaveStart);
    if (w) { if (waves) gaps.push(sinceWave); waves += w; sinceWave = 0; } else sinceWave++;
    game.debug.killAll();
  }
  return { waves, gaps };
}

describe("rooms lock, fight, clear", () => {
  test("a horde room shuts its doors, runs its waves as the test kills them, then opens", () => {
    const game = makeGame(5);
    game.startRun(5);
    const s = game.s, f = s.floor;
    s.god = true;
    const room = f.rooms[1]!;
    expect(room.kind).toBe("horde");

    // standing in the start room or a doorway changes nothing
    expect(tick(game, Ev.RoomLock)).toBe(0);
    const d = f.doors[room.doors[0]!]!;
    s.player.x = d.x + d.w / 2; s.player.y = d.y + d.h / 2;
    expect(tick(game, Ev.RoomLock)).toBe(0);
    expect(room.state).toBe("unseen");

    // fully inside: locked
    placeIn(s, room);
    s.events.n = 0;
    game.step(DT);
    let locks = 0, starts = 0;
    for (let i = 0; i < s.events.n; i++) {
      if (s.events.type[i] === Ev.RoomLock) locks++;
      if (s.events.type[i] === Ev.WaveStart) starts++;
    }
    expect(locks).toBe(1);
    expect(starts).toBe(1);
    expect(room.state).toBe("active");
    expect(activeRoom()).toBe(room.id);
    expect(s.enemies.n).toBeGreaterThan(0);
    for (const di of room.doors) expect(f.doors[di]!.open).toBe(false);
    const sealed = flood(f, s.player.x, s.player.y, open(f));
    for (let i = 0; i < sealed.length; i++) if (sealed[i]) expect(insideRoom(room, i, f.w)).toBe(true);

    // the rest of the waves, each after the gap
    const { waves, gaps } = fightRoom(game, room);
    expect(waves + 1).toBe(room.waves);
    for (const g of gaps) expect(g * DT).toBeGreaterThanOrEqual(config.floor.waveGap - 2 * DT);
    expect(room.state).toBe("clear");
    expect(room.wave).toBe(room.waves);
    for (const di of room.doors) expect(f.doors[di]!.open).toBe(true);
    const freed = flood(f, s.player.x, s.player.y, open(f));
    expect(freed[tileOf(f, f.startX, f.startY)]).toBe(1);
    // a cleared room never locks again
    expect(tick(game, Ev.RoomLock)).toBe(0);
  });

  test("no side rooms: the last horde room before the stair is the cache room, and drops brass and a pip", () => {
    const game = makeGame(9);
    game.startRun(9);
    const s = game.s, f = s.floor;
    s.god = true;
    expect(f.rooms.some((r) => r.kind === "side")).toBe(false);
    const cache = f.rooms[f.rooms.length - 2]!;
    expect(cache.kind).toBe("horde");
    expect(cache.budget).toBeGreaterThan(f.rooms[1]!.budget);
    // fight until the last wave is up
    for (let t = 0; t < 60 * 60 && cache.wave < cache.waves; t++) {
      placeIn(s, cache);
      tick(game, Ev.WaveStart);
      if (cache.wave < cache.waves) game.debug.killAll();
    }
    expect(cache.wave).toBe(cache.waves);
    // kill it, then run the floor alone for the clearing tick and look at what it dropped
    let looked = 0;
    for (let t = 0; t < 600 && cache.state === "active"; t++) {
      game.debug.killAll();
      compact(s.enemies);
      const p = s.pickups, before = p.n;
      updateFloor(s, DT);
      if ((cache.state as Room["state"]) !== "clear") continue;
      let brass = 0, pips = 0;
      for (let i = before; i < p.n; i++) {
        if (p.kind[i] === PickupKind.Brass) brass++;
        if (p.kind[i] === PickupKind.Pip) pips++;
      }
      expect(brass).toBe(config.floor.cachePickups);
      expect(pips).toBe(1);
      looked++;
    }
    expect(looked).toBe(1);
    expect(cache.state).toBe("clear");
  });

  test("other horde rooms drop no cache", () => {
    const game = makeGame(9);
    game.startRun(9);
    const s = game.s, f = s.floor;
    s.god = true;
    const room = f.rooms[1]!;
    expect(room.id).not.toBe(f.rooms.length - 2);
    const before = s.pickups.n;
    let brass = 0;
    for (let t = 0; t < 60 * 60 && room.state !== "clear"; t++) {
      placeIn(s, room);
      s.events.n = 0;
      game.step(DT);
      game.debug.killAll();
    }
    for (let i = before; i < s.pickups.n; i++) if (s.pickups.kind[i] === PickupKind.Brass && s.pickups.value[i] === config.floor.cacheValue) brass++;
    expect(room.state).toBe("clear");
    expect(brass).toBeLessThan(config.floor.cachePickups);
  });

  test("clearing the stair room opens the stair; standing on it (or interact) sets the bench", () => {
    for (const viaInteract of [false, true]) {
      const game = makeGame(13);
      game.startRun(13);
      const s = game.s, f = s.floor;
      s.god = true;
      const stairRoom = f.rooms.find((r) => r.kind === "stair")!;
      // standing on the closed stair does nothing (it locks the room, though)
      for (let t = 0; t < 60; t++) { s.player.x = f.stairX; s.player.y = f.stairY; game.step(DT); }
      expect(s.run.phase).toBe("play");
      expect(f.stairOpen).toBe(false);
      expect(stairRoom.state).toBe("active");
      fightRoom(game, stairRoom);
      expect(stairRoom.state).toBe("clear");
      expect(f.stairOpen).toBe(true);
      s.player.x = f.stairX; s.player.y = f.stairY;
      s.input.moveX = 0; s.input.moveY = 0;
      if (viaInteract) {
        s.input.interact = true;
        game.step(DT);
        expect(s.run.phase).toBe("bench");
      } else {
        let t = 0;
        while (s.run.phase === "play" && t < 120) { s.player.x = f.stairX; s.player.y = f.stairY; game.step(DT); t++; }
        expect(s.run.phase).toBe("bench");
        expect(t * DT).toBeGreaterThanOrEqual(config.floor.stairHold - DT);
      }
      expect(s.run.offers.length).toBeGreaterThan(0);   // game.ts opened the bench
    }
  });

  test("debug.gotoStair still works on a generated floor", () => {
    const game = makeGame(21);
    game.startRun(21);
    const s = game.s;
    game.debug.gotoStair();
    for (let t = 0; t < 120 && s.run.phase === "play"; t++) game.step(DT);
    expect(s.run.phase).toBe("bench");
    game.takeOffer(0);
    expect(s.run.depth).toBe(2);
    expect(s.floor.depth).toBe(2);
    expect(s.floor.rooms.every((r) => r.state !== "active")).toBe(true);
  });
});

describe("nextGoal", () => {
  test("leads a straight-line walker with wall sliding from start to stair, the test clearing each room on entry", () => {
    const goal: Vec2 = { x: 0, y: 0 };
    const speed = config.player.speed;
    let worstTicks = 0;
    for (let seed = 1; seed <= 60; seed++) {
      for (const depth of [1, 5, 9]) {
        const s = floorFor(seed, depth), f = s.floor, p = s.player;
        let t = 0;
        for (; t < 60 * 180 && s.run.phase === "play"; t++) {
          s.events.n = 0;
          updateFloor(s, DT);
          const a = activeRoom();
          if (a >= 0) {
            // the test clears the room the moment it locks
            const r = f.rooms[a]!;
            r.state = "clear";
            for (const di of r.doors) f.doors[di]!.open = true;
            refreshSolid(f);
            clearPool(s.enemies);
            if (r.kind === "stair") f.stairOpen = true;
          }
          nextGoal(s, goal);
          const dx = goal.x - p.x, dy = goal.y - p.y, d = Math.hypot(dx, dy);
          if (d > 1e-6) {
            const step = Math.min(d, speed * DT);
            moveCircle(f, p, (dx / d) * step, (dy / d) * step, p.r);
          }
        }
        expect(s.run.phase, `seed ${seed} depth ${depth}`).toBe("bench");
        expect(f.rooms.filter((r) => r.onPath).every((r) => r.state === "clear"), `seed ${seed} depth ${depth}`).toBe(true);
        worstTicks = Math.max(worstTicks, t);
      }
    }
    console.log(`  slowest walk to the stair: ${(worstTicks * DT).toFixed(1)} s`);
  });
});
