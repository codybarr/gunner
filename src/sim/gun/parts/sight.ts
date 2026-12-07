// Sight: which shots are special?
import { BF, BulletLook, Element, type Part } from "../../../core/types";
import { config } from "../../../config";
import { nearestEnemy, queryEnemies } from "../../enemies/api";
import { applyStatus } from "../../status";
import { gunX } from "../extra";

const cg = config.gun;
const near = new Int32Array(128);

export const SIGHTS: readonly Part[] = [
  {
    id: "bead-of-calm", name: "Bead of Calm", slot: "sight", rarity: "stock", tags: ["still", "crit"],
    does: "Stand still half a second: the next shot does 2.5 times the damage and flies dead straight.",
    cost: "Moving shots spread a little wider.",
    hooks: {
      // mem[0]: the `still` time already spent on a calm shot
      onFire(c, shot) {
        const p = c.s.player, m = c.mem;
        if (p.still < m[0]!) m[0] = 0;
        if (p.still - m[0]! >= cg.calmStill) {
          m[0] = p.still;
          // a crit: it reads as one, and spreads a soot mark
          shot.flags |= BF.Crit;
          shot.dmgMult *= cg.calmMult / c.gun.stats.critMult;
          shot.spread = 0;
        } else if (p.still <= 0) shot.spread += cg.calmMovingSpread;
      },
      onBullet(c, b, shot) { if (shot.flags & BF.Crit && shot.spread === 0) c.s.bullets.look[b] = BulletLook.Slug; },
    },
  },
  {
    id: "crowd-reader", name: "Crowd Reader", slot: "sight", rarity: "tooled", tags: ["close"],
    does: "+8% damage per enemy within four tiles of you, up to +120%.", cost: "Alone, -20%.",
    hooks: {
      onFire(c, shot) {
        const s = c.s, en = s.enemies, n = queryEnemies(s, s.player.x, s.player.y, cg.crowdR, near);
        let count = 0;
        for (let k = 0; k < n; k++) if (!en.dead[near[k]!]) count++;
        shot.dmgMult *= count === 0 ? cg.crowdAlone : 1 + Math.min(cg.crowdMax, cg.crowdPer * count);
      },
    },
  },
  {
    id: "soot-mark", name: "Soot Mark", slot: "sight", rarity: "tooled", tags: ["mark"],
    does: "The enemy nearest the cursor is marked: it takes +50%, homing and arcs prefer it, and the mark passes on when it dies.",
    cost: "Unmarked enemies take 15% less.",
    hooks: {
      onTick(c) {
        const s = c.s, e = nearestEnemy(s, s.input.aimX, s.input.aimY, cg.sootMarkR);
        if (e >= 0 && s.enemies.mark[e]! < cg.sootRefresh * 0.5) applyStatus(s, e, Element.Mark, cg.sootRefresh / cg.markTime);
      },
      onDamage(c, _b, e, dmg) { return c.s.enemies.mark[e]! > 0 ? dmg : dmg * cg.sootUnmarked; },
    },
  },
  {
    id: "notch-sight", name: "Notch Sight", slot: "sight", rarity: "stock", tags: ["far", "crit"],
    does: "A hit in the last third of a bullet's range is a crit.", cost: "Close hits do 20% less.",
    hooks: {
      onDamage(c, b, _e, dmg) {
        const bl = c.s.bullets, st = c.gun.stats;
        const flown = bl.age[b]! * st.bulletSpeed;
        if (flown >= st.range * cg.notchFrom) { bl.flags[b] = bl.flags[b]! | BF.Crit; return dmg; }
        return flown < st.range * 0.33 ? dmg * cg.notchClose : dmg;
      },
    },
  },
  {
    id: "executioners-leaf", name: "Executioner's Leaf", slot: "sight", rarity: "signed", tags: ["kill"],
    does: "Any hit kills an enemy under a quarter of its life.", cost: "Enemies above three quarters take half damage.",
    late(_g, gun) { gunX(gun).executeBelow = cg.executeBelow; },
    hooks: {
      onDamage(c, _b, e, dmg) {
        const en = c.s.enemies;
        return en.hp[e]! > en.maxHp[e]! * cg.executeAbove ? dmg * 0.5 : dmg;
      },
    },
  },
];
