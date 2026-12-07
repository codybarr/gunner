// Charm: company. Orbiting saws, a tesla halo, a clockwork drone, a hive of brass bees, the ghost of your gun.
import { BulletLook, Element, type Part } from "../../../core/types";
import { config } from "../../../config";
import { nearestEnemy } from "../../enemies/api";
import { chain, chainFirstUid } from "../../status";
import { Orbit } from "../bullets";
import { bigMem } from "../extra";
import { fireEcho, hasHallmark } from "../gun";
import { findOrbit, keepOrbit, spawnBee } from "../weapons";

const cg = config.gun;

// Second Hand's echo queue: ECHO_N slots of ECHO_W floats, kept per gun.
const ECHO_N = 16, ECHO_W = 11;
// [0] due time (0 = free), [1] angle, [2] pellets, [3] fan, [4] spread, [5] dmgMult, [6] speedMult, [7] sizeMult,
// [8] flags, [9] pierce

export const CHARMS: readonly Part[] = [
  {
    id: "orbit-saws", name: "Orbit Saws", slot: "charm", rarity: "stock", tags: ["close"], look: "orbitSaw",
    does: "Two sawblades circle you, grinding whatever they touch.", cost: "You walk 10% slower.",
    stats(g) { g.moveMult *= cg.sawOrbitMove; },
    hooks: {
      onTick(c) {
        const st = c.gun.stats;
        keepOrbit(c.s, Orbit.Saw, cg.sawOrbitN, cg.sawOrbitR, 0.3, st.damage * cg.sawOrbitDmg, BulletLook.Saw, false);
      },
    },
  },
  {
    id: "tesla-halo", name: "Tesla Halo", slot: "charm", rarity: "stock", tags: ["shock"], look: "halo",
    does: "Every 0.7 s lightning leaps from you to the two nearest enemies, and chains on once more.", cost: "One pip less of life.",
    stats(g) { g.maxHp -= 1; },
    hooks: {
      // mem[0]: seconds since the last discharge
      onTick(c, dt) {
        const s = c.s, m = c.mem, p = s.player;
        m[0] = m[0]! + dt;
        if (m[0]! < cg.haloEvery) return;
        const dmg = c.gun.stats.damage * cg.haloDmg;
        let any = 0, skip = 0;
        for (let k = 0; k < cg.haloTargets; k++) {
          any += chain(s, p.x, p.y - 0.5, cg.haloR, cg.haloJumps, cg.coilJump, dmg, 0, 0, skip);
          if (chainFirstUid === 0) break;
          skip = chainFirstUid;
        }
        if (any > 0 || m[0]! > cg.haloEvery * 3) m[0] = 0;
      },
    },
  },
  {
    id: "drone", name: "Clockwork Drone", slot: "charm", rarity: "tooled", tags: ["multi"], look: "drone",
    does: "A clockwork drone hovers at your shoulder and fires your own rounds at the nearest enemy, three times a second.",
    cost: "Your own shots do 15% less.",
    stats(g) { g.damage *= cg.droneOwn; },
    hooks: {
      // mem[0]: seconds since the drone last fired
      onTick(c, dt) {
        const s = c.s, m = c.mem, st = c.gun.stats;
        keepOrbit(s, Orbit.Drone, 1, cg.droneOrbit, 0.2, 0, BulletLook.Drone, true);
        m[0] = m[0]! + dt;
        if (m[0]! < cg.droneEvery) return;
        const d = findOrbit(s, Orbit.Drone);
        if (d < 0) return;
        const bl = s.bullets, x = bl.x[d]!, y = bl.y[d]!;
        const e = nearestEnemy(s, x, y, cg.droneRange);
        if (e < 0) return;
        m[0] = 0;
        const a = Math.atan2(s.enemies.y[e]! - y, s.enemies.x[e]! - x);
        fireEcho(s, x, y, a, st.pellets, st.fan, st.spread, cg.droneMult / cg.droneOwn, 1, 0.8, st.flags, st.pierce);
      },
    },
  },
  {
    id: "hive", name: "Brass Hive", slot: "charm", rarity: "tooled", tags: ["kill", "homing"], look: "hive",
    does: "Every kill lets loose a clockwork bee that hunts the horde and stings through two bodies. Up to twelve fly at once.",
    cost: "Your own shots do 10% less.",
    stats(g) { g.damage *= cg.hiveOwn; },
    hooks: {
      onKill(c, e) {
        const s = c.s, en = s.enemies, mind = hasHallmark(c.gun, "hive-mind");
        const life = cg.beeLife * (mind ? cg.hiveMindLife : 1);
        spawnBee(s, en.x[e]!, en.y[e]!, c.rng.next() * 6.283, c.gun.stats.damage / cg.hiveOwn * cg.beeDmg, life,
          mind ? Element.Mark : c.gun.stats.element);
      },
    },
  },
  {
    id: "second-hand", name: "Second Hand", slot: "charm", rarity: "signed", tags: ["multi"], look: "ghost",
    does: "The ghost of your gun circles you and repeats every shot 0.4 s later at half damage.",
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
        const s = c.s, q = bigMem(c.gun, "second-hand", ECHO_N * ECHO_W);
        keepOrbit(s, Orbit.Ghost, 1, cg.secondOrbit, 0.2, 0, BulletLook.Ghost, true);
        const g = findOrbit(s, Orbit.Ghost);
        if (g < 0) return;
        const gx = s.bullets.x[g]!, gy = s.bullets.y[g]!;
        for (let k = 0; k < ECHO_N; k++) {
          const o = k * ECHO_W;
          if (q[o] === 0) continue;
          if (q[o]! > s.time + cg.secondDelay + 0.05) { q[o] = 0; continue; } // left over from another run
          if (q[o]! > s.time) continue;
          q[o] = 0;
          // the ghost aims where you aimed, from where it is now
          fireEcho(s, gx, gy, q[o + 1]!, q[o + 2]!, q[o + 3]!, q[o + 4]!, q[o + 5]!, q[o + 6]!, q[o + 7]!, q[o + 8]!, q[o + 9]!);
        }
      },
    },
  },
];
