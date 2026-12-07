/**
 * Screenshots of guns in a real fight against a big horde (the bot plays, god mode):
 *   bun scripts/part-shots.ts -- --url http://localhost:3001 --out shots/parts [--only name] [--horde 160]
 * Each scene fits its parts with ?give=, waits, and takes three shots a moment apart (name-1.png ... name-3.png).
 */
import { mkdirSync } from "node:fs";
import { arg, launchBrowser } from "./browser";

const URL = arg("url", "http://localhost:3001");
const OUT = arg("out", "shots/parts");
const ONLY = arg("only", "");
const HORDE = arg("horde", "160");
const WAIT = Number(arg("wait", "6000"));

/** the events worth catching: shots are taken the frame one fires (a rail or a bolt only lasts a few frames) */
const BEAM = 25, ARC = 24, NOVA = 26, CONE = 27, BLAST = 13;
const CATCH: Record<string, number> = {
  "thunder-rail": BEAM, "tesla-coil": ARC, capacitor: BEAM, "leyden-jar": ARC, concussion: CONE, overdrive: NOVA,
  "frost-purge": NOVA, mortar: BLAST, "strike-caller": BLAST, "hallmark-storm-front": ARC, "hallmark-event-horizon": NOVA,
  "storm-step": ARC, salvo: BLAST, "rocket-rack": BLAST, "blink-mines": ARC,
};

const SCENES: [string, string[]][] = [
  ["thunder-rail", ["thunder-rail"]],
  ["tesla-coil", ["tesla-coil", "gatling"]],
  ["rocket-rack", ["rocket-rack"]],
  ["saw-launcher", ["saw-launcher"]],
  ["flamer", ["flamer", "gatling"]],
  ["singularity", ["singularity-rounds", "buckmaw"]],
  ["salvo", ["salvo-mag", "ripper"]],
  ["mortar", ["mortar", "gatling"]],
  ["orbit-saws-drone", ["orbit-saws", "hookbore"]],
  ["drone", ["drone", "cluster-rounds"]],
  ["hive", ["hive", "buckmaw"]],
  ["strike-caller", ["strike-caller", "gatling"]],
  ["lock-on", ["lock-on", "gatling"]],
  ["frost-purge", ["frost-purge", "rime-rounds", "ripper"]],
  ["leyden-jar", ["leyden-jar", "ripper"]],
  ["concussion", ["concussion", "buckmaw"]],
  ["capacitor", ["capacitor"]],
  ["overdrive", ["overdrive", "cinder-rounds"]],
  ["storm-step", ["storm-step", "cinder-rounds"]],
  ["blink-mines", ["blink-coil"]],
  ["hallmark-storm-front", ["thunder-rail", "tesla-coil", "cinder-rounds"]],
  ["hallmark-event-horizon", ["singularity-rounds", "mortar", "gatling"]],
  ["hallmark-sawstorm", ["saw-launcher", "orbit-saws"]],
  ["hallmark-steam-engine", ["flamer", "rime-rounds", "gatling"]],
];

mkdirSync(OUT, { recursive: true });
const browser = await launchBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on("pageerror", (e) => console.log(`[pageerror] ${e.message}`));
  for (const [name, parts] of SCENES) {
    if (ONLY && !name.includes(ONLY)) continue;
    await page.goto(`${URL}/?autostart=1&bot=1&god=1&nogui=1&seed=7&horde=${HORDE}&give=${parts.join(",")}`);
    await page.waitForFunction(() => (window as any).__game, null, { timeout: 30000 });
    await page.waitForTimeout(WAIT);
    const want = CATCH[name] ?? -1;
    for (let k = 1; k <= 3; k++) {
      if (want >= 0) {
        await page.waitForFunction((t) => {
          const q = (window as any).__game.game.s.events;
          for (let i = 0; i < q.n; i++) if (q.type[i] === t) return true;
          return false;
        }, want, { polling: "raf", timeout: 8000 }).catch(() => {});
      }
      await page.screenshot({ path: `${OUT}/${name}-${k}.png` });
      await page.waitForTimeout(650);
    }
    const st = await page.evaluate(() => { const g = (window as any).__game; return `${g.stats.enemies} enemies, ${g.stats.bullets} bullets, ${g.stats.calls} calls, ${g.stats.simMs} ms sim`; });
    console.log(`${name}: ${st}`);
  }
} finally {
  await browser.close();
}
