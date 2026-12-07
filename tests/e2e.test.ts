// End-to-end acceptance, headless (docs/spike-plan.md, "Step 2: integration" → "End-to-end acceptance").
import { afterAll, beforeAll, expect, test } from "bun:test";
import { Ev, SLOTS, type Game, type Offer, type PartId } from "../src/core/types";
import { config } from "../src/config";
import { fillBotInput } from "../src/dev/bot";
import { rollOffers } from "../src/meta/offers";
import { PARTS } from "../src/sim/gun/parts";
import { Orbit } from "../src/sim/gun/bullets";
import { countOrbit } from "../src/sim/gun/weapons";
import { makeGame, runTicks } from "./helpers";
import { memoryStore } from "../src/meta/save";

const base = config.gun.base;
let proofEvery = 0;
beforeAll(() => { proofEvery = config.meta.proofEvery; config.meta.proofEvery = 1; });
afterAll(() => { config.meta.proofEvery = proofEvery; });

/** Shortcut to the stair and step until the bench opens. */
function toBench(game: Game): void {
  const s = game.s;
  game.debug.killAll();
  game.debug.gotoStair();
  s.input.moveX = 0; s.input.moveY = 0; s.input.fire = false;
  runTicks(game, 120, (_s, i) => { i.interact = true; }, (g) => g.s.run.phase !== "play");
}

function offeredIds(game: Game): PartId[] {
  return game.s.run.offers.map((o) => o.part.id);
}

test("the journey: pistol, a cleared horde room, a proof bench, death, the smithy, the rule", () => {
  const store = memoryStore();
  const game = makeGame(7, store);
  const s = game.s;

  // 1. the plain pistol
  game.startRun(7);
  for (const slot of SLOTS) expect(s.gun.parts[slot]).toBeNull();
  expect(s.run.excluded).toEqual([]);
  expect(s.gun.stats).toEqual(base);

  // 2. the bot clears floor 1's first horde room without help
  let cleared = false;
  runTicks(game, 60 * 120, fillBotInput, (g) => {
    const q = g.s.events;
    for (let i = 0; i < q.n; i++) if (q.type[i] === Ev.RoomClear) cleared = true;
    return cleared || g.s.run.phase !== "play";
  });
  expect(cleared).toBe(true);
  expect(s.run.kills).toBeGreaterThan(0);
  expect(s.run.phase).toBe("play");
  expect(s.player.hp).toBeGreaterThan(0);

  // 3. shortcut to the stair: a proof bench of three offers in three slots
  toBench(game);
  expect(s.run.phase).toBe("bench");
  expect(s.run.offers.length).toBe(3);
  expect(new Set(s.run.offers.map((o) => o.part.slot)).size).toBe(3);
  expect(s.run.proof).toBe(true);

  // 4. take the first: fitted, the gun changed, stamped and saved, floor 2
  const taken = s.run.offers[0]!.part;
  const floorBefore = s.floor.tiles;
  game.takeOffer(0);
  expect(s.gun.parts[taken.slot]).toBe(taken);
  expect(s.gun.stats).not.toEqual(base);
  expect(game.meta.stamped).toContain(taken.id);
  expect(store.load().stamped).toContain(taken.id);
  expect(s.run.depth).toBe(2);
  expect(s.run.phase).toBe("play");
  expect(s.floor.tiles).not.toBe(floorBefore);
  expect(s.floor.depth).toBe(2);

  // 5. death, the smithy
  game.debug.hurt(99);
  expect(s.run.phase).toBe("dead");
  game.toSmith();
  expect(game.screen).toBe("smith");
  expect(game.meta.stats.runs).toBe(1);

  // 6. fit the stamped part; an unstamped one is refused
  expect(game.fit(taken.slot, taken.id)).toBe(true);
  const unstamped = PARTS.find((p) => !game.meta.stamped.includes(p.id) && p.slot !== taken.slot)!;
  expect(game.fit(unstamped.slot, unstamped.id)).toBe(false);
  expect(store.load().fitted[taken.slot]).toBe(taken.id);

  // 7. the next run starts with it, and excludes it
  game.startRun(8);
  expect(s.gun.parts[taken.slot]).toBe(taken);
  expect(s.run.excluded).toEqual([taken.id]);

  // 8. the rule: 200 benches, and 5,000 rolls on that state, never offer it
  s.god = true;
  for (let b = 0; b < 200; b++) {
    toBench(game);
    expect(s.run.phase).toBe("bench");
    expect(offeredIds(game)).not.toContain(taken.id);
    game.patchUp();
    expect(s.run.phase).toBe("play");
  }
  toBench(game);
  const out: Offer[] = [];
  for (let k = 0; k < 5000; k++) {
    const n = rollOffers(s.run, s.gun, game.meta, s.rng.offers, k % 2 === 0, out);
    for (let i = 0; i < n; i++) expect(out[i]!.part.id).not.toBe(taken.id);
  }

  // 9. replace the fitted part with an offer in its slot: it is still never offered
  let replaced = false;
  for (let b = 0; b < 400 && !replaced; b++) {
    const i = s.run.offers.findIndex((o) => o.part.slot === taken.slot);
    if (i >= 0) {
      const other = s.run.offers[i]!.part;
      game.takeOffer(i);
      expect(s.gun.parts[taken.slot]).toBe(other);
      replaced = true;
    } else game.patchUp();
    toBench(game);
  }
  expect(replaced).toBe(true);
  for (let b = 0; b < 100; b++) {
    expect(s.run.phase).toBe("bench");
    expect(offeredIds(game)).not.toContain(taken.id);
    game.patchUp();
    toBench(game);
  }
  for (let k = 0; k < 2000; k++) {
    const n = rollOffers(s.run, s.gun, game.meta, s.rng.offers, false, out);
    for (let i = 0; i < n; i++) expect(out[i]!.part.id).not.toBe(taken.id);
  }
});

test("a real room clear with company: the Orbit Saws grind the horde, and come back on the next floor", () => {
  const game = makeGame(7);
  game.startRun(7);
  const s = game.s;
  game.debug.give("orbit-saws");
  s.god = true;
  let cleared = false;
  runTicks(game, 60 * 120, fillBotInput, (g) => {
    const q = g.s.events;
    for (let i = 0; i < q.n; i++) if (q.type[i] === Ev.RoomClear) cleared = true;
    return cleared;
  });
  expect(cleared).toBe(true);
  expect(countOrbit(s, Orbit.Saw)).toBe(config.gun.sawOrbitN);
  toBench(game);
  game.patchUp();
  expect(countOrbit(s, Orbit.Saw)).toBe(0);   // a new floor empties the pools
  runTicks(game, 2);
  expect(countOrbit(s, Orbit.Saw)).toBe(config.gun.sawOrbitN);
});

test("a new floor forgets the last floor's statuses, dash and stair time", () => {
  const game = makeGame(9);
  game.startRun(9);
  const s = game.s;
  s.player.dashCd = 0.5; s.player.safe = 0.5;
  toBench(game);
  game.patchUp();
  expect(s.player.dashCd).toBe(0);
  expect(s.player.safe).toBe(0);
  expect(s.enemies.n).toBe(0);
  expect(s.zones.n).toBe(0);
});
