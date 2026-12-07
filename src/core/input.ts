import type { InputState } from "./types";

export function createInputState(): InputState {
  return {
    moveX: 0, moveY: 0, aimX: 0, aimY: 0,
    fire: false, firePressed: false, fireReleased: false,
    reload: false, dash: false, interact: false,
  };
}

/** Edges last one tick: main.ts calls this after every game.step(). */
export function clearEdges(i: InputState): void {
  i.firePressed = false;
  i.fireReleased = false;
  i.reload = false;
  i.dash = false;
  i.interact = false;
}

export function resetInput(i: InputState): void {
  i.moveX = 0;
  i.moveY = 0;
  i.fire = false;
  clearEdges(i);
}
