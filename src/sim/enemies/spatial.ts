// A uniform grid hash over the enemy pool, rebuilt with a counting sort into preallocated arrays.
// Holds every live row (rising ones too); callers filter.
import type { SimState } from "../../core/types";
import { config } from "../../config";

const ROWS = 512;

export const hash = {
  gw: 1, gh: 1, cell: 2, inv: 0.5, maxR: 0,
  /** what the hash was built from, so queries can tell when it's stale */
  pool: null as unknown, tick: -1, n: -1,
  /** row indices, sorted by cell */ items: new Int32Array(ROWS),
  /** cell of each row, -1 if not in the hash */ cellOf: new Int32Array(ROWS),
  /** start[c]..start[c + 1] is cell c's slice of `items` */ start: new Int32Array(1),
  cursor: new Int32Array(1),
};

/** Rebuild the hash from the current positions. Allocation-free except when the floor grows. */
export function rebuildHash(s: SimState): void {
  const en = s.enemies, f = s.floor;
  const cell = config.enemies.hashCell, inv = 1 / cell;
  const gw = Math.max(1, Math.ceil(f.w * inv)), gh = Math.max(1, Math.ceil(f.h * inv));
  const nc = gw * gh;
  if (hash.start.length < nc + 1) { hash.start = new Int32Array(nc + 1); hash.cursor = new Int32Array(nc + 1); }
  if (hash.items.length < en.cap) { hash.items = new Int32Array(en.cap); hash.cellOf = new Int32Array(en.cap); }
  const start = hash.start, cursor = hash.cursor, items = hash.items, cellOf = hash.cellOf;
  start.fill(0, 0, nc + 1);
  let maxR = 0;
  const n = en.n;
  for (let i = 0; i < n; i++) {
    if (en.dead[i]) { cellOf[i] = -1; continue; }
    let cx = Math.floor(en.x[i]! * inv), cy = Math.floor(en.y[i]! * inv);
    cx = cx < 0 ? 0 : cx >= gw ? gw - 1 : cx;
    cy = cy < 0 ? 0 : cy >= gh ? gh - 1 : cy;
    const c = cy * gw + cx;
    cellOf[i] = c;
    start[c + 1]!++;
    const r = en.r[i]!;
    if (r > maxR) maxR = r;
  }
  for (let c = 0; c < nc; c++) { start[c + 1]! += start[c]!; cursor[c] = start[c]!; }
  for (let i = 0; i < n; i++) {
    const c = cellOf[i]!;
    if (c >= 0) items[cursor[c]!++] = i;
  }
  hash.gw = gw; hash.gh = gh; hash.cell = cell; hash.inv = inv; hash.maxR = maxR;
  hash.pool = en; hash.tick = s.tick; hash.n = n;
}

/** Rebuild when the pool, tick or row count changed since the last build. */
export function ensureHash(s: SimState): void {
  if (hash.pool !== s.enemies || hash.tick !== s.tick || hash.n !== s.enemies.n) rebuildHash(s);
}
