// A simple player for tests, the e2e check and the bench: walk the path when the room is clear; in a fight, aim at the
// nearest enemy in sight, fire, and kite: pick the step (of 16 headings) that is farthest from the horde, away from walls
// and corners, out of tells and blasts; dash when touched or boxed in. Allocation-free.
import { Team, ZoneKind, type InputState, type SimState, type Vec2 } from "../core/types";
import { nearestEnemy, queryEnemies } from "../sim/enemies/api";
import { nextGoal } from "../sim/floor/nav";
import { castTiles } from "../sim/floor/tiles";

const goal: Vec2 = { x: 0, y: 0 };
const hit = { x: 0, y: 0, nx: 0, ny: 0 };
const near = new Int32Array(256);
const DIRS = 16;
const DX = new Float32Array(DIRS), DY = new Float32Array(DIRS);
for (let k = 0; k < DIRS; k++) { DX[k] = Math.cos((k / DIRS) * Math.PI * 2); DY[k] = Math.sin((k / DIRS) * Math.PI * 2); }

/** How far the bot looks for threats, tiles. */
const SENSE = 9;
/** How far ahead each heading is judged, tiles. */
const STEP = 1.4;
/** Clear distance wanted along a heading before it counts as open, tiles. */
const ROOMY = 4;

let lastDir = -1;
/** ticks the bot has been fighting with nothing in sight */
let blind = 0;

// hunting: a breadth-first field from the prey's tile, rebuilt every half second
let hdist = new Int32Array(0), hqueue = new Int32Array(0), huntAt = -1e9;
const hunt: Vec2 = { x: 0, y: 0 };

/** The next tile centre on a shortest walk from the player toward (x, y), in `hunt`. False if unreachable. */
function pathToward(s: SimState, x: number, y: number): boolean {
  const f = s.floor, w = f.w, n = w * f.h, solid = f.solid, p = s.player;
  if (hdist.length < n) { hdist = new Int32Array(n); hqueue = new Int32Array(n); huntAt = -1e9; }
  if (s.tick - huntAt >= 30 || s.tick < huntAt) {
    huntAt = s.tick;
    hdist.fill(-1, 0, n);
    const g = Math.floor(y) * w + Math.floor(x);
    if (g < 0 || g >= n) return false;
    let qh = 0, qt = 0;
    hdist[g] = 0; hqueue[qt++] = g;
    while (qh < qt) {
      const c = hqueue[qh++]!, d = hdist[c]! + 1, cx = c % w;
      if (cx > 0 && hdist[c - 1] === -1 && !solid[c - 1]) { hdist[c - 1] = d; hqueue[qt++] = c - 1; }
      if (cx < w - 1 && hdist[c + 1] === -1 && !solid[c + 1]) { hdist[c + 1] = d; hqueue[qt++] = c + 1; }
      if (c >= w && hdist[c - w] === -1 && !solid[c - w]) { hdist[c - w] = d; hqueue[qt++] = c - w; }
      if (c + w < n && hdist[c + w] === -1 && !solid[c + w]) { hdist[c + w] = d; hqueue[qt++] = c + w; }
    }
  }
  let c = Math.floor(p.y) * w + Math.floor(p.x);
  if (c < 0 || c >= n || hdist[c]! < 0) return false;
  // two steps down the field
  for (let k = 0; k < 2 && hdist[c]! > 0; k++) {
    const d = hdist[c]!, cx = c % w;
    if (cx > 0 && hdist[c - 1] === d - 1) c = c - 1;
    else if (cx < w - 1 && hdist[c + 1] === d - 1) c = c + 1;
    else if (c >= w && hdist[c - w] === d - 1) c = c - w;
    else if (c + w < n && hdist[c + w] === d - 1) c = c + w;
  }
  hunt.x = (c % w) + 0.5; hunt.y = Math.floor(c / w) + 0.5;
  return true;
}

/** Distance a body of radius r can travel from (x, y) along (dx, dy), up to max. */
function freeAlong(s: SimState, x: number, y: number, dx: number, dy: number, r: number, max: number): number {
  const f = s.floor, ox = -dy * r, oy = dx * r;
  let best = max;
  if (castTiles(f, x, y, x + dx * max, y + dy * max, hit)) best = Math.min(best, Math.hypot(hit.x - x, hit.y - y));
  if (castTiles(f, x + ox, y + oy, x + ox + dx * max, y + oy + dy * max, hit)) best = Math.min(best, Math.hypot(hit.x - x - ox, hit.y - y - oy));
  if (castTiles(f, x - ox, y - oy, x - ox + dx * max, y - oy + dy * max, hit)) best = Math.min(best, Math.hypot(hit.x - x + ox, hit.y - y + oy));
  return best;
}

/** Danger at (x, y) from the bodies in `near` and the zones that hurt the player. */
function danger(s: SimState, x: number, y: number, n: number): number {
  const en = s.enemies;
  let d = 0;
  for (let k = 0; k < n; k++) {
    const e = near[k]!;
    if (en.dead[e]) continue;
    const gap = Math.max(0.15, Math.hypot(en.x[e]! - x, en.y[e]! - y) - en.r[e]! - s.player.r);
    d += 1 / (gap * gap);
  }
  const z = s.zones;
  for (let i = 0; i < z.n; i++) {
    if (z.dead[i] || !(z.team[i]! & Team.HurtsPlayer)) continue;
    const kind = z.kind[i]!;
    let dist: number;
    if (kind === ZoneKind.LineTell) {
      const ax = z.x[i]!, ay = z.y[i]!, bx = z.x2[i]!, by = z.y2[i]!, vx = bx - ax, vy = by - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1)));
      dist = Math.hypot(x - ax - vx * t, y - ay - vy * t);
    } else dist = Math.hypot(x - z.x[i]!, y - z.y[i]!);
    const reach = z.r[i]! + s.player.r + 0.4;
    if (dist < reach) d += kind === ZoneKind.Fire ? 4 : 40 * (1 - dist / reach) + 10;
  }
  return d;
}

/** Fill `input` for this tick. */
export function fillBotInput(s: SimState, input: InputState): void {
  const p = s.player, en = s.enemies, f = s.floor;
  input.moveX = 0; input.moveY = 0; input.dash = false; input.interact = false;
  const n = queryEnemies(s, p.x, p.y, SENSE, near);
  const room = p.room >= 0 ? f.rooms[p.room] : undefined;
  const fighting = n > 0 || (room !== undefined && room.state === "active") || s.zones.n > 0;

  // aim: the nearest enemy in sight, else the nearest at all
  let target = -1, bestD = 1e9;
  for (let k = 0; k < n; k++) {
    const e = near[k]!;
    const d = Math.hypot(en.x[e]! - p.x, en.y[e]! - p.y);
    if (d < bestD && !castTiles(f, p.x, p.y, en.x[e]!, en.y[e]!, hit)) { bestD = d; target = e; }
  }
  if (target < 0) {
    const e = nearestEnemy(s, p.x, p.y, 30);
    if (e >= 0 && !castTiles(f, p.x, p.y, en.x[e]!, en.y[e]!, hit)) target = e;
  }
  blind = target >= 0 || !fighting ? 0 : blind + 1;
  if (target >= 0) {
    input.aimX = en.x[target]!; input.aimY = en.y[target]!;
    // a charge gun fires on release: hold to full, let go for a tick
    input.fire = s.gun.stats.charge <= 0 || s.gun.charge < 1;
    input.firePressed = (s.tick & 3) === 0;
  } else {
    input.fire = false;
  }
  if (s.gun.stats.mag > 0 && s.gun.ammo === 0 && s.gun.reloadT <= 0) input.reload = true;

  if (!fighting) {
    lastDir = -1;
    nextGoal(s, goal);
    let tx = goal.x, ty = goal.y;
    // sweep up brass and pips in sight first
    const pk = s.pickups;
    let pd = 12;
    for (let i = 0; i < pk.n; i++) {
      if (pk.dead[i]) continue;
      const d = Math.hypot(pk.x[i]! - p.x, pk.y[i]! - p.y);
      if (d < pd && !castTiles(f, p.x, p.y, pk.x[i]!, pk.y[i]!, hit)) { pd = d; tx = pk.x[i]!; ty = pk.y[i]!; }
    }
    const sx = Math.floor(f.stairX) + 0.5, sy = Math.floor(f.stairY) + 0.5;
    if (f.stairOpen && Math.hypot(sx - p.x, sy - p.y) < 2.5) { tx = sx; ty = sy; }
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    if (target < 0) { input.aimX = tx; input.aimY = ty; }
    if (d > 0.08) { const sp = d < 0.5 ? d * 2 : 1; input.moveX = (dx / d) * sp; input.moveY = (dy / d) * sp; }
    input.interact = f.stairOpen && Math.floor(p.x) === Math.floor(f.stairX) && Math.floor(p.y) === Math.floor(f.stairY);
    return;
  }

  // kite: score each heading
  const here = danger(s, p.x, p.y, n);
  const cx = room ? room.cx + 0.5 : p.x, cy = room ? room.cy + 0.5 : p.y;
  const toC = Math.hypot(cx - p.x, cy - p.y) || 1;
  // nothing in sight for a while (a body stuck behind cover): go and find it
  const prey = blind > 90 ? nearestEnemy(s, p.x, p.y, 200) : -1;
  let hx = 0, hy = 0;
  if (prey >= 0 && pathToward(s, en.x[prey]!, en.y[prey]!)) { hx = hunt.x - p.x; hy = hunt.y - p.y; }
  const hd = Math.hypot(hx, hy) || 1;
  let best = -1, bestScore = -1e9;
  for (let k = 0; k < DIRS; k++) {
    const dx = DX[k]!, dy = DY[k]!;
    const free = freeAlong(s, p.x, p.y, dx, dy, p.r, ROOMY);
    if (free < 0.5) continue;
    const step = Math.min(STEP, free - 0.1);
    const x = p.x + dx * step, y = p.y + dy * step;
    let score = -danger(s, x, y, n) * 3;
    score += Math.min(free, ROOMY) * 0.6;                         // open ground ahead
    score += ((cx - p.x) * dx + (cy - p.y) * dy) / toC * 0.5;      // drift toward the middle of the room: no corners
    if (hx !== 0 || hy !== 0) score += ((hx * dx + hy * dy) / hd) * 2;
    if (lastDir >= 0) score += (DX[lastDir]! * dx + DY[lastDir]! * dy) * 0.4; // keep going: no jitter
    if (score > bestScore) { bestScore = score; best = k; }
  }
  if (best >= 0) {
    input.moveX = DX[best]!; input.moveY = DY[best]!;
    lastDir = best;
  }

  // dash when touched, or when the step can't get us out of trouble
  let touching = false;
  for (let k = 0; k < n; k++) {
    const e = near[k]!;
    if (Math.hypot(en.x[e]! - p.x, en.y[e]! - p.y) < en.r[e]! + p.r + 0.35) { touching = true; break; }
  }
  if (p.dashCd <= 0 && p.safe <= 0 && best >= 0 && (touching || here > 12)) input.dash = true;
}
