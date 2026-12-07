// The save: one MetaSave in localStorage (or memory), version-checked and loaded tolerantly.
import { SLOTS, type MetaSave, type Part, type PartId, type SaveStore, type Slot } from "../core/types";
import { config } from "../config";
import { PART_BY_ID } from "../sim/gun/parts";

export const META_KEY = "brass-soot.meta.v1";

export function newMeta(): MetaSave {
  return {
    v: 1, stamped: [], fitted: {}, fitCap: config.meta.fitCap, seen: [], hallmarks: [],
    stats: { runs: 0, bestDepth: 0, kills: 0, benches: 0 },
  };
}

type Lookup = (id: PartId) => Part | undefined;
const byId: Lookup = (id) => PART_BY_ID[id];

function num(v: unknown, lo: number, hi: number, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : fallback;
}

function ids(v: unknown, known: Lookup): PartId[] {
  if (!Array.isArray(v)) return [];
  const out: PartId[] = [];
  for (const id of v) if (typeof id === "string" && known(id) && !out.includes(id)) out.push(id);
  return out;
}

/**
 * Turn anything into a valid MetaSave. Not an object, or another version → a new save.
 * Unknown part ids are dropped; `fitted` entries that aren't stamped or are in the wrong slot are cleared;
 * more fitted than `fitCap` are trimmed (the first in slot order stay).
 */
export function sanitizeMeta(raw: unknown, known: Lookup = byId): MetaSave {
  const m = newMeta();
  if (!raw || typeof raw !== "object") return m;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1) return m;
  m.stamped = ids(r.stamped, known);
  m.seen = ids(r.seen, known);
  for (const id of m.stamped) if (!m.seen.includes(id)) m.seen.push(id);
  if (Array.isArray(r.hallmarks)) {
    for (const h of r.hallmarks) if (typeof h === "string" && !m.hallmarks.includes(h)) m.hallmarks.push(h);
  }
  m.fitCap = num(r.fitCap, config.meta.fitCap, config.meta.fitCapMax, config.meta.fitCap);
  const fitted = r.fitted && typeof r.fitted === "object" ? (r.fitted as Record<string, unknown>) : {};
  let count = 0;
  for (const slot of SLOTS) {
    const id = fitted[slot];
    if (typeof id !== "string" || !m.stamped.includes(id) || known(id)?.slot !== slot) continue;
    if (count >= m.fitCap) continue;
    m.fitted[slot as Slot] = id;
    count++;
  }
  const st = r.stats && typeof r.stats === "object" ? (r.stats as Record<string, unknown>) : {};
  const big = Number.MAX_SAFE_INTEGER;
  m.stats.runs = num(st.runs, 0, big, 0);
  m.stats.bestDepth = num(st.bestDepth, 0, big, 0);
  m.stats.kills = num(st.kills, 0, big, 0);
  m.stats.benches = num(st.benches, 0, big, 0);
  return m;
}

/** Parse a stored string; anything unreadable is a new save. */
export function parseMeta(json: string | null | undefined, known: Lookup = byId): MetaSave {
  if (!json) return newMeta();
  try {
    return sanitizeMeta(JSON.parse(json), known);
  } catch {
    return newMeta();
  }
}

/** A store that lives in memory (tests, or no localStorage). */
export function memoryStore(initial?: MetaSave): SaveStore {
  let json = initial ? JSON.stringify(initial) : "";
  return {
    load: () => parseMeta(json),
    save: (m) => { json = JSON.stringify(m); },
  };
}

/** localStorage under META_KEY; falls back to memory when there is none. */
export function localStore(key = META_KEY): SaveStore {
  if (typeof localStorage === "undefined") return memoryStore();
  return {
    load() {
      try {
        return parseMeta(localStorage.getItem(key));
      } catch {
        return newMeta(); // storage blocked
      }
    },
    save(m) {
      try { localStorage.setItem(key, JSON.stringify(m)); } catch { /* full or blocked */ }
    },
  };
}

export function loadMeta(store: SaveStore): MetaSave {
  return store.load();
}

export function saveMeta(store: SaveStore, m: MetaSave): void {
  store.save(m);
}
