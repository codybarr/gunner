// generateFloor: a graph of big rooms on a coarse grid (design.md, "Procedural floors").
// 1. A random walk (self-avoiding, with backtracking) over the grid lays the main path from start to stair.
// 2. One or two side rooms branch off it.
// 3. Each cell gets a room rectangle, then a generator (open, pillars, cave, ring, cross) fills its interior.
// 4. Neighbouring rooms are joined by a short 3-wide corridor with a door in each room's wall.
// 5. Stair, vents, start. Runs once per floor, never per frame, so it may allocate.
import { clearPool } from "../../core/pools";
import { Tile, type Door, type Floor, type Rng, type Room, type RoomKind, type SimState, type Vec2 } from "../../core/types";
import { config } from "../../config";
import { buildRoom, GEN, type LocalDoor, type RoomGrid } from "./roomgen";
import { refreshSolid } from "./tiles";
import { resetFloorState } from "./rooms";

/** Every room covers this many tiles either side of its cell's middle, so neighbours always overlap for a doorway. */
const BAND = 5;
const MAX_W = 192, MAX_H = 160;

/** What the generator decided for each room, beyond the Room contract (for tests and the ASCII dump). */
export interface FloorPlan {
  gridW: number; gridH: number;
  cells: number[];          // grid cell of each room, by room id
  gens: number[];           // generator of each room, by room id
  /** connections as pairs of room ids, with the two Floor.doors indices of each (door in a's wall, door in b's wall) */
  links: { a: number; b: number; da: number; db: number }[];
}
export let lastPlan: FloorPlan = { gridW: 0, gridH: 0, cells: [], gens: [], links: [] };

function shuffle4(rng: Rng, a: number[]): void {
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    const t = a[i]!; a[i] = a[j]!; a[j] = t;
  }
}

function neighbours(c: number, gw: number, gh: number, out: number[]): void {
  out.length = 0;
  const x = c % gw, y = (c - x) / gw;
  if (x > 0) out.push(c - 1);
  if (x < gw - 1) out.push(c + 1);
  if (y > 0) out.push(c - gw);
  if (y < gh - 1) out.push(c + gw);
}

/** A self-avoiding random walk of `len` cells (depth-first with backtracking, so it always succeeds on a big enough grid). */
function walkPath(rng: Rng, gw: number, gh: number, len: number): number[] {
  const used = new Uint8Array(gw * gh);
  const path: number[] = [];
  const dfs = (c: number): boolean => {
    path.push(c); used[c] = 1;
    if (path.length === len) return true;
    const nb: number[] = [];
    neighbours(c, gw, gh, nb);
    shuffle4(rng, nb);
    for (const n of nb) if (!used[n] && dfs(n)) return true;
    path.pop(); used[c] = 0;
    return false;
  };
  for (let tries = 0; tries < 64; tries++) if (dfs(rng.int(gw * gh))) return path;
  throw new Error(`no path of ${len} on a ${gw}×${gh} grid`);
}

function randInt(rng: Rng, lo: number, hi: number): number {
  return hi <= lo ? lo : lo + rng.int(hi - lo + 1);
}

/** Pick a generator by the configured weights. */
function pickGen(rng: Rng): number {
  const gw = config.floor.genWeights;
  const ws = [gw.open, gw.pillars, gw.cave, gw.ring, gw.cross];
  const i = rng.weighted(ws, ws.length);
  return i < 0 ? GEN.Open : i;
}

/**
 * An offset for a room `size` long in a cell `usable` long. The interior always covers the cell's middle band (so every
 * neighbour overlaps it for a doorway); within that, the room is pushed to `side` (-1 low end, 1 high end, 0 random).
 */
function place(rng: Rng, usable: number, size: number, side: number): number {
  const mid = usable >> 1;
  const lo = Math.max(0, mid + BAND + 1 - size), hi = Math.min(usable - size, mid - BAND - 1);
  return side < 0 ? lo : side > 0 ? hi : randInt(rng, lo, hi);
}

/** -1 if the mask links only on the `neg` side, 1 if only on the `pos` side, else 0. */
function lean(m: number, neg: number, pos: number): number {
  return m & neg && !(m & pos) ? -1 : m & pos && !(m & neg) ? 1 : 0;
}

/** Fill s.floor for `depth`, clear the pools, put the player at the start. */
export function generateFloor(s: SimState, depth: number): void {
  const f = s.floor, c = config.floor;
  // a stream per depth: floor d of a seed is the same however the run got there
  const rng = s.rng.floor.fork(`depth-${depth}`);
  const gw = Math.max(2, c.gridMax), gh = Math.max(2, c.gridMax);

  // 1-2: the graph
  const pathLen = Math.max(2, Math.min(c.pathMax, gw * gh - 1, Math.floor(c.roomsBase + c.roomsPerFloor * depth)));
  const path = walkPath(rng, gw, gh, pathLen);
  const cells = path.slice();
  const kinds: RoomKind[] = path.map((_, i) => (i === 0 ? "start" : i === pathLen - 1 ? "stair" : "horde"));
  const pairs: [number, number][] = [];
  for (let i = 1; i < pathLen; i++) pairs.push([i - 1, i]);
  let sides = c.sideMin;
  while (sides < c.sideMax && rng.chance(c.sideChance + c.sideChancePerFloor * depth)) sides++;
  const nb: number[] = [];
  for (let k = 0; k < sides; k++) {
    // prefer branching off a horde room, then the start, then the stair
    const order: number[] = [];
    for (let i = 1; i < pathLen - 1; i++) order.push(i);
    shuffle4(rng, order);
    order.push(0, pathLen - 1);
    let placed = false;
    for (const from of order) {
      neighbours(cells[from]!, gw, gh, nb);
      shuffle4(rng, nb);
      const free = nb.find((n) => !cells.includes(n));
      if (free === undefined) continue;
      pairs.push([from, cells.length]);
      cells.push(free);
      kinds.push("side");
      placed = true;
      break;
    }
    if (!placed) break;
  }

  // crop the grid to the cells in use
  let minX = gw, minY = gh, maxX = 0, maxY = 0;
  for (const cc of cells) {
    const x = cc % gw, y = (cc - x) / gw;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const cols = maxX - minX + 1, rowsN = maxY - minY + 1;

  // 3: rectangles. Sizes first; each grid column is as wide as its widest room plus a gap, each row as tall as its
  // tallest. Rooms are pushed toward the neighbours they link to, so corridors stay short.
  const maxW = Math.min(c.roomMaxW, Math.floor(MAX_W / gw) - c.gapMax);
  const maxH = Math.min(c.roomMaxH, Math.floor(MAX_H / gh) - c.gapMax);
  const minW = Math.min(c.roomMinW, maxW), minH = Math.min(c.roomMinH, maxH);
  const gxs = cells.map((cc) => (cc % gw) - minX), gys = cells.map((cc) => Math.floor(cc / gw) - minY);
  const sizes = cells.map((_, id) => {
    let w = randInt(rng, minW, maxW), h = randInt(rng, minH, maxH);
    if (kinds[id] === "stair") { w = Math.max(w, randInt(rng, minW, maxW)); h = Math.max(h, randInt(rng, minH, maxH)); }
    return { w, h };
  });
  const colU = new Array<number>(cols).fill(0), rowU = new Array<number>(rowsN).fill(0);
  for (let id = 0; id < cells.length; id++) {
    colU[gxs[id]!] = Math.max(colU[gxs[id]!]!, sizes[id]!.w);
    rowU[gys[id]!] = Math.max(rowU[gys[id]!]!, sizes[id]!.h);
  }
  const colX: number[] = [], rowY: number[] = [];
  let W = 0, H = 0;
  for (let i = 0; i < cols; i++) { colX.push(W); W += colU[i]! + randInt(rng, c.gapMin, c.gapMax); }
  for (let j = 0; j < rowsN; j++) { rowY.push(H); H += rowU[j]! + randInt(rng, c.gapMin, c.gapMax); }
  // which sides each room links on: bit 1 left, 2 right, 4 up, 8 down
  const sideMask = new Array<number>(cells.length).fill(0);
  for (const [a, b] of pairs) {
    const dx = gxs[b]! - gxs[a]!, dy = gys[b]! - gys[a]!;
    sideMask[a] = sideMask[a]! | (dx < 0 ? 1 : dx > 0 ? 2 : dy < 0 ? 4 : 8);
    sideMask[b] = sideMask[b]! | (dx > 0 ? 1 : dx < 0 ? 2 : dy > 0 ? 4 : 8);
  }

  const rooms: Room[] = cells.map((_, id) => {
    const { w, h } = sizes[id]!, m = sideMask[id]!, gx = gxs[id]!, gy = gys[id]!;
    const r = {
      x: colX[gx]! + place(rng, colU[gx]!, w, lean(m, 1, 2)),
      y: rowY[gy]! + place(rng, rowU[gy]!, h, lean(m, 4, 8)),
      w, h,
    };
    const kind = kinds[id]!;
    const waves = kind === "start" ? 0 : Math.min(c.wavesMax, Math.floor(c.wavesBase + c.wavesPerFloor * (depth - 1)));
    const mult = kind === "start" ? 0 : kind === "side" ? c.sideBudgetMult : kind === "stair" ? c.stairBudgetMult : 1;
    return {
      id, kind, state: kind === "start" ? "clear" : "unseen",
      x: r.x, y: r.y, w: r.w, h: r.h, cx: 0, cy: 0,
      doors: [], vents: [],
      budget: Math.round((c.budgetBase + c.budgetPerFloor * depth) * mult), waves, wave: 0,
      onPath: id < pathLen,
    };
  });

  // 4a: doorways, one in each room's wall per link
  const doors: Door[] = [];
  const corridors: { x: number; y: number; w: number; h: number; horiz: boolean }[] = [];
  const links: FloorPlan["links"] = [];
  const dw = c.doorWidth;
  for (const [ia, ib] of pairs) {
    let A = rooms[ia]!, B = rooms[ib]!;
    const ca = cells[ia]!, cb = cells[ib]!;
    const horiz = Math.abs(ca - cb) === 1;
    // A is left of / above B
    const swap = horiz ? A.x > B.x : A.y > B.y;
    if (swap) { const t = A; A = B; B = t; }
    if (horiz) {
      const lo = Math.max(A.y, B.y) + 2, hi = Math.min(A.y + A.h, B.y + B.h) - 2 - dw;
      const y = randInt(rng, lo, hi);
      const da = doors.push({ x: A.x + A.w - 1, y, w: 1, h: dw, a: A.id, b: B.id, open: true }) - 1;
      const db = doors.push({ x: B.x, y, w: 1, h: dw, a: B.id, b: A.id, open: true }) - 1;
      A.doors.push(da); B.doors.push(db);
      links.push({ a: A.id, b: B.id, da, db });
      corridors.push({ x: A.x + A.w, y, w: B.x - (A.x + A.w), h: dw, horiz: true });
    } else {
      const lo = Math.max(A.x, B.x) + 2, hi = Math.min(A.x + A.w, B.x + B.w) - 2 - dw;
      const x = randInt(rng, lo, hi);
      const da = doors.push({ x, y: A.y + A.h - 1, w: dw, h: 1, a: A.id, b: B.id, open: true }) - 1;
      const db = doors.push({ x, y: B.y, w: dw, h: 1, a: B.id, b: A.id, open: true }) - 1;
      A.doors.push(da); B.doors.push(db);
      links.push({ a: A.id, b: B.id, da, db });
      corridors.push({ x, y: A.y + A.h, w: dw, h: B.y - (A.y + A.h), horiz: false });
    }
  }

  // 4b: paint
  const tiles = new Uint8Array(W * H);   // Void
  const gens: number[] = [];
  let stairX = 0, stairY = 0, startX = 0, startY = 0;
  for (const room of rooms) {
    const local: LocalDoor[] = room.doors.map((di) => {
      const d = doors[di]!;
      return { x: d.x - room.x, y: d.y - room.y, w: d.w, h: d.h };
    });
    const grid: RoomGrid = { w: room.w, h: room.h, g: new Uint8Array(room.w * room.h) };
    let gen = room.kind === "start" ? (rng.chance(0.5) ? GEN.Open : GEN.Pillars) : pickGen(rng);
    let ok = false;
    for (let attempt = 0; attempt < 10 && !ok; attempt++) {
      if (attempt >= 6) gen = GEN.Open;
      if (!buildRoom(grid, gen, local, rng)) continue;
      ok = placeFeatures(grid, room, local, rng, scratchStair);
    }
    if (!ok) throw new Error(`room ${room.id} failed to generate`);
    gens.push(gen);
    for (let y = 0; y < room.h; y++)
      for (let x = 0; x < room.w; x++)
        tiles[(room.y + y) * W + room.x + x] = grid.g[y * room.w + x] ? Tile.Wall : Tile.Floor;
    for (const v of room.vents) { v.x += room.x; v.y += room.y; tiles[v.y * W + v.x] = Tile.Vent; }
    room.cx += room.x; room.cy += room.y;
    if (room.kind === "stair") {
      stairX = room.x + scratchStair.x; stairY = room.y + scratchStair.y;
      tiles[stairY * W + stairX] = Tile.Stair;
    }
    if (room.kind === "start") { startX = room.cx; startY = room.cy; }
  }
  for (const k of corridors) {
    for (let y = k.y; y < k.y + k.h; y++) for (let x = k.x; x < k.x + k.w; x++) tiles[y * W + x] = Tile.Floor;
    if (k.horiz) for (let x = k.x; x < k.x + k.w; x++) { tiles[(k.y - 1) * W + x] = Tile.Wall; tiles[(k.y + k.h) * W + x] = Tile.Wall; }
    else for (let y = k.y; y < k.y + k.h; y++) { tiles[y * W + k.x - 1] = Tile.Wall; tiles[y * W + k.x + k.w] = Tile.Wall; }
  }
  for (const d of doors) for (let y = d.y; y < d.y + d.h; y++) for (let x = d.x; x < d.x + d.w; x++) tiles[y * W + x] = Tile.Door;

  // 5: commit
  f.depth = depth;
  f.seed = s.run.seed;
  f.theme = Math.min(2, Math.floor((depth - 1) / 3));
  f.w = W; f.h = H;
  f.tiles = tiles;
  f.solid = new Uint8Array(W * H);
  f.rooms = rooms;
  f.doors = doors;
  f.startX = startX + 0.5; f.startY = startY + 0.5;
  f.stairX = stairX + 0.5; f.stairY = stairY + 0.5;
  f.stairOpen = false;
  refreshSolid(f);
  lastPlan = { gridW: gw, gridH: gh, cells, gens, links };

  clearPool(s.enemies);
  clearPool(s.bullets);
  clearPool(s.zones);
  clearPool(s.pickups);
  const p = s.player;
  p.x = f.startX; p.y = f.startY; p.vx = 0; p.vy = 0; p.kickX = 0; p.kickY = 0; p.dashT = 0;
  p.room = 0;
  resetFloorState();
}

const scratchStair: Vec2 = { x: 0, y: 0 };

/** True if (x, y) and its 8 neighbours are floor. */
function roomy(r: RoomGrid, x: number, y: number): boolean {
  if (x < 1 || y < 1 || x > r.w - 2 || y > r.h - 2) return false;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (r.g[(y + dy) * r.w + x + dx]) return false;
  return true;
}

function doorDist(x: number, y: number, doors: readonly LocalDoor[]): number {
  let best = Infinity;
  for (const d of doors)
    for (let ty = d.y; ty < d.y + d.h; ty++)
      for (let tx = d.x; tx < d.x + d.w; tx++) best = Math.min(best, Math.hypot(tx - x, ty - y));
  return best;
}

/** Centre, stair and vents, in local coordinates. False if the room has no space for them. */
function placeFeatures(r: RoomGrid, room: Room, doors: readonly LocalDoor[], rng: Rng, stair: Vec2): boolean {
  const c = config.floor;
  const mx = r.w / 2, my = r.h / 2;
  // centre: the roomiest floor tile nearest the middle
  let best = Infinity, bx = -1, by = -1;
  for (let y = 1; y < r.h - 1; y++)
    for (let x = 1; x < r.w - 1; x++) {
      if (r.g[y * r.w + x]) continue;
      const d = (x + 0.5 - mx) ** 2 + (y + 0.5 - my) ** 2 + (roomy(r, x, y) ? 0 : 1e4);
      if (d < best) { best = d; bx = x; by = y; }
    }
  if (bx < 0) return false;
  room.cx = bx; room.cy = by;

  // stair: the roomy tile farthest from every door (a little noise so it isn't always the same corner)
  let sx = -1, sy = -1;
  if (room.kind === "stair") {
    let far = -1;
    for (let y = 1; y < r.h - 1; y++)
      for (let x = 1; x < r.w - 1; x++) {
        if (!roomy(r, x, y)) continue;
        const d = doorDist(x, y, doors) + rng.range(0, 3);
        if (d > far) { far = d; sx = x; sy = y; }
      }
    if (sx < 0) return false;
    stair.x = sx; stair.y = sy;
  }

  // vents: roomy tiles far from doors and the stair, spread by farthest-point sampling
  const cand: number[] = [];
  for (let y = 1; y < r.h - 1; y++)
    for (let x = 1; x < r.w - 1; x++) {
      if (!roomy(r, x, y) || doorDist(x, y, doors) < c.ventDoorDist) continue;
      if (sx >= 0 && Math.hypot(x - sx, y - sy) < c.ventStairDist) continue;
      cand.push(y * r.w + x);
    }
  if (cand.length === 0) return false;
  const area = (r.w - 2) * (r.h - 2);
  const want = Math.max(c.ventsMin, Math.min(c.ventsMax, c.ventsMin + Math.floor(area / 300) + rng.int(2)));
  const vents: Vec2[] = [];
  const first = cand[rng.int(cand.length)]!;
  vents.push({ x: first % r.w, y: Math.floor(first / r.w) });
  while (vents.length < want) {
    let pick = -1, pickD = -1;
    for (const i of cand) {
      const x = i % r.w, y = (i - x) / r.w;
      let d = Infinity;
      for (const v of vents) d = Math.min(d, Math.hypot(v.x - x, v.y - y));
      d += rng.next() * 2;
      if (d > pickD) { pickD = d; pick = i; }
    }
    const px = pick % r.w, py = (pick - px) / r.w;
    let dmin = Infinity;
    for (const v of vents) dmin = Math.min(dmin, Math.hypot(v.x - px, v.y - py));
    if (dmin < c.ventSpacing) break;
    vents.push({ x: px, y: py });
  }
  if (vents.length < c.ventsMin) return false;
  room.vents = vents;
  return true;
}
