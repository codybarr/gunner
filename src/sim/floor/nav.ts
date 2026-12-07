// nextGoal: where a player who wants to progress should walk now. For the bot and, later, a minimap arrow.
// Floors are a single chain of rooms (gen.ts), so the goal is the next room on it that isn't clear (its middle), else the
// stair. A breadth-first distance field over open tiles toward the goal is rebuilt only when the goal or the floor
// changes; each call then returns the farthest point a few steps down that field that the player can walk to in a
// straight line.
import type { Floor, SimState, Vec2 } from "../../core/types";
import { castTiles } from "./tiles";

/** Tiles of path looked ahead for a straight-line waypoint. */
const LOOKAHEAD = 8;

let dist = new Int32Array(0);
let queue = new Int32Array(0);
let builtFor = -1;           // goal tile the field was built for
let builtVersion = -1;       // floor.version it was built at
let builtFloor: Floor | null = null;
let builtTiles: Uint8Array | null = null;
const hit = { x: 0, y: 0, nx: 0, ny: 0 };

/** Breadth-first distance (4-connected, open tiles) from `goal` to every tile; -1 where unreachable. */
function build(f: Floor, goal: number): void {
  const n = f.w * f.h;
  if (dist.length < n) { dist = new Int32Array(n); queue = new Int32Array(n); }
  dist.fill(-1, 0, n);
  const w = f.w, solid = f.solid;
  let qh = 0, qt = 0;
  dist[goal] = 0;
  queue[qt++] = goal;
  while (qh < qt) {
    const c = queue[qh++]!, d = dist[c]! + 1, x = c % w;
    if (x > 0 && dist[c - 1] === -1 && !solid[c - 1]) { dist[c - 1] = d; queue[qt++] = c - 1; }
    if (x < w - 1 && dist[c + 1] === -1 && !solid[c + 1]) { dist[c + 1] = d; queue[qt++] = c + 1; }
    if (c >= w && dist[c - w] === -1 && !solid[c - w]) { dist[c - w] = d; queue[qt++] = c - w; }
    if (c + w < n && dist[c + w] === -1 && !solid[c + w]) { dist[c + w] = d; queue[qt++] = c + w; }
  }
  builtFor = goal;
  builtVersion = f.version;
  builtFloor = f;
  builtTiles = f.tiles;
}

/** A straight walk from (x0, y0) to (x1, y1) with a body of radius r touches no wall (three parallel rays). */
function clear(f: Floor, x0: number, y0: number, x1: number, y1: number, r: number): boolean {
  const dx = x1 - x0, dy = y1 - y0, len = Math.sqrt(dx * dx + dy * dy) || 1;
  const ox = (-dy / len) * r, oy = (dx / len) * r;
  return !castTiles(f, x0, y0, x1, y1, hit) && !castTiles(f, x0 + ox, y0 + oy, x1 + ox, y1 + oy, hit) &&
    !castTiles(f, x0 - ox, y0 - oy, x1 - ox, y1 - oy, hit);
}

/** The tile goal for now: the first main-path room not yet clear, else the stair. */
export function goalTile(f: Floor): number {
  const rooms = f.rooms;
  for (let i = 0; i < rooms.length; i++) {
    const r = rooms[i]!;
    if (!r.onPath || r.state === "clear") continue;
    if (r.kind === "stair") break;
    return r.cy * f.w + r.cx;
  }
  return Math.floor(f.stairY) * f.w + Math.floor(f.stairX);
}

/** Where to walk now to progress (world coordinates, written to `out`). Allocation-free. */
export function nextGoal(s: SimState, out: Vec2): Vec2 {
  const f = s.floor, p = s.player;
  const goal = goalTile(f);
  if (goal !== builtFor || f.version !== builtVersion || f !== builtFloor || f.tiles !== builtTiles) build(f, goal);
  const w = f.w;
  let tx = Math.floor(p.x), ty = Math.floor(p.y);
  let c = ty * w + tx;
  out.x = (goal % w) + 0.5;
  out.y = Math.floor(goal / w) + 0.5;
  if (tx < 0 || ty < 0 || tx >= w || ty >= f.h || dist[c]! < 0) return out;
  // follow the field downhill; keep the farthest step still in a straight line
  let bx = tx + 0.5, by = ty + 0.5;
  for (let k = 0; k < LOOKAHEAD && dist[c]! > 0; k++) {
    const d = dist[c]!;
    const x = c % w;
    let nxt = -1;
    if (x > 0 && dist[c - 1] === d - 1) nxt = c - 1;
    else if (x < w - 1 && dist[c + 1] === d - 1) nxt = c + 1;
    else if (dist[c - w] === d - 1) nxt = c - w;
    else if (dist[c + w] === d - 1) nxt = c + w;
    if (nxt < 0) break;
    c = nxt;
    const cx = (c % w) + 0.5, cy = Math.floor(c / w) + 0.5;
    if (k > 0 && !clear(f, p.x, p.y, cx, cy, p.r)) break;
    bx = cx; by = cy;
  }
  out.x = bx; out.y = by;
  return out;
}
