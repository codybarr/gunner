/**
 * Load a URL, wait, fail on any console error, screenshot, print window.__game.stats.
 *   bun run smoke -- --url "http://localhost:3000/?autostart=1&bot=1&seed=7" --out shots --wait 4000
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, launchBrowser } from "./browser";

const URL = arg("url", "http://localhost:3000/?autostart=1&bot=1&seed=7");
const OUT = arg("out", "shots");
const WAIT = Number(arg("wait", "4000"));
mkdirSync(OUT, { recursive: true });

const errors: string[] = [];
const browser = await launchBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on("console", (m) => { if (m.type() === "error") errors.push(`[console] ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`[pageerror] ${e.message}`));
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__game, null, { timeout: 30000 });
  await page.waitForTimeout(WAIT);
  const file = join(OUT, "smoke.png");
  await page.screenshot({ path: file });
  const stats = await page.evaluate(() => (window as any).__game.stats);
  console.log(JSON.stringify(stats));
  console.log(`screenshot → ${file}`);
} finally {
  await browser.close();
}
for (const e of errors) console.log(e);
if (errors.length) {
  console.log(`${errors.length} console error(s)`);
  process.exit(1);
}
