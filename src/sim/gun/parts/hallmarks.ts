// Hallmarks: named combinations, struck while every listed part is on the gun. Hidden until struck.
import { BF, BulletLook, Element, Team, ZoneKind, type Hallmark } from "../../../core/types";
import { config } from "../../../config";
import { spawnZone } from "../../enemies/zones";
import { blast } from "../blast";
import { endBullet, spawnChild, XF_TWICE } from "../bullets";
import { partMem } from "../gun";

const cg = config.gun;

export const HALLMARKS: readonly Hallmark[] = [
  {
    id: "carillon", name: "Carillon", parts: ["bell-charm", "three-tap"],
    does: "The third round of every burst is a bell shot.",
    hooks: {
      onFire(c, shot) {
        if (c.gun.burstLeft !== 0 || shot.flags & BF.Bell) return;
        shot.flags |= BF.Bell;
        shot.sizeMult *= cg.bellSize;
        shot.dmgMult /= cg.bellOthers; // Bell Charm took its 10% before it knew
      },
    },
  },
  {
    id: "powder-trail", name: "Powder Trail", parts: ["cinder-rounds", "blast-cap"],
    does: "Blasts leave burning ground for 3 s.",
    hooks: {
      onEnd(c, b) {
        const s = c.s, bl = s.bullets;
        if (!(bl.flags[b]! & BF.BlastOnEnd) || s.zones.n >= cg.zoneSoftCap) return;
        const r = bl.flags[b]! & BF.Lob ? bl.aux[b]! : cg.blastR;
        spawnZone(s, ZoneKind.Fire, Team.HurtsEnemies, bl.x[b]!, bl.y[b]!, r, 0, cg.powderTime, cg.burnDps * 0.5, Element.Burn);
      },
    },
  },
  {
    id: "kaleidoscope", name: "Kaleidoscope", parts: ["hollow-glass", "ricochet-crown"],
    does: "Fragments bounce, and each bounce splits once more.",
    hooks: {
      onWall(c, b, nx, ny) {
        const s = c.s, bl = s.bullets;
        if (!(bl.flags[b]! & BF.Child) || bl.bounce[b]! <= 0) return;
        // the split leaves along the mirror of the incoming line, a little apart
        const vx = bl.vx[b]!, vy = bl.vy[b]!, sp = Math.hypot(vx, vy);
        const rx = nx !== 0 ? -vx : vx, ry = ny !== 0 ? -vy : vy;
        const a = Math.atan2(ry, rx) + 0.35;
        const k = spawnChild(s, b, bl.x[b]! + nx * 0.05, bl.y[b]! + ny * 0.05, a, sp, bl.dmg[b]!, bl.life[b]! + 0.1);
        if (k >= 0) { bl.look[k] = BulletLook.Shard; bl.bounce[k] = Math.max(0, bl.bounce[b]! - 1); }
      },
    },
  },
  {
    id: "metronome", name: "Metronome", parts: ["heartbeat-action", "last-word"],
    does: "The heavy beat is always the last word; each kill quickens the beat until you reload.",
    hooks: {
      onFire(c, shot) {
        // every heavy beat is a last word (runs after both parts: Heartbeat counted it, Last Word cut it by 15%)
        const hb = partMem(c.gun, "heartbeat-action");
        if (shot.last || shot.flags & XF_TWICE || hb[1]! % 4 !== 0) return;
        shot.dmgMult *= cg.lastWordMult / cg.lastWordOthers / c.gun.stats.critMult;
        shot.flags |= XF_TWICE | BF.Crit;
      },
      onKill(c) {
        const hb = partMem(c.gun, "heartbeat-action");
        hb[2] = Math.max(0.4, (hb[2]! > 0 ? hb[2]! : 1) * 0.92);
      },
      onReloadStart(c) { partMem(c.gun, "heartbeat-action")[2] = 1; },
    },
  },
  {
    id: "minefield", name: "Minefield", parts: ["lingerer", "thrown-mag"],
    does: "The mines stay put on a reload, and the thrown magazine sets off every hanging bullet it passes.",
    hooks: {
      onTick(c) {
        const s = c.s, b = s.bullets;
        for (let i = 0; i < b.n; i++) {
          if (b.dead[i] || !(b.flags[i]! & BF.Lob) || b.flags[i]! & BF.Enemy) continue;
          const mx = b.x[i]!, my = b.y[i]!;
          for (let j = 0; j < b.n; j++) {
            if (b.dead[j] || !(b.flags[j]! & BF.Hanging)) continue;
            const dx = b.x[j]! - mx, dy = b.y[j]! - my;
            if (dx * dx + dy * dy > 1.5 * 1.5) continue;
            blast(s, b.x[j]!, b.y[j]!, cg.blastR, b.dmg[j]! * 1.5, b.element[j]!, false);
            endBullet(s, j, 1);
          }
        }
      },
    },
  },
];
