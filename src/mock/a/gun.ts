// Style mock A: the gun, drawn side-on. Local units: grip/frame junction at the origin, barrel to +x.
import { P, blob, cel, dashed, ell, inside, jitter, lump, poly, rng, star, taper, wrect, type Ctx, type Pt } from "./ink";

export type SlotId = "barrel" | "action" | "magazine" | "round" | "muzzle" | "sight" | "grip" | "charm";

/** Where a label's leader line should touch each slot, in gun units. */
export const SLOT_ANCHOR: Record<SlotId, Pt> = {
  barrel: [222, -80], action: [-76, -64], magazine: [186, 92], round: [284, 31],
  muzzle: [300, -76], sight: [70, -100], grip: [-76, 78], charm: [-124, 150],
};

export interface GunOpts { drum?: boolean; coil?: boolean; slots?: boolean; hot?: SlotId | null; lw?: number }

function slotOutline(id: SlotId): Path2D {
  switch (id) {
    case "barrel": return wrect(62, -80, 176, 62, 12, 3, 2);
    case "action": return wrect(-76, -100, 60, 70, 16, 4, 2);
    case "sight": return wrect(70, -116, 76, 32, 9, 5, 1.5);
    case "round": return blob([[222, 19], [258, 19], [272, 24], [282, 31], [272, 38], [258, 43], [222, 43], [218, 31]]);
    case "grip": return blob([[-40, -4], [26, 4], [16, 60], [4, 136], [-10, 148], [-74, 144], [-86, 128], [-72, 70], [-56, 18]]);
    case "charm": return lump(-102, 150, 19, 21, 6, 0.08);
    case "magazine": return lump(150, 54, 54, 54, 7, 0.03);
    case "muzzle": return wrect(240, -80, 112, 66, 14, 8, 2);
  }
}

export function gunSlotPath(id: SlotId): Path2D { return slotOutline(id); }

export function drawGun(c: Ctx, t: number, o: GunOpts = {}): void {
  const lw = o.lw ?? 2.6;
  const ink = P.ink;

  // Lanyard ring and cord for the charm slot.
  c.lineCap = "round";
  c.strokeStyle = ink; c.lineWidth = lw * 2.6;
  c.beginPath(); c.arc(-40, 150, 8, 0, Math.PI * 2); c.stroke();
  c.strokeStyle = P.brass; c.lineWidth = lw * 1.1;
  c.beginPath(); c.arc(-40, 150, 8, 0, Math.PI * 2); c.stroke();
  taper(c, [[-48, 150], [-64, 156], [-84, 151]], lw * 1.6, P.tangerineDeep, 0.3);

  // Plain magazine floorplate.
  cel(c, poly(jitter([[-70, 138], [-8, 142], [-6, 153], [-72, 150]], 0.8, 2)), { base: P.steel, shade: P.steelShade, lw, sd: 4 });

  // Grip: walnut, chequered.
  const grip = blob([[-36, -8], [22, 0], [14, 44], [3, 92], [-1, 132], [-12, 142], [-68, 138], [-79, 126], [-66, 70], [-50, 18]]);
  cel(c, grip, { base: P.wood, shade: P.woodShade, rim: P.woodHi, lw, sd: 12, rd: 4 });
  inside(c, grip, () => {
    c.strokeStyle = "rgba(90,44,46,0.55)"; c.lineWidth = 1.4;
    for (let i = -8; i < 14; i++) {
      c.beginPath(); c.moveTo(-90 + i * 12, 40); c.lineTo(-30 + i * 12, 130); c.stroke();
      c.beginPath(); c.moveTo(-30 + i * 12, 40); c.lineTo(-90 + i * 12, 130); c.stroke();
    }
    c.fillStyle = P.wood; c.fill(wrect(-80, 28, 110, 14, 4, 9, 1));
    c.fillStyle = P.woodShade; c.fill(wrect(-90, 126, 110, 20, 4, 9, 1));
  });
  cel(c, lump(-28, 84, 7, 7, 3), { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: lw * 0.7, sd: 2, rd: 1.5 });
  taper(c, [[-32, 81], [-24, 87]], 2.4, ink);

  // Trigger guard and trigger.
  const guard = new Path2D();
  guard.moveTo(26, 4); guard.bezierCurveTo(24, 52, 40, 58, 66, 57); guard.bezierCurveTo(92, 56, 100, 40, 102, 4);
  c.lineCap = "butt";
  c.strokeStyle = ink; c.lineWidth = 15; c.stroke(guard);
  c.strokeStyle = P.brassShade; c.lineWidth = 9.5; c.stroke(guard);
  c.save(); c.translate(-1.6, -1.8); c.strokeStyle = P.brass; c.lineWidth = 6; c.stroke(guard); c.restore();
  cel(c, blob([[50, 4], [60, 4], [58, 26], [50, 40], [45, 36], [51, 22]]), { base: P.steelShade, lw: lw * 0.8 });

  // Hammer.
  cel(c, poly(jitter([[-48, -62], [-66, -84], [-52, -96], [-34, -70]], 0.8, 5)), { base: P.steel, shade: P.steelShade, rim: P.steelHi, lw, sd: 4 });

  // Frame: brass.
  const frame = poly(jitter([[-40, -28], [192, -28], [198, -14], [174, 6], [104, 8], [30, 7], [8, 12], [-34, 6], [-46, -10]], 0.9, 11));
  cel(c, frame, { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw, sd: 9, rd: 3 });
  inside(c, frame, () => {
    c.fillStyle = P.brassHi; c.fill(poly([[-20, -20], [60, -20], [56, -14], [-22, -14]])); c.fill(poly([[70, -20], [84, -20], [80, -14], [66, -14]]));
    c.fillStyle = "#fffbe0"; c.fill(poly([[-8, -19], [26, -19], [24, -16], [-10, -16]]));
  });
  for (const [sx, sy] of [[-18, -6], [150, -10]] as Pt[]) {
    cel(c, lump(sx, sy, 4.5, 4.5, sx), { base: P.brassShade, lw: lw * 0.6 });
    taper(c, [[sx - 3, sy + 2], [sx + 3, sy - 2]], 2, ink);
  }
  // A maker's star, hand-stamped.
  c.fillStyle = P.brassShade; c.fill(star(120, -10, 3, 8, 5, -0.3, 2));

  // Slide: blued steel.
  const slide = poly(jitter([[-44, -66], [-36, -72], [60, -74], [224, -72], [234, -62], [234, -32], [226, -26], [-34, -26], [-46, -36]], 0.9, 17));
  cel(c, slide, { base: P.steel, shade: P.steelShade, rim: P.steelHi, lw, sd: 11, rd: 3 });
  inside(c, slide, () => {
    c.fillStyle = P.steelHi;
    c.fill(poly([[-10, -64], [78, -66], [72, -60], [-14, -58]]));
    c.fill(poly([[90, -66], [112, -66], [106, -60], [84, -60]]));
    c.fillStyle = "rgba(255,255,255,0.9)"; c.fill(poly([[0, -64], [40, -65], [37, -62], [-2, -61]]));
    c.fillStyle = P.brass; c.fillRect(150, -35, 90, 5);
    c.fillStyle = P.steelShade; c.fill(poly([[150, -52], [226, -51], [226, -47], [150, -48]]));
  });
  for (const rx of [160, 180, 200]) { c.fillStyle = P.ink; c.fill(ell(rx, -42, 2.6, 2.6)); c.fillStyle = P.steelHi; c.fill(ell(rx - 0.6, -42.6, 1.2, 1.2)); }
  cel(c, wrect(96, -56, 46, 16, 5, 21, 0.8), { base: P.ink, lw: lw * 0.5 });
  c.fillStyle = P.brass; c.fill(wrect(102, -52, 22, 8, 4, 22, 0.5));
  for (let i = 0; i < 6; i++) taper(c, [[-34 + i * 8, -66], [-30 + i * 8, -30]], 3.4, ink, 0.4);
  cel(c, poly([[208, -73], [212, -82], [220, -82], [222, -73]]), { base: P.steelShade, lw: lw * 0.8 });
  cel(c, poly([[-36, -72], [-34, -80], [-22, -80], [-20, -72]]), { base: P.steelShade, lw: lw * 0.8 });
  c.fillStyle = ink; c.beginPath(); c.ellipse(233, -47, 3.5, 9, 0, 0, Math.PI * 2); c.fill();

  if (o.drum) drawDrum(c, 150, 54, lw);
  if (o.coil) drawCoil(c, t, lw);
}

/** Kettle Drum magazine: a copper bowl in a brass hoop. */
export function drawDrum(c: Ctx, x: number, y: number, lw = 2.6): void {
  cel(c, wrect(x - 22, y - 60, 44, 22, 3, 31, 1), { base: P.steel, shade: P.steelShade, lw, sd: 4 });
  const hoop = lump(x, y, 50, 50, 41, 0.02, 14);
  cel(c, hoop, { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw, sd: 9, rd: 3 });
  const bowl = lump(x, y, 39, 39, 43, 0.02, 14);
  cel(c, bowl, { base: P.copper, shade: P.copperShade, lw: lw * 0.7, sd: 12 });
  inside(c, bowl, () => {
    c.strokeStyle = "#ffc79a"; c.lineWidth = 6; c.lineCap = "round";
    c.beginPath(); c.arc(x, y, 29, Math.PI * 1.05, Math.PI * 1.42); c.stroke();
    c.strokeStyle = "#fff3e0"; c.lineWidth = 3;
    c.beginPath(); c.arc(x, y, 29, Math.PI * 1.12, Math.PI * 1.26); c.stroke();
  });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    cel(c, lump(x + Math.cos(a) * 44.5, y + Math.sin(a) * 44.5, 3.6, 3.6, i), { base: P.brassHi, shade: P.brassShade, lw: lw * 0.5, sd: 1.5 });
  }
  cel(c, lump(x, y, 12, 12, 47), { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw: lw * 0.8, sd: 3, rd: 1.5 });
  taper(c, [[x - 6, y + 4], [x, y - 2], [x + 7, y - 6]], 3, P.ink);
}

/** Tesla Coil muzzle: copper windings on a ceramic core, a brass ball on the end. */
export function drawCoil(c: Ctx, t: number, lw = 2.6): void {
  cel(c, wrect(246, -62, 86, 30, 4, 51, 0.8), { base: P.cream, shade: "#e0b9a0", lw, sd: 6 });
  for (let i = 0; i < 7; i++) {
    const x = 250 + i * 11.2;
    cel(c, wrect(x, -72, 8.5, 50, 4, 60 + i, 0.6), { base: P.copper, shade: P.copperShade, rim: "#ffc79a", lw: lw * 0.8, sd: 3, rd: 1.6 });
  }
  cel(c, wrect(232, -76, 16, 56, 4, 52, 0.8), { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw, sd: 5, rd: 2 });
  const ball = lump(344, -47, 16, 16, 53, 0.02, 12);
  cel(c, ball, { base: P.brass, shade: P.brassShade, rim: P.brassHi, lw, sd: 6, rd: 2 });
  c.fillStyle = "#fffbe0"; c.fill(lump(338, -54, 4.5, 3, 54));
  // Idle arcs: hard white cores in a sky-teal sheath.
  const step = Math.floor(t * 9);
  for (let k = 0; k < 2; k++) {
    const q = rng(step * 13 + k * 101);
    if (q() < 0.3) continue;
    const a0 = -1.9 + q() * 2.6, len = 20 + q() * 26;
    const pts: Pt[] = [[344 + Math.cos(a0) * 15, -47 + Math.sin(a0) * 15]];
    for (let i = 1; i <= 4; i++) {
      const d = 15 + (len * i) / 4;
      pts.push([344 + Math.cos(a0 + (q() - 0.5) * 0.7) * d, -47 + Math.sin(a0 + (q() - 0.5) * 0.7) * d]);
    }
    c.lineJoin = "miter"; c.lineCap = "round";
    c.strokeStyle = P.sky; c.lineWidth = 5; c.stroke(poly(pts, false));
    c.strokeStyle = "#f2ffff"; c.lineWidth = 2; c.stroke(poly(pts, false));
  }
}

/** Marching-dot outline for an empty, fittable slot. */
export function drawSlot(c: Ctx, id: SlotId, t: number, hot: boolean): void {
  const p = slotOutline(id);
  c.save();
  c.fillStyle = hot ? "rgba(255,241,168,0.30)" : "rgba(255,243,214,0.10)";
  c.fill(p);
  dashed(c, p, P.ink, hot ? 7.5 : 6, t, [0.1, 11]);
  dashed(c, p, hot ? P.sun : P.cream, hot ? 4.6 : 3.4, t, [0.1, 11]);
  c.restore();
}

/** The little pistol the hero carries and the HUD shows. +x is the barrel; the hand is at the origin. */
export function miniPistol(c: Ctx, lw = 1.6): void {
  cel(c, poly([[-3, 0], [8, 1], [5, 17], [-6, 15]]), { base: P.wood, shade: P.woodShade, lw, sd: 2.5 });
  cel(c, wrect(-4, -3, 24, 7, 2, 3, 0.4), { base: P.brass, shade: P.brassShade, lw, sd: 2 });
  const s = wrect(-6, -12, 42, 10, 2.5, 4, 0.5);
  cel(c, s, { base: P.steel, shade: P.steelShade, rim: P.steelHi, lw, sd: 3, rd: 1.2 });
  c.fillStyle = P.brassHi; c.fillRect(2, -1.5, 9, 1.6);
}
