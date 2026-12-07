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

/** Three per slot: the pair soak's core set (every pair of these in different slots is soaked). */
export const SPIKE_PARTS: readonly PartId[] = [
  "buckmaw", "saw-launcher", "thunder-rail",
  "gatling", "capacitor", "drumfire",
  "nova-mag", "leyden-jar", "salvo-mag",
  "cinder-rounds", "cluster-rounds", "singularity-rounds",
  "flamer", "tesla-coil", "mortar",
  "seeker-lens", "lock-on", "strike-caller",
  "cinder-heels", "blink-coil", "storm-step",
  "orbit-saws", "drone", "hive",
];

/** Every part's id and its one-word art hint (Part.look), for the smithy's gun art. */
export const PART_LOOKS: Readonly<Record<PartId, string>> = Object.fromEntries(PARTS.map((p) => [p.id, p.look ?? p.slot]));
