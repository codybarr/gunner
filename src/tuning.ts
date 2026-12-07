// The tuning panel: built by walking `config`. Every edit is saved to localStorage under TUNING_KEY.
import GUI from "lil-gui";
import { config, TUNING_KEY } from "./config";

type Obj = Record<string, unknown>;

function merge(into: Obj, from: unknown): void {
  if (!from || typeof from !== "object") return;
  for (const k of Object.keys(into)) {
    const v = (from as Obj)[k], cur = into[k];
    if (v === undefined) continue;
    if (cur && typeof cur === "object") merge(cur as Obj, v);
    else if (typeof cur === typeof v) into[k] = v;
  }
}

/** Apply saved tuning over the defaults. Call before anything reads config. */
export function loadTuning(): void {
  try {
    const raw = localStorage.getItem(TUNING_KEY);
    if (raw) merge(config as unknown as Obj, JSON.parse(raw));
  } catch { /* corrupt: keep defaults */ }
}

function saveTuning(): void {
  try { localStorage.setItem(TUNING_KEY, JSON.stringify(config)); } catch { /* full */ }
}

function addFolder(gui: GUI, obj: Obj, name: string): void {
  const folder = gui.addFolder(name);
  folder.close();
  for (const k of Object.keys(obj)) {
    const v = obj[k];
    if (typeof v === "number" || typeof v === "boolean") folder.add(obj, k).onChange(saveTuning);
    else if (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v)) folder.addColor(obj, k).onChange(saveTuning);
    else if (v && typeof v === "object") {
      const label = typeof (v as Obj).name === "string" ? `${k}: ${(v as Obj).name}` : k;
      addFolder(folder, v as Obj, label);
    }
  }
}

/** Build the panel (` toggles it). */
export function createTuningPanel(): GUI {
  const gui = new GUI({ title: "Tuning  ( ` )", width: 300 });
  for (const k of Object.keys(config)) addFolder(gui, (config as unknown as Obj)[k] as Obj, k);
  gui.add({ reset() { localStorage.removeItem(TUNING_KEY); location.reload(); } }, "reset").name("reset to defaults");
  gui.add({ copy() { void navigator.clipboard?.writeText(JSON.stringify(config, null, 2)); } }, "copy").name("copy JSON");
  gui.close();
  window.addEventListener("keydown", (e) => { if (e.key === "`") gui.show(gui._hidden); });
  return gui;
}
