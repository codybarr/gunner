// Inline SVG: one icon per slot, the proof stamp, the maker's mark. Ink strokes, square joins, no fills but flat ones.
import type { Slot } from "../core/types";

const PATHS: Record<Slot, string> = {
  barrel: '<path d="M2 9h15v6H2z"/><path d="M17 10.5h5v3h-5"/><path d="M6 9v6M10 9v6"/>',
  action: '<path d="M3 6h17v5H11l-1.5 7H5l1.5-7H3z"/><path d="M11 11c0 4 2 5 5 5"/><path d="M17 3v3"/>',
  magazine: '<path d="M8 2h8l-1 20H7z"/><path d="M8 7h7.6M7.7 12h7.6M7.4 17h7.6"/>',
  round: '<path d="M8 22V11c0-4.5 4-9 4-9s4 4.5 4 9v11z"/><path d="M8 16h8"/>',
  muzzle: '<path d="M12 2v6M12 16v6M2 12h6M16 12h6M5 5l4 4M15 15l4 4M19 5l-4 4M9 15l-4 4"/>',
  sight: '<circle cx="12" cy="12" r="7"/><path d="M12 1v7M12 16v7M1 12h7M16 12h7"/>',
  grip: '<path d="M6 3h12l-3 18H9z"/><path d="M8.6 8h7M8.2 12.5h6.6M7.8 17h6.2"/>',
  charm: '<path d="M12 2l8 10-8 10-8-10z"/><path d="M12 8l3 4-3 4-3-4z"/>',
};

export function slotIcon(slot: Slot): string {
  return `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${PATHS[slot]}</svg>`;
}

/** The proof mark struck on a proof bench: a hex die with a hammer across it. */
export const PROOF_MARK =
  '<svg class="proof-mark" viewBox="0 0 64 64" aria-hidden="true">' +
  '<path d="M32 3l25 14.5v29L32 61 7 46.5v-29z"/><path d="M32 11l18 10.4v21.2L32 53 14 42.6V21.4z"/>' +
  '<path d="M21 43l18-18M35 19l10 10-5 5-10-10z"/></svg>';

/** A maker's mark for signed cards: a ring and a five-point star. */
export const MAKER_MARK =
  '<svg class="maker-mark" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/>' +
  '<path d="M12 5l2 5.2h5.4l-4.4 3.3 1.7 5.3L12 15.6l-4.7 3.2 1.7-5.3-4.4-3.3H10z"/></svg>';
