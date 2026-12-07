// Round: what does a hit do? Only one round fits, so a second element has to come from somewhere else.
import { BF, BulletLook, Element, type Part } from "../../../core/types";
import { config } from "../../../config";
import { gunX } from "../extra";

const cg = config.gun;

export const ROUNDS: readonly Part[] = [
  {
    id: "cinder-rounds", name: "Cinder Rounds", slot: "round", rarity: "stock", tags: ["burn"],
    does: "Hits set enemies burning.", cost: "Less damage up front.",
    stats(g) { g.element = Element.Burn; g.elementPower = 1; g.damage *= cg.cinderDmg; },
  },
  {
    id: "rime-rounds", name: "Rime Rounds", slot: "round", rarity: "stock", tags: ["chill"],
    does: "Hits chill. Four stacks freeze; the frozen shatter.", cost: "Less knockback: they keep coming, slowly.",
    stats(g) { g.element = Element.Chill; g.elementPower = 1; g.knockback *= cg.rimeKnock; },
  },
  {
    id: "galvanic-rounds", name: "Galvanic Rounds", slot: "round", rarity: "tooled", tags: ["shock"],
    does: "Hits shock, and arc to two neighbours for half.", cost: "A lone enemy takes less.",
    stats(g) { g.element = Element.Shock; g.elementPower = 1; g.damage *= cg.galvanicDmg; },
    late(_g, gun) { gunX(gun).alwaysArc = true; },
  },
  {
    id: "seedshot", name: "Seedshot", slot: "round", rarity: "tooled", tags: ["split"],
    does: "A hit splits the bullet into three smaller ones that fly on.", cost: "Each is 35%.",
    stats(g) { g.flags |= BF.SplitOnHit; },
  },
  {
    id: "hollow-glass", name: "Hollow Glass", slot: "round", rarity: "signed", tags: ["bounce", "split"],
    does: "Bullets shatter on walls into four ricocheting fragments.", cost: "A direct hit does 30% less.",
    stats(g) { g.flags |= BF.ShatterOnWall; g.look = BulletLook.Shard; },
    late(_g, gun) { const x = gunX(gun); x.shards = cg.glassShards; x.shardMult = cg.glassShardDmg; },
    hooks: {
      // fragments (children) hit for their own damage; only the direct hit pays the cost
      onDamage(c, b, _e, dmg) { return c.s.bullets.flags[b]! & BF.Child ? dmg : dmg * cg.glassDmg; },
    },
  },
];
