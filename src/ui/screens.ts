// The bench, the death screen and the smithy, as HTML built only when what they show changes.
// Buttons carry data-action (and data-i / data-slot / data-id); index.ts handles every click in one place.
import { SLOTS, type Game, type Offer, type Part, type Slot } from "../core/types";
import { config } from "../config";
import { rerollCost as runRerollCost } from "../meta/offers";
import { canFit, fitLimit, fittedCount } from "../meta/smith";
import { HALLMARKS, PART_BY_ID, PARTS } from "../sim/gun/parts";
import { MAKER_MARK, PROOF_MARK, slotIcon } from "./icons";

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ESC[c] ?? c);
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export function rerollCost(game: Game): number {
  return runRerollCost(game.s.run, game.s.gun);
}

/** A key for what the open screen shows: rebuilt only when it changes. "" = no screen. */
export function screenKey(game: Game): string {
  const run = game.s.run, m = game.meta;
  if (game.screen === "smith") return `smith|${m.stamped.join(",")}|${SLOTS.map((s) => m.fitted[s] ?? "").join(",")}|${m.fitCap}|${m.stats.runs}`;
  if (run.phase === "bench") {
    return `bench|${run.seed}|${run.benches}|${run.rerolls}|${run.offers.map((o) => o.part.id + (o.proof ? "!" : "")).join(",")}|${run.brass >= rerollCost(game) ? 1 : 0}`;
  }
  if (run.phase === "dead") return `dead|${run.seed}|${run.depth}|${run.benches}`;
  return "";
}

export function buildScreen(game: Game): string {
  if (game.screen === "smith") return smithy(game);
  const ph = game.s.run.phase;
  if (ph === "bench") return bench(game);
  if (ph === "dead") return death(game);
  return "";
}

// ───────────────────────── the bench ─────────────────────────

function card(o: Offer, i: number): string {
  const p = o.part;
  const signed = p.rarity === "signed" ? MAKER_MARK : "";
  const rep = o.replaces
    ? `<div class="replaces">replaces <b>${esc(o.replaces.name)}</b></div>`
    : `<div class="replaces empty">fills an empty slot</div>`;
  return `<button class="card r-${p.rarity}${o.proof ? " proof" : ""}" data-action="take" data-i="${i}">
  <div class="card-head"><span class="slot-label">${slotIcon(p.slot)}${cap(p.slot)}</span><kbd>${i + 1}</kbd></div>
  <div class="card-name">${signed}${esc(p.name)}</div>
  <div class="rarity">${cap(p.rarity)}</div>
  <p class="does">${esc(p.does)}</p>
  <p class="cost">${esc(p.cost)}</p>
  ${rep}
</button>`;
}

function bench(game: Game): string {
  const run = game.s.run;
  const offers = run.offers;
  const stamps = offers.some((o) => o.proof);
  const master = run.proof && !stamps;
  const kind = stamps ? "proof" : master ? "master" : "plain";
  let head: string;
  if (stamps) {
    head = `${PROOF_MARK}<div><h1>Proof bench <span class="num">${run.benches}</span></h1>
<p class="lede">The part you take here is <b>stamped</b>: kept for good, even if you fall on the next floor.</p></div>`;
  } else if (master) {
    head = `<div><h1>Master's bench <span class="num">${run.benches}</span></h1>
<p class="lede">Every part on the rack is already stamped. Nothing to stamp this time.</p></div>`;
  } else {
    const left = config.meta.proofEvery - (run.benches % config.meta.proofEvery);
    head = `<div><h1>Bench <span class="num">${run.benches}</span></h1>
<p class="lede">Take one part, or patch up. ${left === 1 ? "The next bench is a proof." : `A proof in ${left} benches.`}</p></div>`;
  }
  let cards = "";
  offers.forEach((o, i) => { cards += card(o, i); });
  for (let i = offers.length; i < 3; i++) {
    cards += `<button class="card gap" data-action="patch"><div class="gap-text">Nothing more on the rack.<br><b>Patch up (+${config.meta.patchUpPips})</b></div></button>`;
  }
  const rc = rerollCost(game);
  const short = run.brass < rc;
  return `<div class="sheet bench ${kind}">
<header class="bench-head">${head}</header>
<div class="cards">${cards}</div>
<footer class="bench-foot">
  <button class="btn" data-action="patch">Patch up <span class="plus">+${config.meta.patchUpPips}</span><kbd>4</kbd></button>
  <button class="btn" data-action="reroll"${short ? " disabled" : ""}>Reroll <span class="price">${rc} brass</span><kbd>5</kbd></button>
  <span class="purse">${brassIcon()}<b>${run.brass}</b> brass</span>
</footer>
</div>`;
}

function brassIcon(): string {
  return '<svg class="brass-ico" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1l5 5-5 5-5-5z"/></svg>';
}

// ───────────────────────── death ─────────────────────────

function death(game: Game): string {
  const s = game.s, run = s.run;
  let carried = "";
  for (const slot of SLOTS) {
    const p = s.gun.parts[slot];
    if (p) carried += `<li class="r-${p.rarity}">${slotIcon(slot)}<span>${esc(p.name)}</span></li>`;
  }
  let stamped = "";
  for (const id of run.stamped) {
    const p = PART_BY_ID[id];
    if (p) stamped += `<li class="stamped">${slotIcon(p.slot)}<span>${esc(p.name)}</span></li>`;
  }
  const mins = Math.floor(run.time / 60), secs = Math.floor(run.time % 60);
  return `<div class="sheet death">
<header><h1>Fallen on floor ${run.depth}</h1><p class="lede">The soot takes the gun. The smithy keeps what was stamped.</p></header>
<dl class="figures">
  <div><dt>Floor</dt><dd>${run.depth}</dd></div>
  <div><dt>Kills</dt><dd>${run.kills}</dd></div>
  <div><dt>Benches</dt><dd>${run.benches}</dd></div>
  <div><dt>Brass</dt><dd>${run.brass}</dd></div>
  ${run.time > 0 ? `<div><dt>Time</dt><dd>${mins}:${secs < 10 ? "0" : ""}${secs}</dd></div>` : ""}
</dl>
<div class="cols">
  <section><h2>Parts carried</h2>${carried ? `<ul class="partlist">${carried}</ul>` : `<p class="none">The plain pistol.</p>`}</section>
  <section><h2>Stamped this run</h2>${stamped ? `<ul class="partlist">${stamped}</ul>` : `<p class="none">Nothing stamped. Every ${ordinal(config.meta.proofEvery)} bench is a proof.</p>`}</section>
</div>
<footer><button class="btn primary" data-action="smith">To the smithy <kbd>Enter</kbd></button></footer>
</div>`;
}

function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${s}`;
}

// ───────────────────────── the smithy ─────────────────────────

function smithy(game: Game): string {
  const m = game.meta;
  const limit = fitLimit(m), count = fittedCount(m);
  const full = count >= limit;

  let block = "";
  for (const slot of SLOTS) {
    const id = m.fitted[slot];
    const p = id ? PART_BY_ID[id] : undefined;
    block += p
      ? `<button class="bslot fitted r-${p.rarity}" data-action="clear" data-slot="${slot}" title="Take it off">${slotIcon(slot)}<span class="bs-slot">${cap(slot)}</span><span class="bs-part">${esc(p.name)}</span><span class="x">×</span></button>`
      : `<div class="bslot">${slotIcon(slot)}<span class="bs-slot">${cap(slot)}</span><span class="bs-part plain">plain</span></div>`;
  }

  const bySlot = new Map<Slot, Part[]>();
  for (const p of PARTS) {
    const list = bySlot.get(p.slot);
    if (list) list.push(p); else bySlot.set(p.slot, [p]);
  }
  let rack = "";
  for (const slot of SLOTS) {
    const all = bySlot.get(slot) ?? [];
    let chips = "", unstamped = 0;
    for (const p of all) {
      if (!m.stamped.includes(p.id)) { unstamped++; continue; }
      const on = m.fitted[slot] === p.id;
      const ok = on || canFit(m, slot, p.id);
      chips += `<button class="chip r-${p.rarity}${on ? " on" : ""}" data-action="${on ? "clear" : "fit"}" data-slot="${slot}" data-id="${esc(p.id)}"${ok ? "" : " disabled"} title="${esc(p.does)} ${esc(p.cost)}">${p.rarity === "signed" ? MAKER_MARK : ""}${esc(p.name)}</button>`;
    }
    let blanks = "";
    for (let i = 0; i < Math.min(unstamped, 6); i++) blanks += '<span class="blank"></span>';
    rack += `<div class="rack-row"><div class="rack-slot">${slotIcon(slot)}${cap(slot)}</div><div class="rack-parts">${chips}${blanks}${unstamped ? `<span class="count">${unstamped} unstamped</span>` : ""}${!all.length ? '<span class="count">none known</span>' : ""}</div></div>`;
  }

  let marks = "";
  for (const h of m.hallmarks) {
    const hm = HALLMARKS.find((x) => x.id === h);
    marks += `<li>${esc(hm ? hm.name : h)}</li>`;
  }
  const st = m.stats;
  const first = st.runs === 0 && m.stamped.length === 0;
  const hint = first
    ? `Nothing stamped yet. The part you take at every ${ordinal(config.meta.proofEvery)} bench is kept for good, and can be fitted here.`
    : full
      ? "The limit is reached. Take a part off to fit another."
      : m.stamped.length ? "Click a stamped part to fit it. Fitted parts are never offered on that climb." : "Nothing stamped yet.";

  return `<div class="sheet smith">
<header class="smith-head"><div><h1>The Smithy</h1><p class="lede">${hint}</p></div>
  <div class="fitcount${full ? " full" : ""}"><b>${count}</b> of <b>${limit}</b> fitted</div></header>
<div class="smith-grid">
  <section class="block"><h2>The pistol</h2>${block}</section>
  <section class="rack"><h2>The rack <span class="sub">${m.stamped.length} of ${PARTS.length} stamped</span></h2>${rack}</section>
  <section class="ledger"><h2>The ledger</h2>
    <dl class="figures small">
      <div><dt>Climbs</dt><dd>${st.runs}</dd></div>
      <div><dt>Best floor</dt><dd>${st.bestDepth}</dd></div>
      <div><dt>Kills</dt><dd>${st.kills}</dd></div>
      <div><dt>Benches</dt><dd>${st.benches}</dd></div>
    </dl>
    <h3>Hallmarks struck</h3>${marks ? `<ul class="marks">${marks}</ul>` : '<p class="none">None yet.</p>'}
  </section>
</div>
<footer><button class="btn primary climb" data-action="climb">Climb <kbd>Enter</kbd></button></footer>
</div>`;
}
