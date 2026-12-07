// Sight: what the gun picks out. Hunting bullets, painted targets, missile locks, a strike from the sky, an execution.
import { BF, BulletLook, Element, type Part, type SimState } from "../../../core/types";
import { config } from "../../../config";
import { nearestEnemy, queryEnemies } from "../../enemies/api";
import { applyStatus } from "../../status";
import { spawnChild } from "../bullets";
import { gunX } from "../extra";
import { callStrike, spawnRocket } from "../weapons";

const cg = config.gun;
const near = new Int32Array(128);
const picked = new Int32Array(8);

/** Paint the `count` enemies nearest (x, y) within r (marked for `secs`). */
function paintNearest(s: SimState, x: number, y: number, r: number, count: number, secs: number): void {
  const en = s.enemies, n = queryEnemies(s, x, y, r, near);
  let got = 0;
  for (; got < count && got < picked.length; got++) {
    let best = -1, bestD = Infinity;
    for (let k = 0; k < n; k++) {
      const e = near[k]!;
      if (en.dead[e]) continue;
      let taken = false;
      for (let q = 0; q < got; q++) if (picked[q] === e) taken = true;
      if (taken) continue;
      const dx = en.x[e]! - x, dy = en.y[e]! - y, d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = e; }
    }
    if (best < 0) break;
    picked[got] = best;
    if (en.mark[best]! < secs * 0.5) applyStatus(s, best, Element.Mark, secs / cg.markTime);
  }
}

export const SIGHTS: readonly Part[] = [
  {
    id: "seeker-lens", name: "Seeker Lens", slot: "sight", rarity: "stock", tags: ["homing"], look: "lens",
    does: "Bullets hunt: they swerve hard into the nearest enemy, painted ones first.", cost: "Bullets fly 25% slower.",
    stats(g) { g.flags |= BF.Homing; g.homing = Math.max(g.homing, cg.seekerHoming); g.bulletSpeed *= cg.seekerSpeed; },
  },
  {
    id: "soot-mark", name: "Soot Painter", slot: "sight", rarity: "stock", tags: ["mark"], look: "reticle",
    does: "The three enemies nearest the cursor are painted: they take +50%, bullets and lightning go for them first, and the "
      + "paint passes on when they die.",
    cost: "Unpainted enemies take 15% less.",
    hooks: {
      // mem[0]: seconds since the last paint
      onTick(c, dt) {
        const m = c.mem, s = c.s;
        m[0] = m[0]! + dt;
        if (m[0]! < cg.sootEvery) return;
        m[0] = 0;
        paintNearest(s, s.input.aimX, s.input.aimY, cg.sootMarkR, cg.sootCount, cg.sootEvery * 4);
      },
      onDamage(c, _b, e, dmg) { return c.s.enemies.mark[e]! > 0 ? dmg : dmg * cg.sootUnmarked; },
    },
  },
  {
    id: "lock-on", name: "Lock-on Pod", slot: "sight", rarity: "tooled", tags: ["homing", "blast", "mark"], look: "radar",
    does: "Sweep the cursor over the horde to lock up to four enemies. Every fifth shot launches a rocket at each lock.",
    cost: "Bullets do 10% less.",
    stats(g) { g.damage *= cg.lockBullet; },
    hooks: {
      // mem[0] seconds since the last lock, mem[1] shots since the last salvo
      onTick(c, dt) {
        const m = c.mem, s = c.s;
        m[0] = m[0]! + dt;
        if (m[0]! < 0.2) return;
        m[0] = 0;
        // lock the nearest unlocked body by the cursor, while fewer than lockMax are locked
        const en = s.enemies, n = queryEnemies(s, s.input.aimX, s.input.aimY, cg.lockR, near);
        let locked = 0;
        for (let i = 0; i < en.n; i++) if (!en.dead[i] && en.mark[i]! > 0) locked++;
        if (locked >= cg.lockMax) return;
        let best = -1, bestD = Infinity;
        for (let k = 0; k < n; k++) {
          const e = near[k]!;
          if (en.dead[e] || en.mark[e]! > 0) continue;
          const dx = en.x[e]! - s.input.aimX, dy = en.y[e]! - s.input.aimY, d = dx * dx + dy * dy;
          if (d < bestD) { bestD = d; best = e; }
        }
        if (best >= 0) applyStatus(s, best, Element.Mark, 1);
      },
      onFire(c, shot) {
        const m = c.mem, s = c.s, en = s.enemies, st = c.gun.stats;
        m[1] = m[1]! + 1;
        if (m[1]! < cg.lockEvery) return;
        m[1] = 0;
        let fired = 0;
        for (let i = 0; i < en.n && fired < cg.lockMax; i++) {
          if (en.dead[i] || en.mark[i]! <= 0) continue;
          const dx = en.x[i]! - shot.x, dy = en.y[i]! - shot.y;
          if (dx * dx + dy * dy > cg.lockRange * cg.lockRange) continue;
          spawnRocket(s, shot.x, shot.y, Math.atan2(dy, dx) + (fired - 1.5) * 0.5, 7, st.damage / cg.lockBullet * cg.lockDmg, 2, cg.blastR);
          fired++;
        }
      },
    },
  },
  {
    id: "strike-caller", name: "Strike Caller", slot: "sight", rarity: "tooled", tags: ["blast", "shock", "far"], look: "beacon",
    does: "While you fire, every 3 s the ground under the cursor is called in: a brass ring, then a lance of lightning from the "
      + "sky that blasts it and leaves it burning.",
    cost: "Your own bullets do 15% less.",
    stats(g) { g.damage *= cg.strikeBullet; },
    hooks: {
      // mem[0]: seconds of firing since the last call
      onTick(c, dt) {
        const m = c.mem, s = c.s;
        if (!s.input.fire) return;
        m[0] = m[0]! + dt;
        if (m[0]! < cg.strikeEvery) return;
        m[0] = 0;
        // snap to the nearest body by the cursor, if one is close
        let x = s.input.aimX, y = s.input.aimY;
        const e = nearestEnemy(s, x, y, 2);
        if (e >= 0) { x = s.enemies.x[e]!; y = s.enemies.y[e]!; }
        const st = c.gun.stats;
        callStrike(s, x, y, cg.strikeDelay, cg.strikeR, st.damage / cg.strikeBullet * cg.strikeDmg, st.element || Element.Shock);
      },
    },
  },
  {
    id: "executioners-leaf", name: "Executioner's Leaf", slot: "sight", rarity: "signed", tags: ["kill", "multi"], look: "leaf",
    does: "Any hit kills an enemy under a quarter of its life, and the executed burst into six shards of your rounds.",
    cost: "Enemies above three quarters take half damage.",
    late(_g, gun) { gunX(gun).executeBelow = cg.executeBelow; },
    hooks: {
      // mem[0]: uid of the body this hit is executing
      onDamage(c, _b, e, dmg) {
        const en = c.s.enemies;
        c.mem[0] = en.hp[e]! < en.maxHp[e]! * cg.executeBelow ? en.uid[e]! : 0;
        return en.hp[e]! > en.maxHp[e]! * cg.executeAbove ? dmg * 0.5 : dmg;
      },
      onHit(c, b, e, _dmg, killed) {
        const s = c.s, en = s.enemies;
        if (!killed || c.mem[0] !== en.uid[e]) return;
        c.mem[0] = 0;
        const x = en.x[e]!, y = en.y[e]!, n = cg.executeShards, a0 = c.rng.next() * 6.283;
        const sp = Math.max(10, c.gun.stats.bulletSpeed), dmg = c.gun.stats.damage * cg.executeShardDmg;
        for (let k = 0; k < n; k++) {
          const i = spawnChild(s, b, x, y, a0 + (k * Math.PI * 2) / n, sp, dmg, 0.45);
          if (i < 0) return;
          s.bullets.look[i] = BulletLook.Shard;
        }
      },
    },
  },
];
