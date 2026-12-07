// STUB (E): memory + localStorage, no validation yet. E adds the version check and the tolerant load.
import type { MetaSave, SaveStore } from "../core/types";
import { config } from "../config";

export const META_KEY = "brass-soot.meta.v1";

export function newMeta(): MetaSave {
  return {
    v: 1, stamped: [], fitted: {}, fitCap: config.meta.fitCap, seen: [], hallmarks: [],
    stats: { runs: 0, bestDepth: 0, kills: 0, benches: 0 },
  };
}

/** A store that lives in memory (tests, or no localStorage). */
export function memoryStore(initial?: MetaSave): SaveStore {
  let json = initial ? JSON.stringify(initial) : "";
  return {
    load: () => (json ? (JSON.parse(json) as MetaSave) : newMeta()),
    save: (m) => { json = JSON.stringify(m); },
  };
}

/** localStorage under META_KEY; falls back to memory when there is none. */
export function localStore(key = META_KEY): SaveStore {
  if (typeof localStorage === "undefined") return memoryStore();
  return {
    load() {
      try {
        const raw = localStorage.getItem(key);
        return raw ? (JSON.parse(raw) as MetaSave) : newMeta();
      } catch {
        return newMeta();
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
