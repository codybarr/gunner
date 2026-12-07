// The walking skeleton plays a run headless (docs/spike-plan.md, "Scaffold acceptance").
import { expect, test } from "bun:test";
import { SLOTS } from "../src/core/types";
import { fillBotInput } from "../src/dev/bot";
import { PARTS } from "../src/sim/gun/parts";
import { makeGame, runTicks } from "./helpers";

test("the walking skeleton: run, bench, death, smithy, next run", () => {
  const game = makeGame(7);
  expect(game.screen).toBe("smith");
  game.startRun(7);
  const s = game.s;
  expect(game.screen).toBe("run");
  expect(s.run.excluded).toEqual([]);
  for (const slot of SLOTS) expect(s.gun.parts[slot]).toBeNull();

  s.god = true; // the stub horde outlasts the stub gun; integration rebalances
  runTicks(game, 3000, fillBotInput, (g) => g.s.run.phase !== "play");
  s.god = false;
  expect(s.run.kills).toBeGreaterThan(0);
  if (s.run.phase === "play") {
    game.debug.killAll();
    game.debug.gotoStair();
    s.input.moveX = 0; s.input.moveY = 0; s.input.fire = false; // the bot's last move would carry us off the stair
    runTicks(game, 120, undefined, (g) => g.s.run.phase !== "play");
  }
  expect(s.run.phase).toBe("bench");
  expect(s.run.offers.length).toBe(3);
  const slots = new Set(s.run.offers.map((o) => o.part.slot));
  expect(slots.size).toBe(3);

  const offered = s.run.offers[0]!.part;
  game.takeOffer(0);
  expect(s.gun.parts[offered.slot]).toBe(offered);
  expect(s.run.depth).toBe(2);
  expect(s.run.phase).toBe("play");

  game.debug.hurt(99);
  expect(s.run.phase).toBe("dead");
  game.toSmith();
  expect(game.screen).toBe("smith");
  expect(game.meta.stats.runs).toBe(1);

  const part = PARTS[1]!;
  expect(game.fit(part.slot, part.id)).toBe(false); // not stamped yet
  game.debug.stamp(part.id);
  expect(game.fit(part.slot, part.id)).toBe(true);

  game.startRun(8);
  expect(s.gun.parts[part.slot]).toBe(part);
  expect(s.run.excluded).toContain(part.id);
  expect(s.run.depth).toBe(1);
});

test("the plain pistol empties its magazine, reloads and fires again", () => {
  const game = makeGame(3);
  game.startRun(3);
  const s = game.s;
  game.debug.killAll();
  s.input.aimX = s.player.x + 5;
  s.input.aimY = s.player.y;
  let fired = 0;
  for (let t = 0; t < 400; t++) {
    s.events.n = 0;
    s.input.firePressed = true;
    game.step(1 / 60);
    for (let i = 0; i < s.events.n; i++) if (s.events.type[i] === 1) fired++;
    if (s.run.phase !== "play") break;
  }
  expect(fired).toBeGreaterThan(8);
});
