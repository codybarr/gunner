// STUB (E): a text HUD and unstyled buttons per screen. E builds the real HUD, bench, death screen and smithy.
import { SLOTS, type Game, type Ui } from "../core/types";
import { PART_BY_ID } from "../sim/gun/parts";

const HZ = 15;

export function createUi(root: HTMLElement, game: Game): Ui {
  const hud = document.createElement("div");
  hud.className = "hud";
  const panel = document.createElement("div");
  panel.className = "panel";
  root.append(hud, panel);
  let acc = 1;
  let lastHud = "";
  let lastPanel = "";

  function button(label: string, onClick: () => void): void {
    const b = document.createElement("button");
    b.textContent = label;
    b.addEventListener("click", onClick);
    panel.append(b);
  }

  function buildPanel(): void {
    panel.replaceChildren();
    const s = game.s, run = s.run;
    if (game.screen === "smith") {
      const h = document.createElement("h2");
      h.textContent = `Smithy — fitted ${Object.keys(game.meta.fitted).length} of ${game.meta.fitCap}`;
      panel.append(h);
      for (const id of game.meta.stamped) {
        const part = PART_BY_ID[id];
        if (!part) continue;
        const on = game.meta.fitted[part.slot] === id;
        button(`${on ? "Clear" : "Fit"} ${part.name} (${part.slot})`, () => game.fit(part.slot, on ? null : id));
      }
      button("Climb", () => game.startRun());
    } else if (run.phase === "bench") {
      const h = document.createElement("h2");
      h.textContent = run.proof ? `Proof bench ${run.benches} — the pick is kept for good` : `Bench ${run.benches}`;
      panel.append(h);
      run.offers.forEach((o, i) =>
        button(`${i + 1}. ${o.part.name} [${o.part.slot}, ${o.part.rarity}] ${o.part.does} ${o.part.cost}` +
          (o.replaces ? ` (replaces ${o.replaces.name})` : ""), () => game.takeOffer(i)));
      button("Patch up", () => game.patchUp());
      button("Reroll", () => game.reroll());
    } else if (run.phase === "dead") {
      const h = document.createElement("h2");
      h.textContent = `Dead on floor ${run.depth} — ${run.kills} kills`;
      panel.append(h);
      button("To the smithy", () => game.toSmith());
    }
  }

  return {
    update(g, dtReal) {
      acc += dtReal;
      if (acc < 1 / HZ) return;
      acc = 0;
      const s = g.s, run = s.run, gun = s.gun;
      const panelKey = `${g.screen}|${run.phase}|${run.benches}|${run.rerolls}|${run.offers.length}|${g.meta.stamped.length}|${JSON.stringify(g.meta.fitted)}`;
      if (panelKey !== lastPanel) { lastPanel = panelKey; buildPanel(); }
      let parts = "";
      for (const slot of SLOTS) if (gun.parts[slot]) parts += ` ${slot}:${gun.parts[slot]!.name}`;
      const hudText = g.screen === "run"
        ? `life ${Math.ceil(s.player.hp)}/${s.player.maxHp}  ammo ${gun.reloadT > 0 ? "reloading" : gun.ammo}/${gun.stats.mag}  brass ${run.brass}  floor ${run.depth}  kills ${run.kills}${parts}`
        : "";
      if (hudText !== lastHud) { lastHud = hudText; hud.textContent = hudText; }
    },
  };
}
