// Style mock B: "Neon soot, shonen action". ?view=start|smithy|title, ?t=<seconds> freezes time for screenshots.
import type { Scene } from "./kit";
import { smithy } from "./smithy";
import { start } from "./start";
import { title } from "./title";

const scenes: Record<string, Scene> = { start, smithy, title };
const q = new URLSearchParams(location.search);
const scene = scenes[q.get("view") ?? "start"] ?? start;
const frozen = q.has("t") ? Number(q.get("t")) : null;

document.documentElement.style.cssText = "height:100%;background:#120822";
document.body.style.cssText = "margin:0;height:100%;overflow:hidden;background:#120822";
const host = document.getElementById("mock")!;
const canvas = document.createElement("canvas");
canvas.style.cssText = "display:block;width:100vw;height:100vh";
host.append(canvas);
const ctx = canvas.getContext("2d")!;

let baked: HTMLCanvasElement | null = null;
let W = 1440, H = 900, scale = 1;

function resize(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const w = window.innerWidth, h = window.innerHeight;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  scale = Math.min(w / 1440, h / 900) * dpr;
  W = canvas.width / scale; H = canvas.height / scale;
  if (scene.bake) {
    baked = document.createElement("canvas");
    baked.width = canvas.width; baked.height = canvas.height;
    const b = baked.getContext("2d")!;
    b.scale(scale, scale);
    scene.bake(b, W, H);
  }
}
window.addEventListener("resize", resize);
resize();

function frame(now: number): void {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  scene.draw(ctx, W, H, frozen ?? now / 1000, baked);
  (window as unknown as { __mockReady: boolean }).__mockReady = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
