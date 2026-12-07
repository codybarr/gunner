// Barrel: what shape does a shot take as it leaves?
import { BF, BulletLook, type Part } from "../../../core/types";
import { config } from "../../../config";
import { HOOK_ALPHA } from "../bullets";
import { gunX } from "../extra";

const cg = config.gun;

export const BARRELS: readonly Part[] = [
  {
    id: "scattermouth", name: "Scattermouth", slot: "barrel", rarity: "stock", tags: ["multi", "close"],
    does: "Five pellets in a fan.", cost: "Each does 40%; range is short.",
    stats(g) {
      g.pellets = cg.scatterPellets; g.fan = cg.scatterFan; g.damage *= cg.scatterDmg; g.range *= cg.scatterRange;
      g.look = BulletLook.Pellet; g.bulletR *= 0.8;
    },
  },
  {
    id: "longbore", name: "Longbore", slot: "barrel", rarity: "stock", tags: ["pierce", "far"],
    does: "Faster bullets, longer range, pierces one enemy.", cost: "Fires 25% slower.",
    stats(g) {
      g.bulletSpeed *= cg.longboreSpeed; g.range *= cg.longboreRange; g.pierce += 1; g.interval *= cg.longboreInterval;
      g.look = BulletLook.Slug;
    },
  },
  {
    id: "twinned-barrel", name: "Twinned Barrel", slot: "barrel", rarity: "tooled", tags: ["multi"],
    does: "Two bullets side by side.", cost: "Each shot uses two rounds.",
    stats(g) { g.perShot *= 2; },
    late(_g, gun) { gunX(gun).twin = cg.twinGap; },
  },
  {
    id: "hookbore", name: "Hookbore", slot: "barrel", rarity: "tooled", tags: ["pierce"],
    does: "Bullets fly a wide curve and come back, hitting on the way out and on the way home.",
    cost: "Nothing flies straight any more.",
    stats(g) { g.flags |= BF.Return; g.pierce += 1; g.range *= cg.hookboreRange; },
    hooks: {
      // the teardrop turns one way (gen 0 left): leave HOOK_ALPHA the other side of the aim, so it closes on the aim line
      onBullet(c, b) {
        const bl = c.s.bullets, vx = bl.vx[b]!, vy = bl.vy[b]!, a = bl.gen[b]! & 1 ? HOOK_ALPHA : -HOOK_ALPHA;
        const cs = Math.cos(a), sn = Math.sin(a);
        bl.vx[b] = vx * cs - vy * sn; bl.vy[b] = vx * sn + vy * cs;
      },
    },
  },
  {
    id: "organ-pipes", name: "Organ Pipes", slot: "barrel", rarity: "signed", tags: ["multi", "auto"],
    does: "Each shot fired without a pause adds a barrel: 1, 2, 3, up to 5 bullets.",
    cost: "Pause, reload or get hit and it's back to one.",
    hooks: {
      // mem[0] extra barrels, mem[1] time of the last shot
      onFire(c, shot) {
        const m = c.mem, t = c.s.time;
        if (t - m[1]! > c.gun.stats.interval * 2 + 0.25) m[0] = 0;
        shot.pellets += m[0]!;
        shot.fan = Math.max(shot.fan, 0.1 * (shot.pellets - 1));
        m[0] = Math.min(4, m[0]! + 1);
        m[1] = t;
      },
      onReloadStart(c) { c.mem[0] = 0; },
      onHurt(c, pips) { c.mem[0] = 0; return pips; },
    },
  },
];
