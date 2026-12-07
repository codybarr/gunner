// The HUD: built once, then each field is written only when its value changes (called at ≤ config.meta.hudHz).
import { SLOTS, type Game, type Gun, type Hallmark } from "../core/types";
import { config } from "../config";
import { esc } from "./screens";
import { slotIcon } from "./icons";

const MAX_ROUNDS_DRAWN = 24;

export interface Hud {
  el: HTMLElement;
  /** read the game, write what changed */
  update(game: Game): void;
  /** advance the toast timer */
  tick(dtReal: number): void;
}

function div(cls: string, parent: HTMLElement, html = ""): HTMLDivElement {
  const d = document.createElement("div");
  d.className = cls;
  if (html) d.innerHTML = html;
  parent.append(d);
  return d;
}

export function createHud(): Hud {
  const el = document.createElement("div");
  el.className = "hud";

  const tl = div("hud-tl", el);
  const pips = div("pips plate", tl);
  const mag = div("mag plate", tl);
  const rounds = div("rounds", mag);
  const magText = div("mag-text", mag);
  const sweep = div("sweep", mag, "<i></i>");
  const sweepFill = sweep.firstElementChild as HTMLElement;
  const dash = div("dash plate", tl, '<span class="lbl">Dash</span><div class="bar"><i></i></div>');
  const dashFill = dash.querySelector("i") as HTMLElement;

  const tr = div("hud-tr", el);
  const brass = div("brass plate", tr,
    '<svg class="brass-ico" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1l5 5-5 5-5-5z"/></svg><b>0</b>');
  const brassNum = brass.querySelector("b") as HTMLElement;
  const floor = div("floor plate", tr);

  const strip = div("strip", el);
  const slotEls: HTMLElement[] = [];
  const slotNames: HTMLElement[] = [];
  for (const slot of SLOTS) {
    const c = div("sslot", strip, `${slotIcon(slot)}<span class="ss-slot">${slot}</span><span class="ss-part">—</span>`);
    slotEls.push(c);
    slotNames.push(c.querySelector(".ss-part") as HTMLElement);
  }

  const toast = div("toast", el);

  // last written values
  let lMaxHp = -1, lHp = -1, lArmour = -1;
  let lMag = -1, lAmmo = -1, lReload = -1, lDash = -1, lBrass = -1, lDepth = -1, lNext = -1, lEvery = -1;
  const lParts: string[] = SLOTS.map(() => "?");
  let toastGun: Gun | null = null;
  const known = new Set<string>();
  let toastT = 0;

  function showToast(h: Hallmark): void {
    toast.innerHTML = `<span class="tk">Hallmark struck</span><b>${esc(h.name)}</b><span class="td">${esc(h.does)}</span>`;
    toast.classList.add("on");
    toastT = config.meta.toastSeconds;
  }

  return {
    el,
    tick(dt) {
      if (toastT <= 0) return;
      toastT -= dt;
      if (toastT <= 0) toast.classList.remove("on");
    },
    update(game) {
      const s = game.s, p = s.player, gun = s.gun, st = gun.stats, run = s.run;

      // life pips (armour pips after, in brass)
      const maxHp = Math.max(0, Math.round(p.maxHp)), hp = Math.max(0, Math.ceil(p.hp)), armour = Math.max(0, Math.round(p.armour));
      if (maxHp !== lMaxHp || armour !== lArmour) {
        lMaxHp = maxHp; lArmour = armour; lHp = -1;
        let h = "";
        for (let i = 0; i < maxHp; i++) h += '<span class="pip"></span>';
        for (let i = 0; i < armour; i++) h += '<span class="pip armour"></span>';
        pips.innerHTML = h;
      }
      if (hp !== lHp) {
        lHp = hp;
        const kids = pips.children;
        for (let i = 0; i < maxHp; i++) kids[i]!.classList.toggle("lost", i >= hp);
        pips.classList.toggle("low", hp <= 1);
      }

      // the magazine: a row of rounds, a number past MAX_ROUNDS_DRAWN, a sweep while reloading
      const m = st.mag;
      if (m !== lMag) {
        lMag = m; lAmmo = -1;
        let h = "";
        if (m > 0 && m <= MAX_ROUNDS_DRAWN) for (let i = 0; i < m; i++) h += '<span class="rd"></span>';
        rounds.innerHTML = h;
        mag.classList.toggle("counted", m > MAX_ROUNDS_DRAWN);
        mag.classList.toggle("nomag", m === 0);
        if (m === 0) magText.textContent = "no magazine";
      }
      const ammo = Math.max(0, Math.floor(gun.ammo));
      if (ammo !== lAmmo) {
        lAmmo = ammo;
        if (m > MAX_ROUNDS_DRAWN) magText.textContent = `${ammo} / ${m}`;
        else if (m > 0) {
          const kids = rounds.children;
          for (let i = 0; i < m; i++) kids[i]!.classList.toggle("spent", i >= ammo);
        }
      }
      const rel = gun.reloadT > 0 && st.reload > 0 ? Math.round((1 - gun.reloadT / st.reload) * 30) / 30 : -1;
      if (rel !== lReload) {
        lReload = rel;
        mag.classList.toggle("reloading", rel >= 0);
        sweepFill.style.transform = `scaleX(${rel < 0 ? 0 : rel})`;
      }

      // dash cooldown
      const full = config.player.dashCd * st.dashCdMult;
      const d = p.dashCd > 0 && full > 0 ? Math.round((1 - p.dashCd / full) * 20) / 20 : 1;
      if (d !== lDash) {
        lDash = d;
        dash.classList.toggle("ready", d >= 1);
        dashFill.style.transform = `scaleX(${d})`;
      }

      if (run.brass !== lBrass) { lBrass = run.brass; brassNum.textContent = String(run.brass); }

      // "Floor 2 · bench 2 of 3 to proof"
      const every = config.meta.proofEvery;
      const next = (run.benches % every) + 1;
      const proofNext = next === every;
      if (run.depth !== lDepth || next !== lNext || every !== lEvery) {
        lDepth = run.depth; lNext = next; lEvery = every;
        floor.innerHTML = proofNext
          ? `Floor ${run.depth} ·&nbsp;<b>next bench is a proof</b>`
          : `Floor ${run.depth} · bench ${next} of ${every} to proof`;
        floor.classList.toggle("proof-next", proofNext);
      }

      // the eight slots
      for (let i = 0; i < SLOTS.length; i++) {
        const part = gun.parts[SLOTS[i]!];
        const key = part ? part.id : "";
        if (key === lParts[i]) continue;
        lParts[i] = key;
        slotNames[i]!.textContent = part ? part.name : "—";
        slotEls[i]!.className = part ? `sslot on r-${part.rarity}` : "sslot";
      }

      // a toast when a hallmark is struck (not for the ones a new run starts with)
      if (gun !== toastGun) {
        toastGun = gun;
        known.clear();
        for (const h of gun.hallmarks) known.add(h.id);
      } else if (gun.hallmarks.length) {
        for (const h of gun.hallmarks) {
          if (known.has(h.id)) continue;
          known.add(h.id);
          showToast(h);
        }
      }
    },
  };
}
