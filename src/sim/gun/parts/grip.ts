// Grip: what the dash does. A trail of fire, a stomp, a blink of lightning, a scatter of mines, a ring of shot.
import { Element, Ev, Team, ZoneKind, type Part, type SimState } from "../../../core/types";
import { config } from "../../../config";
import { emit } from "../../../core/events";
import { queryEnemies } from "../../enemies/api";
import { spawnZone } from "../../enemies/zones";
import { moveCircle } from "../../floor/tiles";
import { hasHallmark } from "../gun";
import { gunX } from "../extra";
import { damageAndStatus, nova, shockwave, spawnMine } from "../weapons";

const cg = config.gun;
const near = new Int32Array(64);
const struck = new Uint32Array(64);
const pos = { x: 0, y: 0 };

function dropFire(s: SimState, x: number, y: number): void {
  if (s.zones.n < cg.zoneSoftCap) spawnZone(s, ZoneKind.Fire, Team.HurtsEnemies, x, y, cg.heelsR, 0, cg.heelsTime, cg.burnDps * 0.5, Element.Burn);
}

export const GRIPS: readonly Part[] = [
  {
    id: "cinder-heels", name: "Cinder Heels", slot: "grip", rarity: "stock", tags: ["dash", "burn"], look: "heels",
    does: "Your dash runs a third longer and leaves a trail of burning ground behind it.", cost: "The dash comes back 20% slower.",
    stats(g) { g.dashCdMult *= cg.heelsCd; },
    late(_g, gun) { gunX(gun).dashTime = cg.heelsDash; },
    hooks: {
      // mem[0], mem[1]: where the last flame was dropped
      onDash(c) { const p = c.s.player; c.mem[0] = p.x; c.mem[1] = p.y; dropFire(c.s, p.x, p.y); },
      onTick(c) {
        const p = c.s.player, m = c.mem;
        if (p.dashT <= 0) return;
        const dx = p.x - m[0]!, dy = p.y - m[1]!;
        if (dx * dx + dy * dy < cg.heelsEvery * cg.heelsEvery) return;
        m[0] = p.x; m[1] = p.y;
        dropFire(c.s, p.x, p.y);
      },
    },
  },
  {
    id: "thunder-stomp", name: "Thunder Stomp", slot: "grip", rarity: "stock", tags: ["dash", "close"], look: "stomp",
    does: "Your dash lands in a stomp: a shockwave that hurls back and stuns everything within two and a half tiles.",
    cost: "The dash's moment of safety is halved.",
    late(_g, gun) { gunX(gun).dashSafe = cg.stompSafe; },
    hooks: {
      // mem[0]: 1 while dashing
      onTick(c) {
        const s = c.s, p = s.player, m = c.mem;
        if (p.dashT > 0) { m[0] = 1; return; }
        if (m[0] !== 1) return;
        m[0] = 0;
        shockwave(s, p.x, p.y, cg.stompR, c.gun.stats.damage * cg.stompDmg, cg.stompKnock, cg.stompStun, 0);
        if (hasHallmark(c.gun, "thunderdome")) {
          // a lightning ring: one bolt to every body in reach
          const en = s.enemies, n = queryEnemies(s, p.x, p.y, cg.domeR, near), dmg = c.gun.stats.damage * cg.stompDmg;
          let bolts = 0;
          for (let k = 0; k < n && bolts < cg.domeMax; k++) {
            const e = near[k]!;
            if (en.dead[e]) continue;
            emit(s.events, Ev.Arc, p.x, p.y - 0.3, en.x[e]!, en.y[e]!);
            damageAndStatus(s, e, dmg, 0, 0, Element.Shock);
            bolts++;
          }
        }
      },
    },
  },
  {
    id: "blink-coil", name: "Blink Coil", slot: "grip", rarity: "tooled", tags: ["dash", "shock"], look: "blink",
    does: "Your dash is a blink: you vanish and reappear five tiles on, and lightning strikes everything along the line.",
    cost: "The dash comes back 30% slower.",
    stats(g) { g.dashCdMult *= cg.blinkCd; },
    hooks: {
      onDash(c, dx, dy) {
        const s = c.s, p = s.player, en = s.enemies;
        const x0 = p.x, y0 = p.y;
        pos.x = p.x; pos.y = p.y;
        moveCircle(s.floor, pos, dx * cg.blinkDist, dy * cg.blinkDist, p.r);
        p.x = pos.x; p.y = pos.y;
        p.dashT = 0;   // no slide: you are already there
        emit(s.events, Ev.Arc, x0, y0 - 0.4, p.x, p.y - 0.4);
        emit(s.events, Ev.Arc, x0, y0, p.x, p.y);
        emit(s.events, Ev.Dash, p.x, p.y, Math.atan2(dy, dx));
        const lx = p.x - x0, ly = p.y - y0, len = Math.hypot(lx, ly), dmg = c.gun.stats.damage * cg.blinkDmg;
        let got = 0;
        for (let t = 0; t <= len; t += 0.5) {
          const n = queryEnemies(s, x0 + (lx * t) / (len || 1), y0 + (ly * t) / (len || 1), cg.blinkWidth, near);
          for (let k = 0; k < n && got < struck.length; k++) {
            const e = near[k]!;
            if (en.dead[e]) continue;
            let dup = false;
            for (let q = 0; q < got; q++) if (struck[q] === en.uid[e]) dup = true;
            if (dup) continue;
            struck[got++] = en.uid[e]!;
            damageAndStatus(s, e, dmg, 0, 0, Element.Shock);
          }
        }
      },
    },
  },
  {
    id: "mine-spurs", name: "Mine Spurs", slot: "grip", rarity: "tooled", tags: ["dash", "shock", "blast"], look: "mines",
    does: "Every dash scatters three shock mines behind you. Anything that touches one sets it off in a crackling blast.",
    cost: "The dash comes back 25% slower.",
    stats(g) { g.dashCdMult *= cg.mineCd; },
    hooks: {
      onDash(c, dx, dy) {
        const s = c.s, p = s.player, n = cg.mineCount, dmg = c.gun.stats.damage * cg.mineDmg;
        for (let k = 0; k < n; k++) {
          const side = n > 1 ? -1 + (2 * k) / (n - 1) : 0, back = 0.6 + Math.abs(side) * 0.2;
          spawnMine(s, p.x - dx * back - dy * side * 0.8, p.y - dy * back + dx * side * 0.8, dmg, cg.mineLife, cg.mineBlastR, Element.Shock);
        }
      },
    },
  },
  {
    id: "storm-step", name: "Storm Step", slot: "grip", rarity: "signed", tags: ["dash", "multi"], look: "storm",
    does: "Your dash comes back twice as fast, and every dash fires a ring of twelve of your rounds.",
    cost: "The dash's moment of safety is a third as long.",
    stats(g) { g.dashCdMult *= cg.stormCd; },
    late(_g, gun) { gunX(gun).dashSafe = 0.33; },
    hooks: {
      onDash(c) { const p = c.s.player; nova(c.s, p.x, p.y, cg.stormRing, cg.stormDmg, p.aim); },
    },
  },
];
