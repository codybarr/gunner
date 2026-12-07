import { emit } from "../core/events";
import { Element, Ev, type SimState } from "../core/types";
import { config } from "../config";
import { damageEnemy } from "./enemies/api";

/** STUB (B): burn only. Sets the timer and emits Status. */
export function applyStatus(s: SimState, e: number, element: number, power: number): void {
  const en = s.enemies;
  if (en.dead[e]) return;
  if (element === Element.Burn) en.burn[e] = config.gun.burnTime * Math.max(1, power);
  else return;
  emit(s.events, Ev.Status, en.x[e]!, en.y[e]!, element, 0);
}

/** STUB (B): resets `slow`, ticks burn damage. */
export function updateStatus(s: SimState, dt: number): void {
  const en = s.enemies, dps = config.gun.burnDps;
  for (let i = 0; i < en.n; i++) {
    en.slow[i] = 1;
    if (en.dead[i] || en.burn[i]! <= 0) continue;
    en.burn[i]! -= dt;
    damageEnemy(s, i, dps * dt, 0, 0, -1);
  }
}
