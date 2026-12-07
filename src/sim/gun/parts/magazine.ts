// Magazine: how long can you keep firing, and what does a reload do?
import { BF, BulletLook, Element, PickupKind, Team, ZoneKind, type Part } from "../../../core/types";
import { config } from "../../../config";
import { spawnZone } from "../../enemies/zones";
import { blast } from "../blast";
import { spawnFree, XF_TWICE } from "../bullets";
import { gunX } from "../extra";

const cg = config.gun;

export const MAGAZINES: readonly Part[] = [
  {
    id: "drum", name: "Drum", slot: "magazine", rarity: "stock", tags: ["reload"],
    does: "Three times the rounds.", cost: "Twice the reload, and you walk slower during it.",
    stats(g) { g.mag *= cg.drumMag; g.reload *= cg.drumReload; },
    late(_g, gun) { gunX(gun).reloadMove = cg.drumMove; },
  },
  {
    id: "thrown-mag", name: "Thrown Mag", slot: "magazine", rarity: "tooled", tags: ["reload", "blast"],
    does: "Reloading throws the old magazine at the cursor as a bomb. The more rounds left in it, the bigger the blast.",
    cost: "Magazine is a third smaller.",
    stats(g) { g.mag = Math.max(2, Math.round(g.mag * cg.thrownMagSize)); },
    hooks: {
      onReloadStart(c, left) {
        const s = c.s, p = s.player, st = c.gun.stats;
        let dx = s.input.aimX - p.x, dy = s.input.aimY - p.y;
        const d = Math.hypot(dx, dy) || 1, max = Math.min(d, st.range * 0.75);
        dx = (dx / d) * max; dy = (dy / d) * max;
        const t = cg.thrownFlight;
        const b = spawnFree(s, p.x, p.y, Math.atan2(dy, dx), max / t, st.damage * (cg.thrownDmg0 + cg.thrownDmgPerRound * left),
          BF.Lob | BF.BlastOnEnd | BF.Child, 1, t);
        if (b < 0) return;
        const bl = s.bullets;
        bl.tx[b] = p.x + dx; bl.ty[b] = p.y + dy;
        bl.aux[b] = cg.thrownR0 + cg.thrownRPerRound * left;
        bl.look[b] = BulletLook.Mag;
        bl.r[b] = 0.25;
        bl.element[b] = st.element;
      },
    },
  },
  {
    id: "last-word", name: "Last Word", slot: "magazine", rarity: "tooled", tags: ["reload", "crit"],
    does: "The last round in each magazine hits four times as hard and triggers every on-hit effect twice.",
    cost: "The rounds before it do 15% less.",
    hooks: {
      onFire(c, shot) {
        // a crit worth lastWordMult in all (so it spreads a soot mark, like any crit)
        if (shot.last) { shot.dmgMult *= cg.lastWordMult / c.gun.stats.critMult; shot.flags |= XF_TWICE | BF.Crit; shot.sizeMult *= 1.4; }
        else shot.dmgMult *= cg.lastWordOthers;
      },
    },
  },
  {
    id: "slag-feeder", name: "Slag Feeder", slot: "magazine", rarity: "tooled", tags: ["nomag", "burn"],
    does: "No magazine. The gun heats as it fires and cools when it rests.",
    cost: "Overheat and it locks for 2 s and vents a ring of fire round you.",
    stats(g) { g.mag = 0; g.reload = cg.slagLock; },
    late(_g, gun) { const x = gunX(gun); x.heatPerShot = cg.slagHeat; x.coolRate = cg.slagCool; },
    hooks: {
      // with no magazine, onReloadStart means the gun overheated
      onReloadStart(c) {
        const s = c.s, p = s.player;
        blast(s, p.x, p.y, cg.slagRingR, cg.slagRingDmg, Element.Burn, false);
        if (s.zones.n < cg.zoneSoftCap)
          spawnZone(s, ZoneKind.Fire, Team.HurtsEnemies, p.x, p.y, cg.slagRingR, 0, cg.slagLock, cg.burnDps * 0.5, Element.Burn);
      },
    },
  },
  {
    id: "magpie-clip", name: "Magpie Clip", slot: "magazine", rarity: "signed", tags: ["nomag", "kill"],
    does: "Never reloads. Each kill loads two rounds and each brass picked up loads one.",
    cost: "Run dry in an empty room and you have a club.",
    stats(g) { g.mag = Math.round(g.mag * 1.5); },
    late(_g, gun) { gunX(gun).noReload = true; },
    hooks: {
      onKill(c) { const g = c.gun; g.ammo = Math.min(g.stats.mag, g.ammo + 2); },
      onPickup(c, kind) { const g = c.gun; if (kind === PickupKind.Brass) g.ammo = Math.min(g.stats.mag, g.ammo + 1); },
    },
  },
];
