// Style mock C, "Pop-print cel": saturated anime cel on cream paper, halftone and riso misregistration.
// Views: ?view=start (default) | smithy | title. `?t=<seconds>` freezes the clock for screenshots.
import { g, makeGrain, setCtx, setTime } from "./ink.ts";
import { smithyView } from "./smithy.ts";
import { startView } from "./start.ts";
import { titleView } from "./title.ts";

const params = new URLSearchParams(location.search);
const view = params.get("view") ?? "start";
const frozen = params.get("t");

document.body.style.cssText = "margin:0;overflow:hidden;background:#f8eeda";
const host = document.getElementById("mock")!;
const canvas = document.createElement("canvas");
canvas.style.cssText = "display:block;width:100vw;height:100vh";
host.replaceChildren(canvas);
const ctx = canvas.getContext("2d")!;

let frame: (t: number) => void = () => {};
let grain: CanvasPattern | null = null;
let VW = 1440;
let VH = 900;
let scale = 1;

function resize(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const hgt = window.innerHeight;
  // 900 virtual units tall; never narrower than 1280 units
  let s = hgt / 900;
  if (w / s < 1280) s = w / 1280;
  VW = w / s;
  VH = hgt / s;
  scale = s * dpr;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(hgt * dpr);
  setCtx(ctx, scale);
  setTime(0);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  frame = view === "smithy" ? smithyView(VW, VH) : view === "title" ? titleView(VW, VH) : startView(VW, VH);
  grain = ctx.createPattern(makeGrain(), "repeat");
}

function tick(ms: number): void {
  const t = frozen !== null ? Number(frozen) : ms / 1000;
  setCtx(ctx, scale);
  setTime(t);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  frame(t);
  if (grain) {
    g.save();
    g.globalCompositeOperation = "multiply";
    g.fillStyle = grain;
    g.fillRect(0, 0, VW, VH);
    g.restore();
  }
  (window as unknown as { __mockReady?: boolean }).__mockReady = true;
  requestAnimationFrame(tick);
}

window.addEventListener("resize", resize);
resize();
requestAnimationFrame(tick);
