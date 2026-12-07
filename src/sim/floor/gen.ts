// generateFloor: one chain of big rooms from start to stair (design.md, "Procedural floors": a single path, never a maze).
// 1. The path climbs: each next room sits either above the last or onward (one horizontal side per floor), never back,
//    so the floor reads as one way. No side rooms, branches, dead ends or loops.
// 2. Rooms are laid one after another with a short straight corridor (gapMin..gapMax tiles) between each pair. Every room
//    keeps its top and bottom edges no lower, and its left and right edges no farther back, than the room before; that
//    alone keeps any two rooms (and their corridors) apart.
// 3. A generator (open, pillars, cave arena, ring, cross) fills each interior: one open blob, obstacles as cover.
// 4. One door in each room's wall per link: the start and stair have one, every other room two.
// 5. Stair, vents, start. Runs once per floor, never per frame, so it may allocate.
import { clearPool } from "../../core/pools";
import { Tile, type Door, type Rng, type Room, type RoomKind, type SimState, type Vec2 } from "../../core/types";
import { config } from "../../config";
import { buildRoom, GEN, type LocalDoor, type RoomGrid } from "./roomgen";
import { refreshSolid } from "./tiles";
import { cacheRoomId, resetFloorState } from "./rooms";

const MAX_W = 192, MAX_H = 160;
/** A door keeps this many tiles of wall between it and each corner of the wall two rooms share. */
const CORNER = 2;

export interface Corridor { x: number; y: number; w: number; h: number; horiz: boolean }

/** What the generator decided, beyond the Room contract (for tests and the ASCII dump). */
export interface FloorPlan {
  /** 1: the path runs rightward as it climbs, -1: leftward */
  dirX: number;
  /** the step into each room from the one before: "U" up, "O" onward ("" for the start) */
  steps: string[];
  gens: number[];           // generator of each room, by room id
  /** links between consecutive rooms (b = a + 1), with the two Floor.doors indices (door in a's wall, door in b's wall) */
  links: { a: number; b: number; da: number; db: number }[];
  /** the floor between each linked pair, by link (doors excluded) */
  corridors: Corridor[];
}
export let lastPlan: FloorPlan = { dirX: 1, steps: [], gens: [], links: [], corridors: [] };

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

interface Rect { x: number; y: number; w: number; h: number }

/** The headings of the path: one per room after the start, "U" (up) or "O" (onward), at most stepsMax of each. */
function pickSteps(rng: Rng, n: number): string[] {
  const c = config.floor, most = Math.max(Math.ceil(n / 2), c.stepsMax);
  const steps: string[] = [""];
  let ups = 0, ons = 0, last = rng.chance(0.5) ? "U" : "O";
  for (let i = 0; i < n; i++) {
    let st = i === 0 ? last : rng.chance(c.turnChance) ? (last === "U" ? "O" : "U") : last;
    if (st === "U" && ups >= most) st = "O";
    if (st === "O" && ons >= most) st = "U";
    if (st === "U") ups++; else ons++;
    steps.push(st);
    last = st;
  }
  return steps;
}

/**
 * Lay the rooms out rightward and upward (y grows downward, so "up" is smaller y). Each room's top and bottom edges are
 * no lower, and its left and right edges no farther left, than the room before, and every step crosses a gap. So the
 * first step after a room clears it on one axis, no edge ever moves back, and no later room or corridor can reach it.
 * Returns the rectangles and corridors in a box from (0, 0), or null if it came out too big.
 */
function layout(rng: Rng, steps: string[], kinds: RoomKind[]): { rects: Rect[]; corrs: Corridor[]; W: number; H: number } | null {
  const c = config.floor, dw = c.doorWidth, need = dw + 2 * CORNER;
  const rects: Rect[] = [];
  const corrs: Corridor[] = [];
  for (let i = 0; i < steps.length; i++) {
    let w = randInt(rng, c.roomMinW, c.roomMaxW), h = randInt(rng, c.roomMinH, c.roomMaxH);
    if (kinds[i] === "stair") { w = Math.max(w, randInt(rng, c.roomMinW, c.roomMaxW)); h = Math.max(h, randInt(rng, c.roomMinH, c.roomMaxH)); }
    if (i === 0) { rects.push({ x: 0, y: 0, w, h }); continue; }
    const p = rects[i - 1]!, gap = randInt(rng, c.gapMin, c.gapMax);
    let x: number, y: number;
    if (steps[i] === "O") {
      // onward (rightward): top and bottom no lower than the last room's, sharing `need` rows of wall
      x = p.x + p.w + gap;
      const hi = Math.min(p.y, p.y + p.h - h), lo = Math.min(hi, Math.max(p.y + need - h, p.y - c.drift));
      y = randInt(rng, lo, hi);
      const top = Math.max(p.y, y), bot = Math.min(p.y + p.h, y + h);
      const dy = randInt(rng, top + 1 + CORNER, bot - 1 - CORNER - dw);
      corrs.push({ x: p.x + p.w, y: dy, w: gap, h: dw, horiz: true });
    } else {
      // up: left and right no farther left than the last room's, sharing `need` columns of wall
      y = p.y - gap - h;
      const lo = Math.max(p.x, p.x + p.w - w), hi = Math.max(lo, Math.min(p.x + p.w - need, p.x + c.drift));
      x = randInt(rng, lo, hi);
      const left = Math.max(p.x, x), right = Math.min(p.x + p.w, x + w);
      const dx = randInt(rng, left + 1 + CORNER, right - 1 - CORNER - dw);
      corrs.push({ x: dx, y: y + h, w: dw, h: gap, horiz: false });
    }
    rects.push({ x, y, w, h });
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const r of rects) {
    minX = Math.min(minX, r.x); minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.w); maxY = Math.max(maxY, r.y + r.h);
  }
  const W = maxX - minX, H = maxY - minY;
  if (W > MAX_W || H > MAX_H) return null;
  for (const r of rects) { r.x -= minX; r.y -= minY; }
  for (const k of corrs) { k.x -= minX; k.y -= minY; }
  return { rects, corrs, W, H };
}

/** Fill s.floor for `depth`, clear the pools, put the player at the start. */
export function generateFloor(s: SimState, depth: number): void {
  const f = s.floor, c = config.floor;
  // a stream per depth: floor d of a seed is the same however the run got there
  const rng = s.rng.floor.fork(`depth-${depth}`);

  // 1: the chain
  const n = Math.max(2, Math.min(c.pathMax, Math.floor(c.roomsBase + c.roomsPerFloor * depth)));
  const kinds: RoomKind[] = [];
  for (let i = 0; i < n; i++) kinds.push(i === 0 ? "start" : i === n - 1 ? "stair" : "horde");
  const dirX = rng.chance(0.5) ? 1 : -1;
  const steps = pickSteps(rng, n - 1);

  // 2: rectangles and corridors, mirrored for a leftward climb
  let lay: ReturnType<typeof layout> = null;
  for (let tries = 0; tries < 64 && !lay; tries++) lay = layout(rng, steps, kinds);
  if (!lay) throw new Error(`no layout for ${steps.join("")}`);
  const { rects, corrs: corridors, W, H } = lay;
  if (dirX < 0) {
    for (const r of rects) r.x = W - r.x - r.w;
    for (const k of corridors) k.x = W - k.x - k.w;
  }

  // the cache room (the last horde room before the stair) carries the old side room's reward: see rooms.ts
  const cacheId = cacheRoomId(n);
  const rooms: Room[] = rects.map((r, id) => {
    const kind = kinds[id]!;
    const waves = kind === "start" ? 0 : Math.min(c.wavesMax, Math.floor(c.wavesBase + c.wavesPerFloor * (depth - 1)));
    const mult = kind === "start" ? 0 : (kind === "stair" ? c.stairBudgetMult : 1) * (id === cacheId ? c.cacheBudgetMult : 1);
    return {
      id, kind, state: kind === "start" ? "clear" : "unseen",
      x: r.x, y: r.y, w: r.w, h: r.h, cx: 0, cy: 0,
      doors: [], vents: [],
      budget: Math.round((c.budgetBase + c.budgetPerFloor * depth) * mult), waves, wave: 0,
      onPath: true,
    };
  });

  // 4a: a door at each end of each corridor, in the wall of the room it meets
  const doors: Door[] = [];
  const links: FloorPlan["links"] = [];
  for (let i = 0; i < corridors.length; i++) {
    const k = corridors[i]!, A = rooms[i]!, B = rooms[i + 1]!;
    const end = (r: Room, other: Room): Door => k.horiz
      ? { x: r.x + r.w === k.x ? k.x - 1 : k.x + k.w, y: k.y, w: 1, h: k.h, a: r.id, b: other.id, open: true }
      : { x: k.x, y: r.y + r.h === k.y ? k.y - 1 : k.y + k.h, w: k.w, h: 1, a: r.id, b: other.id, open: true };
    const da = doors.push(end(A, B)) - 1, db = doors.push(end(B, A)) - 1;
    A.doors.push(da); B.doors.push(db);
    links.push({ a: A.id, b: B.id, da, db });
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
  lastPlan = { dirX, steps, gens, links, corridors };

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
