// Palette colours as floats for instance tints. Refreshed in place whenever the sheet is redrawn.
import { config } from "../config";

type PalKey = keyof typeof config.render.palette;

/** r, g, b for every palette key; arrays are kept, values rewritten by refreshColors(). */
export const COL = {} as Record<PalKey, Float32Array>;

export function refreshColors(): void {
  const p = config.render.palette as Record<string, string>;
  for (const k in p) {
    const n = parseInt(p[k]!.slice(1), 16);
    const a = (COL as Record<string, Float32Array>)[k] ?? ((COL as Record<string, Float32Array>)[k] = new Float32Array(3));
    a[0] = ((n >> 16) & 255) / 255; a[1] = ((n >> 8) & 255) / 255; a[2] = (n & 255) / 255;
  }
}
