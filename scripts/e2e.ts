/**
 * End-to-end in a real browser (docs/spike-plan.md, "End-to-end acceptance"): the same journey as tests/e2e.test.ts,
 * through the real UI. Against a running server:
 *   PORT=3001 bun server.ts &   then   bun run e2e -- --url http://localhost:3001 --out shots/e2e
 * A screenshot at every step into --out. Fails on any console error or broken step. Always closes the browser.
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "playwright-core";
import { arg, launchBrowser } from "./browser";

const BASE = arg("url", "http://localhost:3001");
const OUT = arg("out", "shots/e2e");
const FIGHT = Number(arg("fight", "20"));
const QUERY = "?seed=7&proofEvery=1&nogui=1&bot=1";
mkdirSync(OUT, { recursive: true });

const errors: string[] = [];
let failed = 0;
function check(ok: boolean, what: string): void {
  console.log(`${ok ? "ok  " : "FAIL"}  ${what}`);
  if (!ok) failed++;
}

type G = any; // window.__game.game, read inside page.evaluate
const game = <T>(page: Page, fn: (g: G) => T): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__game.game)`) as Promise<T>;

let n = 0;
async function shot(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(250);
  const file = join(OUT, `${String(n++).padStart(2, "0")}-${name}.png`);
  await page.screenshot({ path: file });
  console.log(`      screenshot → ${file}`);
}

async function toBench(page: Page): Promise<void> {
  await game(page, (g) => { g.debug.killAll(); g.debug.gotoStair(); });
  await page.waitForFunction(() => (window as any).__game.game.s.run.phase === "bench", null, { timeout: 10000 });
  await page.waitForSelector(".card");
}

const cardNames = (page: Page) => page.$$eval(".card .card-name", (els) => els.map((e) => e.textContent?.trim() ?? ""));

const browser = await launchBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on("console", (m) => { if (m.type() === "error") errors.push(`[console] ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`[pageerror] ${e.message}`));
  await page.goto(`${BASE}/${QUERY}`);
  await page.evaluate(() => localStorage.clear());
  await page.goto(`${BASE}/${QUERY}`);
  await page.waitForFunction(() => (window as any).__game, null, { timeout: 30000 });

  // 1. the first smithy; Climb: the plain pistol
  await shot(page, "smithy-first");
  await page.click("[data-action=climb]");
  const start = await game(page, (g) => ({
    screen: g.screen, seed: g.s.run.seed, excluded: g.s.run.excluded,
    empty: Object.values(g.s.gun.parts).every((p) => p === null),
  }));
  check(start.screen === "run" && start.seed === 7 && start.empty && start.excluded.length === 0,
    `Climb: run seed ${start.seed}, plain pistol, nothing excluded`);
  await page.waitForTimeout(1000);
  await shot(page, "climb");

  // 2. the bot fights
  const half = (FIGHT * 1000) / 2;
  await page.waitForTimeout(half);
  await shot(page, "fight-mid");
  await page.waitForTimeout(half);
  const fight = await game(page, (g) => ({ kills: g.s.run.kills, hp: g.s.player.hp, phase: g.s.run.phase, stats: (window as any).__game.stats }));
  await shot(page, "fight-end");
  check(fight.kills > 0 && fight.phase !== "dead", `bot fought ${FIGHT} s: ${fight.kills} kills, ${fight.hp} life, ${fight.phase} · ${JSON.stringify(fight.stats)}`);

  // 3. shortcut to the stair: a proof bench of three
  await toBench(page);
  const bench1 = await cardNames(page);
  const proof = await game(page, (g) => g.s.run.proof);
  await shot(page, "bench-proof");
  check(bench1.length === 3 && proof, `proof bench: ${bench1.join(", ")}`);

  // 4. click the first card
  const taken = await game(page, (g) => ({ id: g.s.run.offers[0].part.id, name: g.s.run.offers[0].part.name, slot: g.s.run.offers[0].part.slot }));
  await page.click(".card[data-action=take]");
  await page.waitForTimeout(500);
  const after = await game(page, (g) => ({ depth: g.s.run.depth, stamped: g.meta.stamped, phase: g.s.run.phase }));
  const fitted = await game(page, (g) => Object.values(g.s.gun.parts).filter(Boolean).map((p: any) => p.id));
  const saved = await page.evaluate(() => localStorage.getItem("brass-soot.meta.v1") ?? "");
  await shot(page, "floor-2");
  check(after.depth === 2 && after.phase === "play" && fitted.includes(taken.id) && after.stamped.includes(taken.id) && saved.includes(taken.id),
    `took ${taken.name}: on the gun, stamped and saved, floor ${after.depth}`);

  // 5. hurt to death; through to the smithy
  await game(page, (g) => g.debug.hurt(99));
  await page.waitForSelector(".sheet.death");
  await shot(page, "death");
  await page.click("[data-action=smith]");
  await page.waitForSelector(".sheet.smith");
  await shot(page, "smithy-stamped");
  const runs = await game(page, (g) => ({ screen: g.screen, runs: g.meta.stats.runs }));
  check(runs.screen === "smith" && runs.runs === 1, `smithy: ${runs.runs} climb banked`);

  // 6. open the slot's picker (keys 1-8 follow SLOTS), then click the stamped part onto the pistol
  await page.keyboard.press(`Digit${["barrel", "action", "magazine", "round", "muzzle", "sight", "grip", "charm"].indexOf(taken.slot) + 1}`);
  await page.click(`.chip[data-action=fit][data-id="${taken.id}"]`);
  await page.waitForTimeout(300);
  await shot(page, "smithy-fitted");
  const meta = await game(page, (g) => g.meta.fitted);
  check(meta[taken.slot] === taken.id, `fitted ${taken.name} in the ${taken.slot} slot`);

  // 7. Climb: the gun starts with it; three benches never offer it
  await page.click("[data-action=climb]");
  await page.waitForTimeout(500);
  const run2 = await game(page, (g) => ({ seed: g.s.run.seed, excluded: g.s.run.excluded, has: Object.values(g.s.gun.parts).some((p: any) => p?.id !== undefined) }));
  await shot(page, "climb-fitted");
  check(run2.has && run2.excluded.includes(taken.id) && run2.seed === 8, `second climb (seed ${run2.seed}): ${taken.name} on the gun and excluded`);
  for (let b = 1; b <= 3; b++) {
    await toBench(page);
    const names = await cardNames(page);
    await shot(page, `bench-${b}`);
    check(names.length > 0 && !names.includes(taken.name), `bench ${b}: ${names.join(", ")}`);
    await page.click(".bench-foot [data-action=patch]");
    await page.waitForFunction(() => (window as any).__game.game.s.run.phase === "play", null, { timeout: 5000 });
  }
  await page.waitForTimeout(500);
  await shot(page, "floor-after");
} finally {
  await browser.close();
}
for (const e of errors) console.log(e);
check(errors.length === 0, `${errors.length} console error(s)`);
if (failed) {
  console.log(`${failed} step(s) failed`);
  process.exit(1);
}
console.log("e2e: every step passed");
