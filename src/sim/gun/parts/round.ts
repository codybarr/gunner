// Round: what a hit carries. Fire, frost, a split, bomblets, a singularity. Shock and paint come from other slots,
// so a round always has a second element to meet.
import { BF, BulletLook, Element, type Part } from "../../../core/types";
import { config } from "../../../config";
import { spawnChild, XF_ACCEL, XF_DRAG, XF_GRIND, XF_RAIL, XF_SEEK } from "../bullets";
import { hasHallmark } from "../gun";
import { spawnVortex } from "../weapons";

const cg = config.gun;
/** what a bomblet sheds of its parent's flight behaviour */
const BOMBLET_DROP = BF.Return | BF.Homing | BF.Hang | BF.SplitOnHit | BF.ShatterOnWall | XF_RAIL | XF_SEEK | XF_ACCEL | XF_GRIND;

export const ROUNDS: readonly Part[] = [
  {
    id: "cinder-rounds", name: "Cinder Rounds", slot: "round", rarity: "stock", tags: ["burn"], look: "ember",
    does: "Hits set enemies burning, and the burning die in a burst that lights their neighbours.", cost: "Less damage up front.",
    stats(g) { g.element = Element.Burn; g.elementPower = 1; g.damage *= cg.cinderDmg; },
  },
  {
    id: "rime-rounds", name: "Rime Rounds", slot: "round", rarity: "stock", tags: ["chill"], look: "frost",
    does: "Hits chill. Four stacks freeze solid, and the frozen shatter into ice shards.", cost: "Less knockback: they keep coming, slowly.",
    stats(g) { g.element = Element.Chill; g.elementPower = 1; g.knockback *= cg.rimeKnock; },
  },
  {
    id: "seedshot", name: "Seedshot", slot: "round", rarity: "tooled", tags: ["split"], look: "splitter",
    does: "Every hit splits the bullet into three that fly on and carry everything it carried.", cost: "Each split does 35%.",
    stats(g) { g.flags |= BF.SplitOnHit; },
  },
  {
    id: "cluster-rounds", name: "Cluster Rounds", slot: "round", rarity: "tooled", tags: ["blast", "split"], look: "cluster",
    does: "Wherever a bullet stops it bursts open, scattering four bomblets that each go off.",
    cost: "A direct hit does 25% less, and range is a fifth shorter.",
    stats(g) { g.range *= cg.clusterRange; },
    hooks: {
      onDamage(c, b, _e, dmg) { return c.s.bullets.flags[b]! & BF.Child ? dmg : dmg * cg.clusterDmg; },
      onEnd(c, b) {
        const s = c.s, bl = s.bullets;
        if (bl.look[b] === BulletLook.Bomblet || bl.flags[b]! & BF.Enemy) return;
        const x = bl.x[b]!, y = bl.y[b]!, n = cg.clusterCount, a0 = c.rng.next() * Math.PI * 2;
        const dmg = c.gun.stats.damage * cg.clusterBlast;
        for (let k = 0; k < n; k++) {
          const a = a0 + (k * Math.PI * 2) / n;
          const i = spawnChild(s, b, x, y, a, cg.clusterSpeed * (0.7 + c.rng.next() * 0.6), dmg, 0.22 + c.rng.next() * 0.18);
          if (i < 0) return;
          bl.flags[i] = (bl.flags[i]! & ~BOMBLET_DROP) | BF.BlastOnEnd | XF_DRAG;
          bl.look[i] = BulletLook.Bomblet; bl.pierce[i] = 0; bl.bounce[i] = 0; bl.r[i] = 0.12;
        }
      },
    },
  },
  {
    id: "singularity-rounds", name: "Singularity Rounds", slot: "round", rarity: "signed", tags: ["blast"], look: "core",
    does: "Where a bullet stops it tears open a singularity that drags the horde into a knot for a second, then bursts.",
    cost: "Bullets do 30% less, and one shot opens one singularity at most.",
    stats(g) { g.damage *= cg.singDmg; },
    hooks: {
      // mem[0]: key of the last shot that opened one (aux + 1)
      onEnd(c, b) {
        const s = c.s, bl = s.bullets, f = bl.flags[b]!;
        if (f & BF.Enemy) return;
        if (f & BF.Lob && hasHallmark(c.gun, "event-horizon")) return;
        const key = (bl.aux[b]! | 0) + 1 + (f & BF.Lob ? 1000 : 0);
        if (c.mem[0] === key && !(f & BF.Lob)) return;
        c.mem[0] = key;
        spawnVortex(s, bl.x[b]!, bl.y[b]!, cg.singR, cg.singTime, c.gun.stats.damage * cg.singPop / cg.singDmg, cg.singPopR, bl.element[b]!);
      },
    },
  },
];
