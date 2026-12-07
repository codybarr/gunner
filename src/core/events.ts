import type { EventQueue, EvType } from "./types";

export const EVENT_CAP = 512;

export function createEventQueue(cap = EVENT_CAP): EventQueue {
  return {
    n: 0,
    cap,
    type: new Uint8Array(cap),
    x: new Float32Array(cap),
    y: new Float32Array(cap),
    a: new Float32Array(cap),
    b: new Float32Array(cap),
  };
}

/** Append one presentation event. Dropped silently when the queue is full. */
export function emit(q: EventQueue, type: EvType, x: number, y: number, a = 0, b = 0): void {
  if (q.n >= q.cap) return;
  const i = q.n++;
  q.type[i] = type;
  q.x[i] = x;
  q.y[i] = y;
  q.a[i] = a;
  q.b[i] = b;
}
