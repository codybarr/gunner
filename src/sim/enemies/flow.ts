// One flow field toward the player: a breadth-first flood from the player's tile over non-solid tiles.
// Rebuilt at config.enemies.flowHz, and at once when the floor changes (new floor, a door shut).
import type { Floor, SimState } from "../../core/types";
import { config } from "../../config";

export const UNREACHED = 0xffff;

export const flow = {
  w: 0, h: 0,
  /** steps to the player's tile; UNREACHED where the flood didn't get */ dist: new Uint16Array(1),
  queue: new Int32Array(1),
  floor: null as Floor | null, version: -1, builtAt: -1, px: -1, py: -1,
};

/** 8 neighbours: dx, dy. Diagonals only when both orthogonal tiles are open (no corner cutting). */
export const NX = new Int8Array([1, -1, 0, 0, 1, 1, -1, -1]);
export const NY = new Int8Array([0, 0, 1, -1, 1, -1, 1, -1]);

/** Rebuild if stale. Call once per tick before reading. */
export function updateFlow(s: SimState): void {
  const f = s.floor, p = s.player;
  const due = s.time - flow.builtAt >= 1 / config.enemies.flowHz || s.time < flow.builtAt;
  if (flow.floor === f && flow.version === f.version && !due) return;
  buildFlow(f, Math.floor(p.x), Math.floor(p.y));
  flow.builtAt = s.time;
}

export function buildFlow(f: Floor, px: number, py: number): void {
  const w = f.w, h = f.h, size = w * h;
  if (flow.dist.length < size) { flow.dist = new Uint16Array(size); flow.queue = new Int32Array(size); }
  const dist = flow.dist, queue = flow.queue, solid = f.solid;
  dist.fill(UNREACHED, 0, size);
  flow.w = w; flow.h = h; flow.floor = f; flow.version = f.version; flow.px = px; flow.py = py;
  if (px < 0 || py < 0 || px >= w || py >= h) return;
  const maxD = config.enemies.flowMaxDist;
  let head = 0, tail = 0;
  const p0 = py * w + px;
  dist[p0] = 0;
  queue[tail++] = p0;
  while (head < tail) {
    const c = queue[head++]!;
    const d = dist[c]! + 1;
    if (d > maxD) continue;
    const cx = c % w, cy = (c - cx) / w;
    // 4-neighbour flood: distances are steps; the gradient read in update.ts uses 8 neighbours
    if (cx + 1 < w) { const nb = c + 1; if (dist[nb] === UNREACHED && !solid[nb]) { dist[nb] = d; queue[tail++] = nb; } }
    if (cx > 0) { const nb = c - 1; if (dist[nb] === UNREACHED && !solid[nb]) { dist[nb] = d; queue[tail++] = nb; } }
    if (cy + 1 < h) { const nb = c + w; if (dist[nb] === UNREACHED && !solid[nb]) { dist[nb] = d; queue[tail++] = nb; } }
    if (cy > 0) { const nb = c - w; if (dist[nb] === UNREACHED && !solid[nb]) { dist[nb] = d; queue[tail++] = nb; } }
  }
}

/** Steps from tile (tx, ty) to the player; UNREACHED if solid, out of bounds or beyond the flood. */
export function flowDist(tx: number, ty: number): number {
  if (tx < 0 || ty < 0 || tx >= flow.w || ty >= flow.h) return UNREACHED;
  return flow.dist[ty * flow.w + tx]!;
}

const dir = { x: 0, y: 0 };

/**
 * Unit direction downhill from world point (x, y), written to `out`; returns false where the field has nothing
 * (unreached tile, or at the player's tile). Picks the lowest of the 8 neighbours.
 */
export function flowDir(x: number, y: number, out: { x: number; y: number }): boolean {
  const tx = Math.floor(x), ty = Math.floor(y);
  const here = flowDist(tx, ty);
  if (here === UNREACHED || here === 0) return false;
  let best = -1, bestScore = here;
  for (let k = 0; k < 8; k++) {
    const nx = tx + NX[k]!, ny = ty + NY[k]!;
    const d = flowDist(nx, ny);
    if (d === UNREACHED) continue;
    // a diagonal (4-neighbour flood) drops by 2 when it is the straighter way; never cut a corner
    if (k >= 4 && (flowDist(nx, ty) === UNREACHED || flowDist(tx, ny) === UNREACHED)) continue;
    if (d < bestScore) { bestScore = d; best = k; }
  }
  if (best < 0) return false;
  // aim at the centre of the chosen tile: keeps bodies off the corners they'd otherwise scrape
  dir.x = tx + NX[best]! + 0.5 - x;
  dir.y = ty + NY[best]! + 0.5 - y;
  const len = Math.sqrt(dir.x * dir.x + dir.y * dir.y) || 1;
  out.x = dir.x / len; out.y = dir.y / len;
  return true;
}
