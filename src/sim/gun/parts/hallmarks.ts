// Hallmarks: named combinations, struck while every listed part is on the gun. Hidden until struck.
// Several are read by the parts themselves (hasHallmark): Event Horizon by Singularity Rounds, Overclock by the Tesla Coil,
// Thunderdome by Thunder Stomp, Hive Mind by the Brass Hive.
import { BF, BulletLook, type Hallmark } from "../../../core/types";
import { config } from "../../../config";
import { arc } from "../../status";
import { Orbit, XF_RAIL } from "../bullets";
import { gunX } from "../extra";
import { countOrbit, spawnOrbit, spawnVortex } from "../weapons";

const cg = config.gun;

export const HALLMARKS: readonly Hallmark[] = [
  {
    id: "storm-front", name: "Storm Front", parts: ["thunder-rail", "tesla-coil"],
    does: "Every enemy a rail pierces throws lightning to two of its neighbours.",
    hooks: {
      onHit(c, b, e, dmg) {
        if (!(c.s.bullets.flags[b]! & XF_RAIL) || c.s.enemies.dead[e]) return;
        arc(c.s, e, cg.stormFrontArcs, cg.shockRange, dmg * cg.arcMult);
      },
    },
  },
  {
    id: "event-horizon", name: "Event Horizon", parts: ["singularity-rounds", "mortar"],
    does: "Mortar shells tear open a singularity three times the size that drags in half the room, then bursts for triple.",
    hooks: {
      onEnd(c, b) {
        const s = c.s, bl = s.bullets;
        if (!(bl.flags[b]! & BF.Lob) || bl.look[b] !== BulletLook.Shell) return;
        spawnVortex(s, bl.x[b]!, bl.y[b]!, cg.singR * cg.horizonScale, cg.horizonTime,
          c.gun.stats.damage / cg.singDmg * cg.singPop * cg.horizonPop, cg.singPopR * cg.horizonScale * 0.8, bl.element[b]!);
      },
    },
  },
  {
    id: "sawstorm", name: "Sawstorm", parts: ["saw-launcher", "orbit-saws"],
    does: "A fired saw that runs out of flight swings round and joins your orbit for 3 s: a whirling wall of blades.",
    hooks: {
      onEnd(c, b, why) {
        const s = c.s, bl = s.bullets;
        if (why === 2 || bl.look[b] !== BulletLook.Saw || bl.flags[b]! & BF.Child) return;
        if (countOrbit(s, Orbit.TempSaw) >= cg.maxTempSaws) return;
        const p = s.player, ph = Math.atan2(bl.y[b]! - p.y, bl.x[b]! - p.x);
        spawnOrbit(s, Orbit.TempSaw, cg.tempSawR + c.rng.next() * 0.6, ph, cg.sawR, bl.dmg[b]!, cg.tempSawLife, BulletLook.Saw, false);
      },
    },
  },
  {
    id: "steam-engine", name: "Steam Engine", parts: ["flamer", "rime-rounds"],
    does: "Steam bursts are twice the size and twice as hot.",
    hooks: {
      onTick(c) { gunX(c.gun).steamMult = cg.steamMult; },
    },
  },
  {
    id: "thunderdome", name: "Thunderdome", parts: ["tesla-halo", "thunder-stomp"],
    does: "Every stomp is also a ring of lightning: a bolt to every enemy within five tiles.",
  },
  {
    id: "hive-mind", name: "Hive Mind", parts: ["hive", "soot-mark"],
    does: "Bees live twice as long, hunt painted enemies first, and paint everything they sting.",
  },
  {
    id: "overclock", name: "Overclock", parts: ["overdrive", "tesla-coil"],
    does: "In overdrive the coil throws a bolt with every round, chaining twice as far and twice as long.",
  },
];
