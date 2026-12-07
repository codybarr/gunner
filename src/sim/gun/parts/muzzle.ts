// Muzzle: what does a bullet do in flight, and when it stops?
import { BF, type Part } from "../../../core/types";
import { config } from "../../../config";
import { queryEnemies } from "../../enemies/api";
import { gunX } from "../extra";

const cg = config.gun;
const near = new Int32Array(64);

export const MUZZLES: readonly Part[] = [
  {
    id: "ricochet-crown", name: "Ricochet Crown", slot: "muzzle", rarity: "stock", tags: ["bounce"],
    does: "Bullets bounce off walls twice, gaining 25% per bounce.", cost: "The first flight does a little less.",
    stats(g) { g.bounce += cg.ricochetBounce; g.bounceGain += cg.ricochetGain; g.damage *= cg.ricochetDmg; },
  },
  {
    id: "bellows", name: "Bellows", slot: "muzzle", rarity: "stock", tags: ["close"],
    does: "Every shot shoves back whatever stands close in front of you.", cost: "Shoves you back too.",
    hooks: {
      onFire(c, shot) {
        const s = c.s, en = s.enemies, p = s.player, ca = Math.cos(shot.angle), sa = Math.sin(shot.angle);
        const n = queryEnemies(s, p.x + ca * 1.4, p.y + sa * 1.4, 1.6, near);
        for (let k = 0; k < n; k++) {
          const e = near[k]!;
          en.kx[e]! += ca * cg.bellowsShove; en.ky[e]! += sa * cg.bellowsShove;
        }
        p.kickX -= ca * cg.bellowsSelf; p.kickY -= sa * cg.bellowsSelf;
      },
    },
  },
  {
    id: "whistler", name: "Whistler", slot: "muzzle", rarity: "tooled", tags: ["homing"],
    does: "Bullets bend toward the nearest enemy.", cost: "Bullets are 30% slower.",
    stats(g) { g.flags |= BF.Homing; g.homing = Math.max(g.homing, cg.whistlerHoming); g.bulletSpeed *= cg.whistlerSpeed; },
  },
  {
    id: "blast-cap", name: "Blast Cap", slot: "muzzle", rarity: "tooled", tags: ["blast"],
    does: "A bullet that stops (wall, end of range, last pierce) goes off in a small blast.",
    cost: "Range is a third shorter. A blast at your feet hurts you.",
    stats(g) { g.flags |= BF.BlastOnEnd; g.range *= cg.blastCapRange; },
  },
  {
    id: "lingerer", name: "Lingerer", slot: "muzzle", rarity: "signed", tags: ["reload"],
    does: "Bullets stop at the end of their range and hang there as mines. Reload and every hanging bullet flies to the cursor.",
    cost: "Hanging bullets fade after 4 s.",
    stats(g) { g.flags |= BF.Hang; g.range *= 0.6; },
    late(_g, gun) { gunX(gun).hangTime = cg.hangTime; },
    hooks: {
      onReloadStart(c) {
        // Minefield changes the rule: the mines stay, and the thrown magazine sets them off
        for (let h = 0; h < c.gun.hallmarks.length; h++) if (c.gun.hallmarks[h]!.id === "minefield") return;
        const s = c.s, b = s.bullets, st = c.gun.stats;
        const tx = s.input.aimX, ty = s.input.aimY;
        for (let i = 0; i < b.n; i++) {
          if (b.dead[i] || !(b.flags[i]! & BF.Hanging)) continue;
          const dx = tx - b.x[i]!, dy = ty - b.y[i]!, d = Math.hypot(dx, dy) || 1, sp = st.bulletSpeed * 1.2;
          b.flags[i] = b.flags[i]! & ~(BF.Hanging | BF.Hang);
          b.vx[i] = (dx / d) * sp; b.vy[i] = (dy / d) * sp;
          b.life[i] = d / sp + 0.15;
          b.lastHit[i] = 0;
        }
      },
    },
  },
];
