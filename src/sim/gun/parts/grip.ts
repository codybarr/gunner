// Grip: what does the gun do to you?
import { type Part } from "../../../core/types";
import { config } from "../../../config";
import { damageEnemy } from "../../enemies/api";
import { gunX } from "../extra";

const cg = config.gun;

export const GRIPS: readonly Part[] = [
  {
    id: "slide-grip", name: "Slide Grip", slot: "grip", rarity: "stock", tags: ["dash", "reload"],
    does: "The dash comes back 40% sooner and loads three rounds.", cost: "It's shorter.",
    stats(g) { g.dashCdMult *= cg.slideCd; },
    late(_g, gun) { gunX(gun).dashTime = cg.slideDash; },
    hooks: {
      onDash(c) {
        const g = c.gun;
        if (g.stats.mag > 0 && g.reloadT <= 0) g.ammo = Math.min(g.stats.mag, g.ammo + cg.slideRounds);
      },
    },
  },
  {
    id: "kicker-stock", name: "Kicker Stock", slot: "grip", rarity: "stock", tags: ["moving"],
    does: "+20% damage; each shot kicks you backward.", cost: "It kicks you backward. (It's also how you cross a room.)",
    stats(g) { g.damage *= cg.kickerDmg; g.recoil += cg.kickerRecoil; },
  },
  {
    id: "knuckle-guard", name: "Knuckle Guard", slot: "grip", rarity: "tooled", tags: ["dash", "close"],
    does: "Dashing through enemies hurts them and throws them aside.", cost: "The dash's moment of safety is halved.",
    late(_g, gun) { gunX(gun).dashSafe = cg.knuckleSafe; },
    hooks: {
      onDashHit(c, e) {
        const s = c.s, en = s.enemies, p = s.player;
        // thrown to whichever side of the dash line it stands on
        const side = (en.x[e]! - p.x) * -p.dashY + (en.y[e]! - p.y) * p.dashX >= 0 ? 1 : -1;
        const tx = -p.dashY * side, ty = p.dashX * side;
        en.stun[e] = Math.max(en.stun[e]!, cg.knuckleStun);
        damageEnemy(s, e, cg.knuckleDmg, tx * cg.knuckleThrow, ty * cg.knuckleThrow, -1);
      },
    },
  },
  {
    id: "anchor-grip", name: "Anchor Grip", slot: "grip", rarity: "tooled", tags: ["close"],
    does: "One plate of armour that comes back each room.", cost: "You walk 15% slower.",
    stats(g) { g.armour = Math.max(g.armour, 1); g.moveMult *= cg.anchorMove; },
    hooks: {
      // mem[0]: 1 once the first plate has been given (fitting it at a bench gives one at once)
      onTick(c) { if (c.mem[0] === 0) { c.mem[0] = 1; c.s.player.armour = Math.max(c.s.player.armour, 1); } },
      onRoomClear(c) { c.s.player.armour = Math.max(c.s.player.armour, 1); },
    },
  },
  {
    id: "smiths-glove", name: "Smith's Glove", slot: "grip", rarity: "signed", tags: ["reload"],
    does: "Press reload again at the right moment: an instant reload and +50% damage for that magazine.",
    cost: "Miss and the gun jams for 1.5 s.",
    hooks: {
      // mem[0] 1 = this magazine is hot, mem[1] 1 = this reload's one try is spent
      onTick(c) {
        const g = c.gun, s = c.s, m = c.mem;
        if (g.reloadT <= 0 || !s.input.reload || m[1] === 1 || g.stats.mag === 0) return;
        m[1] = 1;
        const done = 1 - g.reloadT / g.stats.reload;
        if (done >= cg.gloveFrom && done <= cg.gloveTo) { g.reloadT = 1e-4; m[0] = 1; }
        else g.reloadT += cg.gloveJam;
      },
      onReloadStart(c) { c.mem[0] = 0; c.mem[1] = 0; },
      onFire(c, shot) { if (c.mem[0] === 1) shot.dmgMult *= 1.5; },
    },
  },
];
