// STUB (D): one 40×28 room with a stair at the far end. D replaces this with the real generator.
import { clearPool } from "../../core/pools";
import { Tile, type Room, type SimState } from "../../core/types";
import { config } from "../../config";
import { refreshSolid } from "./tiles";
import { resetFloorState } from "./rooms";

/** Fill s.floor for `depth`, clear the pools, put the player at the start. */
export function generateFloor(s: SimState, depth: number): void {
  const f = s.floor;
  const w = 40, h = 28;
  f.depth = depth;
  f.seed = s.run.seed;
  f.theme = 0;
  f.w = w;
  f.h = h;
  f.tiles = new Uint8Array(w * h);
  f.solid = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) f.tiles[y * w + x] = x === 0 || y === 0 || x === w - 1 || y === h - 1 ? Tile.Wall : Tile.Floor;
  f.startX = 3.5;
  f.startY = h / 2;
  f.stairX = w - 3.5;
  f.stairY = h / 2;
  f.stairOpen = false;
  f.tiles[Math.floor(f.stairY) * w + Math.floor(f.stairX)] = Tile.Stair;
  const vents = [{ x: 30, y: 5 }, { x: 30, y: 22 }, { x: 20, y: 5 }, { x: 20, y: 22 }];
  for (const v of vents) f.tiles[v.y * w + v.x] = Tile.Vent;
  const room: Room = {
    id: 0, kind: "stair", state: "unseen",
    x: 0, y: 0, w, h, cx: w >> 1, cy: h >> 1,
    doors: [], vents,
    budget: config.floor.budgetBase + config.floor.budgetPerFloor * depth, waves: 1, wave: 0,
    onPath: true,
  };
  f.rooms = [room];
  f.doors = [];
  refreshSolid(f);
  clearPool(s.enemies);
  clearPool(s.bullets);
  clearPool(s.zones);
  clearPool(s.pickups);
  const p = s.player;
  p.x = f.startX; p.y = f.startY; p.vx = 0; p.vy = 0; p.kickX = 0; p.kickY = 0; p.dashT = 0;
  p.room = 0;
  resetFloorState();
}
