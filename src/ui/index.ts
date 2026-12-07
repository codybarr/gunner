// The UI: the HUD in play, and the bench, death and smithy screens over it. DOM only; reads the game, and
// changes it only through the Game interface. Writes to the DOM at ≤ config.meta.hudHz, and only on change.
import { SLOTS, type Game, type Slot, type Ui } from "../core/types";
import { config } from "../config";
import { createHud } from "./hud";
import { buildScreen, screenKey } from "./screens";

export function createUi(root: HTMLElement, game: Game): Ui {
  const hud = createHud();
  const layer = document.createElement("div");
  layer.className = "screen";
  root.append(hud.el, layer);

  let acc = Infinity;
  let lastKey: string | null = null;
  let lastMode = "";

  function render(g: Game): void {
    const mode = g.screen === "smith" ? "smith" : g.s.run.phase;
    if (mode !== lastMode) {
      lastMode = mode;
      root.dataset.mode = mode; // CSS hides the HUD at the smithy
    }
    if (g.screen === "run") hud.update(g);
    const key = screenKey(g);
    if (key !== lastKey) {
      lastKey = key;
      layer.innerHTML = key ? buildScreen(g) : "";
      layer.classList.toggle("on", key !== "");
    }
  }

  /** after an action, show its result now rather than at the next tick of the throttle */
  function act(fn: () => void): void {
    fn();
    render(game);
    acc = 0;
  }

  layer.addEventListener("click", (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>("[data-action]");
    if (!t || (t as HTMLButtonElement).disabled) return;
    const slot = t.dataset.slot as Slot | undefined;
    const valid = slot !== undefined && (SLOTS as readonly string[]).includes(slot);
    switch (t.dataset.action) {
      case "take": act(() => game.takeOffer(Number(t.dataset.i))); break;
      case "patch": act(() => game.patchUp()); break;
      case "reroll": act(() => { game.reroll(); }); break;
      case "smith": act(() => game.toSmith()); break;
      case "climb": act(() => game.startRun()); break;
      case "fit": if (valid && t.dataset.id) act(() => { game.fit(slot, t.dataset.id!); }); break;
      case "clear": if (valid) act(() => { game.fit(slot, null); }); break;
    }
  });

  window.addEventListener("keydown", (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.target as HTMLElement | null)?.closest?.("input, textarea, select, .lil-gui")) return;
    const run = game.s.run;
    if (game.screen === "smith") {
      if (e.code === "Enter") { e.preventDefault(); act(() => game.startRun()); }
      return;
    }
    if (run.phase === "bench") {
      const n = e.code === "Digit1" || e.code === "Numpad1" ? 0 : e.code === "Digit2" || e.code === "Numpad2" ? 1
        : e.code === "Digit3" || e.code === "Numpad3" ? 2 : -1;
      if (n >= 0) {
        if (n < run.offers.length) act(() => game.takeOffer(n));
        else act(() => game.patchUp()); // the gap card is a patch up
      } else if (e.code === "Digit4" || e.code === "Numpad4") act(() => game.patchUp());
      else if (e.code === "Digit5" || e.code === "Numpad5") act(() => { game.reroll(); });
    } else if (run.phase === "dead" && e.code === "Enter") {
      e.preventDefault();
      act(() => game.toSmith());
    }
  });

  return {
    update(g, dtReal) {
      hud.tick(dtReal);
      acc += dtReal;
      if (acc < 1 / config.meta.hudHz) return;
      acc = 0;
      render(g);
    },
  };
}
