// Style mock B: the gun in side view (muzzle along +x), drawn in a 700x420 box. Used big in the smithy, small in the HUD.
import { P, TAU, bolt, cel, oval, poly, rng, star, taper, type Cel, type Ctx, type Pt } from "./kit";

export interface GunOpts { lw?: number; drum?: boolean; tesla?: boolean; t?: number; rimR?: string; rimL?: string; detail?: boolean }

/** Slot outlines in gun space: where a part would sit. */
export const SLOTS: Record<string, Pt[]> = {
  barrel: [[532, 62], [690, 66], [690, 172], [532, 176]],
  muzzle: [[690, 70], [800, 78], [800, 164], [690, 168]],
  sight: [[236, 4], [420, -2], [428, 60], [244, 62]],
  action: [[6, 52], [168, 46], [176, 150], [22, 156]],
  magazine: [[372, 204], [488, 204], [482, 320], [380, 324]],
  round: [[278, 78], [420, 78], [414, 130], [286, 130]],
  grip: [[50, 164], [250, 168], [226, 408], [44, 418]],
  charm: [[-28, 400], [58, 400], [50, 500], [-22, 500]],
};

export function drawGun(c: Ctx, o: GunOpts = {}): void {
  const L = o.lw ?? 4, t = o.t ?? 0, detail = o.detail ?? true;
  const rim = { rim: o.rimR, rimDir: [0.45, 1] as Pt, rw: 5, rim2: o.rimL, rim2Dir: [-1, 0.1] as Pt };
  const brass: Cel = { base: P.brass, shade: P.brassShade, sd: 20, hi: P.brassHi, hw: 5, lw: L, ...rim };
  const steel: Cel = { base: "#6d69e0", shade: "#342a90", sd: 16, hi: "#c4ccff", hw: 4, lw: L, ...rim };
  const dark: Cel = { base: "#342a86", shade: "#1a0f4a", sd: 12, hi: "#7f86d8", hw: 3.5, lw: L, ...rim };

  // barrel + crown
  cel(c, poly([[540, 94], [654, 97], [654, 147], [540, 150]]), dark, (k) => { k.fillStyle = "#7f86d8"; k.fillRect(540, 104, 120, 5); });
  cel(c, poly([[646, 88], [674, 90], [676, 154], [646, 156]]), brass);
  if (detail) { c.fillStyle = P.ink; c.fill(oval(668, 121, 4, 15)); }

  // hammer
  cel(c, poly([[46, 106], [18, 88], [24, 62], [50, 66], [62, 92]]), steel);
  // trigger guard and trigger
  const tg = new Path2D(); tg.moveTo(250, 190); tg.bezierCurveTo(246, 272, 344, 276, 360, 194);
  c.lineCap = "butt"; c.strokeStyle = P.ink; c.lineWidth = 15 + L * 2; c.stroke(tg);
  c.strokeStyle = "#2a1f6e"; c.lineWidth = 15; c.stroke(tg);
  c.save(); c.translate(-2, -3); c.strokeStyle = "#5350b4"; c.lineWidth = 8; c.stroke(tg); c.restore();
  taper(c, [[308, 192], [296, 222], [306, 246]], 15 + L, P.ink, 0.05, 0.5);
  taper(c, [[308, 192], [296, 222], [306, 244]], 9, P.brass, 0.05, 0.5);

  // magazine: plain box, or the Kettle Drum
  if (o.drum) {
    cel(c, poly([[424, 190], [500, 190], [496, 236], [428, 236]]), dark);
    const cx = 462, cy = 300, R = 88;
    const copper: Cel = { base: "#ff8f2e", shade: "#b23a1c", sd: 24, hi: "#ffe2a0", hw: 6, lw: L, ...rim };
    cel(c, oval(cx, cy, R, R, 0, 14), copper, (k) => {
      k.strokeStyle = P.ink; k.lineWidth = L * 0.9; k.stroke(oval(cx, cy, R * 0.78, R * 0.78, 0, 14));
      k.fillStyle = "#b23a1c"; k.fill(oval(cx, cy, R * 0.74, R * 0.74, 0, 14));
      k.fillStyle = "#e86a22"; k.fill(oval(cx - 5, cy - 7, R * 0.7, R * 0.7, 0, 14));
      // feed window showing rounds
      for (let i = 0; i < 7; i++) {
        const a = -2.5 + i * 0.36, x = cx + Math.cos(a) * R * 0.5, y = cy + Math.sin(a) * R * 0.5;
        k.fillStyle = P.ink; k.fill(oval(x, y, 11, 11, 0, 8));
        k.fillStyle = i < 5 ? P.brass : "#5a1f3a"; k.fill(oval(x, y, 7.5, 7.5, 0, 8));
        if (i < 5) { k.fillStyle = P.brassHi; k.fill(oval(x - 2, y - 2.5, 2.6, 2.6, 0, 6)); }
      }
    });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + 0.2, x = cx + Math.cos(a) * R * 0.88, y = cy + Math.sin(a) * R * 0.88;
      c.fillStyle = P.ink; c.fill(oval(x, y, 6, 6, 0, 6)); c.fillStyle = P.brassHi; c.fill(oval(x - 1, y - 1.2, 3, 3, 0, 6));
    }
    // winding key hub
    cel(c, oval(cx, cy, 24, 24, 0, 10), brass);
    c.save(); c.translate(cx, cy); c.rotate(-0.5 + Math.sin(t * 1.2) * 0.08);
    cel(c, poly([[-9, -44], [9, -44], [7, 44], [-7, 44]]), { ...brass, sd: 6 });
    c.restore();
    cel(c, oval(cx, cy, 9, 9, 0, 8), dark);
  } else {
    cel(c, poly([[386, 190], [478, 190], [470, 292], [394, 296]]), dark, (k) => {
      for (let i = 0; i < 3; i++) taper(k, [[398, 222 + i * 22], [466, 220 + i * 22]], 4, P.ink, 0.15, 0.15);
    });
    cel(c, poly([[384, 290], [482, 286], [484, 306], [386, 310]]), brass);
  }

  // frame
  cel(c, poly([[70, 136], [554, 136], [562, 160], [514, 198], [250, 198], [236, 176], [80, 172]]), steel, (k) => {
    if (!detail) return;
    taper(k, [[250, 168], [400, 166], [540, 160]], 4, P.ink, 0.2, 0.3);
    for (const sx of [282, 508]) { k.fillStyle = P.ink; k.fill(oval(sx, 180, 8, 8, 0, 8)); k.fillStyle = "#aab4ff"; k.fill(oval(sx - 1, sx === 282 ? 179 : 179, 4.5, 4.5, 0, 6)); taper(k, [[sx - 4, 183], [sx + 3, 176]], 2, P.ink, 0.1, 0.1); }
  });

  // grip
  const grip = poly([[92, 166], [238, 172], [216, 298], [206, 382], [98, 396], [64, 378], [84, 290]]);
  cel(c, grip, { base: "#c81e74", shade: "#6a1058", sd: 22, hi: P.pink, hw: 5, lw: L, ...rim }, (k) => {
    if (!detail) return;
    for (let i = 0; i < 7; i++) taper(k, [[70, 210 + i * 26], [150, 196 + i * 26], [236, 204 + i * 26]], 5, "#4a0a44", 0.12, 0.25);
    for (let i = 0; i < 6; i++) taper(k, [[96, 216 + i * 26], [150, 208 + i * 26]], 2.4, P.pink, 0.3, 0.6);
  });
  cel(c, poly([[60, 372], [208, 358], [212, 392], [94, 406], [58, 394]]), brass);
  // lanyard ring
  c.strokeStyle = P.ink; c.lineWidth = 6 + L * 1.6; c.stroke(oval(62, 410, 14, 14, 0, 8));
  c.strokeStyle = P.brass; c.lineWidth = 6; c.stroke(oval(62, 410, 14, 14, 0, 8));

  // slide
  const slide = poly([[40, 106], [58, 74], [150, 70], [520, 72], [558, 86], [562, 140], [44, 140]]);
  cel(c, slide, brass, (k) => {
    k.fillStyle = P.brassShade; k.fillRect(30, 126, 540, 16);
    k.fillStyle = "#8a3a1c"; k.fillRect(30, 135, 540, 8);
    if (!detail) return;
    for (let i = 0; i < 6; i++) taper(k, [[76 + i * 15, 82], [66 + i * 15, 122]], 6, P.ink, 0.12, 0.3);
    taper(k, [[176, 121], [360, 119], [548, 121]], 3.4, P.ink, 0.3, 0.3);
    // maker's mark
    k.strokeStyle = P.ink; k.lineWidth = 3; k.stroke(oval(222, 98, 15, 15, 0, 10));
    k.fillStyle = P.ink; k.fill(star(222, 98, 11, 4.5, 5, -1.57));
    // vent cuts near the muzzle, top rib
    for (let i = 0; i < 4; i++) { k.fillStyle = P.ink; k.fill(poly([[440 + i * 24, 84], [452 + i * 24, 84], [444 + i * 24, 112], [432 + i * 24, 112]])); k.fillStyle = P.cyan; k.fill(poly([[443 + i * 24, 88], [449 + i * 24, 88], [443 + i * 24, 108], [437 + i * 24, 108]])); }
    k.fillStyle = P.brassHi; k.fillRect(150, 70, 380, 7);
    for (const sx of [170, 276, 420]) { k.fillStyle = P.ink; k.fill(oval(sx, 129, 5, 5, 0, 6)); }
    // glint slashes
    k.fillStyle = P.white; k.fill(poly([[396, 60], [418, 60], [390, 126], [368, 126]])); k.fill(poly([[428, 60], [436, 60], [408, 126], [400, 126]]));
  });
  // ejection port
  cel(c, poly([[292, 86], [408, 86], [400, 120], [300, 120]]), { base: "#1a0f4a", lw: L * 0.8, hi: undefined }, (k) => {
    cel(k, poly([[306, 96], [372, 96], [384, 104], [372, 113], [306, 113]]), { base: "#ff9a3c", shade: "#b23a1c", sd: 5, hi: P.brassHi, hw: 2, lw: 2 });
  });
  // sights
  cel(c, poly([[60, 74], [84, 54], [106, 54], [112, 72]]), dark);
  cel(c, poly([[498, 72], [510, 52], [528, 52], [536, 76]]), dark);

  if (o.tesla) teslaCoil(c, t, L, rim);
}

function teslaCoil(c: Ctx, t: number, L: number, rim: object): void {
  const steel: Cel = { base: "#5350b4", shade: "#2a1f6e", sd: 14, hi: "#aab4ff", hw: 4, lw: L, ...rim };
  // glow plates (flat, hard-edged)
  const fl = 0.75 + 0.25 * Math.sin(t * 23) * Math.sin(t * 7.3);
  c.save();
  c.globalAlpha = 0.16 * fl; c.fillStyle = P.cyan; c.fill(star(810, 121, 210, 130, 9, t * 0.6));
  c.globalAlpha = 0.22 * fl; c.fill(star(820, 121, 130, 80, 8, -t * 0.9));
  c.restore();
  cel(c, poly([[674, 82], [704, 86], [704, 156], [674, 160]]), steel);
  cel(c, poly([[700, 108], [806, 112], [806, 130], [700, 134]]), { base: "#1a0f4a", lw: L });
  for (let i = 0; i < 6; i++) {
    const x = 716 + i * 15, ry = 34 - i * 3.2;
    cel(c, oval(x, 121, 6.5, ry, 0, 10), { base: "#ff8f2e", shade: "#b23a1c", sd: 5, hi: P.ice, hw: 2.4, lw: L * 0.8, rim: P.cyan, rimDir: [1, 0], rw: 2.5 });
  }
  cel(c, oval(822, 121, 19, 19, 0, 10), { base: P.brass, shade: P.brassShade, sd: 8, hi: P.white, hw: 4, lw: L, rim: P.cyan, rimDir: [1, 0.3], rw: 4 });
  // arcs: re-seeded several times a second so they snap, not slide
  const r = rng(1 + Math.floor(t * 11));
  const tip: Pt = [836, 121];
  const n = 4 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const a = -1.35 + (i / n) * 2.7 + r() * 0.4, d = 80 + r() * 110;
    const end: Pt = [tip[0] + Math.cos(a) * d, tip[1] + Math.sin(a) * d];
    bolt(c, tip, end, r, 4.6, P.cyan, 0.24, 6);
    c.fillStyle = P.white; c.fill(star(end[0], end[1], 15, 4, 4, r() * 3));
  }
  bolt(c, [730, 90], [790, 70 - r() * 30], r, 2.4, P.ice, 0.3, 5);
  bolt(c, [745, 150], [800, 168 + r() * 30], r, 2.4, P.ice, 0.3, 5);
  c.fillStyle = P.cyan; c.fill(star(tip[0], tip[1], 44 * fl, 12, 6, t * 2 + 0.4)); c.fillStyle = P.white; c.fill(star(tip[0], tip[1], 32 * fl, 8, 6, t * 2));
}
