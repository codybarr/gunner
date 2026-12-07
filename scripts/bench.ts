/**
 * The perf check. Run with no other headless browser alive (AGENTS.md), against a running server:
 *   bun run bench -- --url "http://localhost:3000/?scene=stress&nogui=1"
 * Loads the stress scene (300 enemies, 600 bullets, ~1,000 particles) at 1440×900, deviceScaleFactor 2 and reports:
 *   - median requestAnimationFrame interval over 5 s (and the 95th percentile)
 *   - stats.simMs (simulation JS per frame), draw calls, instances, particles
 *   - render ms: 60 frames drawn back to back with one readPixels at the end, divided by 60
 *     (CPU submission + GPU work, the GPU is forced to finish by the readback)
 * Exits 1 when any budget is over.
 */
import { arg, launchBrowser } from "./browser";

const URL = arg("url", "http://localhost:3000/?scene=stress&nogui=1");
const SECONDS = Number(arg("seconds", "5"));
const BUDGET = { frameMs: 16.7, simMs: 4, renderMs: 4, calls: 16 };

const browser = await launchBrowser();
let over = false;
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__game, null, { timeout: 30000 });
  await page.waitForTimeout(1500); // let the pools fill and the particles reach steady state

  const raf = await page.evaluate(
    (seconds) =>
      new Promise<{ median: number; p95: number; frames: number }>((resolve) => {
        const ivs: number[] = [];
        let last = performance.now();
        const t0 = last;
        const tick = (now: number) => {
          ivs.push(now - last);
          last = now;
          if (now - t0 < seconds * 1000) requestAnimationFrame(tick);
          else {
            ivs.sort((a, b) => a - b);
            resolve({ median: ivs[ivs.length >> 1]!, p95: ivs[Math.floor(ivs.length * 0.95)]!, frames: ivs.length });
          }
        };
        requestAnimationFrame(tick);
      }),
    SECONDS,
  );

  const r = await page.evaluate(() => {
    const g = (window as any).__game;
    const renderer = g.renderer, s = g.game.s;
    const gl: WebGLRenderingContext =
      renderer.gl ?? (document.getElementById("game") as HTMLCanvasElement).getContext("webgl2");
    const px = new Uint8Array(4);
    renderer.draw(s, 0, 1 / 60);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const t0 = performance.now();
    for (let i = 0; i < 60; i++) renderer.draw(s, 0, 1 / 60);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const renderMs = (performance.now() - t0) / 60;
    const info = renderer.info?.() ?? {};
    return {
      renderMs, calls: renderer.calls(), simMs: g.stats.simMs, enemies: s.enemies.n, bullets: s.bullets.n,
      particles: info.particles ?? -1, splats: info.splats ?? -1, instances: info.instances ?? -1,
      gpu: (() => {
        const ext = gl.getExtension("WEBGL_debug_renderer_info");
        return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "?";
      })(),
    };
  });

  // rAF timestamps in headless Chromium are coarse: a clean 60 Hz median reads 16.67–16.70, so allow 0.05 ms
  const line = (name: string, v: number, budget: number, unit = "ms") => {
    const bad = v > budget + (unit === "ms" ? 0.05 : 0);
    if (bad) over = true;
    return `${bad ? "OVER" : "ok  "}  ${name.padEnd(22)} ${v.toFixed(unit === "ms" ? 2 : 0).padStart(7)} ${unit.padEnd(5)} (budget ${budget})`;
  };
  console.log(`stress: ${r.enemies} enemies · ${r.bullets} bullets · ${r.particles} particles · ${r.splats} splats · ${r.instances} instances`);
  console.log(`gpu: ${r.gpu}`);
  console.log(line("frame median (rAF)", raf.median, BUDGET.frameMs));
  console.log(`      frame p95               ${raf.p95.toFixed(2).padStart(7)} ms    (${raf.frames} frames)`);
  console.log(line("sim (JS)", r.simMs, BUDGET.simMs));
  console.log(line("render (CPU+GPU)", r.renderMs, BUDGET.renderMs));
  console.log(line("draw calls", r.calls, BUDGET.calls, "calls"));
  for (const e of errors) console.log(`[error] ${e}`);
  if (errors.length) over = true;
} finally {
  await browser.close();
}
if (over) {
  console.log("over budget");
  process.exit(1);
}
