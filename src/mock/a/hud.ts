// Style mock A: the in-run HUD. Nothing is a panel: charms on a cord, a tool roll, a pouch, a chalked route.
import { P, blob, cel, dashed, ell, inside, letter, lump, poly, rng, star, taper, wrect, type Ctx, type Pt } from "./ink";
import { miniPistol, type SlotId } from "./gun";

export function heartPath(s: number): Path2D {
  const p = new Path2D();
  p.moveTo(0, s * 0.95);
  p.bezierCurveTo(-s * 1.5, -s * 0.1, -s * 0.85, -s * 1.15, 0, -s * 0.38);
  p.bezierCurveTo(s * 0.95, -s * 1.2, s * 1.45, 0, 0, s * 0.95);
  p.closePath();
  return p;
}

/** Tiny pictograms for the eight slots, drawn with the brush pen. */
export function slotIcon(c: Ctx, id: SlotId, s: number, col: string): void {
  const k = s / 10;
  c.save(); c.scale(k, k);
  switch (id) {
    case "barrel": taper(c, [[-9, 2], [9, -2]], 6, col, 0.5); taper(c, [[-9, -3], [8, -6]], 2.4, col); break;
    case "action": c.strokeStyle = col; c.lineWidth = 2.6; c.stroke(ell(0, 0, 6, 6)); for (let i = 0; i < 6; i++) { const a = i * 1.047; taper(c, [[Math.cos(a) * 5, Math.sin(a) * 5], [Math.cos(a) * 10, Math.sin(a) * 10]], 3.4, col); } break;
    case "magazine": c.fillStyle = col; c.fill(poly([[-5, -8], [4, -8], [7, 8], [-2, 8]])); break;
    case "round": c.fillStyle = col; c.fill(blob([[-3.5, 8], [-3.5, -3], [0, -9], [3.5, -3], [3.5, 8]])); break;
    case "muzzle": c.fillStyle = col; c.fill(star(0, 0, 3.4, 10, 6, 0.2, 4)); break;
    case "sight": c.strokeStyle = col; c.lineWidth = 2.4; c.stroke(ell(0, 0, 6.5, 6.5)); taper(c, [[-10, 0], [10, 0]], 2.4, col); taper(c, [[0, -10], [0, 10]], 2.4, col); break;
    case "grip": c.fillStyle = col; c.fill(blob([[-6, -8], [5, -7], [3, 2], [7, 8], [-3, 9], [-7, 2]])); break;
    case "charm": c.fillStyle = col; c.fill(star(0, 1, 4, 9, 4, 0.78, 9)); taper(c, [[0, -10], [0, -5]], 2, col); break;
  }
  c.restore();
}

export const SLOTS: SlotId[] = ["barrel", "action", "magazine", "round", "muzzle", "sight", "grip", "charm"];

/** Outlined, hand-lettered caption that sits straight on the painting. */
export function caption(c: Ctx, text: string, x: number, y: number, size: number, fill = P.cream, align: "left" | "center" | "right" = "left", seed = 1): number {
  return letter(c, text, x, y, size, { fill, ink: P.ink, sw: Math.max(2, size * 0.14), align, seed });
}

function hearts(c: Ctx, t: number): void {
  // A cord of enamel hearts, pinned to the corner.
  const n = 6, full = 5, x0 = 78, y0 = 50;
  const cord: Pt[] = [];
  for (let i = 0; i <= 12; i++) { const u = i / 12; cord.push([36 + u * 290, 34 + Math.sin(u * Math.PI) * 9 + Math.sin(t * 1.4 + u * 5) * 0.8]); }
  taper(c, cord, 7, P.ink, 0.5); taper(c, cord, 3.6, "#ffe3b0", 0.5);
  cel(c, lump(36, 34, 7, 7, 2), { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: 1.8, sd: 2.4, rd: 1.4 });
  for (let i = 0; i < n; i++) {
    const hx = x0 + i * 44, sway = Math.sin(t * 1.8 + i * 0.9) * 0.09;
    const top = 34 + Math.sin(((hx - 36) / 290) * Math.PI) * 9;
    c.save(); c.translate(hx, top); c.rotate(sway);
    taper(c, [[0, 0], [0, 14]], 3.4, P.ink, 0.5);
    c.translate(0, y0 - 20);
    const beat = i === full - 1 ? 1 + Math.max(0, Math.sin(t * 5)) * 0.08 : 1;
    c.scale(beat, beat);
    const h = heartPath(16);
    if (i < full) {
      cel(c, h, { base: P.heart, shade: P.heartShade, rim: "#ffc2cc", lw: 2.2, sd: 5, rd: 2 });
      c.fillStyle = "#fff"; c.fill(ell(-7, -6, 3.6, 2.2, -0.6)); c.fill(ell(-10.5, -1, 1.3, 1.3));
    } else {
      c.fillStyle = "rgba(43,26,58,0.45)"; c.fill(h);
      dashed(c, h, P.cream, 2.2, 0, [0.1, 5.5]);
    }
    c.restore();
  }
}

function dash(c: Ctx, t: number): void {
  // A winged-boot token; the sunflower ring is the cooldown.
  const x = 372, y = 44, ready = (t * 0.25) % 1;
  c.save(); c.translate(x, y);
  cel(c, lump(0, 0, 25, 25, 5, 0.03, 12), { base: "#0c6f86", shade: "#084a66", lw: 2.4, sd: 6 });
  c.lineCap = "round"; c.strokeStyle = "rgba(255,243,214,0.25)"; c.lineWidth = 5; c.stroke(ell(0, 0, 19, 19));
  c.strokeStyle = P.sun; c.beginPath(); c.arc(0, 0, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, ready * 1.3)); c.stroke();
  // Boot with a wing.
  c.fillStyle = P.cream; c.fill(blob([[-6, -9], [1, -9], [2, 1], [10, 4], [10, 9], [-7, 9]]));
  for (let i = 0; i < 3; i++) taper(c, [[-5, -3 + i * 4], [-12, -8 + i * 4], [-16, -7 + i * 4]], 4, P.sunPale, 0.35);
  c.restore();
  caption(c, "dash", x + 32, y + 2, 19, P.cream, "left", 3);
  keycap(c, x + 33, y + 9, "space");
}

export function keycap(c: Ctx, x: number, y: number, text: string): void {
  c.save();
  c.font = "700 11px sans-serif";
  const w = Math.max(20, text.length * 7.4 + 12);
  cel(c, wrect(x, y, w, 17, 5, text.length, 0.6), { base: P.cream, shade: P.paperShade, lw: 1.6, sd: 2.4 });
  letter(c, text, x + w / 2, y + 12.6, 11, { align: "center", fill: P.ink, wob: 0.5, round: 0.03 });
  c.restore();
}

function pouch(c: Ctx, t: number, W: number): void {
  const x = W - 72, y = 72;
  c.save(); c.translate(x, y); c.rotate(Math.sin(t * 1.2) * 0.03);
  for (const [cx, cy, s] of [[-28, 18, 1], [-18, 22, 2], [24, 20, 3]] as [number, number, number][]) cel(c, ell(cx, cy, 8, 5), { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: 1.6, sd: 2, rd: 1.2 });
  const bag = blob([[-22, 22], [-27, 4], [-18, -12], [-9, -18], [9, -18], [18, -12], [27, 4], [22, 22], [0, 27]]);
  cel(c, bag, { base: "#c9793a", shade: "#8a4630", rim: "#ffc48a", lw: 2.4, sd: 8, rd: 2.4 });
  cel(c, blob([[-13, -18], [-17, -30], [-6, -26], [0, -31], [7, -26], [17, -30], [13, -18]]), { base: "#c9793a", shade: "#8a4630", lw: 2.2, sd: 4 });
  taper(c, [[-14, -18], [0, -15], [14, -18]], 4.4, P.tangerineDeep, 0.5);
  c.fillStyle = P.brass; c.fill(star(0, 5, 4.4, 10.5, 5, -0.3, 2));
  c.restore();
  caption(c, "37", x - 44, y + 20, 40, P.sun, "right", 2);
  caption(c, "brass", x - 44, y + 40, 15, P.cream, "right", 5);
}

function route(c: Ctx, t: number, W: number): void {
  // The climb, chalked as a rope with knots: floor, bench, floor, bench, boss floor, proof bench.
  const cx = W / 2, y = 44, step = 62;
  const nodes = ["1", "bench", "2", "bench", "3", "proof"];
  const x0 = cx - (step * (nodes.length - 1)) / 2;
  const rope: Pt[] = nodes.map((_, i) => [x0 + i * step, y + Math.sin(i * 1.7) * 3] as Pt);
  taper(c, [[x0 - 26, y + 2], ...rope, [x0 + step * 5 + 26, y - 1]], 8, P.ink, 0.5);
  taper(c, [[x0 - 24, y + 2], ...rope, [x0 + step * 5 + 24, y - 1]], 4, "#ffe3b0", 0.5);
  nodes.forEach((n, i) => {
    const [nx, ny] = rope[i]!;
    c.save(); c.translate(nx, ny);
    if (n === "bench") {
      // A little anvil.
      const an = poly([[-10, -6], [9, -6], [13, -2], [5, -1], [4, 4], [8, 8], [-8, 8], [-4, 4], [-5, -1], [-12, -3]]);
      cel(c, an, { base: "#8a6a9a", shade: "#5a3f74", rim: "#e0c0e0", lw: 1.8, sd: 2.4, rd: 1.2 });
    } else if (n === "proof") {
      c.rotate(Math.sin(t * 2) * 0.1);
      cel(c, star(0, 0, 7.5, 17, 5, -Math.PI / 2, 3), { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: 2, sd: 3, rd: 1.4 });
    } else {
      const here = i === 0;
      const r = here ? 17 + Math.sin(t * 4) * 0.8 : 12;
      cel(c, lump(0, 0, r, r, i + 2, 0.04, 10), here ? { base: P.sun, shade: P.tangerine, rim: "#fffbe0", lw: 2.4, sd: 4, rd: 1.6 } : { base: "#8a6a9a", shade: "#5a3f74", lw: 1.8, sd: 3 });
      letter(c, n, 0, here ? 8 : 6, here ? 22 : 16, { align: "center", fill: here ? P.ink : P.cream });
      if (n === "3") { // boss horns
        taper(c, [[-9, -9], [-15, -17], [-11, -22]], 4.4, P.ink); taper(c, [[9, -9], [15, -17], [11, -22]], 4.4, P.ink);
        taper(c, [[-9, -9], [-14.5, -17], [-11, -21]], 2.2, P.mask); taper(c, [[9, -9], [14.5, -17], [11, -21]], 2.2, P.mask);
      }
    }
    c.restore();
  });
  caption(c, "The Ashpits", cx - 8, y + 44, 21, P.cream, "right", 4);
  caption(c, "floor 1", cx + 8, y + 44, 21, P.sun, "left", 6);
}

function toolRoll(c: Ctx, t: number, H: number): void {
  // Gun readout: a leather tool roll with the pistol, its eight pockets, and the magazine as loops of brass.
  c.save();
  c.translate(34, H - 34); c.rotate(-0.025);
  const w = 418, h = 132;
  const roll = wrect(0, -h, w, h, 14, 5, 2.4);
  c.fillStyle = "rgba(43,26,58,0.35)"; c.fill(wrect(5, -h + 7, w, h, 14, 5, 2.4));
  cel(c, roll, { base: "#9a4f44", shade: "#6e3040", rim: "#e08a6a", lw: 2.6, sd: 7, rd: 2.4 });
  dashed(c, wrect(7, -h + 7, w - 14, h - 14, 10, 6, 2), "#ffd9a0", 1.8, 0, [6, 5]);
  // Strap and buckle.
  cel(c, wrect(w - 34, -h - 5, 20, h + 10, 4, 7, 1), { base: "#6e3040", shade: "#4a1f36", lw: 2, sd: 3 });
  cel(c, wrect(w - 37, -h / 2 - 11, 26, 22, 4, 8, 0.6), { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: 2, sd: 3, rd: 1.6 });
  // The pistol.
  c.save(); c.translate(42, -h + 52); c.scale(2.1, 2.1); c.rotate(-0.06); miniPistol(c, 1.3); c.restore();
  letter(c, "Plain pistol", 30, -h + 104, 16, { fill: "#ffe3b0", seed: 2 });
  // Magazine: eight loops, five live rounds.
  const rounds = 8, live = 5;
  for (let i = 0; i < rounds; i++) {
    const bx = 150 + i * 23, by = -h + 22;
    if (i < live) {
      const b = blob([[bx - 6, by + 34], [bx - 6, by + 10], [bx - 4, by + 3], [bx, by - 2], [bx + 4, by + 3], [bx + 6, by + 10], [bx + 6, by + 34]]);
      cel(c, b, { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: 1.8, sd: 3, rd: 1.5 });
      inside(c, b, () => { c.fillStyle = P.copper; c.fillRect(bx - 8, by - 4, 16, 12); c.fillStyle = "#ffc79a"; c.fillRect(bx - 5, by - 4, 2.4, 12); });
    } else {
      dashed(c, wrect(bx - 6, by, 12, 34, 5, i, 0.5), "rgba(255,227,176,0.6)", 1.8, 0, [0.1, 5]);
    }
    cel(c, wrect(bx - 9, by + 20, 18, 9, 3, i + 20, 0.6), { base: "#6e3040", shade: "#4a1f36", lw: 1.5, sd: 2 });
  }
  letter(c, "5", 340, -h + 50, 34, { fill: P.sun, ink: P.ink, sw: 3, seed: 3 });
  letter(c, "/8", 362, -h + 50, 18, { fill: "#ffe3b0", seed: 4 });
  // Eight pockets: all empty on a fresh run.
  SLOTS.forEach((id, i) => {
    const px = 162 + i * 27.5, py = -h + 92;
    const p = lump(px, py, 11.5, 11.5, i + 3, 0.05, 9);
    c.fillStyle = "#6e3040"; c.fill(p);
    dashed(c, p, "#ffd9a0", 1.6, t * 0.4, [0.1, 5]);
    c.save(); c.translate(px, py); slotIcon(c, id, 6.2, "rgba(255,217,160,0.75)"); c.restore();
  });
  letter(c, "eight empty pockets", 152, -h + 122, 12, { fill: "rgba(255,227,176,0.8)", seed: 9, weight: 700 });
  keycap(c, 296, -h + 110, "R"); letter(c, "reload", 320, -h + 123, 12, { fill: "rgba(255,227,176,0.8)", weight: 700 });
  c.restore();
}

function waveTag(c: Ctx, t: number, W: number, H: number): void {
  c.save();
  c.translate(W - 250, H - 66); c.rotate(0.03 + Math.sin(t * 1.3) * 0.01);
  const tag = poly([[-20, -26], [150, -30], [162, -18], [164, 22], [-8, 26], [-26, 0]]);
  c.fillStyle = "rgba(43,26,58,0.35)"; c.fill(poly([[-16, -20], [154, -24], [166, -12], [168, 28], [-4, 32], [-22, 6]]));
  cel(c, tag, { base: P.paper, shade: P.paperShade, lw: 2.4, sd: 5 });
  c.fillStyle = P.ink; c.fill(ell(-10, 0, 4.6, 4.6));
  taper(c, [[-10, 0], [-30, -10], [-52, -4]], 3, P.tangerineDeep, 0.3);
  letter(c, "wave 2 of 3", 6, -3, 20, { fill: P.ink, seed: 2 });
  c.fillStyle = P.soot; c.fill(lump(16, 14, 7.5, 5.5, 3, 0.2)); c.fillStyle = P.mask; c.fill(poly([[12.5, 9], [19.5, 9], [18.5, 3], [13.5, 3]]));
  letter(c, "11 soot left", 30, 17, 13, { fill: P.inkSoft, seed: 5, weight: 700 });
  c.restore();
}

export function drawHud(c: Ctx, t: number, W: number, H: number): void {
  hearts(c, t);
  dash(c, t);
  route(c, t, W);
  pouch(c, t, W);
  toolRoll(c, t, H);
  waveTag(c, t, W, H);
}
