// The smithy's rules: stamping a part for good, and fitting stamped parts onto the starting pistol.
import { SLOTS, type MetaSave, type PartId, type Slot } from "../core/types";
import { config } from "../config";
import { PART_BY_ID } from "../sim/gun/parts";

/** Unlock a part for good. Returns true if it was new. */
export function stamp(meta: MetaSave, id: PartId): boolean {
  if (meta.stamped.includes(id) || !PART_BY_ID[id]) return false;
  meta.stamped.push(id);
  if (!meta.seen.includes(id)) meta.seen.push(id);
  return true;
}

/** How many parts the starting pistol carries now. */
export function fittedCount(meta: MetaSave): number {
  let n = 0;
  for (const s of SLOTS) if (meta.fitted[s]) n++;
  return n;
}

/** The fitting limit in force (the save's, never past config.meta.fitCapMax). */
export function fitLimit(meta: MetaSave): number {
  return Math.min(meta.fitCap, config.meta.fitCapMax);
}

/** May `id` go in `slot` on the starting pistol? null (clearing the slot) always may. */
export function canFit(meta: MetaSave, slot: Slot, id: PartId | null): boolean {
  if (id === null) return true;
  const part = PART_BY_ID[id];
  if (!part || part.slot !== slot || !meta.stamped.includes(id)) return false;
  let others = 0;
  for (const s of SLOTS) if (s !== slot && meta.fitted[s]) others++;
  return others < fitLimit(meta);
}

export function fit(meta: MetaSave, slot: Slot, id: PartId | null): boolean {
  if (!canFit(meta, slot, id)) return false;
  if (id === null) delete meta.fitted[slot];
  else meta.fitted[slot] = id;
  return true;
}
