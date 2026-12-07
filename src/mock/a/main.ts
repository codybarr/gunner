// Style mock A, "Sunlit gunsmith's town": ?view=start | smithy | title. All art is procedural Canvas2D.
import type { Ctx } from "./ink";
import { startView } from "./start";
import { smithyView } from "./smithy";
import { titleView } from "./title";

export interface View {
  /** Paint everything that doesn't move, once per resize. `res` is device pixels per design unit. */
  bake(W: number, H: number, res: number): void;
  draw(c: Ctx, t: number, W: number, H: number): void;
}

const params = new URLSearchParams(location.search);
const views: Record<string, View> = { start: startView, smithy: smithyView, title: titleView };
const view = views[params.get("view") ?? "start"] ?? startView;
const frozen = params.has("t") ? Number(params.get("t")) : null;

document.documentElement.style.cssText = "height:100%;background:#2b1a3a";
document.body.style.cssText = "margin:0;height:100%;overflow:hidden;cursor:crosshair";
document.getElementById("mock")?.remove();
const canvas = document.createElement("canvas");
canvas.style.cssText = "display:block;width:100vw;height:100vh";
document.body.append(canvas);
const ctx = canvas.getContext("2d")!;

let W = 1280, H = 800, res = 1;
function resize(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth, h = window.innerHeight;
  // Design space is 800 units tall and at least 1280 wide; wider windows see more of the scene.
  const s = Math.min(w / 1280, h / 800);
  W = w / s; H = h / s; res = s * dpr;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  view.bake(W, H, res);
}
window.addEventListener("resize", resize);
resize();

function frame(now: number): void {
  const t = frozen ?? now / 1000;
  ctx.setTransform(res, 0, 0, res, 0, 0);
  view.draw(ctx, t, W, H);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
(window as unknown as { __mock: string }).__mock = "a";
