// STUB (A): returns the debug renderer. A replaces it with three.js, the baked sheet and instanced batches.
import type { Renderer } from "../core/types";
import { createDebugDraw } from "./debugDraw";

/** True while this returns the Canvas2D stub (main.ts then shows no separate debug overlay). */
export const RENDERER_IS_STUB = true;

export function createRenderer(canvas: HTMLCanvasElement): Renderer {
  return createDebugDraw(canvas);
}
