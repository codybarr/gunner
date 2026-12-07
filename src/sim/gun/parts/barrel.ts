// Barrel: what leaves the gun. Each one is a different projectile: buckshot, a ring blade, sawblades, rockets, a rail.
import { BF, BulletLook, type Part } from "../../../core/types";
import { config } from "../../../config";
import { HOOK_ALPHA, XF_ACCEL, XF_GRIND, XF_RAIL } from "../bullets";

const cg = config.gun;

export const BARRELS: readonly Part[] = [
  {
    id: "buckmaw", name: "Buckmaw", slot: "barrel", rarity: "stock", tags: ["multi", "close"], look: "scatter",
    does: "Six pellets in a wide fan that hurl the front rank of the horde back.", cost: "Each pellet does 40%; range is short.",
    stats(g) {
      g.pellets = cg.buckPellets; g.fan = cg.buckFan; g.damage *= cg.buckDmg; g.range *= cg.buckRange;
      g.knockback *= cg.buckKnock; g.look = BulletLook.Pellet; g.bulletR *= 0.85;
    },
  },
  {
    id: "hookbore", name: "Hookbore", slot: "barrel", rarity: "stock", tags: ["pierce"], look: "chakram",
    does: "Throws a spinning ring blade that carves out in a teardrop and comes home, cutting everything on both legs.",
    cost: "Fires 30% slower, and nothing flies straight any more.",
    stats(g) {
      g.flags |= BF.Return; g.pierce = 100; g.range *= cg.hookboreRange; g.interval *= cg.hookInterval;
      g.damage *= cg.hookDmg; g.bulletR = cg.hookR; g.look = BulletLook.Ring;
    },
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
    id: "saw-launcher", name: "Sawmill", slot: "barrel", rarity: "tooled", tags: ["pierce", "bounce"], look: "saw",
    does: "Launches heavy sawblades that grind through the horde and ricochet off walls three times.",
    cost: "Saws are slow, and the gun fires 40% slower.",
    stats(g) {
      g.flags |= XF_GRIND; g.pierce = 100; g.bounce += cg.sawBounce; g.bulletSpeed *= cg.sawSpeed; g.range *= cg.sawRange;
      g.interval *= cg.sawInterval; g.damage *= cg.sawDmg; g.bulletR = cg.sawR; g.look = BulletLook.Saw;
    },
  },
  {
    id: "rocket-rack", name: "Rocket Rack", slot: "barrel", rarity: "tooled", tags: ["blast", "homing"], look: "missilePod",
    does: "Every shot is a micro-rocket: it leaves slow, roars up to speed, swerves toward the horde and bursts on impact.",
    cost: "Each rocket uses two rounds, and a burst at your feet hurts you.",
    stats(g) {
      g.flags |= BF.BlastOnEnd | BF.Homing | XF_ACCEL; g.homing = Math.max(g.homing, cg.rocketHoming);
      g.bulletSpeed *= cg.rocketSpeed; g.damage *= cg.rocketDmg; g.perShot *= 2; g.look = BulletLook.Missile;
      // range is the flight time × the launch speed: the rocket covers far more as it speeds up
      g.range = cg.rocketLife * g.bulletSpeed;
    },
  },
  {
    id: "thunder-rail", name: "Thunder Rail", slot: "barrel", rarity: "signed", tags: ["pierce", "far"], look: "rail",
    does: "Every shot is a rail: an instant beam that pierces everything to the wall.",
    cost: "Fires less than half as fast, from a magazine half the size.",
    stats(g) {
      g.flags |= XF_RAIL; g.pierce = 100; g.interval *= cg.railInterval; g.mag = Math.max(2, Math.round(g.mag * cg.railMag));
      g.damage *= cg.railDmg; g.range *= cg.railRange; g.look = BulletLook.Slug;
    },
  },
];
