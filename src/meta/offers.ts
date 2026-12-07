// STUB (E): the first eligible part of the first three slots that have one. E writes the real roll.
import { SLOTS, type Gun, type MetaSave, type Offer, type Rng, type RunState } from "../core/types";
import { PARTS } from "../sim/gun/parts";

/** Fill `out` with up to three offers from three different slots. Returns the count (out.length is set to it). */
export function rollOffers(run: RunState, gun: Gun, meta: MetaSave, rng: Rng, proof: boolean, out: Offer[]): number {
  let n = 0;
  for (const slot of SLOTS) {
    if (n >= 3) break;
    for (const part of PARTS) {
      if (part.slot !== slot) continue;
      if (run.excluded.includes(part.id) || gun.parts[slot]?.id === part.id) continue;
      if (proof && meta.stamped.includes(part.id)) continue;
      const o = out[n];
      if (o) { o.part = part; o.replaces = gun.parts[slot]; o.proof = proof; }
      else out[n] = { part, replaces: gun.parts[slot], proof };
      n++;
      break;
    }
  }
  out.length = n;
  return n;
}
