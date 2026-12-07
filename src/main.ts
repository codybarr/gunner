// Browser entry: canvas, input, loop, renderer, UI, tuning.
import { clearEdges } from "./core/input";
import { BF, Ev, Team, type Vec2 } from "./core/types";
import { config } from "./config";
import { fillBotInput } from "./dev/bot";
import { fillHorde, fillStress } from "./dev/stress";
import { createGame } from "./game";
import { localStore } from "./meta/save";
import { createDebugDraw } from "./render/debugDraw";
import { createRenderer, RENDERER_IS_STUB } from "./render/index";
import { createTuningPanel, loadTuning } from "./tuning";
import { createUi } from "./ui/index";

const q = new URLSearchParams(location.search);
const flag = (k: string) => q.get(k) === "1";
const seedArg = q.get("seed");
const SEED = seedArg !== null ? Number(seedArg) >>> 0 : undefined;
const STRESS = q.get("scene") === "stress";
const BOT = flag("bot");
/** ?horde=n: keep n enemies round the player (real play against a crowd); ?give=a,b: fit these parts at the start */
const HORDE = Math.max(0, Number(q.get("horde") ?? 0) | 0);
const GIVE = (q.get("give") ?? "").split(",").filter(Boolean);

loadTuning();
const proofEvery = q.get("proofEvery");
if (proofEvery !== null && Number(proofEvery) > 0) config.meta.proofEvery = Number(proofEvery);

const game = createGame({ store: localStore(), seed: SEED ?? 1 });
const s = game.s;
// with ?seed=n the climbs are seeded n, n+1, n+2... (the UI's Climb passes no seed)
if (SEED !== undefined) {
  const startRun = game.startRun.bind(game);
  let next = SEED;
  game.startRun = (seed) => startRun(seed ?? next++);
}
s.god = flag("god") || STRESS;

const gameCanvas = document.getElementById("game") as HTMLCanvasElement;
const debugCanvas = document.getElementById("debug") as HTMLCanvasElement;
const renderer = createRenderer(gameCanvas);
const overlay = flag("debug") && !RENDERER_IS_STUB ? createDebugDraw(debugCanvas, true) : null;
if (overlay) debugCanvas.classList.add("on");
const ui = createUi(document.getElementById("ui")!, game);
if (!flag("nogui")) createTuningPanel();

function resize(): void {
  const dpr = Math.min(devicePixelRatio || 1, config.render.maxDpr);
  renderer.resize(innerWidth, innerHeight, dpr);
  overlay?.resize(innerWidth, innerHeight, dpr);
}
window.addEventListener("resize", resize);
resize();

// ---- input: keyboard and mouse into s.input (edges are held until a tick consumes them)
const keys = new Set<string>();
let mouseX = innerWidth / 2, mouseY = innerHeight / 2;
let edgeFire = false, edgeRelease = false, edgeReload = false, edgeDash = false, edgeInteract = false, fireHeld = false;
window.addEventListener("keydown", (e) => {
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === "KeyR") edgeReload = true;
  if (e.code === "Space") { edgeDash = true; e.preventDefault(); }
  if (e.code === "KeyE") edgeInteract = true;
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", () => { keys.clear(); fireHeld = false; });
gameCanvas.addEventListener("pointermove", (e) => { mouseX = e.clientX; mouseY = e.clientY; });
gameCanvas.addEventListener("pointerdown", (e) => { if (e.button === 0) { fireHeld = true; edgeFire = true; } });
window.addEventListener("pointerup", (e) => { if (e.button === 0) { fireHeld = false; edgeRelease = true; } });
gameCanvas.addEventListener("contextmenu", (e) => e.preventDefault());

const aim: Vec2 = { x: 0, y: 0 };
function readInput(): void {
  const i = s.input;
  if (BOT) { fillBotInput(s, i); return; }
  i.moveX = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
  i.moveY = (keys.has("KeyS") ? 1 : 0) - (keys.has("KeyW") ? 1 : 0);
  renderer.screenToWorld(mouseX, mouseY, aim);
  i.aimX = aim.x; i.aimY = aim.y;
  i.fire = fireHeld;
  if (edgeFire) i.firePressed = true;
  if (edgeRelease) i.fireReleased = true;
  if (edgeReload) i.reload = true;
  if (edgeDash) i.dash = true;
  if (edgeInteract) i.interact = true;
  edgeFire = edgeRelease = edgeReload = edgeDash = edgeInteract = false;
}

if (flag("autostart") || STRESS) game.startRun();
if (STRESS) fillStress(s);
if (GIVE.length) {
  for (const id of GIVE) game.debug.give(id);
  // keep the given gun through the climb: take nothing at a bench
  if (BOT) setInterval(() => { if (s.run.phase === "bench") game.patchUp(); }, 250);
}

// ---- stats for scripts (window.__game), at 4 Hz
const stats = { fps: 0, frameMs: 0, simMs: 0, enemies: 0, bullets: 0, calls: 0 };
(window as unknown as { __game: unknown }).__game = { game, renderer, config, stats };
let statT = 0, statFrames = 0, statSim = 0;

// ---- pause while the tab is hidden; no catch-up burst on return
let hidden = document.hidden;
document.addEventListener("visibilitychange", () => {
  hidden = document.hidden;
  keys.clear(); fireHeld = false;
  last = performance.now();
  acc = 0;
});

// ---- hit-stop: a few frames of slowed time on a hurt, or a kill by a bell shot or a blast
let stopT = 0, stopGap = 0;
function hitStop(): void {
  const q = s.events, b = s.bullets, r = config.render;
  let want = 0, kills = 0, blast = false;
  for (let i = 0; i < q.n; i++) {
    const t = q.type[i];
    if (t === Ev.PlayerHurt) want = Math.max(want, r.hitStopHurt);
    else if (t === Ev.EnemyDie) kills++;
    else if (t === Ev.Blast && q.b[i] !== Team.HurtsPlayer) blast = true;
  }
  if (kills > 0 && want === 0) {
    let bell = blast && kills >= config.render.hitStopBlastKills;
    for (let i = 0; i < b.n && !bell; i++) if (b.flags[i]! & BF.Bell) bell = true;
    if (bell) want = r.hitStopKill;
  }
  if (want > 0 && stopGap <= 0) { stopT = want; stopGap = r.hitStopGap; }
}

// ---- the frame
const DT = 1 / 60;
let acc = 0;
let last = performance.now();
function frame(now: number): void {
  const dtReal = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (hidden) { requestAnimationFrame(frame); return; }
  acc += stopT > 0 ? dtReal * config.render.hitStopScale : dtReal;
  if (stopT > 0) stopT -= dtReal;
  if (stopGap > 0) stopGap -= dtReal;
  s.events.n = 0; // presentation events live for one frame
  readInput();
  const t0 = performance.now();
  let steps = 0;
  while (acc >= DT && steps < 3) {
    game.step(DT);
    clearEdges(s.input);
    acc -= DT;
    steps++;
  }
  if (acc > DT) acc = DT;
  if (steps > 0) hitStop();
  if (STRESS) fillStress(s);
  if (HORDE > 0) fillHorde(s, HORDE);
  statSim += performance.now() - t0;
  renderer.draw(s, acc / DT, dtReal);
  overlay?.draw(s, acc / DT, dtReal);
  ui.update(game, dtReal);
  statFrames++;
  statT += dtReal;
  if (statT >= 0.25) {
    stats.fps = Math.round(statFrames / statT);
    stats.frameMs = +((statT * 1000) / statFrames).toFixed(2);
    stats.simMs = +(statSim / statFrames).toFixed(3);
    stats.enemies = s.enemies.n;
    stats.bullets = s.bullets.n;
    stats.calls = renderer.calls();
    statT = 0; statFrames = 0; statSim = 0;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
