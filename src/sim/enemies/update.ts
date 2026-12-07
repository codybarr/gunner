// The horde, each tick: release held bodies, refresh the flow field, rebuild the hash, run each body's AI,
// separate, move through moveCircle, touch damage. Then rebuild the hash so bullets see where bodies are now.
import { emit } from "../../core/events";
import { TAU } from "../../core/math";
import { Element, EnemyKind, Ev, Pose, Team, ZoneKind, type SimState } from "../../core/types";
import { config } from "../../config";
import { castTiles, moveCircle } from "../floor/tiles";
import { damagePlayer } from "../player";
import { St, cinderBurst, damageEnemy, queryEnemies, spawnZone } from "./api";
import { flowDir, updateFlow } from "./flow";
import { releaseHeld } from "./spawner";
import { hash, rebuildHash } from "./spatial";

const pos = { x: 0, y: 0 };
const dir = { x: 0, y: 0 };
const push = { x: 0, y: 0, crowd: 0 };
const hit = { x: 0, y: 0, nx: 0, ny: 0 };
const found = new Int32Array(64);

// who a charging Ramhorn already trampled this charge: (ram uid, victim uid) pairs in a small ring
const TRAMPLE = 256;
const trampleRam = new Uint32Array(TRAMPLE), trampleVictim = new Uint32Array(TRAMPLE);
let trampleAt = 0;
function trampled(ram: number, victim: number): boolean {
  for (let k = 0; k < TRAMPLE; k++) if (trampleVictim[k] === victim && trampleRam[k] === ram) return true;
  return false;
}
function markTrampled(ram: number, victim: number): void {
  trampleRam[trampleAt] = ram; trampleVictim[trampleAt] = victim;
  trampleAt = (trampleAt + 1) % TRAMPLE;
}
function forgetTrampled(ram: number): void {
  for (let k = 0; k < TRAMPLE; k++) if (trampleRam[k] === ram) { trampleRam[k] = 0; trampleVictim[k] = 0; }
}

/** Clear line from (x0, y0) to (x1, y1)? */
function sight(s: SimState, x0: number, y0: number, x1: number, y1: number): boolean {
  return !castTiles(s.floor, x0, y0, x1, y1, hit);
}

/** Remove a Ramhorn's line tell (its wind-up was interrupted). Tells start at the Ramhorn, which stands still. */
function dropLineTell(s: SimState, x: number, y: number): void {
  const z = s.zones;
  for (let i = 0; i < z.n; i++) {
    if (z.kind[i] === ZoneKind.LineTell && !z.dead[i] && Math.abs(z.x[i]! - x) < 1e-3 && Math.abs(z.y[i]! - y) < 1e-3) z.dead[i] = 1;
  }
}

export function updateEnemies(s: SimState, dt: number): void {
  releaseHeld(s);
  updateFlow(s);
  rebuildHash(s);
  const en = s.enemies, p = s.player, f = s.floor, ce = config.enemies, kinds = ce.kinds;
  const decay = Math.exp(-ce.knockDecay * dt);
  const sep = ce.separation, crowdDamp = ce.crowdDamp, chase = ce.chaseDist, slack = ce.touchSlack;
  const freezeAt = config.gun.chillStacksToFreeze;
  const time = s.time;

  for (let i = 0; i < en.n; i++) {
    if (en.dead[i]) continue;
    const kind = en.kind[i]!, k = kinds[kind]!;
    if (en.flash[i]! > 0) en.flash[i] = Math.max(0, en.flash[i]! - dt);
    let state = en.state[i]!;
    const x = en.x[i]!, y = en.y[i]!, r = en.r[i]!;

    // ── rising: harmless, untouchable, still ──
    if (state === St.Rise) {
      en.timer[i]! -= dt;
      en.vx[i] = 0; en.vy[i] = 0;
      if (en.timer[i]! <= 0) { en.state[i] = St.Walk; en.pose[i] = Pose.Walk; }
      continue;
    }

    const pdx = p.x - x, pdy = p.y - y, pd = Math.sqrt(pdx * pdx + pdy * pdy) || 1e-6;
    let speed = 0, dx = 0, dy = 0;     // desired heading (unit) and speed
    const stunned = en.stun[i]! > 0;

    if (stunned) {
      en.stun[i] = Math.max(0, en.stun[i]! - dt);
      en.pose[i] = en.chill[i]! >= freezeAt ? Pose.Frozen : Pose.Stun;
      if (state === St.Windup) { dropLineTell(s, x, y); state = St.Walk; en.aux2[i] = k.chargeCd ?? 0; }
      else if (state === St.Charge || state === St.Recover) { state = St.Walk; en.aux2[i] = k.chargeCd ?? 0; }
      if (state === St.Fuse) {         // the fuse burns on: the tell already promised the blast
        en.timer[i]! -= dt;
        if (en.timer[i]! <= 0) { detonate(s, i); continue; }
      }
      en.state[i] = state;
    } else {
      if (en.pose[i] === Pose.Stun || en.pose[i] === Pose.Frozen) en.pose[i] = state === St.Fuse ? Pose.Windup : Pose.Walk;
      // heading: straight at the player when close and in sight, else down the flow field
      if (pd <= chase && sight(s, x, y, p.x, p.y)) { dx = pdx / pd; dy = pdy / pd; }
      else if (flowDir(x, y, dir)) { dx = dir.x; dy = dir.y; }
      else { dx = pdx / pd; dy = pdy / pd; }
      speed = k.speed;

      if (kind === EnemyKind.Skitter) {
        // a sideways weave as it runs
        const w = (k.weaveAmp ?? 0) * Math.sin(time * (k.weaveHz ?? 1) * TAU + en.aux[i]!);
        const ox = -dy * w, oy = dx * w;
        dx += ox; dy += oy;
        const l = Math.sqrt(dx * dx + dy * dy) || 1;
        dx /= l; dy /= l;
      } else if (kind === EnemyKind.Ramhorn) {
        if (state === St.Walk) {
          if (en.aux2[i]! > 0) en.aux2[i]! -= dt;
          const range = k.chargeRange ?? 8;
          if (en.aux2[i]! <= 0 && pd <= range && sight(s, x, y, p.x, p.y)) {
            // stop, lower the head, show the path
            const a = Math.atan2(pdy, pdx), len = (k.chargeSpeed ?? 15) * (k.chargeTime ?? 0.9);
            const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
            let x2 = ex, y2 = ey;
            if (castTiles(f, x, y, ex, ey, hit)) { x2 = hit.x; y2 = hit.y; }
            const z = spawnZone(s, ZoneKind.LineTell, Team.HurtsAll, x, y, r, k.windup ?? 0.7, 0, 0, Element.None);
            if (z >= 0) { s.zones.x2[z] = x2; s.zones.y2[z] = y2; }
            en.aim[i] = a;
            en.timer[i] = k.windup ?? 0.7;
            state = St.Windup;
            en.pose[i] = Pose.Windup;
            forgetTrampled(en.uid[i]!);
          }
        }
        if (state === St.Windup) {
          speed = 0;
          en.timer[i]! -= dt;
          if (en.timer[i]! <= 0) { state = St.Charge; en.timer[i] = k.chargeTime ?? 0.9; en.pose[i] = Pose.Attack; }
        } else if (state === St.Charge) {
          speed = k.chargeSpeed ?? 15;
          dx = Math.cos(en.aim[i]!); dy = Math.sin(en.aim[i]!);
        } else if (state === St.Recover) {
          speed = 0;
          en.timer[i]! -= dt;
          if (en.timer[i]! <= 0) { state = St.Walk; en.pose[i] = Pose.Walk; en.aux2[i] = k.chargeCd ?? 2; }
        }
        en.state[i] = state;
      } else if (kind === EnemyKind.Cinderpot) {
        if (state === St.Walk && pd <= (k.fuseRange ?? 1.6)) {
          const br = (k.blastR ?? 2.4) * (en.slagged[i] ? ce.slagSize : 1);
          spawnZone(s, ZoneKind.Tell, Team.HurtsAll, x, y, br, k.fuse ?? 0.8, 0, 0, Element.None);
          state = St.Fuse; en.timer[i] = k.fuse ?? 0.8; en.pose[i] = Pose.Windup;
          en.state[i] = state;
        }
        if (state === St.Fuse) {
          speed = 0;
          en.timer[i]! -= dt;
          if (en.timer[i]! <= 0) { detonate(s, i); continue; }
        }
      }
    }

    // ── separation from neighbours (a charging Ramhorn ploughs through and pushes nothing) ──
    const charging = state === St.Charge;
    if (charging) { push.x = 0; push.y = 0; push.crowd = 0; }
    else separate(s, i, x, y, r, sep);
    const px = push.x, py = push.y, crowd = push.crowd;

    const sl = en.slow[i]!;
    const v = speed * (sl > 0 ? sl : 0) / (charging ? 1 : 1 + crowdDamp * crowd);
    const vx = dx * v, vy = dy * v;
    en.vx[i] = vx; en.vy[i] = vy;
    if (vx > 0.05) en.face[i] = 1; else if (vx < -0.05) en.face[i] = -1;

    pos.x = x; pos.y = y;
    const mx = (vx + en.kx[i]!) * dt + px, my = (vy + en.ky[i]!) * dt + py;
    const touched = moveCircle(f, pos, mx, my, r);
    en.x[i] = pos.x; en.y[i] = pos.y;
    en.kx[i]! *= decay; en.ky[i]! *= decay;

    if (charging) {
      // stopped by a wall: stunned
      const along = (pos.x - x) * dx + (pos.y - y) * dy;
      if (touched && along < v * dt * 0.5) {
        en.stun[i] = k.wallStun ?? 1;
        en.pose[i] = Pose.Stun;
        en.state[i] = St.Walk;
        en.aux2[i] = k.chargeCd ?? 2;
        en.vx[i] = 0; en.vy[i] = 0;
      } else {
        trample(s, i, k.trampleDmg ?? 25, k.trampleKnock ?? 8);
        en.timer[i]! -= dt;
        if (en.timer[i]! <= 0) { en.state[i] = St.Recover; en.timer[i] = k.recover ?? 0.4; en.pose[i] = Pose.Walk; }
      }
    }

    // touch
    if (k.touch > 0) {
      const tx = p.x - pos.x, ty = p.y - pos.y, tr = r + p.r + slack;
      if (tx * tx + ty * ty < tr * tr) damagePlayer(s, k.touch, pos.x, pos.y);
    }
  }

  // relaxation: extra position-only separation passes, so a packed crowd settles instead of interpenetrating
  for (let it = 0; it < ce.relaxPasses; it++) {
    rebuildHash(s);
    for (let i = 0; i < en.n; i++) {
      if (en.dead[i] || en.state[i] === St.Rise || en.state[i] === St.Charge) continue;
      const x = en.x[i]!, y = en.y[i]!, r = en.r[i]!;
      separate(s, i, x, y, r, sep);
      if (push.crowd === 0) continue;
      pos.x = x; pos.y = y;
      moveCircle(f, pos, push.x, push.y, r);
      en.x[i] = pos.x; en.y[i] = pos.y;
    }
  }

  rebuildHash(s);
}

/** Push for body i at (x, y) out of its neighbours (and the player's circle), into `push`. Uses the current hash. */
function separate(s: SimState, i: number, x: number, y: number, r: number, sep: number): void {
  const en = s.enemies, p = s.player;
  const items = hash.items, start = hash.start, inv = hash.inv, gw = hash.gw, gh = hash.gh;
  let px = 0, py = 0, crowd = 0;
  const reach = r + hash.maxR;
  let x0 = Math.floor((x - reach) * inv), x1 = Math.floor((x + reach) * inv);
  let y0 = Math.floor((y - reach) * inv), y1 = Math.floor((y + reach) * inv);
  if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0;
  if (x1 >= gw) x1 = gw - 1; if (y1 >= gh) y1 = gh - 1;
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      const c = cy * gw + cx;
      for (let q = start[c]!, end = start[c + 1]!; q < end; q++) {
        const j = items[q]!;
        if (j === i || en.dead[j] || en.state[j] === St.Rise) continue;
        const ox = x - en.x[j]!, oy = y - en.y[j]!;
        const rr = r + en.r[j]!;
        const d2 = ox * ox + oy * oy;
        if (d2 >= rr * rr) continue;
        if (d2 < 1e-10) {              // exactly stacked: split along a direction unique to the pair
          const a = (i * 2.399963 + j * 0.7) % TAU, o = rr * 0.5 * sep;
          px += Math.cos(a) * o; py += Math.sin(a) * o; crowd += 0.5;
          continue;
        }
        const d = Math.sqrt(d2), o = rr - d, k = (o * 0.5 * sep) / d;
        px += ox * k; py += oy * k;
        crowd += o / rr;
      }
    }
  }
  // keep bodies off the player's circle so they surround rather than stack
  const pdx = p.x - x, pdy = p.y - y, pd = Math.sqrt(pdx * pdx + pdy * pdy) || 1e-6, prr = r + p.r;
  if (pd < prr) {
    const o = prr - pd, w = config.enemies.playerPush;
    px -= (pdx / pd) * o * w; py -= (pdy / pd) * o * w;
    crowd += o / prr;
  }
  push.x = px; push.y = py; push.crowd = crowd;
}

/** A charging Ramhorn hurts and flings aside every body it passes, once per charge. */
function trample(s: SimState, i: number, dmg: number, knock: number): void {
  const en = s.enemies, ram = en.uid[i]!;
  const ax = Math.cos(en.aim[i]!), ay = Math.sin(en.aim[i]!);
  const n = queryEnemies(s, en.x[i]!, en.y[i]!, en.r[i]!, found);
  for (let q = 0; q < n; q++) {
    const j = found[q]!;
    if (j === i || en.dead[j]) continue;
    const victim = en.uid[j]!;
    if (trampled(ram, victim)) continue;
    markTrampled(ram, victim);
    // fling to whichever side of the line it stands on, and a little forward
    const ox = en.x[j]! - en.x[i]!, oy = en.y[j]! - en.y[i]!;
    const side = ox * -ay + oy * ax >= 0 ? 1 : -1;
    const kx = (-ay * side + ax * 0.5) * knock, ky = (ax * side + ay * 0.5) * knock;
    damageEnemy(s, j, dmg, kx, ky, -1);
  }
}

/** A Cinderpot's fuse ran out: it bursts (no kill credit) and the blast lands now. */
function detonate(s: SimState, i: number): void {
  const en = s.enemies;
  en.dead[i] = 1;
  en.vx[i] = 0; en.vy[i] = 0;
  emit(s.events, Ev.EnemyDie, en.x[i]!, en.y[i]!, en.kind[i]!, en.slagged[i]!);
  cinderBurst(s, i, 0);
}
