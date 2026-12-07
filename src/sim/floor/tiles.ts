// Tile queries and circle movement. Used by B and C. Frozen after step 0.
import { Tile, type Floor, type Vec2 } from "../../core/types";

/** An empty floor. generateFloor() fills it. */
export function createFloor(): Floor {
  return {
    depth: 0, seed: 0, theme: 0, w: 1, h: 1,
    tiles: new Uint8Array(1), solid: new Uint8Array([1]),
    rooms: [], doors: [],
    startX: 0, startY: 0, stairX: 0, stairY: 0, stairOpen: false,
    version: 0,
  };
}

/** Out of bounds is solid. tx, ty are floored. */
export function isSolid(f: Floor, tx: number, ty: number): boolean {
  tx = Math.floor(tx);
  ty = Math.floor(ty);
  if (tx < 0 || ty < 0 || tx >= f.w || ty >= f.h) return true;
  return f.solid[ty * f.w + tx] === 1;
}

/** Recompute `solid` from `tiles` and each door's state, and bump `version`. Call after changing tiles or a door. */
export function refreshSolid(f: Floor): void {
  const { tiles, solid } = f;
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    solid[i] = t === Tile.Void || t === Tile.Wall || t === Tile.Door ? 1 : 0;
  }
  for (const d of f.doors) {
    if (!d.open) continue;
    for (let y = d.y; y < d.y + d.h; y++) for (let x = d.x; x < d.x + d.w; x++) solid[y * f.w + x] = 0;
  }
  f.version++;
}

/** Room id containing (x, y), walls excluded; -1 in a doorway or outside. */
export function roomAt(f: Floor, x: number, y: number): number {
  const rooms = f.rooms;
  for (let i = 0; i < rooms.length; i++) {
    const r = rooms[i]!;
    if (x >= r.x + 1 && x < r.x + r.w - 1 && y >= r.y + 1 && y < r.y + r.h - 1) return r.id;
  }
  return -1;
}

/** Push a circle out of every solid tile it overlaps. Returns 1 if it touched one. */
function pushOut(f: Floor, pos: Vec2, r: number): number {
  let touched = 0;
  const x0 = Math.floor(pos.x - r), x1 = Math.floor(pos.x + r);
  const y0 = Math.floor(pos.y - r), y1 = Math.floor(pos.y + r);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (!isSolid(f, tx, ty)) continue;
      const cx = pos.x < tx ? tx : pos.x > tx + 1 ? tx + 1 : pos.x;
      const cy = pos.y < ty ? ty : pos.y > ty + 1 ? ty + 1 : pos.y;
      let dx = pos.x - cx, dy = pos.y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 >= r * r) continue;
      touched = 1;
      if (d2 > 1e-12) {
        const d = Math.sqrt(d2);
        const k = (r - d) / d;
        pos.x += dx * k;
        pos.y += dy * k;
      } else {
        // centre inside the tile: leave by the nearest face
        const l = pos.x - tx, rr = tx + 1 - pos.x, u = pos.y - ty, dn = ty + 1 - pos.y;
        const m = Math.min(l, rr, u, dn);
        if (m === l) pos.x = tx - r;
        else if (m === rr) pos.x = tx + 1 + r;
        else if (m === u) pos.y = ty - r;
        else pos.y = ty + 1 + r;
      }
    }
  }
  return touched;
}

/** Move a circle by (dx, dy), sliding along walls. Substeps so nothing tunnels. Returns 1 if it touched a wall. */
export function moveCircle(f: Floor, pos: Vec2, dx: number, dy: number, r: number): number {
  const len = Math.sqrt(dx * dx + dy * dy);
  const maxStep = Math.max(0.05, Math.min(r, 0.45));
  const steps = Math.max(1, Math.ceil(len / maxStep));
  const sx = dx / steps, sy = dy / steps;
  let touched = 0;
  for (let i = 0; i < steps; i++) {
    pos.x += sx;
    pos.y += sy;
    touched |= pushOut(f, pos, r);
  }
  return touched;
}

/** First solid tile on the segment (x0,y0)→(x1,y1) (grid DDA). Fills hit with the entry point and face normal. */
export function castTiles(
  f: Floor, x0: number, y0: number, x1: number, y1: number,
  hit: { x: number; y: number; nx: number; ny: number },
): boolean {
  const dx = x1 - x0, dy = y1 - y0;
  let tx = Math.floor(x0), ty = Math.floor(y0);
  if (isSolid(f, tx, ty)) {
    hit.x = x0; hit.y = y0;
    if (Math.abs(dx) >= Math.abs(dy)) { hit.nx = dx > 0 ? -1 : 1; hit.ny = 0; }
    else { hit.nx = 0; hit.ny = dy > 0 ? -1 : 1; }
    return true;
  }
  const stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1;
  const tdx = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tdy = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  let tMaxX = dx !== 0 ? (dx > 0 ? tx + 1 - x0 : x0 - tx) * tdx : Infinity;
  let tMaxY = dy !== 0 ? (dy > 0 ? ty + 1 - y0 : y0 - ty) * tdy : Infinity;
  for (;;) {
    let t: number;
    if (tMaxX < tMaxY) {
      t = tMaxX;
      if (t > 1) return false;
      tx += stepX;
      tMaxX += tdx;
      if (isSolid(f, tx, ty)) { hit.x = x0 + dx * t; hit.y = y0 + dy * t; hit.nx = -stepX; hit.ny = 0; return true; }
    } else {
      t = tMaxY;
      if (t > 1) return false;
      ty += stepY;
      tMaxY += tdy;
      if (isSolid(f, tx, ty)) { hit.x = x0 + dx * t; hit.y = y0 + dy * t; hit.nx = 0; hit.ny = -stepY; return true; }
    }
  }
}
