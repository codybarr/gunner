// A simple player: aim at the nearest enemy, fire, back away; walk to the stair when the room is clear.
import type { InputState, SimState } from "../core/types";
import { nearestEnemy } from "../sim/enemies/api";
import { nextGoal } from "../sim/floor/nav";
import type { Vec2 } from "../core/types";

const goal: Vec2 = { x: 0, y: 0 };

/** Fill `input` for this tick. */
export function fillBotInput(s: SimState, input: InputState): void {
  const p = s.player, en = s.enemies, f = s.floor;
  const e = nearestEnemy(s, p.x, p.y, 40);
  input.moveX = 0; input.moveY = 0;
  if (e >= 0) {
    const ex = en.x[e]!, ey = en.y[e]!, dx = ex - p.x, dy = ey - p.y, d = Math.hypot(dx, dy) || 1;
    input.aimX = ex; input.aimY = ey;
    input.fire = true;
    input.firePressed = (s.tick & 3) === 0;
    if (d < 5) { input.moveX = -dx / d; input.moveY = -dy / d; }
    // strafe so the bot isn't pinned against a wall
    input.moveX += -dy / d * 0.6;
    input.moveY += dx / d * 0.6;
    if (d < 1.2) input.dash = true;
  } else {
    input.fire = false;
    nextGoal(s, goal);
    const tx = goal.x, ty = goal.y;
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    input.aimX = tx; input.aimY = ty;
    if (d > 0.2) { input.moveX = dx / d; input.moveY = dy / d; }
    input.interact = f.stairOpen && d < 0.7;
  }
}
