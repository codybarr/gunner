// The Game object: screens, run flow, bench, smithy. No DOM.
import { emit } from "./core/events";
import { Ev, RARITIES, SLOTS, type Game, type MetaSave, type PartId, type RunPhase, type SaveStore, type SimState, type Slot } from "./core/types";
import { config } from "./config";
import { rollOffers } from "./meta/offers";
import { loadMeta, saveMeta } from "./meta/save";
import { canFit, fit as smithFit, stamp } from "./meta/smith";
import { damageEnemy } from "./sim/enemies/api";
import { clearHeld, heldOf } from "./sim/enemies/held";
import { generateFloor } from "./sim/floor/gen";
import { refreshSolid } from "./sim/floor/tiles";
import { buildGun, installPart, newGun } from "./sim/gun/gun";
import { PART_BY_ID } from "./sim/gun/parts";
import { resetPlayerState } from "./sim/player";
import { createSimState, resetForRun } from "./sim/state";
import { resetStatus } from "./sim/status";
import { step as stepSim } from "./sim/step";

export interface GameOptions {
  store: SaveStore;
  /** seed for the first SimState (startRun takes its own) */
  seed?: number;
}

export function createGame(opts: GameOptions): Game {
  const store = opts.store;
  const s: SimState = createSimState(opts.seed ?? 1);
  const meta: MetaSave = loadMeta(store);
  const save = () => saveMeta(store, meta);

  function refreshLife(): void {
    const p = s.player, st = s.gun.stats;
    p.maxHp = st.maxHp;
    if (p.hp > p.maxHp) p.hp = p.maxHp;
  }

  function markSeen(): void {
    for (const o of s.run.offers) if (!meta.seen.includes(o.part.id)) meta.seen.push(o.part.id);
  }

  function roll(): void {
    rollOffers(s.run, s.gun, meta, s.rng.offers, s.run.proof, s.run.offers);
    markSeen();
  }

  function openBench(): void {
    const run = s.run;
    run.benches++;
    run.proof = run.benches % config.meta.proofEvery === 0;
    roll();
    emit(s.events, Ev.Bench, 0, 0, run.benches, run.proof ? 1 : 0);
  }

  /** A new floor: the map, and every piece of per-floor module state. */
  function enterFloor(depth: number): void {
    generateFloor(s, depth);
    clearHeld(heldOf(s));
    resetStatus();
    resetPlayerState();
    s.player.safe = 0;
    s.player.dashCd = 0;
  }

  function nextFloor(): void {
    const run = s.run;
    for (const o of run.offers) if (!run.declined.includes(o.part.id)) run.declined.push(o.part.id);
    run.offers.length = 0;
    run.proof = false;
    run.depth++;
    run.phase = "play";
    enterFloor(run.depth);
    emit(s.events, Ev.FloorStart, 0, 0, run.depth);
  }

  const game: Game = {
    s,
    meta,
    screen: "smith",

    step(dt) {
      if (game.screen !== "run" || s.run.phase !== "play") return;
      stepSim(s, dt);
      if ((s.run.phase as RunPhase) === "bench") openBench(); // step() may have changed it
    },

    startRun(seed) {
      const sd = seed ?? (Math.random() * 0x100000000) >>> 0;
      resetForRun(s, sd);
      s.gun = newGun();
      for (const slot of SLOTS) {
        const id = meta.fitted[slot];
        const part = id ? PART_BY_ID[id] : undefined;
        if (!part || part.slot !== slot) continue;
        s.gun.parts[slot] = part;
        s.run.excluded.push(part.id);
      }
      buildGun(s.gun);
      s.gun.ammo = s.gun.stats.mag;
      s.player.maxHp = s.gun.stats.maxHp;
      s.player.hp = s.player.maxHp;
      s.player.armour = s.gun.stats.armour;
      s.run.depth = 1;
      enterFloor(1);
      game.screen = "run";
      emit(s.events, Ev.FloorStart, 0, 0, 1);
    },

    takeOffer(i) {
      const run = s.run;
      if (run.phase !== "bench") return;
      const o = run.offers[i];
      if (!o) return;
      const part = o.part;
      const had = s.gun.hallmarks.length;
      installPart(s.gun, part);
      s.gun.ammo = s.gun.stats.mag;
      refreshLife();
      emit(s.events, Ev.PartFitted, 0, 0, SLOTS.indexOf(part.slot), RARITIES.indexOf(part.rarity));
      let dirty = false;
      for (const h of s.gun.hallmarks) {
        if (meta.hallmarks.includes(h.id)) continue;
        meta.hallmarks.push(h.id);
        dirty = true;
      }
      if (s.gun.hallmarks.length > had) emit(s.events, Ev.Hallmark, 0, 0, s.gun.hallmarks.length - 1);
      if (o.proof && stamp(meta, part.id)) {
        run.stamped.push(part.id);
        dirty = true;
      }
      run.offers.splice(i, 1);
      if (dirty) save();
      nextFloor();
    },

    patchUp() {
      if (s.run.phase !== "bench") return;
      const p = s.player;
      p.hp = Math.min(p.maxHp, p.hp + config.meta.patchUpPips);
      nextFloor();
    },

    reroll() {
      const run = s.run;
      if (run.phase !== "bench") return false;
      const cost = config.meta.rerollCost + config.meta.rerollGrowth * run.rerolls;
      if (run.brass < cost) return false;
      run.brass -= cost;
      run.rerolls++;
      for (const o of run.offers) if (!run.declined.includes(o.part.id)) run.declined.push(o.part.id);
      roll();
      return true;
    },

    toSmith() {
      if (game.screen !== "run" || s.run.phase !== "dead") return;
      const st = meta.stats, run = s.run;
      st.runs++;
      st.bestDepth = Math.max(st.bestDepth, run.depth);
      st.kills += run.kills;
      st.benches += run.benches;
      save();
      game.screen = "smith";
    },

    fit(slot: Slot, id: PartId | null) {
      if (game.screen !== "smith" || !canFit(meta, slot, id)) return false;
      const ok = smithFit(meta, slot, id);
      if (ok) save();
      return ok;
    },

    debug: {
      killAll() {
        const en = s.enemies;
        for (let i = 0; i < en.n; i++) if (!en.dead[i]) damageEnemy(s, i, 1e9, 0, 0, -1);
      },
      gotoStair() {
        const f = s.floor;
        for (const r of f.rooms) r.state = "clear";
        for (const d of f.doors) d.open = true;
        refreshSolid(f);
        if (!f.stairOpen) {
          f.stairOpen = true;
          emit(s.events, Ev.StairOpen, f.stairX, f.stairY);
        }
        s.player.x = f.stairX;
        s.player.y = f.stairY;
      },
      hurt(pips) {
        const p = s.player;
        p.hp = Math.max(0, p.hp - pips);
        emit(s.events, Ev.PlayerHurt, p.x, p.y, pips, p.hp);
        if (p.hp <= 0 && s.run.phase !== "dead") {
          s.run.phase = "dead";
          emit(s.events, Ev.PlayerDie, p.x, p.y);
        }
      },
      give(id) {
        const part = PART_BY_ID[id];
        if (!part) return;
        installPart(s.gun, part);
        s.gun.ammo = s.gun.stats.mag;
        refreshLife();
      },
      stamp(id) {
        if (stamp(meta, id)) save();
      },
    },
  };
  return game;
}
