import { emit } from "../core/events";
import { Ev, type SimState } from "../core/types";
import { config } from "../config";
import { roomAt, moveCircle } from "./floor/tiles";
import { hookCtx, runOnHurt } from "./gun/hooks";

const pos = { x: 0, y: 0 };

/** STUB (B): move, dash, collide with tiles. */
export function updatePlayer(s: SimState, dt: number): void {
  const p = s.player, input = s.input, cp = config.player, st = s.gun.stats;
  if (p.hp <= 0) return;
  let mx = input.moveX, my = input.moveY;
  const ml = Math.hypot(mx, my);
  if (ml > 1) { mx /= ml; my /= ml; }
  p.aim = Math.atan2(input.aimY - p.y, input.aimX - p.x);
  p.face = Math.cos(p.aim) < 0 ? -1 : 1;
  if (p.safe > 0) p.safe -= dt;
  if (p.flash > 0) p.flash -= dt;
  if (p.dashCd > 0) p.dashCd -= dt;
  if (input.dash && p.dashCd <= 0 && p.dashT <= 0) {
    const dl = Math.hypot(mx, my);
    p.dashX = dl > 0.01 ? mx / dl : Math.cos(p.aim);
    p.dashY = dl > 0.01 ? my / dl : Math.sin(p.aim);
    p.dashT = cp.dashTime;
    p.dashCd = cp.dashCd * st.dashCdMult;
    p.safe = Math.max(p.safe, cp.dashSafe);
    emit(s.events, Ev.Dash, p.x, p.y, Math.atan2(p.dashY, p.dashX));
    const l = s.gun.hooks.onDash;
    if (l.length > 0) {
      const c = hookCtx(s);
      for (let i = 0; i < l.length; i++) { const h = l[i]!; c.mem = h.mem; h.fn(c, p.dashX, p.dashY); }
    }
  }
  if (p.dashT > 0) {
    p.dashT -= dt;
    p.vx = p.dashX * cp.dashSpeed;
    p.vy = p.dashY * cp.dashSpeed;
  } else {
    const sp = cp.speed * st.moveMult;
    p.vx = mx * sp;
    p.vy = my * sp;
  }
  p.still = ml > 0.01 || p.dashT > 0 ? 0 : p.still + dt;
  pos.x = p.x; pos.y = p.y;
  moveCircle(s.floor, pos, (p.vx + p.kickX) * dt, (p.vy + p.kickY) * dt, p.r);
  p.x = pos.x; p.y = pos.y;
  const decay = Math.exp(-10 * dt);
  p.kickX *= decay; p.kickY *= decay;
  p.room = roomAt(s.floor, p.x, p.y);
}

/** Hurt the player. Respects `safe` and `god`; armour first; onHurt hooks. Returns true if it landed. */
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
  p.kickX += (dx / d) * 6;
  p.kickY += (dy / d) * 6;
  emit(s.events, Ev.PlayerHurt, p.x, p.y, pips, p.hp);
  return true;
}
