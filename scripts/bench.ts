/**
 * STUB (A): median requestAnimationFrame interval over 5 s. Run with no other headless browser alive (AGENTS.md).
 *   bun run bench -- --url "http://localhost:3000/?scene=stress&nogui=1"
 */
import { arg, launchBrowser } from "./browser";

const URL = arg("url", "http://localhost:3000/?scene=stress&nogui=1");
const browser = await launchBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  page.on("pageerror", (e) => console.log(`[pageerror] ${e.message}`));
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__game, null, { timeout: 30000 });
  await page.waitForTimeout(1000);
  const r = await page.evaluate(
    () =>
      new Promise<{ median: number; simMs: number; calls: number }>((resolve) => {
        const ivs: number[] = [];
        let last = performance.now();
        const t0 = last;
        const tick = (now: number) => {
          ivs.push(now - last);
          last = now;
          if (now - t0 < 5000) requestAnimationFrame(tick);
          else {
            ivs.sort((a, b) => a - b);
            const st = (window as any).__game.stats;
            resolve({ median: ivs[ivs.length >> 1]!, simMs: st.simMs, calls: st.calls });
          }
        };
        requestAnimationFrame(tick);
      }),
  );
  console.log(`frame median ${r.median.toFixed(2)} ms · sim ${r.simMs} ms · calls ${r.calls}`);
} finally {
  await browser.close();
}
