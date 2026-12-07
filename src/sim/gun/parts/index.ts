// STUB (B): three placeholder parts in three slots. B replaces these with the spike's 24 parts, one file per slot.
import type { Hallmark, Part, PartId } from "../../../core/types";

export const PARTS: readonly Part[] = [
  {
    id: "placeholder-barrel", name: "Placeholder Barrel", slot: "barrel", rarity: "stock", tags: ["multi"],
    does: "Three pellets in a fan.", cost: "Each does 60%.",
    stats(g) { g.pellets = 3; g.fan = 0.3; g.damage *= 0.6; },
  },
  {
    id: "placeholder-magazine", name: "Placeholder Magazine", slot: "magazine", rarity: "stock", tags: ["reload"],
    does: "Twice the rounds.", cost: "Reload takes half as long again.",
    stats(g) { g.mag *= 2; g.reload *= 1.5; },
  },
  {
    id: "placeholder-round", name: "Placeholder Round", slot: "round", rarity: "tooled", tags: ["burn"],
    does: "Hits set enemies burning.", cost: "Less damage up front.",
    stats(g) { g.element = 1; g.elementPower = 1; g.damage *= 0.8; },
  },
];

export const PART_BY_ID: Readonly<Record<PartId, Part | undefined>> = Object.fromEntries(PARTS.map((p) => [p.id, p]));

export const HALLMARKS: readonly Hallmark[] = [];
