// Action: when does the gun fire?
import { BulletLook, type Part } from "../../../core/types";
import { config } from "../../../config";
import { gunX } from "../extra";
import { fireFromHook } from "../gun";

const cg = config.gun;

export const ACTIONS: readonly Part[] = [
  {
    id: "fan-hammer", name: "Fan Hammer", slot: "action", rarity: "stock", tags: ["auto"],
    does: "Hold to fire, fast.", cost: "The spread opens the longer you hold.",
    stats(g) { g.auto = true; g.interval *= cg.fanHammerInterval; g.damage *= cg.fanHammerDmg; },
    hooks: {
      // mem[0]: seconds the trigger has been held
      onTick(c, dt) { c.mem[0] = c.s.input.fire ? c.mem[0]! + dt : 0; },
      onFire(c, shot) { shot.spread += Math.min(cg.fanOpenMax, c.mem[0]! * cg.fanOpenRate); },
    },
  },
  {
    id: "three-tap", name: "Three-Tap", slot: "action", rarity: "stock", tags: ["burst"],
    does: "Three rounds per click.", cost: "A beat of nothing between bursts.",
    stats(g) { g.burst = 3; g.burstInterval = cg.threeTapGap; g.interval *= cg.threeTapInterval; },
  },
  {
    id: "slow-hand", name: "Slow Hand", slot: "action", rarity: "tooled", tags: ["charge"],
    does: "Hold to charge up to 1.2 s: four times the damage, a bigger bullet, pierces two.",
    cost: "A tap does half damage.",
    stats(g) { g.charge = cg.slowHandCharge; g.chargeMult = cg.slowHandMult; },
    late(_g, gun) {
      const x = gunX(gun);
      x.tapMult = cg.slowHandTap; x.chargePierce = cg.slowHandPierce; x.chargeSize = cg.slowHandSize;
    },
  },
  {
    id: "heartbeat-action", name: "Heartbeat Action", slot: "action", rarity: "tooled", tags: ["auto"],
    does: "The gun fires itself on a steady beat while you hold. Every fourth beat hits three times as hard.",
    cost: "You don't choose the moment.",
    stats(g) { g.interval = 0.05; },
    hooks: {
      // mem[0] beat clock, mem[1] beats fired, mem[2] beat length multiplier (Metronome shortens it),
      // mem[3] 1 while the beat itself pulls the trigger (a click alone never fires)
      onTick(c, dt) {
        const m = c.mem, beat = cg.heartbeatBeat * (m[2]! > 0 ? m[2]! : 1);
        m[0] = m[0]! + dt;
        if (m[0]! < beat) return;
        m[0] = m[0]! - beat;
        if (!c.s.input.fire) return;
        m[3] = 1;
        fireFromHook(c.s);
        m[3] = 0;
      },
      onFire(c, shot) {
        const m = c.mem;
        if (m[3] !== 1) { shot.cancel = true; return; }
        m[1] = m[1]! + 1;
        if (m[1]! % 4 === 0) { shot.dmgMult *= 3; shot.sizeMult *= 1.5; }
      },
    },
  },
  {
    id: "walking-sear", name: "Walking Sear", slot: "action", rarity: "signed", tags: ["auto", "moving"],
    does: "Fires by itself while you move, faster the faster you go.", cost: "Stand still and it's silent.",
    stats(g) { g.interval = 0.05; g.look = BulletLook.Round; },
    hooks: {
      // mem[0]: stride, in shots; one shot per searStride tiles walked
      onTick(c, dt) {
        const p = c.s.player, sp = Math.hypot(p.vx, p.vy);
        if (sp < 0.5) return;
        c.mem[0] = c.mem[0]! + (sp * dt) / cg.searStride;
        if (c.mem[0]! >= 1) { c.mem[0] = c.mem[0]! - 1; fireFromHook(c.s); }
      },
      onFire(c, shot) { if (c.s.player.still > 0) shot.cancel = true; },
    },
  },
];
