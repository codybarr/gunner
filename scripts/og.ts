// `mise run og`: render public/og.png, the 1200x630 card link previews show (iMessage, X, Slack...).
// It is the title screen itself, in card mode (data-card on <title-scene>): the logo, the horde, the gunsmith,
// frozen on one frame, with the tagline where the menu was. The same picture comes out every time.
//   bun scripts/og.ts [--out public/og.png]
// Runs its own server on a private port; nothing needs to be up. Always closes the browser.
import { arg, launchBrowser } from "./browser";

const PORT = 4419, W = 1200, H = 630;
const OUT = arg("out", "public/og.png");
const base = `http://localhost:${PORT}/`;
// process.execPath, not "bun": mise's bun shim would put its own PORT back
const server = Bun.spawn([process.execPath, "server.ts"], {
  cwd: `${import.meta.dir}/..`,
  env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1" },
  stdout: "ignore",
  stderr: "inherit",
});
let browser: Awaited<ReturnType<typeof launchBrowser>> | undefined;
try {
  let up = false;
  for (let i = 0; i < 100 && !up; i++) {
    up = await fetch(base).then((r) => r.ok).catch(() => false);
    if (!up) await Bun.sleep(200);
  }
  if (!up) throw new Error(`server did not come up on ${base}`);
  browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // a fresh save, so the title shows (it only shows when the game opens at the smithy)
  await page.goto(`${base}?nogui=1`);
  await page.evaluate(() => localStorage.clear());
  await page.goto(`${base}?nogui=1`);
  await page.waitForSelector("title-scene");
  await page.evaluate(() => { document.querySelector<HTMLElement>("title-scene")!.dataset.card = ""; });
  await page.waitForTimeout(800);
  if (errors.length) throw new Error(errors.join("\n"));
  await page.screenshot({ path: OUT });
  console.log(`${OUT} (${W}x${H})`);
} finally {
  await browser?.close();
  server.kill();
}
