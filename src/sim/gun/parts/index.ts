// Every part, by slot (one file per slot), and the hallmarks.
import type { Part, PartId } from "../../../core/types";
import { ACTIONS } from "./action";
import { BARRELS } from "./barrel";
import { CHARMS } from "./charm";
import { GRIPS } from "./grip";
import { MAGAZINES } from "./magazine";
import { MUZZLES } from "./muzzle";
import { ROUNDS } from "./round";
import { SIGHTS } from "./sight";

export { HALLMARKS } from "./hallmarks";

export const PARTS: readonly Part[] = [
  ...BARRELS, ...ACTIONS, ...MAGAZINES, ...ROUNDS, ...MUZZLES, ...SIGHTS, ...GRIPS, ...CHARMS,
];

export const PART_BY_ID: Readonly<Record<PartId, Part | undefined>> = Object.fromEntries(PARTS.map((p) => [p.id, p]));

/** The spike's 24 (docs/spike-plan.md, "B"): three per slot. The rest are the stretch parts. */
export const SPIKE_PARTS: readonly PartId[] = [
  "scattermouth", "longbore", "twinned-barrel",
  "fan-hammer", "three-tap", "slow-hand",
  "drum", "thrown-mag", "last-word",
  "cinder-rounds", "galvanic-rounds", "seedshot",
  "ricochet-crown", "whistler", "blast-cap",
  "bead-of-calm", "crowd-reader", "soot-mark",
  "slide-grip", "kicker-stock", "knuckle-guard",
  "bell-charm", "second-hand", "glass-charm",
];
