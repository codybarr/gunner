import { clearEdges } from "../src/core/input";
import type { Game, InputState, MetaSave, SaveStore, SimState } from "../src/core/types";
import { createGame } from "../src/game";
import { memoryStore } from "../src/meta/save";

export const DT = 1 / 60;

/** A game on a memory save. */
export function makeGame(seed = 1, store: SaveStore = memoryStore()): Game {
  return createGame({ store, seed });
}

export function memorySave(initial?: MetaSave): SaveStore {
  return memoryStore(initial);
}

/**
 * Step the game n ticks, as main.ts does (events cleared each tick, edges after each step).
 * `bot` fills the input before each tick. `until` stops early when it returns true. Returns ticks run.
 */
export function runTicks(
  game: Game, n: number,
  bot?: (s: SimState, input: InputState) => void,
  until?: (game: Game) => boolean,
): number {
  const s = game.s;
  for (let t = 0; t < n; t++) {
    s.events.n = 0;
    bot?.(s, s.input);
    game.step(DT);
    clearEdges(s.input);
    if (until?.(game)) return t + 1;
  }
  return n;
}
