// The offer of three (docs/design.md, "The offer of three", "Fitted parts leave the pool").
// Allocation-free apart from the Offer objects it creates the first time and then reuses.
import { RARITIES, SLOTS, type Gun, type MetaSave, type Offer, type Part, type Rng, type RunState } from "../core/types";
import { config } from "../config";
import { gunX } from "../sim/gun/extra";
import { PARTS } from "../sim/gun/parts";

const OFFERS = 3;

/** Brass the next reroll costs: grows with each reroll this run; parts may multiply it (GunExtra.rerollMult). */
export function rerollCost(run: RunState, gun: Gun): number {
  const m = config.meta;
  return Math.round((m.rerollCost + m.rerollGrowth * run.rerolls) * gunX(gun).rerollMult);
}
const NS = SLOTS.length;
const NR = RARITIES.length;
const SIGNED = RARITIES.indexOf("signed");

let elig = new Uint8Array(64);      // per catalogue index: 1 = may be offered
let partW = new Float64Array(64);   // per catalogue index: weight inside the chosen slot and rarity
let slotIdx = new Uint8Array(64);   // per catalogue index: SLOTS index (255 = unknown slot)
let rarIdx = new Uint8Array(64);    // per catalogue index: RARITIES index
const slotHas = new Uint16Array(NS); // eligible parts per slot
const slotW = new Float64Array(NS);
const rarW = new Float64Array(NR);
const rarHas = new Uint16Array(NR);

/**
 * Rarity weights for a floor: linear from `rarityNear` (floor 1) to `rarityFar` (floor `farDepth`).
 * Signed is never offered on floor 1, so its weight there is 0 (the others keep their ratio).
 */
export function rarityWeights(depth: number, out: Float64Array): Float64Array {
  const m = config.meta;
  const span = Math.max(1, m.farDepth - 1);
  const t = Math.min(1, Math.max(0, (depth - 1) / span));
  for (let r = 0; r < NR; r++) {
    const a = m.rarityNear[r] ?? 0, b = m.rarityFar[r] ?? 0;
    out[r] = Math.max(0, a + (b - a) * t);
  }
  if (depth <= 1) out[SIGNED] = 0;
  return out;
}

function grow(n: number): void {
  if (elig.length >= n) return;
  let cap = elig.length;
  while (cap < n) cap *= 2;
  elig = new Uint8Array(cap);
  partW = new Float64Array(cap);
  slotIdx = new Uint8Array(cap);
  rarIdx = new Uint8Array(cap);
}

/** Mark what may be offered. Returns how many parts are eligible. */
function markEligible(parts: readonly Part[], run: RunState, gun: Gun, meta: MetaSave, proof: boolean): number {
  slotHas.fill(0);
  let count = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i]!;
    let ok = 1;
    if (slotIdx[i]! >= NS) ok = 0;
    else if (gun.parts[p.slot]?.id === p.id) ok = 0;                 // on the gun
    else if (run.excluded.includes(p.id)) ok = 0;                     // fitted at the smithy for this run
    else if (rarIdx[i] === SIGNED && run.depth <= 1) ok = 0;          // never signed on floor 1
    else if (proof && meta.stamped.includes(p.id)) ok = 0;            // a proof is never wasted
    elig[i] = ok;
    if (ok) { slotHas[slotIdx[i]!]!++; count++; }
  }
  return count;
}

function pickInSlot(parts: readonly Part[], run: RunState, si: number, rng: Rng): Part {
  rarHas.fill(0);
  for (let i = 0; i < parts.length; i++) if (elig[i] && slotIdx[i] === si) rarHas[rarIdx[i]!]!++;
  let r = rng.weighted(rarW, NR);
  if (r < 0) r = 0;
  if (!rarHas[r]) {
    // fall to the nearest rarity that has a part (the commoner one on a tie)
    for (let d = 1; d < NR; d++) {
      if (r - d >= 0 && rarHas[r - d]) { r = r - d; break; }
      if (r + d < NR && rarHas[r + d]) { r = r + d; break; }
    }
  }
  const dw = config.meta.declinedWeight;
  for (let i = 0; i < parts.length; i++) {
    partW[i] = elig[i] && slotIdx[i] === si && rarIdx[i] === r ? (run.declined.includes(parts[i]!.id) ? dw : 1) : 0;
  }
  const i = rng.weighted(partW, parts.length);
  return parts[i]!;
}

/**
 * `rollOffers` over any catalogue (tests use bigger ones than the spike's).
 * 1. eligible = parts − run.excluded − parts on the gun − (proof: meta.stamped); no signed on floor 1.
 * 2. three different slots among those with something eligible; an empty slot on the gun weighs emptySlotWeight.
 * 3. in each slot a rarity by depth (falling to the nearest that has a part), then a part; declined ones weigh less.
 * 4. fewer slots, fewer offers. A proof bench with nothing unstamped falls back to rule 1 without the proof
 *    exclusion, and its offers have proof: false.
 */
export function rollOffersFrom(
  parts: readonly Part[], run: RunState, gun: Gun, meta: MetaSave, rng: Rng, proof: boolean, out: Offer[],
): number {
  grow(parts.length);
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i]!;
    const s = SLOTS.indexOf(p.slot), r = RARITIES.indexOf(p.rarity);
    slotIdx[i] = s < 0 ? 255 : s;
    rarIdx[i] = r < 0 ? 0 : r;
  }
  let isProof = proof;
  if (markEligible(parts, run, gun, meta, isProof) === 0 && isProof) {
    isProof = false;
    markEligible(parts, run, gun, meta, false);
  }
  const ew = config.meta.emptySlotWeight;
  for (let si = 0; si < NS; si++) slotW[si] = slotHas[si] ? (gun.parts[SLOTS[si]!] ? 1 : ew) : 0;
  rarityWeights(run.depth, rarW);

  let n = 0;
  while (n < OFFERS) {
    const si = rng.weighted(slotW, NS);
    if (si < 0) break;
    slotW[si] = 0;
    const part = pickInSlot(parts, run, si, rng);
    const replaces = gun.parts[part.slot];
    const o = out[n];
    if (o) { o.part = part; o.replaces = replaces; o.proof = isProof; }
    else out[n] = { part, replaces, proof: isProof };
    n++;
  }
  out.length = n;
  return n;
}

/** Fill `out` with up to three offers from three different slots. Returns the count (out.length is set to it). */
export function rollOffers(run: RunState, gun: Gun, meta: MetaSave, rng: Rng, proof: boolean, out: Offer[]): number {
  return rollOffersFrom(PARTS, run, gun, meta, rng, proof, out);
}
