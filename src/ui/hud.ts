// The HUD in a run (style mock B): slanted manga-frame panels. Life and dash on a belt strap (bottom left), the
// magazine as cartridges in a bandolier with the gun's eight slots above it (bottom right), the brass counter (top
// right), the floor plate and the track to the next proof (top left), the wave banner (bottom centre).
// Cheap by construction: seven small canvases pinned to the corners; update() (called at ≤ config.meta.hudHz) builds a
// short signature per pane from the game and redraws only the panes whose signature changed. Cartridges and life
// pips are sprites baked once per size, so the pane that changes with every shot is a few drawImage calls.
import { SLOTS, type Game, type Gun, type Hallmark } from "../core/types";
import { config } from "../config";
import { RARITY_COL, SLOT_ABBR, proofMark } from "./card";
import { drawGunIn, type GunParts } from "./gunArt";
import { P, body, cel, fit, oval, panel, pg, poly, star, taper, text, textW, units, type Ctx } from "./b/kit";

const MAX_ROUNDS_DRAWN = 24;

export interface Hud {
  el: HTMLElement;
  /** read the game, redraw what changed */
  update(game: Game): void;
  /** advance the toast timer */
  tick(dtReal: number): void;
}

interface Pane { cv: HTMLCanvasElement; x: number; y: number; w: number; h: number; sig: string; shown: boolean; draw(c: Ctx): void }
interface Sprite { cv: HTMLCanvasElement; w: number; h: number }

export function createHud(): Hud {
  const el = document.createElement("div");
  el.className = "hud";

  let u = 1, W = 1440, H = 900, sizedW = 0, sizedH = 0;
  const panes: Pane[] = [];
  function pane(draw: (c: Ctx) => void): Pane {
    const cv = document.createElement("canvas");
    el.append(cv);
    const p: Pane = { cv, x: 0, y: 0, w: 1, h: 1, sig: "?", shown: true, draw };
    panes.push(p);
    return p;
  }
  function show(p: Pane, on: boolean): void {
    if (p.shown === on) return;
    p.shown = on;
    p.cv.style.display = on ? "block" : "none";
  }
  function paint(p: Pane): void {
    const c = fit(p.cv, p.w * u, p.h * u, u);
    c.clearRect(0, 0, p.w, p.h);
    c.save(); c.translate(-p.x, -p.y);
    p.draw(c);
    c.restore();
  }
  /** a small picture baked once per size, drawn in units */
  function sprite(w: number, h: number, draw: (c: Ctx) => void): Sprite {
    const cv = document.createElement("canvas");
    const c = fit(cv, w * u, h * u, u);
    draw(c);
    return { cv, w, h };
  }
  const put = (c: Ctx, s: Sprite, x: number, y: number, w = s.w): void => c.drawImage(s.cv, x, y, w, s.h);

  // ───────────── what the panes show (written by update, read by the draws) ─────────────
  const v = {
    depth: 1, room: 1, rooms: 1, cleared: 0, next: 1, every: 3,
    wave: 0, waves: 0, fighting: false, stair: false,
    brass: 0,
    maxHp: 0, hp: 0, armour: 0, dash: 1,
    mag: 0, ammo: 0, rel: -1,
    parts: {} as GunParts, rar: SLOTS.map(() => "") as string[], title: "PLAIN PISTOL",
    toast: null as Hallmark | null,
  };

  // ───────────── sprites ─────────────
  let sp: { round: Sprite; spent: Sprite; loading: Sprite; pip: Sprite; pipLow: Sprite; pipArm: Sprite; pipLost: Sprite } | null = null;
  function bake(): void {
    const round = (kind: 0 | 1 | 2) => sprite(26, 60, (c) => {
      const cs = pg(3, 22, 23, 22, 23, 54, 3, 54), tip = pg(5, 22, 8, 9, 13, 3, 18, 9, 21, 22);
      if (kind === 0) {
        cel(c, tip, { base: "#ff8f2e", shade: "#b23a1c", sd: 4, hi: "#ffe2a0", hw: 2, lw: 2.2, ink: "#44208a" });
        cel(c, cs, { base: P.brass, shade: P.brassShade, sd: 6, hi: P.brassHi, hw: 2.6, lw: 2.2, ink: "#44208a" }, (k) => { k.fillStyle = P.brassShade; k.fillRect(3, 48, 20, 3); });
      } else if (kind === 2) {
        c.fillStyle = "#6a37c4"; c.fill(cs); c.fill(tip);
        c.fillStyle = "#9a6cf0"; c.fillRect(6, 24, 4, 28);
      } else { c.setLineDash([4, 4]); c.strokeStyle = "#6a37c4"; c.lineWidth = 2.2; c.stroke(cs); c.stroke(tip); c.setLineDash([]); }
    });
    const pip = (kind: 0 | 1 | 2 | 3) => sprite(54, 46, (c) => {
      const p = pg(16, 4, 50, 5, 38, 42, 4, 41);
      if (kind === 3) { c.fillStyle = "#2a1356"; c.fill(p); c.setLineDash([5, 4]); c.strokeStyle = "#a01060"; c.lineWidth = 2.4; c.stroke(p); c.setLineDash([]); return; }
      const col = kind === 0 ? [P.magenta, "#a01060", P.pink] : kind === 1 ? [P.danger, "#a01a10", "#ffb09a"] : [P.brass, P.brassShade, P.brassHi];
      cel(c, p, { base: col[0]!, shade: col[1], sd: 7, hi: col[2], hw: 3, lw: 2.6, ink: "#44208a" }, (k) => { k.fillStyle = P.white; k.fill(pg(20, 9, 30, 9, 25, 21, 16, 21)); });
    });
    sp = { round: round(0), spent: round(1), loading: round(2), pip: pip(0), pipLow: pip(1), pipArm: pip(2), pipLost: pip(3) };
  }

  // ───────────── the panes ─────────────

  // floor plate, room readout, the track to the next proof (top left)
  const floor = pane((c) => {
    panel(c, 22, 18, 262, 62, { skew: -0.22, fill: P.ink, slab: P.magenta, edge: "#44208a", tilt: -3 });
    const label = `FLOOR ${v.depth}`;
    text(c, label, 44, 62, Math.min(30, (30 * 220) / textW(label, 30)), { fill: P.white, hi: P.ice, shadow: "#44208a", ink: null, weight: 6.5 });
    c.fillStyle = "rgba(18,8,34,0.8)"; c.fill(pg(296, 28, 448, 26, 444, 52, 292, 54));
    body(c, `ROOM ${v.room} / ${v.rooms}`, 308, 46, 14, P.ice);
    const tx = 40, ty = 128;
    panel(c, 18, 112, 268, 48, { skew: -0.2, fill: "rgba(18,8,34,0.88)", slab: "#44208a", so: 4, tilt: -2 });
    taper(c, [[tx, ty], [tx + 120, ty - 1], [tx + 226, ty - 3]], 2.4, "#6a37c4", 0, 0);
    const nodes = Math.max(1, Math.min(3, v.every - v.next + 1));
    const n = Math.min(v.rooms, 8), x1 = tx + 216 - nodes * 50, step = Math.min(17, (x1 - tx) / Math.max(1, n));
    for (let i = 0; i < n; i++) {
      const here = i === Math.min(v.room, n) - 1, p = star(tx + 4 + i * step, ty, here ? 8 : 6.5, here ? 8 : 6.5, 2, 0);
      c.strokeStyle = P.ink; c.lineWidth = 3.5; c.stroke(p); c.fillStyle = here ? P.white : i < v.cleared ? P.acid : "#6a37c4"; c.fill(p);
    }
    for (let j = 0; j < nodes; j++) {
      const proof = v.next + j === v.every || (j === nodes - 1 && nodes === 3 && v.every - v.next + 1 > 3), x = tx + 226 - (nodes - 1 - j) * 50, y = ty - (x - tx) * 0.012;
      const col = proof ? P.brass : j === 0 ? P.ice : "#9a6cf0";
      const p = star(x, y, proof ? 13 : 9, proof ? 7 : 8, proof ? 8 : 3, proof ? 0.3 : 0.52);
      c.strokeStyle = P.ink; c.lineWidth = 4; c.lineJoin = "round"; c.stroke(p); c.fillStyle = col; c.fill(p);
      text(c, proof ? "PROOF" : "BENCH", x, y + 23, 7.5, { fill: col, ink: null, weight: 1.9, align: "c", skew: 0.15 });
    }
  });

  // brass (top right)
  const brass = pane((c) => {
    panel(c, W - 232, 18, 196, 58, { skew: 0.22, fill: P.ink, slab: P.brass, edge: "#44208a", tilt: 3 });
    // a hex nut of brass
    const hx = W - 190, hy = 48;
    cel(c, star(hx, hy, 17, 14.8, 3, 0.4), { base: P.brass, shade: P.brassShade, sd: 5, hi: P.brassHi, hw: 2, lw: 2.6 });
    c.fillStyle = P.ink; c.fill(oval(hx, hy, 6.5, 6.5, 0, 8));
    const s = String(v.brass).padStart(3, "0");
    text(c, s, W - 56, 62, s.length > 4 ? 22 : 30, { fill: P.brass, hi: P.brassHi, ink: null, weight: 6.5, align: "r" });
    body(c, "BRASS", W - 40, 100, 13, P.brassHi, 0, "right");
  });

  // life + dash, strapped to the belt (bottom left)
  const belt = pane((c) => {
    const by = H - 96, s = sp!;
    panel(c, -30, by, 500, 66, { skew: 0.34, fill: P.ink, slab: v.hp <= 1 ? P.danger : P.magenta, tilt: -7, so: 7 });
    c.fillStyle = "#44208a"; for (let i = 0; i < 4; i++) c.fill(oval(18 + i * 150, by + 52 + i * 4.2, 4, 4, 0, 6));
    text(c, "LIFE", 30, by - 6, 13, { fill: P.pink, weight: 3.2, lw: 2 });
    const n = v.maxHp + v.armour, step = Math.min(46, 276 / Math.max(1, n));
    for (let i = 0; i < n; i++) {
      const x = 26 + i * step, y = by + 4 + i * 1.3 * (step / 46);
      const spr = i >= v.maxHp ? s.pipArm : i >= v.hp ? s.pipLost : v.hp <= 1 ? s.pipLow : s.pip;
      put(c, spr, x, y, Math.min(54, step * 1.17));
    }
    text(c, "DASH", 322, by - 2, 13, { fill: P.ice, weight: 3.2, lw: 2 });
    for (let i = 0; i < 3; i++) {
      const x = 322 + i * 34, y = by + 12 + i * 1.2, f = Math.max(0, Math.min(1, v.dash * 3 - i));
      const p = pg(x, y, x + 16, y, x + 34, y + 19, x + 16, y + 38, x, y + 38, x + 18, y + 19);
      if (v.dash >= 1) cel(c, p, { base: P.cyan, shade: "#0c8fc4", sd: 6, hi: P.white, hw: 2.4, lw: 2.4, ink: "#44208a" });
      else { c.fillStyle = "#2a1356"; c.fill(p); if (f > 0) { c.save(); c.clip(p); c.fillStyle = "#0c8fc4"; c.fillRect(x, y + 38 - 38 * f, 40, 40); c.restore(); } }
    }
  });

  // the bandolier (bottom right)
  const ammo = pane((c) => {
    const by = H - 96, s = sp!;
    const reloading = v.rel >= 0;
    panel(c, W - 462, by + 4, 500, 66, { skew: -0.34, fill: P.ink, slab: reloading ? P.magenta : P.acid, tilt: 7, so: 7 });
    const m = v.mag, slots = Math.min(m, MAX_ROUNDS_DRAWN);
    if (slots > 0) {
      const step = Math.min(34, 280 / slots), cw = Math.min(26, Math.max(7, step - 2));
      const lit = m <= MAX_ROUNDS_DRAWN ? Math.min(v.ammo, m) : Math.ceil((v.ammo / m) * slots);
      const filling = reloading ? Math.floor(v.rel * slots) : -1;
      for (let i = 0; i < slots; i++) {
        const x = W - 435 + i * step, y = by + 5 + i * -1.2 * (step / 34);
        put(c, reloading ? (i < filling ? s.loading : s.spent) : i < lit ? s.round : s.spent, x, y, cw);
      }
    }
    const num = m > 0 ? String(v.ammo) : "--";
    const big = num.length > 2 ? 32 : 44;
    const tot = m > 0 ? `/${m}` : "";
    const tw = textW(tot, 20);
    text(c, tot, W - 30, by + 54, 20, { fill: "#9a6cf0", ink: null, weight: 4.6, align: "r" });
    text(c, num, W - 36 - tw, by + 54, big, { fill: reloading ? P.pink : v.ammo === 0 && m > 0 ? P.danger : P.acid, hi: P.white, ink: null, weight: big * 0.23, align: "r" });
    body(c, reloading ? "RELOADING" : "R  RELOAD", W - 34, by + 88, 12, reloading ? P.pink : P.ice, 0, "right");
  });

  // the gun and its eight slots (above the bandolier)
  const gun = pane((c) => {
    const gx = W - 420, gy = H - 218;
    panel(c, gx - 14, gy - 4, 402, 106, { skew: -0.12, fill: "rgba(18,8,34,0.86)", slab: "#44208a", tilt: 4, so: 5 });
    drawGunIn(c, v.parts, gx - 2, gy + 6, 156, 90, { detail: false, px: 2.2 });
    text(c, v.title, gx + 164, gy + 24, Math.min(13, (13 * 216) / Math.max(1, textW(v.title, 13))), { fill: P.brass, weight: 3.2, lw: 2 });
    SLOTS.forEach((slot, i) => {
      const x = gx + 160 + (i % 4) * 56, y = gy + 38 + Math.floor(i / 4) * 30 + (i % 4) * 0.8;
      const p = poly([[x + 6, y], [x + 52, y], [x + 46, y + 23], [x, y + 23]]), rar = v.rar[i];
      if (rar) {
        c.fillStyle = P.ink; c.save(); c.translate(2.5, 3); c.fill(p); c.restore();
        c.fillStyle = RARITY_COL[rar as keyof typeof RARITY_COL] ?? P.brass; c.fill(p);
        c.strokeStyle = P.ink; c.lineWidth = 2; c.stroke(p);
        text(c, SLOT_ABBR[slot], x + 27, y + 17, 10, { fill: P.ink, ink: null, weight: 2.6, align: "c", skew: 0.2 });
      } else {
        c.fillStyle = "#2a1356"; c.fill(p);
        c.setLineDash([5, 4]); c.strokeStyle = "#9a6cf0"; c.lineWidth = 2; c.stroke(p); c.setLineDash([]);
        text(c, SLOT_ABBR[slot], x + 27, y + 17, 10, { fill: "#9a6cf0", ink: null, weight: 2.4, align: "c", skew: 0.2 });
      }
    });
  });

  // the wave banner (bottom centre)
  const wave = pane((c) => {
    const cx = W / 2, wy = H - 62;
    panel(c, cx - 150, wy, 290, 34, { skew: 0.3, fill: v.stair ? P.cyan : P.acid, slab: P.ink, so: 5 });
    if (v.stair) {
      text(c, "STAIR OPEN", cx - 126, wy + 27, 19, { fill: P.ink, ink: null, weight: 4.4 });
      for (let i = 0; i < 3; i++) { const ax = cx + 56 + i * 22, ay = wy + 6; c.globalAlpha = 0.4 + i * 0.3; c.fillStyle = P.ink; c.fill(pg(ax, ay, ax + 8, ay, ax + 19, ay + 11, ax + 8, ay + 22, ax, ay + 22, ax + 11, ay + 11)); }
      c.globalAlpha = 1;
      return;
    }
    text(c, `WAVE ${v.wave}/${v.waves}`, cx - 126, wy + 27, 19, { fill: P.ink, ink: null, weight: 4.4 });
    const n = Math.min(9, v.waves), sw = 90 / Math.max(1, n);
    for (let i = 0; i < n; i++) { c.fillStyle = i < v.wave ? P.ink : "rgba(18,8,34,0.25)"; c.fill(pg(cx + 30 + i * sw, wy + 26, cx + 34 + i * sw, wy + 8, cx + 28 + (i + 1) * sw, wy + 8, cx + 24 + (i + 1) * sw, wy + 26)); }
  });

  // a hallmark struck (top centre)
  const toast = pane((c) => {
    const h = v.toast;
    if (!h) return;
    const cx = W / 2;
    c.fillStyle = P.ink; c.fill(star(cx - 250, 86, 62, 40, 12, 0.2)); c.fillStyle = P.brass; c.fill(star(cx - 253, 82, 60, 39, 12, 0.2));
    proofMark(c, cx - 253, 82, 24, P.ink, -0.2);
    panel(c, cx - 220, 34, 500, 96, { skew: 0.16, fill: P.ink, slab: P.brass, edge: "#44208a", tilt: -3, so: 7 });
    text(c, "HALLMARK STRUCK", cx - 180, 56, 10, { fill: P.pink, ink: null, weight: 2.6 });
    const name = h.name.toUpperCase();
    text(c, name, cx - 180, 92, Math.min(24, (24 * 430) / Math.max(1, textW(name, 24))), { fill: P.brass, hi: P.brassHi, shadow: "#44208a", ink: null, weight: 5.4 });
    body(c, h.does, cx - 184, 110, 12, P.ice, 440, "left", 1.15);
  });
  show(toast, false);
  show(wave, false);

  function layout(): void {
    const w = el.clientWidth, h = el.clientHeight;
    if (w < 2 || h < 2) return;
    ({ u, W, H } = units(w, h));
    const set = (p: Pane, x: number, y: number, pw: number, ph: number): void => {
      p.x = x; p.y = y; p.w = pw; p.h = ph; p.sig = "?";
      const s = p.cv.style;
      s.left = `${Math.round(x * u)}px`; s.top = `${Math.round(y * u)}px`; s.width = `${Math.round(pw * u)}px`; s.height = `${Math.round(ph * u)}px`;
    };
    set(floor, 0, 0, 470, 178);
    set(brass, W - 262, 0, 262, 112);
    set(belt, 0, H - 152, 540, 152);
    set(ammo, W - 520, H - 116, 520, 116);
    set(gun, W - 452, H - 240, 452, 128);
    set(wave, W / 2 - 180, H - 82, 360, 70);
    set(toast, W / 2 - 330, 10, 660, 150);
    bake();
  }

  // hallmark toasts: not for the ones a new run starts with
  let toastGun: Gun | null = null;
  const known = new Set<string>();
  let toastT = 0;

  function redraw(p: Pane, sig: string): void {
    if (sig === p.sig) return;
    p.sig = sig;
    paint(p);
  }

  return {
    el,
    tick(dt) {
      if (toastT <= 0) return;
      toastT -= dt;
      if (toastT <= 0) show(toast, false);
    },
    update(game) {
      const cw = el.clientWidth, ch = el.clientHeight;
      if (cw < 2 || ch < 2) return;
      if (cw !== sizedW || ch !== sizedH) { sizedW = cw; sizedH = ch; layout(); }
      if (!sp) return;
      const s = game.s, p = s.player, g = s.gun, st = g.stats, run = s.run, fl = s.floor;

      // floor, rooms, the benches to the next proof
      const rooms = fl.rooms;
      let total = 0, cleared = 0, here = 0;
      for (let i = 0; i < rooms.length; i++) {
        const r = rooms[i]!;
        if (!r.onPath) continue;
        total++;
        if (r.state === "clear") cleared++;
        if (r.id === p.room) here = total;
      }
      v.depth = run.depth; v.rooms = Math.max(1, total); v.cleared = cleared;
      if (here > 0) v.room = here; else if (v.room > v.rooms) v.room = 1;
      v.every = Math.max(1, config.meta.proofEvery); v.next = (run.benches % v.every) + 1;
      redraw(floor, `${v.depth}|${v.room}|${v.rooms}|${v.cleared}|${v.next}|${v.every}`);

      // the wave banner: while a room fights, or once the stair is open
      const room = p.room >= 0 ? rooms[p.room] : undefined;
      v.fighting = !!room && room.state === "active" && room.waves > 0;
      v.stair = fl.stairOpen && !v.fighting;
      if (v.fighting) { v.wave = Math.max(1, Math.min(room!.wave, room!.waves)); v.waves = room!.waves; }
      show(wave, v.fighting || v.stair);
      if (wave.shown) redraw(wave, v.stair ? "stair" : `${v.wave}/${v.waves}`);

      if (run.brass !== v.brass || brass.sig === "?") { v.brass = run.brass; redraw(brass, String(v.brass)); }

      // life pips (armour pips after, in brass), dash chevrons
      v.maxHp = Math.max(0, Math.round(p.maxHp)); v.hp = Math.max(0, Math.ceil(p.hp)); v.armour = Math.max(0, Math.round(p.armour));
      const full = config.player.dashCd * st.dashCdMult;
      v.dash = p.dashCd > 0 && full > 0 ? Math.round((1 - p.dashCd / full) * 12) / 12 : 1;
      redraw(belt, `${v.maxHp}|${v.hp}|${v.armour}|${v.dash}`);

      // the magazine: cartridges, a number, a refill while reloading
      v.mag = st.mag; v.ammo = Math.max(0, Math.floor(g.ammo));
      v.rel = g.reloadT > 0 && st.reload > 0 ? Math.round((1 - g.reloadT / st.reload) * 24) / 24 : -1;
      redraw(ammo, `${v.mag}|${v.ammo}|${v.rel}`);

      // the gun and its eight slots
      let key = "", count = 0;
      for (let i = 0; i < SLOTS.length; i++) { const part = g.parts[SLOTS[i]!]; key += (part ? part.id : "") + ","; if (part) count++; }
      key += g.hallmarks.length ? g.hallmarks[g.hallmarks.length - 1]!.id : "";
      if (key !== gun.sig) {
        const parts: GunParts = {};
        for (let i = 0; i < SLOTS.length; i++) { const part = g.parts[SLOTS[i]!]; parts[SLOTS[i]!] = part ? part.id : null; v.rar[i] = part ? part.rarity : ""; }
        v.parts = parts;
        v.title = g.hallmarks.length ? g.hallmarks[g.hallmarks.length - 1]!.name.toUpperCase() : count === 0 ? "PLAIN PISTOL" : count === 1 ? "1 PART FITTED" : `${count} PARTS FITTED`;
        redraw(gun, key);
      }

      // a toast when a hallmark is struck
      if (g !== toastGun) {
        toastGun = g;
        known.clear();
        for (const h of g.hallmarks) known.add(h.id);
      } else if (g.hallmarks.length) {
        for (const h of g.hallmarks) {
          if (known.has(h.id)) continue;
          known.add(h.id);
          v.toast = h; toastT = config.meta.toastSeconds;
          show(toast, true);
          redraw(toast, h.id + "|" + toastT + "|" + s.tick);
        }
      }
    },
  };
}
