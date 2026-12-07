/**
 * Screenshots of every UI screen, driven through window.__game.game (workstream E's check).
 *   PORT=3005 bun server.ts &   then   bun scripts/ui-shots.ts --url http://localhost:3005 --out shots/ui
 * --size 1440x900 sets the viewport. Fails on any console error. Always closes the browser.
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, launchBrowser } from "./browser";

const BASE = arg("url", "http://localhost:3005");
const OUT = arg("out", "shots/ui");
const [VW, VH] = arg("size", "1440x900").split("x").map(Number) as [number, number];
mkdirSync(OUT, { recursive: true });

const errors: string[] = [];
const browser = await launchBrowser();
try {
  const page = await browser.newPage({ viewport: { width: VW, height: VH } });
  page.on("console", (m) => { if (m.type() === "error") errors.push(`[console] ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`[pageerror] ${e.message}`));
  const boot = async (query: string) => {
    await page.goto(`${BASE}/?${query}`);
    await page.evaluate(() => localStorage.clear());
    await page.goto(`${BASE}/?${query}`);
    await page.waitForFunction(() => (window as any).__game, null, { timeout: 30000 });
  };
  const game = (fn: string) => page.evaluate(`(${fn})(window.__game.game)`);
  const shot = async (name: string, wait = 300) => {
    await page.waitForTimeout(wait);
    const file = join(OUT, `${name}.png`);
    await page.screenshot({ path: file });
    console.log(`screenshot → ${file}`);
  };
  const toBench = async () => {
    await game(`(g) => { g.debug.killAll(); g.debug.gotoStair(); }`);
    await page.waitForFunction(() => (window as any).__game.game.s.run.phase === "bench", null, { timeout: 10000 });
    await page.waitForSelector(".card");
  };

  // 0. the title, then on to the first smithy: nothing stamped
  await boot("seed=7&nogui=1");
  await shot("0-title", 600);
  await page.click("[data-action=title-smith]");
  await page.waitForSelector(".sheet.smith");
  await shot("1-smithy-first", 500);

  // 1. the HUD in play: the plain pistol, then parts on the gun, rounds spent, a reload under way
  await page.click("[data-action=climb]");
  await game(`(g) => { g.s.god = true; g.s.run.brass = 47; }`);
  await shot("2-hud-plain", 1200);
  await game(`(g) => { for (const id of ["nova-mag", "tesla-coil", "thunder-rail"]) g.debug.give(id); g.debug.hurt(2); }`);
  await page.waitForTimeout(300);
  await game(`(g) => { g.s.gun.ammo = Math.max(1, g.s.gun.stats.mag - 2); g.s.player.dashCd = 0.4; }`);
  await shot("3-hud-parts", 150);
  await game(`(g) => { g.s.gun.ammo = 0; g.s.gun.reloadT = g.s.gun.stats.reload * 0.45; }`);
  await shot("4-hud-reload", 120);

  // 2. a bench, a card under the pointer (its part ghosted onto the gun)
  await toBench();
  await shot("5-bench");
  await page.hover(".card[data-i='1']");
  await shot("6-bench-hover");
  console.log("bench cards:", JSON.stringify(await page.$$eval(".card .card-name", (els) => els.map((e) => e.textContent?.trim()))));

  // 3. a proof bench: take a card with a click, then make the next bench the third; one card shown as signed
  await page.click(".card[data-action=take]");
  await game(`(g) => { g.s.run.benches = 2; g.s.run.brass = 0; }`);
  await toBench();
  await game(`(g) => { const o = g.s.run.offers[g.s.run.offers.length - 1]; if (o) o.part.rarity = "signed"; }`);
  await page.waitForTimeout(150);
  await page.hover(".card[data-i='0']");
  await shot("7-proof-bench");
  console.log("proof head:", (await page.textContent(".bench-head"))?.replace(/\s+/g, " ").trim());

  // 4. take the proof card with the keyboard, then die
  await page.keyboard.press("Digit1");
  await page.waitForTimeout(100);
  await game(`(g) => { g.s.run.kills = 214; g.debug.hurt(99); }`);
  await page.waitForFunction(() => (window as any).__game.game.s.run.phase === "dead");
  await page.mouse.move(10, 10);
  await shot("8-death", 500);

  // 5. the smithy with parts stamped: two fitted, a picker open, a part mid-fit, the strike
  await page.click("[data-action=smith]");
  await page.waitForSelector(".sheet.smith");
  await game(`(g) => {
    for (const id of ["buckmaw", "thunder-rail", "rocket-rack", "nova-mag", "tesla-coil", "drone", "overdrive", "cinder-heels", "seeker-lens", "singularity-rounds"]) g.debug.stamp(id);
    g.meta.fitCap = 4; g.fit("magazine", "nova-mag"); g.fit("muzzle", "tesla-coil");
  }`);
  await shot("9-smithy-fits", 900);
  await page.keyboard.press("Digit1");
  await shot("10-smithy-picker", 400);
  await page.evaluate(() => { (window as any).__gunArtTimeScale = 0.05; });
  await page.click(".chip[data-action=fit]:not([disabled])");
  await shot("11-smithy-mid-fit", 1500);
  await shot("12-smithy-strike", 4500);
  await page.evaluate(() => { (window as any).__gunArtTimeScale = 1; });
  console.log("smithy:", (await page.textContent(".fitcount"))?.replace(/\s+/g, " ").trim(), JSON.stringify(await game(`(g) => g.meta.fitted`)));
  await game(`(g) => { g.fit("action", "overdrive"); }`);
  await page.waitForTimeout(900);
  await page.keyboard.press("Digit8");
  await shot("13-smithy-full", 400);
  await page.keyboard.press("Escape");

  // 6. climb again: the fitted parts are on the gun and excluded
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  console.log("new run:", JSON.stringify(await game(`(g) => ({ screen: g.screen, excluded: g.s.run.excluded })`)));
  await shot("14-hud-fitted", 900);

  // 7. the gun sheet: every part on the gun and on its card
  await page.setViewportSize({ width: 1760, height: 1240 });
  await boot("nogui=1&gunsheet=1");
  await page.waitForTimeout(500);
  const pages = Math.ceil((await page.evaluate(() => document.querySelector(".gs")!.scrollHeight)) / 1240);
  for (let i = 0; i < pages; i++) {
    await page.evaluate((y) => document.querySelector(".gs")!.scrollTo(0, y), i * 1240);
    await shot(`15-gunsheet-${i}`);
  }
} finally {
  await browser.close();
}
for (const e of errors) console.log(e);
if (errors.length) {
  console.log(`${errors.length} console error(s)`);
  process.exit(1);
}
