// Bodies a wave couldn't spawn yet (maxAlive): queued per simulation, released as others die.
import type { Room, SimState } from "../../core/types";

const CAP = 2048;

export interface Held {
  room: Room | null;
  kind: Uint8Array; slag: Uint8Array;
  head: number; tail: number;          // ring buffer [head, tail)
}

const bySim = new WeakMap<SimState, Held>();

export function heldOf(s: SimState): Held {
  let h = bySim.get(s);
  if (!h) { h = { room: null, kind: new Uint8Array(CAP), slag: new Uint8Array(CAP), head: 0, tail: 0 }; bySim.set(s, h); }
  return h;
}

export function heldSize(h: Held): number {
  return h.tail - h.head;
}

export function pushHeld(h: Held, kind: number, slag: number): boolean {
  if (h.tail - h.head >= CAP) return false;
  h.kind[h.tail % CAP] = kind;
  h.slag[h.tail % CAP] = slag;
  h.tail++;
  return true;
}

/** Index of the front row in the ring; call heldSize first. */
export function frontHeld(h: Held): number {
  return h.head % CAP;
}

export function clearHeld(h: Held): void {
  h.head = 0; h.tail = 0; h.room = null;
}

/**
 * Held bodies still count while their room is the floor's and not clear. A new floor (new Room objects),
 * or a room cleared by other means (debug), drops them.
 */
export function liveHeld(s: SimState): Held | null {
  const h = bySim.get(s);
  if (!h || h.tail === h.head) return null;
  const r = h.room;
  if (!r || s.floor.rooms[r.id] !== r || r.state === "clear") { clearHeld(h); return null; }
  return h;
}
