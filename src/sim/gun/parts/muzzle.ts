// Muzzle: what happens at the mouth of the gun. A shockwave, a blast where it stops, a flame cone, a tesla coil, a mortar.
import { BF, BulletLook, Element, Ev, type Part } from "../../../core/types";
import { config } from "../../../config";
import { emit } from "../../../core/events";
import { queryEnemies } from "../../enemies/api";
import { chain } from "../../status";
import { spawnFree, XF_DRAG, XF_GRIND } from "../bullets";
import { hasHallmark, partMem } from "../gun";
import { damageAndStatus, lobShell } from "../weapons";
import { inOverdrive } from "./action";

const cg = config.gun;
const near = new Int32Array(128);

export const MUZZLES: readonly Part[] = [
  {
    id: "concussion", name: "Concussion Bell", slot: "muzzle", rarity: "stock", tags: ["close"], look: "bellmouth",
    does: "Every shot also booms out a shockwave cone that hurls back and staggers whatever stands close in front.",
    cost: "It shoves you back too.",
    hooks: {
      // mem[0]: time of the last boom
      onFire(c, shot) {
        const s = c.s, en = s.enemies, p = s.player, m = c.mem;
        if (s.time - m[0]! < cg.coneEvery && m[0] !== 0) return;
        m[0] = s.time;
        const ca = Math.cos(shot.angle), sa = Math.sin(shot.angle), cosHalf = Math.cos(cg.coneHalf);
        emit(s.events, Ev.Cone, shot.x, shot.y, shot.angle, cg.coneR);
        const n = queryEnemies(s, p.x, p.y, cg.coneR, near), dmg = c.gun.stats.damage * cg.coneDmg;
        for (let k = 0; k < n; k++) {
          const e = near[k]!;
          if (en.dead[e]) continue;
          const dx = en.x[e]! - p.x, dy = en.y[e]! - p.y, d = Math.hypot(dx, dy) || 1;
          if ((dx * ca + dy * sa) / d < cosHalf && d > 0.9) continue;
          en.stun[e] = Math.max(en.stun[e]!, cg.coneStun);
          const fall = 1 - Math.min(1, d / cg.coneR) * 0.5;
          damageAndStatus(s, e, dmg, ca * cg.coneKnock * fall, sa * cg.coneKnock * fall, 0);
        }
        p.kickX -= ca * cg.coneSelf; p.kickY -= sa * cg.coneSelf;
      },
    },
  },
  {
    id: "blast-cap", name: "Blast Cap", slot: "muzzle", rarity: "stock", tags: ["blast"], look: "cap",
    does: "Every bullet goes off in a blast where it stops: a wall, the end of its range, its last body.",
    cost: "Range is a third shorter. A blast at your feet hurts you.",
    stats(g) { g.flags |= BF.BlastOnEnd; g.range *= cg.blastCapRange; },
  },
  {
    id: "flamer", name: "Flamer Nozzle", slot: "muzzle", rarity: "tooled", tags: ["burn", "close"], look: "flamer",
    does: "Every shot also roars out a cone of flame that sets alight everything it licks.",
    cost: "Bullets fly a fifth shorter.",
    stats(g) { g.range *= cg.flamerRange; },
    hooks: {
      // mem[0]: time of the last gout
      onFire(c, shot) {
        const s = c.s, m = c.mem;
        if (s.time - m[0]! < cg.flameEvery && m[0] !== 0) return;
        m[0] = s.time;
        const dmg = c.gun.stats.damage * cg.flameDmg, n = cg.flameCount;
        for (let k = 0; k < n; k++) {
          const a = shot.angle + (n > 1 ? -cg.flameSpread + (2 * cg.flameSpread * k) / (n - 1) : 0) + (c.rng.next() - 0.5) * 0.12;
          const sp = cg.flameSpeed * (0.8 + c.rng.next() * 0.4);
          const b = spawnFree(s, shot.x, shot.y, a, sp, dmg, BF.Child | BF.NoHooks | XF_DRAG | XF_GRIND, 1, cg.flameLife);
          if (b < 0) return;
          const bl = s.bullets;
          bl.look[b] = BulletLook.Flame; bl.r[b] = cg.flameR; bl.pierce[b] = 100; bl.element[b] = Element.Burn;
        }
      },
    },
  },
  {
    id: "tesla-coil", name: "Tesla Coil", slot: "muzzle", rarity: "tooled", tags: ["shock"], look: "coil",
    does: "Every shot looses a bolt of lightning from the muzzle that chains through up to five enemies, shocking each.",
    cost: "Bullets do 20% less.",
    stats(g) { g.damage *= cg.coilBullet; },
    hooks: {
      // mem[0]: time of the last bolt
      onFire(c, shot) {
        const s = c.s, m = c.mem, gun = c.gun;
        const over = hasHallmark(gun, "overclock") && inOverdrive(partMem(gun, "overdrive"));
        if (!over && s.time - m[0]! < cg.coilEvery && m[0] !== 0) return;
        m[0] = s.time;
        const jumps = over ? cg.coilJumps * 2 : cg.coilJumps, jr = over ? cg.coilJump * 2 : cg.coilJump;
        chain(s, shot.x, shot.y, cg.coilRange, jumps, jr, gun.stats.damage / cg.coilBullet * cg.coilDmg, Math.cos(shot.angle), Math.sin(shot.angle));
      },
    },
  },
  {
    id: "mortar", name: "Siege Mortar", slot: "muzzle", rarity: "signed", tags: ["blast", "far"], look: "mortar",
    does: "Every third shot also lobs a mortar shell at the cursor, over walls and heads, landing in a huge blast.",
    cost: "A shell that lands at your feet hurts you, and your bullets fly a fifth shorter.",
    stats(g) { g.range *= 0.8; },
    hooks: {
      // mem[0]: shots since the last shell
      onFire(c, shot) {
        const s = c.s, m = c.mem, p = s.player, st = c.gun.stats;
        m[0] = m[0]! + 1;
        if (m[0]! < cg.mortarEvery) return;
        m[0] = 0;
        let dx = s.input.aimX - p.x, dy = s.input.aimY - p.y;
        const d = Math.hypot(dx, dy) || 1, to = Math.min(cg.mortarMax, Math.max(cg.mortarMin, d));
        dx = (dx / d) * to; dy = (dy / d) * to;
        lobShell(s, shot.x, shot.y, p.x + dx, p.y + dy, cg.mortarFlight, st.damage * cg.mortarDmg, cg.mortarR, BulletLook.Shell);
      },
    },
  },
];
