/**
 * Screenshots of every UI screen, driven through window.__game.game (workstream E's check).
 *   PORT=3005 bun server.ts &   then   bun scripts/ui-shots.ts --url http://localhost:3005 --out shots/ui
 * Fails on any console error. Always closes the browser.
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, launchBrowser } from "./browser";

const BASE = arg("url", "http://localhost:3005");
const OUT = arg("out", "shots/ui");
mkdirSync(OUT, { recursive: true });

const errors: string[] = [];
const browser = await launchBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on("console", (m) => { if (m.type() === "error") errors.push(`[console] ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`[pageerror] ${e.message}`));
  await page.goto(`${BASE}/?seed=7&nogui=1`);
  await page.evaluate(() => localStorage.clear());
  await page.goto(`${BASE}/?seed=7&nogui=1`);
  await page.waitForFunction(() => (window as any).__game, null, { timeout: 30000 });
  const shot = async (name: string) => {
    await page.waitForTimeout(250);
    const file = join(OUT, `${name}.png`);
    await page.screenshot({ path: file });
    console.log(`screenshot → ${file}`);
  };
  const toBench = async () => {
    await page.evaluate(() => { const g = (window as any).__game.game; g.debug.killAll(); g.debug.gotoStair(); });
    await page.waitForFunction(() => (window as any).__game.game.s.run.phase === "bench", null, { timeout: 10000 });
  };

  // 0. the first smithy, nothing stamped
  await shot("0-smithy-first");

  // 1. the HUD in play: click Climb, then a part on the gun, some rounds spent, a reload under way
  await page.click("[data-action=climb]");
  await page.evaluate(() => {
    const g = (window as any).__game.game;
    g.s.god = true;
    g.s.run.brass = 37;
    g.debug.give(g.s.run.offers[0]?.part.id ?? "placeholder-magazine");
  });
  await page.keyboard.press("KeyR");
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const g = (window as any).__game.game;
    g.s.gun.ammo = 5;
    g.debug.hurt(2);
    g.s.gun.reloadT = g.s.gun.stats.reload * 0.45;
  });
  await page.waitForTimeout(120);
  await shot("1-hud");

  // 2. a bench (one part already on the gun, so a card says "replaces" or a gap shows)
  await toBench();
  await shot("2-bench");
  const names = await page.$$eval(".card .card-name", (els) => els.map((e) => e.textContent?.trim()));
  console.log("bench cards:", JSON.stringify(names));

  // 3. a proof bench: take a card with a click, then make the next bench the third
  await page.click(".card[data-action=take]");
  await page.evaluate(() => {
    const g = (window as any).__game.game;
    g.s.run.benches = 2;
    g.s.run.brass = 0;
  });
  await toBench();
  // demo only: show the last card as signed so its brass rule can be checked; the brass change
  // (short of a reroll → enough) changes the screen's key and rebuilds it
  await page.evaluate(() => {
    const g = (window as any).__game.game;
    const o = g.s.run.offers[g.s.run.offers.length - 1];
    if (o) o.part.rarity = "signed";
    g.s.run.brass = 40;
  });
  await page.waitForTimeout(150);
  await shot("3-proof-bench");
  const proofText = await page.textContent(".bench-head");
  console.log("proof head:", proofText?.replace(/\s+/g, " ").trim());

  // 4. take the proof card with the keyboard, then die
  await page.keyboard.press("Digit1");
  await page.waitForTimeout(100);
  await page.evaluate(() => { const g = (window as any).__game.game; g.s.run.kills = 214; g.debug.hurt(99); });
  await page.waitForFunction(() => (window as any).__game.game.s.run.phase === "dead");
  await shot("4-death");

  // 5. the smithy with two parts stamped, one fitted by a click
  await page.click("[data-action=smith]");
  await page.evaluate(() => {
    const g = (window as any).__game.game;
    for (const id of ["placeholder-barrel", "placeholder-magazine", "placeholder-round"]) {
      if (g.meta.stamped.length < 2) g.debug.stamp(id);
    }
  });
  await page.waitForTimeout(150);
  // open each slot's picker (keys 1-8) until one has a stamped part to fit
  for (let i = 1; i <= 8; i++) {
    await page.keyboard.press(`Digit${i}`);
    if (await page.$(".chip[data-action=fit]:not([disabled])")) break;
  }
  await page.click(".chip[data-action=fit]:not([disabled])");
  await shot("5-smithy");
  const fitted = await page.textContent(".fitcount");
  console.log("smithy:", fitted?.replace(/\s+/g, " ").trim(), JSON.stringify(await page.evaluate(() => (window as any).__game.game.meta.fitted)));

  // 6. climb again: the fitted part is on the gun and excluded
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  const run = await page.evaluate(() => { const g = (window as any).__game.game; return { screen: g.screen, excluded: g.s.run.excluded }; });
  console.log("new run:", JSON.stringify(run));
  await shot("6-hud-fitted");
} finally {
  await browser.close();
}
for (const e of errors) console.log(e);
if (errors.length) {
  console.log(`${errors.length} console error(s)`);
  process.exit(1);
}
