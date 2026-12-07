// The smithy: a dark forge bench with THE GUN on it (gunArt.ts). Click a dotted slot (or a fitted part) and a small
// picker opens beside it with the stamped parts for that slot. The screen is a custom element, <smithy-scene>, so
// its canvas lives across fits: index.ts builds the screen once (screens.ts gives it a constant key) and this file
// keeps itself in step with game.meta every frame. Clicks still go through index.ts's data-action handler
// ("fit" with data-slot + data-id, "clear" with data-slot, "climb").
import { SLOTS, type Game, type Part, type Slot } from "../core/types";
import { config } from "../config";
import { canFit, fitLimit, fittedCount } from "../meta/smith";
import { HALLMARKS, PARTS } from "../sim/gun/parts";
import { ARCHETYPES, createGunArt, drawGunStill, drawPartThumb, hasArt, SLOT_ORDER, type GunArt, type GunParts } from "./gunArt";
import { MAKER_MARK } from "./icons";

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ESC[c] ?? c);
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${s}`;
}

let current: Game | null = null;

/** The smithy's HTML for screens.ts: one element that builds and runs itself. */
export function smithyHtml(game: Game): string {
  current = game;
  if (typeof customElements !== "undefined" && !customElements.get("smithy-scene")) customElements.define("smithy-scene", SmithyScene);
  return `<smithy-scene class="sheet smith sm"></smithy-scene>`;
}

const PICKER_W = 380;
const BY_SLOT = new Map<Slot, Part[]>();
for (const p of PARTS) { const l = BY_SLOT.get(p.slot); if (l) l.push(p); else BY_SLOT.set(p.slot, [p]); }

const KEY_SLOT: Record<string, number> = {};
for (let i = 1; i <= 8; i++) { KEY_SLOT[`Digit${i}`] = i - 1; KEY_SLOT[`Numpad${i}`] = i - 1; }

const RARITY_MARK: Record<string, string> = {
  stock: '<i class="rm rm-stock" title="Stock"></i>',
  tooled: '<i class="rm rm-tooled" title="Tooled"></i>',
  signed: MAKER_MARK,
};

/** HTMLElement where there is a DOM (bun test imports nothing from here, but stay importable without one) */
const Base = (typeof HTMLElement !== "undefined" ? HTMLElement : class {}) as typeof HTMLElement;

class SmithyScene extends Base {
  private game: Game | null = null;
  private art: GunArt | null = null;
  private gun!: HTMLCanvasElement;
  private bg!: HTMLCanvasElement;
  private els!: { hint: HTMLElement; fit: HTMLElement; stats: HTMLElement; tag: HTMLElement; picker: HTMLElement };
  private sig = "";
  private open: Slot | null = null;
  private sel = 0;
  private ro: ResizeObserver | null = null;
  private readonly onKey = (e: KeyboardEvent) => this.key(e);
  private readonly onDocDown = (e: PointerEvent) => {
    if (this.open && !this.els.picker.contains(e.target as Node) && e.target !== this.gun) this.closePicker();
  };

  connectedCallback(): void {
    this.game = current;
    if (new URLSearchParams(location.search).get("gunsheet") === "1") { this.contactSheet(); return; }
    this.innerHTML = `<canvas class="sm-bg"></canvas><canvas class="sm-gun"></canvas>
<header class="sm-head"><h1>The Smithy</h1><p class="sm-hint lede"></p></header>
<div class="sm-fit fitcount"></div>
<div class="sm-tag" hidden></div>
<div class="sm-picker" hidden></div>
<footer class="sm-foot"><div class="sm-stats"></div>
  <button class="btn primary climb" data-action="climb">Climb <kbd>Enter</kbd></button></footer>`;
    const q = <T extends HTMLElement>(s: string) => this.querySelector(s) as T;
    this.bg = q(".sm-bg"); this.gun = q(".sm-gun");
    this.els = { hint: q(".sm-hint"), fit: q(".sm-fit"), stats: q(".sm-stats"), tag: q(".sm-tag"), picker: q(".sm-picker") };
    const art = createGunArt(this.gun);
    this.art = art;
    art.onPick((slot) => this.openPicker(slot));
    art.onHover((slot) => this.showTag(slot));
    art.onFrame(() => { this.sync(); this.follow(); });
    this.ro = new ResizeObserver(() => this.layout());
    this.ro.observe(this);
    this.layout();
    this.sig = "";
    this.sync();
    window.addEventListener("keydown", this.onKey, true);
    document.addEventListener("pointerdown", this.onDocDown, true);
    this.addEventListener("click", (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>("[data-action=fit], [data-action=clear]");
      if (t && !(t as HTMLButtonElement).disabled) queueMicrotask(() => this.closePicker());
    });
  }

  disconnectedCallback(): void {
    this.art?.dispose(); this.art = null;
    this.ro?.disconnect(); this.ro = null;
    window.removeEventListener("keydown", this.onKey, true);
    document.removeEventListener("pointerdown", this.onDocDown, true);
  }

  // ───────────── layout and the forge behind the gun ─────────────

  /** the gun's frame: the whole stage, or its left part while the picker is open on the right */
  private frame(): { x: number; y: number; w: number; h: number } {
    const w = this.clientWidth, h = this.clientHeight;
    const top = Math.min(92, h * 0.12), bottom = Math.min(92, h * 0.13);
    const right = this.open ? Math.min(w * 0.4, PICKER_W + 70) : 0;
    return { x: w * 0.03, y: top, w: w * 0.94 - right, h: h - top - bottom };
  }

  private layout(): void {
    if (!this.art) return;
    const w = this.clientWidth, h = this.clientHeight;
    this.art.setFrame(this.frame(), true);
    this.drawForge(w, h, this.art.groundY());
  }

  private drawForge(w: number, h: number, ground: number): void {
    const dpr = Math.min(devicePixelRatio || 1, 2), c = this.bg.getContext("2d")!;
    this.bg.width = Math.round(w * dpr); this.bg.height = Math.round(h * dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const P = config.render.palette;
    // the soot wall: planks in two close bands, ink seams
    c.fillStyle = "#1c1a17"; c.fillRect(0, 0, w, h);
    for (let x = -20, i = 0; x < w; x += 86, i++) {
      c.fillStyle = i % 2 ? "#1f1c19" : "#1a1815"; c.fillRect(x, 0, 86, ground);
      c.fillStyle = "#121110"; c.fillRect(x, 0, 3, ground);
    }
    // the forge light: hard bands, warmest behind the gun
    const cx = w * 0.5, cy = ground - (ground - 60) * 0.45;
    const bands = ["#211c17", "#26201a", "#2c241b", "#32291d"];
    for (let i = 0; i < bands.length; i++) {
      const r = Math.max(w, h) * (0.6 - i * 0.12);
      c.fillStyle = bands[i]!;
      c.beginPath(); c.ellipse(cx, cy, r, r * 0.6, 0, 0, Math.PI * 2); c.fill();
    }
    const inked = (path: (k: CanvasRenderingContext2D) => void, base: string, shade: string, d = 5) => {
      c.beginPath(); path(c); c.lineWidth = 5; c.strokeStyle = P.ink; c.stroke(); c.fillStyle = shade; c.fill();
      c.save(); c.clip(); c.translate(-d, -d); c.beginPath(); path(c); c.fillStyle = base; c.fill(); c.restore();
    };
    // the hearth, at the right: a brick mouth, a bed of coals, its own glow
    if (w > 760) {
      const hw = Math.min(250, w * 0.2), hx = w - hw - Math.max(40, w * 0.04), hh = hw * 0.62, hy = ground - hh;
      for (let i = 0; i < 3; i++) {
        c.fillStyle = ["#2a2119", "#33271b", "#3d2e1e"][i]!;
        c.beginPath(); c.ellipse(hx + hw / 2, ground - hh * 0.35, hw * (1.05 - i * 0.22), hh * (1.25 - i * 0.28), 0, 0, Math.PI * 2); c.fill();
      }
      inked((k) => { k.moveTo(hx - 18, ground); k.lineTo(hx - 18, hy - 26); k.lineTo(hx + hw + 18, hy - 26); k.lineTo(hx + hw + 18, ground); k.closePath(); }, "#3a3029", "#2c241f", 6);
      c.strokeStyle = "#1d1814"; c.lineWidth = 2;
      for (let y = hy - 14, r = 0; y < ground; y += 13, r++) {
        c.beginPath(); c.moveTo(hx - 16, y); c.lineTo(hx + hw + 16, y); c.stroke();
        for (let x = hx - 16 + (r % 2 ? 20 : 0); x < hx + hw + 16; x += 40) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 13); c.stroke(); }
      }
      c.fillStyle = "#0f0c0a";
      c.beginPath(); c.moveTo(hx, ground); c.lineTo(hx, hy + hh * 0.4); c.quadraticCurveTo(hx + hw / 2, hy - hh * 0.25, hx + hw, hy + hh * 0.4); c.lineTo(hx + hw, ground); c.closePath(); c.fill();
      c.lineWidth = 5; c.strokeStyle = P.ink; c.stroke();
      for (let i = 0; i < 22; i++) {
        const x = hx + 12 + ((i * 53) % (hw - 24)), y = ground - 6 - ((i * 29) % 18);
        c.fillStyle = i % 5 === 0 ? P.brassLight : i % 3 === 0 ? P.brass : i % 2 ? "#6d3016" : "#3a1c0e";
        c.beginPath(); c.ellipse(x, y, 6 + (i % 3) * 2, 3.5 + (i % 2) * 2, 0, 0, Math.PI * 2); c.fill();
      }
    }
    // tools on the wall, left: a hammer, tongs
    if (w > 900) {
      const tx = w * 0.07, ty = Math.max(150, ground * 0.3);
      const peg = (x: number) => { c.fillStyle = "#0f0e0d"; c.beginPath(); c.ellipse(x, ty - 18, 4, 4, 0, 0, Math.PI * 2); c.fill(); };
      inked((k) => k.roundRect(tx - 6, ty, 12, 150, 4), "#3a332b", "#2a2520");
      inked((k) => k.roundRect(tx - 34, ty - 8, 68, 30, 5), "#3a3f48", "#2c3038");
      inked((k) => { k.moveTo(tx + 60, ty - 10); k.lineTo(tx + 70, ty - 10); k.lineTo(tx + 82, ty + 150); k.lineTo(tx + 74, ty + 152); k.closePath(); }, "#3a3f48", "#2c3038", 3);
      inked((k) => { k.moveTo(tx + 94, ty - 10); k.lineTo(tx + 84, ty - 10); k.lineTo(tx + 72, ty + 150); k.lineTo(tx + 80, ty + 152); k.closePath(); }, "#3a3f48", "#2c3038", 3);
      peg(tx); peg(tx + 77);
    }
    // the bench: a lit top edge, an ink lip, the front face in planks
    c.fillStyle = "#4b3926"; c.fillRect(0, ground - 4, w, 18);
    c.fillStyle = "#5c4630"; c.fillRect(0, ground - 4, w, 7);
    c.fillStyle = P.ink; c.fillRect(0, ground - 7, w, 4); c.fillRect(0, ground + 14, w, 4);
    c.fillStyle = "#2b2016"; c.fillRect(0, ground + 18, w, h - ground);
    c.fillStyle = "#231a12"; c.fillRect(0, ground + 18, w, 14);
    c.fillStyle = "#16100b";
    for (let x = 60; x < w; x += 210) c.fillRect(x, ground + 18, 3, h - ground);
    for (let y = ground + 70; y < h; y += 52) c.fillRect(0, y, w, 2);
  }

  // ───────────── keeping in step with the save ─────────────

  private sync(): void {
    const g = this.game, art = this.art;
    if (!g || !art) return;
    const m = g.meta;
    const sig = `${m.stamped.join(",")}|${SLOTS.map((s) => m.fitted[s] ?? "").join(",")}|${m.fitCap}|${m.stats.runs}|${m.hallmarks.length}`;
    if (sig === this.sig) return;
    this.sig = sig;

    const parts: GunParts = {};
    for (const s of SLOTS) parts[s] = m.fitted[s] ?? null;
    art.setGun(parts);
    const limit = fitLimit(m), count = fittedCount(m), full = count >= limit;
    const none = m.stamped.length === 0;
    if (none) art.setFittable(SLOTS, "faint");
    else art.setFittable(SLOTS.filter((s) => !m.fitted[s] && !full && this.stampedFor(s).length > 0), "live");

    const every = ordinal(config.meta.proofEvery);
    this.els.hint.innerHTML = none
      ? `Nothing stamped yet. A <b>proof bench</b>, every ${every} bench of a climb, stamps the part you take there for good. Stamped parts are fitted here.`
      : full
        ? `The limit is reached: <b>${count} of ${limit}</b> fitted. Take a part off to fit another.`
        : `Click a <b>dotted slot</b> to fit a stamped part. Fitted parts are never offered on that climb.`;
    let pips = "";
    for (let i = 0; i < limit; i++) pips += `<i class="${i < count ? "on" : ""}"></i>`;
    this.els.fit.className = `sm-fit fitcount${full ? " full" : ""}`;
    this.els.fit.innerHTML = `<span class="pips">${pips}</span><span><b>${count}</b> of <b>${limit}</b> fitted</span><span class="sub">${m.stamped.length} of ${PARTS.length} stamped</span>`;

    const st = m.stats;
    const marks = m.hallmarks.map((h) => esc(HALLMARKS.find((x) => x.id === h)?.name ?? h)).join(", ");
    this.els.stats.innerHTML = `<span><b>${st.runs}</b> climbs</span><span>best floor <b>${st.bestDepth}</b></span><span><b>${st.kills}</b> kills</span><span><b>${st.benches}</b> benches</span><span>hallmarks: ${marks ? `<b>${marks}</b>` : "none struck"}</span>`;
    if (this.open) this.renderPicker();
  }

  /** keep the picker's pointer on its slot while the gun eases aside */
  private follow(): void {
    if (!this.open || !this.art) return;
    const pk = this.els.picker, h = this.clientHeight, w = this.clientWidth;
    const a = this.art.anchor(this.open);
    const ph = pk.offsetHeight;
    const x = w - PICKER_W - 28;
    const y = Math.max(16, Math.min(h - ph - 96, a.y - ph * 0.35));
    pk.style.left = `${Math.round(x)}px`; pk.style.top = `${Math.round(y)}px`;
    const arrow = pk.querySelector<HTMLElement>(".pk-arrow");
    if (arrow) {
      const len = Math.max(0, x - a.x - 18);
      arrow.style.top = `${Math.round(Math.max(14, Math.min(ph - 14, a.y - y)))}px`;
      arrow.style.width = `${Math.round(len)}px`;
    }
  }

  private stampedFor(slot: Slot): Part[] {
    const m = this.game!.meta;
    return (BY_SLOT.get(slot) ?? []).filter((p) => m.stamped.includes(p.id));
  }

  // ───────────── the hover tag ─────────────

  private showTag(slot: Slot | null): void {
    const tag = this.els.tag, g = this.game;
    if (!slot || !g || this.open) { tag.hidden = true; return; }
    const m = g.meta, id = m.fitted[slot];
    const p = id ? PARTS.find((x) => x.id === id) : undefined;
    const n = this.stampedFor(slot).length;
    const full = fittedCount(m) >= fitLimit(m);
    const note = p ? "click to change" : n === 0 ? "nothing stamped" : full ? "limit reached" : `${n} to fit`;
    tag.innerHTML = `<span class="k">${SLOTS.indexOf(slot) + 1}</span><b>${cap(slot)}</b> <span class="pn">${p ? esc(p.name) : "plain"}</span><span class="note">${note}</span>`;
    this.place(tag, slot, 16);
    tag.hidden = false;
  }

  /** put a floating element beside a slot: above it when the slot is low, below when it's high */
  private place(el: HTMLElement, slot: Slot, gap: number): void {
    const a = this.art!.anchor(slot);
    const w = this.clientWidth, h = this.clientHeight;
    el.style.left = "0px"; el.style.top = "0px";
    const r = el.getBoundingClientRect();
    const below = a.y < h * 0.45;
    let x = a.x - r.width / 2, y = below ? a.y + gap : a.y - gap - r.height;
    x = Math.max(12, Math.min(w - r.width - 12, x));
    y = Math.max(12, Math.min(h - r.height - 12, y));
    el.style.left = `${Math.round(x)}px`; el.style.top = `${Math.round(y)}px`;
  }

  // ───────────── the picker ─────────────

  private openPicker(slot: Slot): void {
    this.open = slot;
    const m = this.game!.meta;
    const list = this.stampedFor(slot);
    const on = list.findIndex((p) => p.id === m.fitted[slot]);
    this.sel = on >= 0 ? on : 0;
    this.art?.setFocus(slot);
    this.els.tag.hidden = true;
    this.renderPicker();
    this.art?.setFrame(this.frame());
  }

  private closePicker(): void {
    if (!this.open) return;
    this.open = null;
    this.els.picker.hidden = true;
    this.art?.setFocus(null);
    this.art?.setFrame(this.frame());
  }

  private renderPicker(): void {
    const slot = this.open, g = this.game;
    if (!slot || !g) return;
    const m = g.meta;
    const all = BY_SLOT.get(slot) ?? [];
    const stamped = all.filter((p) => m.stamped.includes(p.id));
    const locked = all.filter((p) => !m.stamped.includes(p.id));
    const fittedId = m.fitted[slot];
    const blocked = !fittedId && fittedCount(m) >= fitLimit(m);
    let cards = "";
    stamped.forEach((p, i) => {
      const on = fittedId === p.id;
      const ok = on || canFit(m, slot, p.id);
      cards += `<button class="chip pk-card r-${p.rarity}${on ? " on" : ""}${i === this.sel ? " sel" : ""}" data-action="${on ? "clear" : "fit"}" data-slot="${slot}" data-id="${esc(p.id)}"${ok ? "" : " disabled"} title="${esc(p.does)} ${esc(p.cost)}">
  <canvas class="pk-thumb" data-thumb="${esc(p.id)}"></canvas>
  <span class="pk-text"><span class="pk-name">${esc(p.name)}${RARITY_MARK[p.rarity] ?? ""}</span><span class="pk-does">${esc(p.does)}</span></span>
  <span class="pk-state">${on ? "fitted" : ok ? "" : "full"}</span>
</button>`;
    });
    const plainSel = this.sel === stamped.length;
    cards += `<button class="chip pk-card pk-plain${!fittedId ? " on" : ""}${plainSel ? " sel" : ""}" data-action="clear" data-slot="${slot}"${fittedId ? "" : " disabled"}>
  <canvas class="pk-thumb" data-thumb=""></canvas>
  <span class="pk-text"><span class="pk-name">Plain</span><span class="pk-does">${fittedId ? "Take the part off." : "The pistol's own. Already on."}</span></span>
</button>`;
    let sil = "";
    for (const p of locked) sil += `<canvas class="pk-sil" data-sil="${esc(p.id)}"></canvas>`;
    const lockedRow = locked.length
      ? `<div class="pk-locked">${sil}<span>${locked.length} unstamped</span></div>`
      : `<div class="pk-locked"><span>Every ${slot} part is stamped.</span></div>`;
    const note = !stamped.length
      ? `<p class="pk-note">Nothing stamped for the ${slot} yet. Take one at a proof bench (every ${ordinal(config.meta.proofEvery)}).</p>`
      : blocked ? `<p class="pk-note warn">The limit is reached (${fitLimit(m)} fitted). Take a part off first.</p>` : "";
    const pk = this.els.picker;
    pk.innerHTML = `<i class="pk-arrow"></i><div class="pk-head"><b>${cap(slot)}</b><span>${stamped.length} of ${all.length} stamped</span><button class="pk-x" data-pk="close" title="Close (Esc)">×</button></div>
${note}<div class="pk-cards">${cards}</div>${lockedRow}`;
    pk.hidden = false;
    for (const cv of pk.querySelectorAll<HTMLCanvasElement>("canvas[data-thumb]")) drawPartThumb(cv, slot, cv.dataset.thumb || null);
    for (const cv of pk.querySelectorAll<HTMLCanvasElement>("canvas[data-sil]")) drawPartThumb(cv, slot, cv.dataset.sil!, true);
    pk.querySelector<HTMLElement>("[data-pk=close]")!.onclick = () => this.closePicker();
    this.follow();
  }

  // ───────────── keys: 1–8 / arrows pick a slot; in the picker arrows move, Enter takes, Escape closes ─────────────

  private key(e: KeyboardEvent): void {
    if (!this.isConnected || !this.art || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.target as HTMLElement | null)?.closest?.("input, textarea, select, .lil-gui")) return;
    const n = KEY_SLOT[e.code];
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (n !== undefined) { stop(); const s = SLOTS[n]!; if (this.open === s) this.closePicker(); else this.openPicker(s); return; }
    if (e.code === "ArrowLeft" || e.code === "ArrowRight") {
      stop();
      const i = this.open ? SLOT_ORDER.indexOf(this.open) : -1;
      const d = e.code === "ArrowLeft" ? -1 : 1;
      this.openPicker(SLOT_ORDER[(i < 0 ? (d > 0 ? 0 : SLOT_ORDER.length - 1) : (i + d + SLOT_ORDER.length) % SLOT_ORDER.length)]!);
      return;
    }
    if (!this.open) return;
    const cards = [...this.els.picker.querySelectorAll<HTMLButtonElement>(".pk-card")];
    if (e.code === "ArrowDown" || e.code === "ArrowUp") {
      stop();
      this.sel = (this.sel + (e.code === "ArrowDown" ? 1 : -1) + cards.length) % cards.length;
      cards.forEach((c, i) => c.classList.toggle("sel", i === this.sel));
    } else if (e.code === "Enter" || e.code === "NumpadEnter" || e.code === "Space") {
      stop();
      const c = cards[this.sel];
      if (c && !c.disabled) c.click(); else if (!c || c.disabled) this.closePicker();
    } else if (e.code === "Escape") {
      stop();
      this.closePicker();
    }
  }

  // ───────────── ?gunsheet=1: every part on the gun, to check they all read apart ─────────────

  private contactSheet(): void {
    let html = `<div class="gs"><h1>Gun sheet: every part</h1>`;
    const missing = PARTS.filter((p) => !hasArt(p.id)).map((p) => p.id);
    if (missing.length) html += `<p class="gs-miss">No art: ${missing.map(esc).join(", ")}</p>`;
    html += `<div class="gs-grid">`;
    html += `<figure><canvas data-g=""></canvas><figcaption>plain pistol</figcaption></figure>`;
    html += `<figure><canvas data-g="" data-ghost="1"></canvas><figcaption>all slots dotted</figcaption></figure>`;
    for (const slot of SLOTS) {
      for (const p of BY_SLOT.get(slot) ?? []) html += `<figure><canvas data-g="${esc(p.id)}" data-slot="${slot}"></canvas><figcaption><b>${cap(slot)}</b> ${esc(p.name)} <i>${p.rarity}</i></figcaption></figure>`;
    }
    html += `</div><h1>Archetypes (LOOKS kinds)</h1><div class="gs-grid">`;
    for (const a of ARCHETYPES) html += `<figure><canvas data-g="kind:${a.kind}" data-slot="${a.slot}"></canvas><figcaption><b>${cap(a.slot)}</b> ${a.kind}</figcaption></figure>`;
    html += `</div></div>`;
    this.innerHTML = html;
    for (const cv of this.querySelectorAll<HTMLCanvasElement>("canvas[data-g]")) {
      const slot = cv.dataset.slot as Slot | undefined;
      const parts: GunParts = {};
      if (slot && cv.dataset.g) parts[slot] = cv.dataset.g;
      drawGunStill(cv, parts, cv.dataset.ghost ? { ghosts: SLOTS, fill: true } : { fill: true });
    }
  }
}
