// Action: how the gun fires. A spin-up, a ripping burst, a charged beam, a beat that rings, an overdrive that vents.
import { BF, Element, type Part } from "../../../core/types";
import { config } from "../../../config";
import { XF_RAIL } from "../bullets";
import { gunX } from "../extra";
import { fireFromHook, lockAndReload } from "../gun";
import { nova, shockwave } from "../weapons";

const cg = config.gun;

export const ACTIONS: readonly Part[] = [
  {
    id: "gatling", name: "Gatling Crank", slot: "action", rarity: "stock", tags: ["auto"], look: "gatling",
    does: "Hold to fire. The barrels spin up from a crawl to a roaring stream of lead in a second and a half.",
    cost: "Each round does 65%, and the stream sprays wider at full spin.",
    stats(g) { g.auto = true; g.damage *= cg.gatlingDmg; g.mag = Math.round(g.mag * cg.gatlingMag); },
    hooks: {
      // mem[0]: spin, 0..1. At full spin the gun fires gatlingMax times as fast (the cooldown runs down faster).
      onTick(c, dt) {
        const g = c.gun, m = c.mem;
        const firing = c.s.input.fire && g.reloadT <= 0 && (g.stats.mag === 0 || g.ammo > 0);
        m[0] = firing ? Math.min(1, m[0]! + dt / cg.gatlingSpin) : Math.max(0, m[0]! - dt / cg.gatlingSpinDown);
        if (g.cooldown > 0) g.cooldown = Math.max(0, g.cooldown - dt * (cg.gatlingMax - 1) * m[0]! * m[0]!);
      },
      onFire(c, shot) { shot.spread += cg.gatlingSpread * c.mem[0]!; },
    },
  },
  {
    id: "ripper", name: "Ripper", slot: "action", rarity: "stock", tags: ["burst"], look: "burst",
    does: "A click rips six rounds in a tenth of a second, sweeping across the horde in a fan.",
    cost: "Then a long beat of nothing.",
    stats(g) {
      g.burst = cg.ripperBurst; g.burstInterval = cg.ripperGap; g.interval *= cg.ripperInterval;
      g.mag = Math.round(g.mag * cg.ripperMag);
    },
    hooks: {
      onFire(c, shot) {
        // the burst sweeps from one side of the aim to the other
        const st = c.gun.stats, k = st.burst - 1 - c.gun.burstLeft;
        shot.angle += (k - (st.burst - 1) / 2) * cg.ripperSweep;
      },
    },
  },
  {
    id: "capacitor", name: "Capacitor Coil", slot: "action", rarity: "tooled", tags: ["charge", "pierce"], look: "capacitor",
    does: "Hold to charge for a second. A full charge looses a crackling rail beam: five times the damage, through everything.",
    cost: "A tap does 60%.",
    stats(g) { g.charge = cg.capCharge; g.chargeMult = cg.capMult; },
    late(_g, gun) {
      const x = gunX(gun);
      x.tapMult = cg.capTap; x.chargePierce = 100; x.chargeSize = cg.capSize;
    },
    hooks: {
      onFire(_c, shot) { if (shot.charge >= 0.999) shot.flags |= XF_RAIL; },
    },
  },
  {
    id: "drumfire", name: "Drumfire", slot: "action", rarity: "tooled", tags: ["auto", "multi"], look: "drum",
    does: "The gun fires itself on a fast beat while you hold. Every fourth beat it also rings out twelve rounds all around you.",
    cost: "You don't choose the moment.",
    stats(g) { g.interval = 0.05; },
    hooks: {
      // mem[0] beat clock, mem[1] beats fired, mem[3] 1 while the beat itself pulls the trigger (a click alone never fires)
      onTick(c, dt) {
        const m = c.mem, s = c.s;
        m[0] = m[0]! + dt;
        if (m[0]! < cg.drumBeat) return;
        m[0] = m[0]! - cg.drumBeat;
        if (!s.input.fire) return;
        m[3] = 1;
        const fired = fireFromHook(s);
        m[3] = 0;
        if (fired && m[1]! % 4 === 0) nova(s, s.player.x, s.player.y, cg.drumNova, cg.drumNovaDmg, s.player.aim);
      },
      onFire(c, shot) {
        const m = c.mem;
        if (m[3] !== 1) { shot.cancel = true; return; }
        m[1] = m[1]! + 1;
      },
    },
  },
  {
    id: "overdrive", name: "Overdrive Boiler", slot: "action", rarity: "signed", tags: ["auto", "burn"], look: "boiler",
    does: "Hold to fire; the gun heats as it fires. At full heat it roars into overdrive for 3 s: three times the rate, every round "
      + "piercing. Then it vents a nova of steam and shot.",
    cost: "The vent locks the gun for a second.",
    stats(g) { g.auto = true; },
    hooks: {
      // gun.heat 0..1 (the renderer reads it), mem[1] seconds of overdrive left, mem[2] 1 = vent due
      onTick(c, dt) {
        const g = c.gun, m = c.mem, s = c.s;
        if (m[1]! > 0) {
          m[1] = Math.max(0, m[1]! - dt);
          g.heat = Math.max(0.001, m[1]! / cg.odTime);
          if (g.cooldown > 0) g.cooldown = Math.max(0, g.cooldown - dt * (cg.odRate - 1));
          if (m[1] === 0) m[2] = 1;
        } else if (g.heat > 0 && !s.input.fire) g.heat = Math.max(0, g.heat - dt * 0.25);
        if (m[2] === 1) {
          m[2] = 0;
          g.heat = 0;
          const p = s.player;
          shockwave(s, p.x, p.y, cg.odVentR, g.stats.damage * cg.odVentDmg, 10, 0.3, Element.Burn);
          nova(s, p.x, p.y, cg.odNova, 1, p.aim);
          lockAndReload(s, cg.odLock);
        }
      },
      onFire(c, shot) {
        const g = c.gun, m = c.mem;
        if (m[1]! > 0) { shot.pierce += cg.odPierce; shot.flags |= BF.Crit; shot.dmgMult /= g.stats.critMult; return; }
        g.heat = Math.min(1, g.heat + cg.odHeatPerShot);
        if (g.heat >= 1) m[1] = cg.odTime;
      },
    },
  },
];

/** True while the Overdrive Boiler is in overdrive (the Overclock hallmark reads it). */
export function inOverdrive(mem: Float32Array): boolean {
  return mem[1]! > 0;
}
