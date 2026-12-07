/**
 * The perf check. Run with no other headless browser alive (AGENTS.md), against a running server:
 *   bun run bench -- --url "http://localhost:3000/?scene=stress&nogui=1"
 * Loads the stress scene (300 enemies, 600 bullets, ~1,000 particles) at 1440×900, deviceScaleFactor 2 and reports:
 *   - median requestAnimationFrame interval over 5 s (and the 95th percentile)
 *   - stats.simMs (simulation JS per frame), draw calls, instances, particles
 *   - render ms: 60 frames drawn back to back with one readPixels at the end, divided by 60
 *     (CPU submission + GPU work, the GPU is forced to finish by the readback)
 * Real play (the second check in docs/spike-plan.md, "Perf check"):
 *   bun run bench -- --url "http://localhost:3000/?autostart=1&bot=1&seed=7&god=1&nogui=1" --seconds 60 \
 *     --give buckmaw,gatling,nova-mag,cluster-rounds,flamer,lock-on,storm-step,drone   (add &horde=300 to the url for a crowd)
 * gives the parts with debug.give, patches up at every bench so the bot keeps climbing, and also reports the worst
 * frame after the first second, frames over 33 ms, sim ms over the run (from the 4 Hz stats) and the JS heap every
 * second for the last 30 s (its slope: a steady climb over ~1 MB/s means something allocates per frame).
 * Exits 1 when any budget is over.
 */
import { arg, launchBrowser } from "./browser";

const URL = arg("url", "http://localhost:3000/?scene=stress&nogui=1");
const SECONDS = Number(arg("seconds", "5"));
const GIVE = arg("give", "").split(",").filter(Boolean);
const BUDGET = { frameMs: 16.7, simMs: 4, renderMs: 4, calls: 16, worstMs: 33, heapMBs: 1 };

const browser = await launchBrowser();
let over = false;
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__game, null, { timeout: 30000 });
  if (GIVE.length) {
    await page.evaluate((ids) => {
      const g = (window as any).__game.game;
      for (const id of ids) g.debug.give(id);
      // keep climbing: take nothing at every bench
      setInterval(() => { if (g.s.run.phase === "bench") g.patchUp(); }, 250);
    }, GIVE);
    const fitted = await page.evaluate(() => Object.values((window as any).__game.game.s.gun.parts).filter(Boolean).map((p: any) => p.id));
    console.log(`gun: ${fitted.join(" + ")}`);
  }
  await page.waitForTimeout(1500); // let the pools fill and the particles reach steady state

  const raf = await page.evaluate(
    (seconds) =>
      new Promise<{ median: number; p95: number; frames: number; worst: number; over33: number; sims: number[]; heap: number[]; calls: number; peakEnemies: number; peakBullets: number }>((resolve) => {
        const ivs: number[] = [], sims: number[] = [], heap: number[] = [];
        const g = (window as any).__game;
        let last = performance.now(), nextSample = last + 1000, worst = 0, over33 = 0, calls = 0, peakEnemies = 0, peakBullets = 0;
        const t0 = last;
        const tick = (now: number) => {
          const iv = now - last;
          ivs.push(iv);
          if (now - t0 > 1000) { worst = Math.max(worst, iv); if (iv > 33) over33++; }
          last = now;
          calls = Math.max(calls, g.renderer.calls());
          peakEnemies = Math.max(peakEnemies, g.game.s.enemies.n);
          peakBullets = Math.max(peakBullets, g.game.s.bullets.n);
          if (now >= nextSample) {
            nextSample += 1000;
            sims.push(g.stats.simMs);
            const mem = (performance as any).memory;
            if (mem && now - t0 > (seconds - 30) * 1000) heap.push(mem.usedJSHeapSize / 1048576);
          }
          if (now - t0 < seconds * 1000) requestAnimationFrame(tick);
          else {
            ivs.sort((a, b) => a - b);
            resolve({ median: ivs[ivs.length >> 1]!, p95: ivs[Math.floor(ivs.length * 0.95)]!, frames: ivs.length, worst, over33, sims, heap, calls, peakEnemies, peakBullets });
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
    return `${bad ? "OVER" : "ok  "}  ${name.padEnd(22)} ${v.toFixed(unit === "calls" ? 0 : 2).padStart(7)} ${unit.padEnd(5)} (budget ${budget})`;
  };
  console.log(`stress: ${r.enemies} enemies · ${r.bullets} bullets · ${r.particles} particles · ${r.splats} splats · ${r.instances} instances`);
  console.log(`gpu: ${r.gpu}`);
  console.log(line("frame median (rAF)", raf.median, BUDGET.frameMs));
  console.log(`      frame p95               ${raf.p95.toFixed(2).padStart(7)} ms    (${raf.frames} frames)`);
  console.log(`      worst frame after 1 s   ${raf.worst.toFixed(2).padStart(7)} ms    (${raf.over33} over 33 ms)`);
  if (SECONDS >= 20) {
    if (raf.worst > BUDGET.worstMs) { over = true; console.log("OVER  a frame over 33 ms after the first second"); }
    const sims = raf.sims.slice().sort((a, b) => a - b);
    console.log(`      sim over the run        ${sims[sims.length >> 1]!.toFixed(3).padStart(7)} ms median, ${sims[sims.length - 1]!.toFixed(3)} ms worst 4 Hz average`);
    console.log(`      peak bodies             ${raf.peakEnemies} enemies, ${raf.peakBullets} bullets, ${raf.calls} draw calls at most`);
    const h = raf.heap;
    if (h.length > 2) {
      const n = h.length, mx = (n - 1) / 2, my = h.reduce((a, b) => a + b, 0) / n;
      let num = 0, den = 0;
      for (let i = 0; i < n; i++) { num += (i - mx) * (h[i]! - my); den += (i - mx) * (i - mx); }
      const slope = num / den;
      console.log(line("heap slope", slope, BUDGET.heapMBs, "MB/s"));
      console.log(`      heap (MB, 1 Hz)         ${h.map((v) => v.toFixed(1)).join(" ")}`);
    }
  }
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
