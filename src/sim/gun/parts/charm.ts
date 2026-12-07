// Charm: which rule is broken?
import { BF, BulletLook, PickupKind, type Part } from "../../../core/types";
import { config } from "../../../config";
import { bigMem, gunX } from "../extra";
import { spawnFree } from "../bullets";
import { fireEcho } from "../gun";

const cg = config.gun;

// Second Hand's echo queue: ECHO_N slots of ECHO_W floats, kept per gun.
const ECHO_N = 16, ECHO_W = 11;
// [0] due time (0 = free), [1] angle, [2] pellets, [3] fan, [4] spread, [5] dmgMult, [6] speedMult, [7] sizeMult,
// [8] flags, [9] pierce

export const CHARMS: readonly Part[] = [
  {
    id: "bell-charm", name: "Bell Charm", slot: "charm", rarity: "tooled", tags: ["pierce"],
    does: "Every fifth shot is a bell shot: three times the size, pierces everything, triggers every on-hit effect.",
    cost: "The four between do 10% less.",
    hooks: {
      // mem[0]: shots since the last bell
      onFire(c, shot) {
        const m = c.mem;
        m[0] = m[0]! + 1;
        if (m[0]! >= cg.bellEvery) { m[0] = 0; shot.flags |= BF.Bell; shot.sizeMult *= cg.bellSize; }
        else if (!(shot.flags & BF.Bell)) shot.dmgMult *= cg.bellOthers;
      },
    },
  },
  {
    id: "second-hand", name: "Second Hand", slot: "charm", rarity: "signed", tags: ["multi"],
    does: "A ghost of your gun circles you and repeats every shot 0.4 s later at half damage.",
    cost: "Your own shots do 25% less.",
    stats(g) { g.damage *= cg.secondOwn; },
    hooks: {
      onFire(c, shot) {
        const q = bigMem(c.gun, "second-hand", ECHO_N * ECHO_W), due = c.s.time + cg.secondDelay;
        for (let k = 0; k < ECHO_N; k++) {
          const o = k * ECHO_W;
          if (q[o] !== 0) continue;
          q[o] = due; q[o + 1] = shot.angle; q[o + 2] = shot.pellets; q[o + 3] = shot.fan; q[o + 4] = shot.spread;
          q[o + 5] = shot.dmgMult * cg.secondMult; q[o + 6] = shot.speedMult; q[o + 7] = shot.sizeMult;
          q[o + 8] = shot.flags; q[o + 9] = shot.pierce;
          return;
        }
      },
      onTick(c) {
        const s = c.s, q = bigMem(c.gun, "second-hand", ECHO_N * ECHO_W), p = s.player;
        const ga = s.time * 2.5, gx = p.x + Math.cos(ga) * cg.secondOrbit, gy = p.y + Math.sin(ga) * cg.secondOrbit;
        for (let k = 0; k < ECHO_N; k++) {
          const o = k * ECHO_W;
          if (q[o] === 0) continue;
          if (q[o]! > s.time + cg.secondDelay + 0.05) { q[o] = 0; continue; } // left over from another run
          if (q[o]! > s.time) continue;
          q[o] = 0;
          fireEcho(s, gx, gy, q[o + 1]!, q[o + 2]!, q[o + 3]!, q[o + 4]!, q[o + 5]!, q[o + 6]!, q[o + 7]!, q[o + 8]!, q[o + 9]!);
        }
      },
      onBullet(c, b) { if (c.s.bullets.dmg[b]! < c.gun.stats.damage * 0.75) c.s.bullets.look[b] = BulletLook.Pellet; },
    },
  },
  {
    id: "glass-charm", name: "Glass Charm", slot: "charm", rarity: "signed", tags: ["fragile"],
    does: "Double damage.", cost: "Two pips of life.",
    stats(g) { g.damage *= cg.glassCharmMult; g.maxHp = cg.glassCharmHp; },
  },
  {
    id: "grudge-token", name: "Grudge Token", slot: "charm", rarity: "tooled", tags: ["fragile"],
    does: "Being hurt slows the horde for 1.5 s and makes your next magazine do double.", cost: "One pip less of life.",
    stats(g) { g.maxHp -= 1; },
    hooks: {
      // mem[0] seconds of slow left, mem[1] 1 = owed a magazine, 2 = this magazine is doubled
      onHurt(c, pips) { c.mem[0] = cg.grudgeTime; if (c.mem[1] === 0) c.mem[1] = 1; return pips; },
      onTick(c, dt) {
        const m = c.mem;
        gunX(c.gun).hordeSlow = m[0]! > 0 ? cg.grudgeSlow : 1;
        if (m[0]! > 0) m[0] = Math.max(0, m[0]! - dt);
      },
      onReloadStart(c) { if (c.mem[1] === 2) c.mem[1] = 0; },
      onReloadEnd(c) { if (c.mem[1] === 1) c.mem[1] = 2; },
      onFire(c, shot) { if (c.mem[1] === 2) shot.dmgMult *= cg.grudgeMult; },
    },
  },
  {
    id: "lodestone", name: "Lodestone", slot: "charm", rarity: "tooled", tags: ["multi"],
    does: "Brass flies to you from anywhere. Every 25 brass fires a ring of twelve bullets of your own rounds.",
    cost: "Rerolls cost double.",
    late(_g, gun) { const x = gunX(gun); x.magnetAll = true; x.rerollMult = cg.lodestoneReroll; },
    hooks: {
      // mem[0]: brass picked up since the last ring
      onPickup(c, kind, value) {
        if (kind !== PickupKind.Brass) return;
        const m = c.mem, s = c.s, p = s.player, st = c.gun.stats, n = Math.max(1, cg.lodestoneRing | 0);
        m[0] = m[0]! + value;
        while (m[0]! >= cg.lodestoneEvery) {
          m[0] = m[0]! - cg.lodestoneEvery;
          const life = st.range / Math.max(1, st.bulletSpeed), a0 = s.time * 1.7;
          for (let k = 0; k < n; k++) spawnFree(s, p.x, p.y, a0 + (k / n) * Math.PI * 2, st.bulletSpeed, st.damage, BF.Child, 1, life);
        }
      },
    },
  },
];
