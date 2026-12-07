// Room generators: each fills one room's interior from parameters and a seed (design.md, "Layout").
// Runs at floor generation only, never per frame, so it may allocate.
import type { Rng } from "../../core/types";
import { config } from "../../config";

/** A room being built, in local coordinates: g[y * w + x] is 1 for solid, 0 for floor. The outer ring is the wall. */
export interface RoomGrid { w: number; h: number; g: Uint8Array }

/** A doorway in the room's wall, in local coordinates: the 3 (doorWidth) tiles of the wall it replaces. */
export interface LocalDoor { x: number; y: number; w: number; h: number }

export const GEN = { Open: 0, Pillars: 1, Cave: 2, Ring: 3, Cross: 4 } as const;
export const GEN_NAMES = ["open", "pillars", "cave", "ring", "cross"] as const;

function fillInterior(r: RoomGrid, v: number): void {
  const { w, h, g } = r;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) g[y * w + x] = x === 0 || y === 0 || x === w - 1 || y === h - 1 ? 1 : v;
}

function rect(r: RoomGrid, x0: number, y0: number, rw: number, rh: number, v: number): void {
  for (let y = Math.max(1, y0); y < Math.min(r.h - 1, y0 + rh); y++)
    for (let x = Math.max(1, x0); x < Math.min(r.w - 1, x0 + rw); x++) r.g[y * r.w + x] = v;
}

/** Cut a triangle of size c off each chosen interior corner. */
function chamfer(r: RoomGrid, rng: Rng, maxC: number, p: number): void {
  const { w, h, g } = r;
  const c = rng.int(maxC + 1);
  if (c < 2) return;
  for (let k = 0; k < 4; k++) {
    if (!rng.chance(p)) continue;
    for (let i = 0; i < c; i++)
      for (let j = 0; j < c - i; j++) {
        const x = k & 1 ? w - 2 - i : 1 + i, y = k & 2 ? h - 2 - j : 1 + j;
        g[y * w + x] = 1;
      }
  }
}

function genOpen(r: RoomGrid, rng: Rng): void {
  fillInterior(r, 0);
  chamfer(r, rng, Math.min(6, (r.h - 2) >> 2), 0.6);
  // sometimes a few low walls to break the sight lines
  if (rng.chance(0.4)) {
    const n = 1 + rng.int(3);
    for (let i = 0; i < n; i++) {
      const horiz = rng.chance(0.5);
      const len = 3 + rng.int(4);
      const x = 5 + rng.int(Math.max(1, r.w - 10 - (horiz ? len : 1)));
      const y = 5 + rng.int(Math.max(1, r.h - 10 - (horiz ? 1 : len)));
      rect(r, x, y, horiz ? len : 1, horiz ? 1 : len, 1);
    }
  }
}

function genPillars(r: RoomGrid, rng: Rng): void {
  fillInterior(r, 0);
  const p = 1 + rng.weighted([2, 3, 1], 3);          // pillar size 1..3
  const sx = p + 3 + rng.int(4), sy = p + 3 + rng.int(3);
  const m = 3 + rng.int(2);
  const stagger = rng.chance(0.35);
  const skip = rng.range(0, 0.25);
  // centre the lattice in the room
  const nx = Math.floor((r.w - 2 - 2 * m - p) / sx) + 1, ny = Math.floor((r.h - 2 - 2 * m - p) / sy) + 1;
  const ox = 1 + m + ((r.w - 2 - 2 * m - p - (nx - 1) * sx) >> 1);
  const oy = 1 + m + ((r.h - 2 - 2 * m - p - (ny - 1) * sy) >> 1);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      if (rng.chance(skip)) continue;
      const shift = stagger && j & 1 ? sx >> 1 : 0;
      const x = ox + i * sx + shift;
      if (x + p > r.w - 1 - m) continue;
      rect(r, x, oy + j * sy, p, p, 1);
    }
  chamfer(r, rng, 3, 0.5);
}

/**
 * A cave arena, not a cave maze: a rounded blob that fills the room (a superellipse with a wobbling edge), a few rock
 * clusters inside it for cover, then a couple of smoothing steps. openWide() afterwards removes any narrow neck.
 */
function genCave(r: RoomGrid, rng: Rng): void {
  const { w, h, g } = r;
  const c = config.floor;
  const ax = (w - 2) / 2, ay = (h - 2) / 2, mx = w / 2, my = h / 2;
  const pw = rng.range(3, 6);                   // 2 is an ellipse; higher is squarer, so the corners stay open
  // edge wobble: a sum of three low harmonics of the angle, in tiles
  const amp = [rng.range(0, 1), rng.range(0, 1), rng.range(0, 1)], ph = [rng.range(0, 7), rng.range(0, 7), rng.range(0, 7)];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) { g[y * w + x] = 1; continue; }
      const dx = x + 0.5 - mx, dy = y + 0.5 - my;
      const t = Math.atan2(dy / ay, dx / ax);
      let wob = 0;
      for (let k = 0; k < 3; k++) wob += amp[k]! * Math.sin((k + 2) * t + ph[k]!);
      const e = Math.max(0, c.caveEdge * (1 + wob / 2));      // rim inset here, tiles
      g[y * w + x] = Math.abs(dx / (ax - e)) ** pw + Math.abs(dy / (ay - e)) ** pw > 1 ? 1 : 0;
    }
  // rock clusters for cover, kept off the rim and apart from each other, so they never pinch the blob into channels or
  // close into pockets
  const rocks = Math.round(((w - 2) * (h - 2) * c.caveRocks) / 100);
  const placed: number[] = [];
  for (let i = 0; i < rocks * 3 && placed.length < rocks * 3; i++) {
    const rx = mx + rng.range(-0.55, 0.55) * ax, ry = my + rng.range(-0.45, 0.45) * ay;
    const rr = rng.range(1.4, 2.6);
    let near = false;
    for (let j = 0; j < placed.length; j += 3)
      if (Math.hypot(placed[j]! - rx, placed[j + 1]! - ry) < placed[j + 2]! + rr + 4) near = true;
    if (near) continue;
    placed.push(rx, ry, rr);
    for (let y = Math.floor(ry - rr); y <= Math.ceil(ry + rr); y++)
      for (let x = Math.floor(rx - rr); x <= Math.ceil(rx + rr); x++)
        if (x > 0 && y > 0 && x < w - 1 && y < h - 1 && (x + 0.5 - rx) ** 2 + (y + 0.5 - ry) ** 2 <= rr * rr) g[y * w + x] = 1;
  }
  const tmp = new Uint8Array(w * h);
  for (let s = 0; s < c.caveSteps; s++) {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) { tmp[i] = 1; continue; }
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && g[i + dy * w + dx]) n++;
        tmp[i] = n >= 5 ? 1 : n <= 3 ? 0 : g[i]!;
      }
    g.set(tmp);
  }
}

function genRing(r: RoomGrid, rng: Rng): boolean {
  fillInterior(r, 0);
  const hw = 4 + rng.int(4);
  const cw = r.w - 2 - 2 * hw, ch = r.h - 2 - 2 * hw;
  if (cw < 3 || ch < 3) return false;
  rect(r, 1 + hw, 1 + hw, cw, ch, 1);
  // a notch or two in the core: somewhere to duck into
  if (rng.chance(0.5) && cw >= 7) rect(r, 1 + hw + (cw >> 1) - 1, 1 + hw, 3, Math.min(3, ch - 1), 0);
  if (rng.chance(0.5) && cw >= 7) rect(r, 1 + hw + (cw >> 1) - 1, 1 + hw + ch - Math.min(3, ch - 1), 3, Math.min(3, ch - 1), 0);
  chamfer(r, rng, 4, 0.5);
  return true;
}

function genCross(r: RoomGrid, rng: Rng): void {
  fillInterior(r, 0);
  const iw = r.w - 2, ih = r.h - 2;
  const cw = 3 + rng.int(Math.max(1, Math.floor(iw / 3) - 3));
  const ch = 3 + rng.int(Math.max(1, Math.floor(ih / 3) - 2));
  rect(r, 1, 1, cw, ch, 1);
  rect(r, r.w - 1 - cw, 1, cw, ch, 1);
  rect(r, 1, r.h - 1 - ch, cw, ch, 1);
  rect(r, r.w - 1 - cw, r.h - 1 - ch, cw, ch, 1);
  if (rng.chance(0.4)) rect(r, (r.w >> 1) - 1, (r.h >> 1) - 1, 2, 2, 1);   // a post in the middle
}

/** The narrowest gap a room keeps anywhere: no channel or pinch thinner than this many tiles. */
export const MIN_GAP = 3;

/**
 * Fill every floor tile that no fully open MIN_GAP × MIN_GAP block covers: no 1- or 2-wide channels, slots or diagonal
 * pinches. A room stays one open space with obstacles in it, never corridors, and no body gets stuck out of reach.
 */
function openWide(r: RoomGrid): void {
  const { w, h, g } = r, k = MIN_GAP;
  const keep = new Uint8Array(w * h);
  for (let y = 0; y + k <= h; y++)
    for (let x = 0; x + k <= w; x++) {
      let ok = true;
      for (let j = 0; j < k && ok; j++) for (let i = 0; i < k; i++) if (g[(y + j) * w + x + i]) { ok = false; break; }
      if (!ok) continue;
      for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) keep[(y + j) * w + x + i] = 1;
    }
  for (let i = 0; i < w * h; i++) if (!g[i] && !keep[i]) g[i] = 1;
}

/** Label 4-connected floor regions in `lab` (0 = solid). Returns the label of the largest region and writes its size to out[0]. */
function largestRegion(r: RoomGrid, lab: Int32Array, queue: Int32Array, out: Int32Array): number {
  const { w, h, g } = r;
  lab.fill(0);
  let next = 0, best = 0, bestN = 0;
  for (let i = 0; i < w * h; i++) {
    if (g[i] || lab[i]) continue;
    next++;
    let qh = 0, qt = 0, n = 0;
    queue[qt++] = i; lab[i] = next;
    while (qh < qt) {
      const c = queue[qh++]!; n++;
      const x = c % w, y = (c - x) / w;
      if (x > 0 && !g[c - 1] && !lab[c - 1]) { lab[c - 1] = next; queue[qt++] = c - 1; }
      if (x < w - 1 && !g[c + 1] && !lab[c + 1]) { lab[c + 1] = next; queue[qt++] = c + 1; }
      if (y > 0 && !g[c - w] && !lab[c - w]) { lab[c - w] = next; queue[qt++] = c - w; }
      if (y < h - 1 && !g[c + w] && !lab[c + w]) { lab[c + w] = next; queue[qt++] = c + w; }
    }
    if (n > bestN) { bestN = n; best = next; }
  }
  out[0] = bestN;
  return best;
}

/** Carve a 3-wide line from (x0, y0) to (x1, y1), inside the walls. */
function carveLine(r: RoomGrid, x0: number, y0: number, x1: number, y1: number): void {
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, x = x0, y = y0;
  for (;;) {
    rect(r, x - 1, y - 1, 3, 3, 0);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}

/** The interior tile just inside the middle of a door, and the inward direction. */
function doorInside(r: RoomGrid, d: LocalDoor, out: Int32Array): void {
  const mx = d.x + (d.w >> 1), my = d.y + (d.h >> 1);
  if (d.x === 0) { out[0] = 1; out[1] = my; out[2] = 1; out[3] = 0; }
  else if (d.x === r.w - 1) { out[0] = r.w - 2; out[1] = my; out[2] = -1; out[3] = 0; }
  else if (d.y === 0) { out[0] = mx; out[1] = 1; out[2] = 0; out[3] = 1; }
  else { out[0] = mx; out[1] = r.h - 2; out[2] = 0; out[3] = -1; }
}

/**
 * Build one room's interior with generator `gen`. No gap is narrower than MIN_GAP, doors are guaranteed to reach one
 * connected region, and every floor tile not in it is filled. Returns false when the result is too cramped (the caller tries again).
 */
export function buildRoom(r: RoomGrid, gen: number, doors: readonly LocalDoor[], rng: Rng): boolean {
  const { w, h, g } = r;
  switch (gen) {
    case GEN.Pillars: genPillars(r, rng); break;
    case GEN.Cave: genCave(r, rng); break;
    case GEN.Ring: if (!genRing(r, rng)) genOpen(r, rng); break;
    case GEN.Cross: genCross(r, rng); break;
    default: genOpen(r, rng);
  }
  openWide(r);
  const lab = new Int32Array(w * h), queue = new Int32Array(w * h), cnt = new Int32Array(1), di = new Int32Array(4);
  // every doorway opens two tiles deep into the room
  for (const d of doors) {
    doorInside(r, d, di);
    const ix = di[0]!, iy = di[1]!, ddx = di[2]!, ddy = di[3]!;
    carveLine(r, ix, iy, ix + ddx, iy + ddy);
  }
  let main = largestRegion(r, lab, queue, cnt);
  if (cnt[0]! === 0) return false;
  // join each doorway to the largest region along a straight 3-wide cut
  for (const d of doors) {
    doorInside(r, d, di);
    const ix = di[0]! + di[2]!, iy = di[1]! + di[3]!;
    if (lab[iy * w + ix] === main) continue;
    let best = -1, bestD = Infinity;
    for (let i = 0; i < w * h; i++) {
      if (lab[i] !== main) continue;
      const x = i % w, y = (i - x) / w, dd = (x - ix) * (x - ix) + (y - iy) * (y - iy);
      if (dd < bestD) { bestD = dd; best = i; }
    }
    const tx = best % w;
    carveLine(r, ix, iy, tx, (best - tx) / w);
    main = largestRegion(r, lab, queue, cnt);
  }
  // fill every pocket the doors can't reach
  let open = 0;
  for (let i = 0; i < w * h; i++) {
    if (g[i]) continue;
    if (lab[i] !== main) g[i] = 1;
    else open++;
  }
  const interior = (w - 2) * (h - 2);
  const minOpen = gen === GEN.Cave ? config.floor.caveMinOpen : 0.5;
  return open >= interior * minOpen;
}
