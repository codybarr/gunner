// The player's body: movement, the dash, safety after a hit, recoil, and the dash-hit for grip parts.
import { emit } from "../core/events";
import { Ev, type SimState } from "../core/types";
import { config } from "../config";
import { queryEnemies } from "./enemies/api";
import { moveCircle, roomAt } from "./floor/tiles";
import { gunX } from "./gun/extra";
import { runOnDash, runOnDashHit, runOnHurt, runOnRoomClear } from "./gun/hooks";

const pos = { x: 0, y: 0 };
const touching = new Int32Array(32);
/** uids of enemies already struck by this dash */
const dashHit = new Uint32Array(32);
let dashHitN = 0;
/** the room the player was fighting in (onRoomClear fires when it turns clear) */
let fightRoom = -1;
let lastTiles: Uint8Array | null = null;

/** Move, dash, collide with tiles. */
export function updatePlayer(s: SimState, dt: number): void {
  const p = s.player, input = s.input, cp = config.player, gun = s.gun, st = gun.stats, x = gunX(gun);
  if (p.hp <= 0) return;
  if (s.floor.tiles !== lastTiles) { lastTiles = s.floor.tiles; resetPlayerState(); }
  let mx = input.moveX, my = input.moveY;
  const ml = Math.hypot(mx, my);
  if (ml > 1) { mx /= ml; my /= ml; }
  p.aim = Math.atan2(input.aimY - p.y, input.aimX - p.x);
  p.face = Math.cos(p.aim) < 0 ? -1 : 1;
  if (p.safe > 0) p.safe = Math.max(0, p.safe - dt);
  if (p.flash > 0) p.flash = Math.max(0, p.flash - dt);
  if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);

  if (input.dash && p.dashCd <= 0 && p.dashT <= 0) {
    const dl = Math.hypot(mx, my);
    p.dashX = dl > 0.01 ? mx / dl : Math.cos(p.aim);
    p.dashY = dl > 0.01 ? my / dl : Math.sin(p.aim);
    p.dashT = cp.dashTime * x.dashTime;
    p.dashCd = cp.dashCd * st.dashCdMult;
    p.safe = Math.max(p.safe, cp.dashSafe * x.dashSafe);
    dashHitN = 0;
    emit(s.events, Ev.Dash, p.x, p.y, Math.atan2(p.dashY, p.dashX));
    runOnDash(s, p.dashX, p.dashY);
  }

  const dashing = p.dashT > 0;
  if (dashing) {
    p.dashT -= dt;
    p.vx = p.dashX * cp.dashSpeed;
    p.vy = p.dashY * cp.dashSpeed;
  } else {
    const sp = cp.speed * st.moveMult * (gun.reloadT > 0 ? x.reloadMove : 1);
    p.vx = mx * sp;
    p.vy = my * sp;
  }
  p.still = ml > 0.01 || dashing ? 0 : p.still + dt;
  pos.x = p.x; pos.y = p.y;
  moveCircle(s.floor, pos, (p.vx + p.kickX) * dt, (p.vy + p.kickY) * dt, p.r);
  p.x = pos.x; p.y = pos.y;
  const decay = Math.exp(-cp.kickDecay * dt);
  p.kickX *= decay; p.kickY *= decay;
  if (Math.abs(p.kickX) < 1e-3) p.kickX = 0;
  if (Math.abs(p.kickY) < 1e-3) p.kickY = 0;

  if (dashing && gun.hooks.onDashHit.length > 0) dashStrikes(s);

  p.room = roomAt(s.floor, p.x, p.y);
  watchRoom(s);
}

/** Enemies the dash passes through, once each per dash. */
function dashStrikes(s: SimState): void {
  const p = s.player, en = s.enemies;
  const n = queryEnemies(s, p.x, p.y, p.r + 0.15, touching);
  for (let k = 0; k < n; k++) {
    const e = touching[k]!;
    if (en.dead[e]) continue;
    const uid = en.uid[e]!;
    let seen = false;
    for (let q = 0; q < dashHitN; q++) if (dashHit[q] === uid) seen = true;
    if (seen || dashHitN >= dashHit.length) continue;
    dashHit[dashHitN++] = uid;
    runOnDashHit(s, e);
  }
}

function watchRoom(s: SimState): void {
  const rooms = s.floor.rooms, p = s.player;
  if (p.room >= 0 && rooms[p.room]?.state === "active") fightRoom = p.room;
  if (fightRoom >= 0) {
    const r = rooms[fightRoom];
    if (!r) fightRoom = -1;
    else if (r.state === "clear") { fightRoom = -1; runOnRoomClear(s); }
  }
}

/** Hurt the player. Respects `safe` and `god`; onHurt hooks; armour first. Returns true if it landed. */
export function damagePlayer(s: SimState, pips: number, fromX: number, fromY: number): boolean {
  const p = s.player;
  if (s.god || p.safe > 0 || p.hp <= 0) return false;
  pips = runOnHurt(s, pips);
  if (pips <= 0) return false;
  const soak = Math.min(p.armour, pips);
  p.armour -= soak;
  p.hp = Math.max(0, p.hp - (pips - soak));
  p.safe = config.player.safeAfterHurt;
  p.flash = 0.1;
  const dx = p.x - fromX, dy = p.y - fromY, d = Math.hypot(dx, dy) || 1;
  p.kickX += (dx / d) * config.player.hurtKick;
  p.kickY += (dy / d) * config.player.hurtKick;
  emit(s.events, Ev.PlayerHurt, p.x, p.y, pips, p.hp);
  return true;
}

/** Forget per-floor state (a new floor). */
export function resetPlayerState(): void {
  dashHitN = 0;
  fightRoom = -1;
}
