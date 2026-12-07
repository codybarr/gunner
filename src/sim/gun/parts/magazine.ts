// Magazine: the reload is an event. A grenade, a ring of shot, a lightning storm, a frost purge, a rocket salvo.
import { BulletLook, Element, type Part } from "../../../core/types";
import { config } from "../../../config";
import { emit } from "../../../core/events";
import { Ev } from "../../../core/types";
import { queryEnemies } from "../../enemies/api";
import { applyStatus, chain } from "../../status";
import { gunX } from "../extra";
import { damageAndStatus, lobShell, nova, spawnRocket } from "../weapons";

const cg = config.gun;
const near = new Int32Array(256);

export const MAGAZINES: readonly Part[] = [
  {
    id: "thrown-mag", name: "Grenade Mag", slot: "magazine", rarity: "stock", tags: ["reload", "blast"], look: "grenade",
    does: "Reloading lobs the old magazine at the cursor as a grenade. The more rounds left in it, the bigger the blast.",
    cost: "The magazine is a quarter smaller.",
    stats(g) { g.mag = Math.max(2, Math.round(g.mag * cg.thrownMagSize)); },
    hooks: {
      onReloadStart(c, left) {
        const s = c.s, p = s.player, st = c.gun.stats;
        let dx = s.input.aimX - p.x, dy = s.input.aimY - p.y;
        const d = Math.hypot(dx, dy) || 1, max = Math.min(d, Math.max(3, st.range * 0.75));
        dx = (dx / d) * max; dy = (dy / d) * max;
        lobShell(s, p.x, p.y, p.x + dx, p.y + dy, cg.thrownFlight, st.damage * (cg.thrownDmg0 + cg.thrownDmgPerRound * left),
          cg.thrownR0 + cg.thrownRPerRound * left, BulletLook.Mag);
      },
    },
  },
  {
    id: "nova-mag", name: "Kettle Drum", slot: "magazine", rarity: "stock", tags: ["reload", "multi"], look: "nova",
    does: "Every reload looses a ring of sixteen of your rounds all around you.",
    cost: "Reloads take 30% longer.",
    stats(g) { g.reload *= cg.novaMagReload; },
    hooks: {
      onReloadStart(c) { const p = c.s.player; nova(c.s, p.x, p.y, cg.novaMagRing, cg.novaMagDmg, p.aim); },
    },
  },
  {
    id: "leyden-jar", name: "Leyden Jar", slot: "magazine", rarity: "tooled", tags: ["reload", "shock"], look: "jar",
    does: "Every round you fire charges the jar. Reloading discharges it: a bolt leaps to one enemy per round spent, and each "
      + "bolt chains on twice.",
    cost: "Reloads take 20% longer.",
    stats(g) { g.reload *= cg.leydenReload; },
    hooks: {
      // mem[0]: rounds fired since the last reload
      onFire(c) { c.mem[0] = c.mem[0]! + 1; },
      onReloadStart(c) {
        const s = c.s, p = s.player, en = s.enemies, m = c.mem;
        const bolts = Math.min(cg.leydenMax, m[0]! | 0);
        m[0] = 0;
        if (bolts <= 0) return;
        // one bolt to each of the nearest `bolts` enemies, each chaining on
        const n = queryEnemies(s, p.x, p.y, cg.leydenRange, near);
        const dmg = c.gun.stats.damage * cg.leydenDmg;
        let fired = 0;
        for (let pass = 0; pass < bolts && fired < bolts; pass++) {
          let best = -1, bestD = Infinity;
          for (let k = 0; k < n; k++) {
            const e = near[k]!;
            if (e < 0 || en.dead[e]) continue;
            const dx = en.x[e]! - p.x, dy = en.y[e]! - p.y, d = dx * dx + dy * dy;
            if (d < bestD) { bestD = d; best = k; }
          }
          if (best < 0) break;
          const e = near[best]!;
          near[best] = -1;
          emit(s.events, Ev.Arc, p.x, p.y - 0.4, en.x[e]!, en.y[e]!);
          const uid = en.uid[e]!;
          damageAndStatus(s, e, dmg, 0, 0, Element.Shock);
          chain(s, en.x[e]!, en.y[e]!, cg.leydenJump, cg.leydenJumps - 1, cg.leydenJump, dmg * 0.6, 0, 0, uid);
          fired++;
        }
      },
    },
  },
  {
    id: "frost-purge", name: "Frost Purge", slot: "magazine", rarity: "tooled", tags: ["reload", "chill"], look: "cryo",
    does: "Reloading vents liquid frost: everything within four tiles freezes solid.",
    cost: "Reloads take 50% longer, and you walk at half speed while they run.",
    stats(g) { g.reload *= cg.frostReload; },
    late(_g, gun) { gunX(gun).reloadMove = cg.frostMove; },
    hooks: {
      onReloadStart(c) {
        const s = c.s, p = s.player, en = s.enemies;
        emit(s.events, Ev.Nova, p.x, p.y, cg.frostR, Element.Chill);
        const n = queryEnemies(s, p.x, p.y, cg.frostR, near);
        const dmg = c.gun.stats.damage * cg.frostDmg;
        for (let k = 0; k < n; k++) {
          const e = near[k]!;
          if (en.dead[e]) continue;
          // a burning body quenches into steam instead of freezing
          if (!damageAndStatus(s, e, dmg, 0, 0, 0)) applyStatus(s, e, Element.Chill, cg.chillStacksToFreeze);
        }
      },
    },
  },
  {
    id: "salvo-mag", name: "Salvo Magazine", slot: "magazine", rarity: "signed", tags: ["reload", "blast", "homing"], look: "salvo",
    does: "Every reload launches a homing rocket for each round spent, up to twelve, and each one bursts.",
    cost: "Reloads take twice as long.",
    stats(g) { g.reload *= cg.salvoReload; },
    hooks: {
      onReloadStart(c, left) {
        const s = c.s, p = s.player, st = c.gun.stats;
        const n = Math.min(cg.salvoMax, Math.max(0, st.mag - left));
        for (let k = 0; k < n; k++) {
          // a fan thrown up and out to both sides; they find their own way
          const a = p.aim + (n > 1 ? -1.6 + (3.2 * k) / (n - 1) : 0);
          spawnRocket(s, p.x, p.y, a, cg.salvoSpeed, st.damage * cg.salvoDmg, cg.salvoLife, cg.salvoR);
        }
      },
    },
  },
];
