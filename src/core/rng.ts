import type { Rng, RngStreams } from "./types";

/** FNV-1a over a string, for deriving fork seeds from labels. */
function hashLabel(seed: number, label: string): number {
  let h = (2166136261 ^ seed) >>> 0;
  for (let i = 0; i < label.length; i++) {
    h ^= label.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** mulberry32: small, fast, seeded, deterministic. */
export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  const origin = a;
  const rng: Rng = {
    next() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(n) {
      return Math.floor(rng.next() * n);
    },
    range(lo, hi) {
      return lo + (hi - lo) * rng.next();
    },
    chance(p) {
      return rng.next() < p;
    },
    pick<T>(items: readonly T[]): T {
      return items[Math.floor(rng.next() * items.length)] as T;
    },
    weighted(weights, count) {
      let total = 0;
      for (let i = 0; i < count; i++) total += Math.max(0, weights[i] ?? 0);
      if (total <= 0) return -1;
      let r = rng.next() * total;
      for (let i = 0; i < count; i++) {
        r -= Math.max(0, weights[i] ?? 0);
        if (r < 0) return i;
      }
      return count - 1;
    },
    fork(label) {
      return createRng(hashLabel(origin, label));
    },
  };
  return rng;
}

/** Every consumer's stream, forked from the run seed by label (adding a stream never shifts another). */
export function createStreams(seed: number): RngStreams {
  const root = createRng(seed);
  return {
    floor: root.fork("floor"),
    spawn: root.fork("spawn"),
    gun: root.fork("gun"),
    offers: root.fork("offers"),
    drops: root.fork("drops"),
    fx: root.fork("fx"),
  };
}
