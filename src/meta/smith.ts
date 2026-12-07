import { SLOTS, type MetaSave, type PartId, type Slot } from "../core/types";
import { PART_BY_ID } from "../sim/gun/parts";

/** Unlock a part for good. Returns true if it was new. */
export function stamp(meta: MetaSave, id: PartId): boolean {
  if (meta.stamped.includes(id) || !PART_BY_ID[id]) return false;
  meta.stamped.push(id);
  return true;
}

/** May `id` go in `slot` on the starting pistol? null (clearing the slot) always may. */
export function canFit(meta: MetaSave, slot: Slot, id: PartId | null): boolean {
  if (id === null) return true;
  const part = PART_BY_ID[id];
  if (!part || part.slot !== slot || !meta.stamped.includes(id)) return false;
  let others = 0;
  for (const s of SLOTS) if (s !== slot && meta.fitted[s]) others++;
  return others < meta.fitCap;
}

export function fit(meta: MetaSave, slot: Slot, id: PartId | null): boolean {
  if (!canFit(meta, slot, id)) return false;
  if (id === null) delete meta.fitted[slot];
  else meta.fitted[slot] = id;
  return true;
}
