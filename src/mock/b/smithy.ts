// Style mock B, view 2: the smithy between runs. Fit stamped parts into the gun's dotted slots, then climb.
import { cityscape } from "./city";
import { SLOTS, drawGun } from "./gun";
import { P, TAU, blob, body, bolt, cel, hatch, jit, oval, panel, poly, rng, speedLines, star, taper, text, textW, type Ctx, type Pt, type Scene } from "./kit";
import { fire, neon, neonText, steam } from "./start";

const GS = 0.9, GY = 270, BT = 636, LIP = 800; // gun scale/top, bench top edge, bench front lip
const gunX = (W: number): number => W / 2 - 494;

function bake(c: Ctx, W: number, H: number): void {
  const r = rng(77), cx = W / 2;
  // ---- wall ----
  c.fillStyle = "#150935"; c.fillRect(0, 0, W, H);
  for (let row = 0, y = 0; y < BT; y += 34, row++) for (let x = -((row % 2) * 50) - 10; x < W; ) {
    const bw = 76 + r() * 44;
    c.fillStyle = ["#211052", "#26135e", "#1d0d49", "#2b1669"][(r() * 4) | 0]!; c.fillRect(x + 2, y + 2, bw - 4, 29);
    c.fillStyle = "#3a2188"; c.fillRect(x + 2, y + 2, bw - 4, 2.6);
    x += bw;
  }
  c.fillStyle = "rgba(13,5,34,0.55)";
  for (let x = 0; x < W; x += 110 + r() * 150) c.fill(poly([[x, 0], [x + 80 + r() * 120, 0], [x + 50 + r() * 60, 70 + r() * 150], [x + 10, 40 + r() * 80]]));

  // ---- the big arched window onto the undercity ----
  const wx0 = cx - 400, wx1 = cx + 90, wy0 = 46, wy1 = BT - 8, rad = (wx1 - wx0) / 2;
  const arch = new Path2D();
  arch.moveTo(wx0, wy1); arch.lineTo(wx0, wy0 + rad * 0.62); arch.bezierCurveTo(wx0, wy0 - 10, wx1, wy0 - 10, wx1, wy0 + rad * 0.62); arch.lineTo(wx1, wy1); arch.closePath();
  c.lineJoin = "round"; c.strokeStyle = P.ink; c.lineWidth = 36; c.stroke(arch);
  c.strokeStyle = "#3f3aa0"; c.lineWidth = 26; c.stroke(arch);
  c.save(); c.translate(-3, -3); c.strokeStyle = "#7f86d8"; c.lineWidth = 8; c.stroke(arch); c.restore();
  c.save(); c.clip(arch);
  c.fillStyle = "#140838"; c.fillRect(wx0, wy0, wx1 - wx0, wy1);
  cityscape(c, wx0, wy0 - 10, wx1 - wx0, 316, 11, 0.24);
  for (let i = 0; i < 90; i++) { c.fillStyle = [P.acid, P.magenta, P.cyan, "#b98cff"][(r() * 4) | 0]!; if (r() < 0.5) c.fillRect(wx0 + r() * (wx1 - wx0), wy0 + 310 + r() * 280, 4, 5); }
  // mullions and a glass glint
  c.fillStyle = P.ink; c.fillRect(wx0 + (wx1 - wx0) * 0.5 - 6, wy0 - 10, 12, wy1); c.fillRect(wx0, wy0 + 200, wx1 - wx0, 11); c.fillRect(wx0, wy0 + 400, wx1 - wx0, 11);
  c.fillStyle = "#3f3aa0"; c.fillRect(wx0 + (wx1 - wx0) * 0.5 - 3, wy0 - 10, 4, wy1); c.fillRect(wx0, wy0 + 202, wx1 - wx0, 3.5); c.fillRect(wx0, wy0 + 402, wx1 - wx0, 3.5);
  c.globalAlpha = 0.12; c.fillStyle = P.white;
  c.fill(poly([[wx0 + 30, wy1], [wx0 + 110, wy1], [wx0 + 330, wy0], [wx0 + 250, wy0]])); c.fill(poly([[wx0 + 140, wy1], [wx0 + 162, wy1], [wx0 + 382, wy0], [wx0 + 360, wy0]]));
  c.restore(); c.globalAlpha = 1;
  // rivets round the frame
  for (let i = 0; i < 9; i++) for (const sx of [wx0, wx1]) { c.fillStyle = P.ink; c.fill(oval(sx, wy0 + 150 + i * 50, 5, 5, 0, 6)); c.fillStyle = "#aab4ff"; c.fill(oval(sx - 1, wy0 + 149 + i * 50, 2.6, 2.6, 0, 6)); }

  // ---- the forge (left) ----
  const fx = 150;
  cel(c, poly([[fx - 80, 250], [fx - 46, 70], [fx - 30, -10], [fx + 30, -10], [fx + 46, 70], [fx + 96, 250]]), { base: "#3f3aa0", shade: "#1f1660", sd: 16, hi: "#7f86d8", hw: 4, lw: 4, light: [-1, -0.2] }, (k) => {
    for (let y = 30; y < 250; y += 60) taper(k, [[fx - 90, y + 8], [fx, y], [fx + 100, y + 8]], 4, P.ink, 0.1, 0.1);
  });
  cel(c, poly([[-20, 244], [fx + 128, 244], [fx + 136, BT + 6], [-20, BT + 6]]), { base: "#32176e", shade: "#1a0b40", sd: 14, lw: 4, light: [-1, 0] }, (k) => {
    for (let row = 0, y = 250; y < BT; y += 30, row++) for (let x = -20 - (row % 2) * 34; x < fx + 140; x += 68) { k.fillStyle = "#1a0b40"; k.fillRect(x, y, 66, 3); k.fillRect(x, y, 3, 30); k.fillStyle = "#4a2896"; k.fillRect(x + 3, y + 3, 63, 2.4); }
  });
  cel(c, poly([[-20, 232], [fx + 140, 232], [fx + 140, 258], [-20, 258]]), { base: "#5350b4", shade: "#2a1f6e", sd: 8, hi: "#aab4ff", hw: 3, lw: 3.4 });
  const mouth = new Path2D();
  mouth.moveTo(fx - 86, BT - 30); mouth.lineTo(fx - 86, 420); mouth.bezierCurveTo(fx - 86, 320, fx + 86, 320, fx + 86, 420); mouth.lineTo(fx + 86, BT - 30); mouth.closePath();
  c.lineJoin = "round"; c.strokeStyle = P.ink; c.lineWidth = 30; c.stroke(mouth); c.strokeStyle = "#5350b4"; c.lineWidth = 20; c.stroke(mouth);
  c.save(); c.translate(-2, -3); c.strokeStyle = P.furnace; c.lineWidth = 5; c.stroke(mouth); c.restore();
  c.save(); c.clip(mouth);
  c.fillStyle = "#b23a1c"; c.fill(mouth);
  c.fillStyle = P.furnace; c.fill(oval(fx, BT - 60, 80, 140, 0, 12));
  c.fillStyle = P.acid; c.fill(oval(fx, BT - 50, 52, 88, 0, 12));
  c.restore();
  // furnace light: hard wedges across wall and bench
  c.save(); c.globalCompositeOperation = "screen"; c.fillStyle = P.furnace;
  c.globalAlpha = 0.2; c.fill(poly([[fx + 80, 380], [fx + 80, BT], [cx + 60, H], [cx - 160, 230]]));
  c.globalAlpha = 0.16; c.fill(poly([[fx + 80, 440], [fx + 80, BT], [cx - 220, H], [cx - 330, 380]]));
  c.restore();

  // ---- right wall: shelves of stamped parts, tool rack ----
  const sx0 = cx + 150;
  for (const sy of [430, 540]) {
    cel(c, poly([[sx0, sy], [W + 10, sy - 4], [W + 10, sy + 14], [sx0, sy + 18]]), { base: "#5a2a9c", shade: "#2a1260", sd: 8, hi: "#9a6cf0", hw: 3, lw: 3.4 });
    c.fillStyle = "rgba(13,5,34,0.5)"; c.fill(poly([[sx0 + 10, sy + 18], [W, sy + 14], [W, sy + 40], [sx0 + 40, sy + 40]]));
    for (let x = sx0 + 26; x < W - 40; ) {
      const kind = (r() * 4) | 0, bw = 46 + r() * 34;
      if (kind === 0) { // jar with a glowing coil
        cel(c, poly([[x, sy - 60], [x + bw * 0.7, sy - 60], [x + bw * 0.7, sy], [x, sy]]), { base: "#1b6a94", shade: "#124a74", sd: 8, hi: P.ice, hw: 3, lw: 3, rim: P.cyan, rimDir: [-1, 0], rw: 3 }, (k) => { k.fillStyle = P.cyan; k.fillRect(x + 8, sy - 34, bw * 0.7 - 16, 22); k.fillStyle = P.white; k.fillRect(x + 12, sy - 30, 5, 14); });
        cel(c, poly([[x - 3, sy - 70], [x + bw * 0.7 + 3, sy - 70], [x + bw * 0.7 + 3, sy - 58], [x - 3, sy - 58]]), { base: P.brass, shade: P.brassShade, sd: 4, lw: 2.6 });
      } else if (kind === 1) { // drum
        cel(c, oval(x + bw * 0.5, sy - bw * 0.5, bw * 0.5, bw * 0.5, 0, 12), { base: "#ff8f2e", shade: "#b23a1c", sd: 9, hi: "#ffe2a0", hw: 3, lw: 3 }, (k) => { k.fillStyle = "#b23a1c"; k.fill(oval(x + bw * 0.5, sy - bw * 0.5, bw * 0.3, bw * 0.3, 0, 10)); k.fillStyle = P.brass; k.fill(oval(x + bw * 0.5, sy - bw * 0.5, bw * 0.12, bw * 0.12, 0, 8)); });
      } else if (kind === 2) { // crate of rounds
        cel(c, poly([[x, sy - 34], [x + bw, sy - 34], [x + bw, sy], [x, sy]]), { base: "#a41e68", shade: "#5e1050", sd: 7, hi: P.pink, hw: 2.5, lw: 3 });
        for (let i = 0; i < 4; i++) cel(c, poly([[x + 6 + i * (bw - 14) / 4, sy - 34], [x + 9 + i * (bw - 14) / 4, sy - 52], [x + 14 + i * (bw - 14) / 4, sy - 52], [x + 17 + i * (bw - 14) / 4, sy - 34]]), { base: P.brass, shade: P.brassShade, sd: 3, lw: 2.2 });
      } else { // lens on a stand
        taper(c, [[x + bw * 0.4, sy], [x + bw * 0.4, sy - 36]], 6, P.ink, 0, 0);
        cel(c, oval(x + bw * 0.4, sy - 50, 20, 20, 0, 10), { base: P.brass, shade: P.brassShade, sd: 5, lw: 3 }, (k) => { k.fillStyle = "#b0146a"; k.fill(oval(x + bw * 0.4, sy - 50, 13, 13, 0, 10)); k.fillStyle = P.pink; k.fill(oval(x + bw * 0.4 - 4, sy - 54, 5, 4, 0, 6)); });
      }
      x += bw + 16 + r() * 22;
    }
  }
  c.fillStyle = "rgba(21,9,53,0.45)"; c.fillRect(sx0 - 10, 330, W, BT - 330);
  // hanging chains
  for (const [hx, len] of [[cx + 120, 250], [fx + 220, 190], [W - 60, 330]] as Pt[]) {
    for (let y = -6; y < len; y += 17) { c.strokeStyle = P.ink; c.lineWidth = 6; c.stroke(oval(hx + ((y / 17) % 2 ? 1.5 : -1.5), y, 5, 9, 0, 8)); c.strokeStyle = "#6a61c8"; c.lineWidth = 2.4; c.stroke(oval(hx + ((y / 17) % 2 ? 1.5 : -1.5) - 1, y - 1, 5, 9, 0, 8)); }
    const hk = new Path2D(); hk.moveTo(hx, len - 6); hk.bezierCurveTo(hx, len + 40, hx - 30, len + 34, hx - 24, len + 10);
    c.lineCap = "round"; c.strokeStyle = P.ink; c.lineWidth = 12; c.stroke(hk); c.strokeStyle = "#7f86d8"; c.lineWidth = 5; c.stroke(hk);
  }
  // work lamp over the gun, with a hard cone of light
  const lx = cx - 120;
  taper(c, [[lx, -10], [lx + 2, 60], [lx, 118]], 5, P.ink, 0, 0);
  c.save(); c.globalCompositeOperation = "screen"; c.fillStyle = "#fff3a0";
  c.globalAlpha = 0.09; c.fill(poly([[lx - 44, 158], [lx + 44, 158], [lx + 430, BT + 120], [lx - 400, BT + 120]]));
  c.globalAlpha = 0.08; c.fill(poly([[lx - 30, 158], [lx + 30, 158], [lx + 250, BT + 100], [lx - 230, BT + 100]]));
  c.restore();
  cel(c, poly([[lx - 22, 112], [lx + 22, 112], [lx + 56, 160], [lx - 56, 160]]), { base: P.magenta, shade: "#8c1456", sd: 10, hi: P.pink, hw: 3, lw: 3.6 });
  c.fillStyle = P.white; c.fill(oval(lx, 162, 34, 7, 0, 10)); c.fillStyle = P.acid; c.fill(oval(lx, 164, 22, 4, 0, 8));

  // ---- the bench ----
  c.fillStyle = P.ink; c.fillRect(-10, BT - 5, W + 20, H);
  const top = poly([[-10, BT], [W + 10, BT], [W + 10, LIP], [-10, LIP]]);
  c.fillStyle = "#4a1c7c"; c.fill(top);
  c.save(); c.clip(top);
  for (let x = -40; x < W + 80; x += 150) { // planks converge a little, as if seen from above the edge
    const p = poly([[x + (x - cx) * -0.05, BT], [x + 150 + (x + 150 - cx) * -0.05, BT], [x + 150 + (x + 150 - cx) * 0.06, LIP], [x + (x - cx) * 0.06, LIP]]);
    c.fillStyle = ["#4a1c7c", "#531f88", "#431872"][(r() * 3) | 0]!; c.fill(p);
    c.strokeStyle = "#2a0e52"; c.lineWidth = 3; c.stroke(p);
    for (let i = 0; i < 3; i++) { const gx = x + 20 + r() * 110, gy = BT + 10 + r() * 120; taper(c, [[gx, gy], [gx + 6, gy + 30 + r() * 40]], 2.4, "#2f1160", 0.3, 0.5); }
  }
  c.fillStyle = "rgba(13,5,34,0.45)"; c.fillRect(-10, BT, W + 20, 16);
  c.restore();
  // re-light the bench under the lamp and by the furnace
  c.save(); c.globalCompositeOperation = "screen";
  c.fillStyle = "#fff3a0"; c.globalAlpha = 0.14; c.fill(oval(lx + 20, BT + 84, 420, 74, 0, 14)); c.globalAlpha = 0.12; c.fill(oval(lx + 20, BT + 80, 260, 46, 0, 12));
  c.fillStyle = P.furnace; c.globalAlpha = 0.2; c.fill(poly([[-10, BT], [fx + 250, BT], [fx + 120, LIP], [-10, LIP]]));
  c.restore();
  // lip and front with drawers
  c.fillStyle = "#7a3ac0"; c.fillRect(-10, LIP - 4, W + 20, 12);
  c.fillStyle = P.ink; c.fillRect(-10, LIP + 8, W + 20, 5);
  c.fillStyle = "#1f0b44"; c.fillRect(-10, LIP + 13, W + 20, H);
  for (let x = 30; x < W; x += 240) {
    cel(c, poly([[x, LIP + 28], [x + 210, LIP + 28], [x + 210, H + 10], [x, H + 10]]), { base: "#2a1058", hi: "#4a2896", hw: 3, lw: 3 });
    cel(c, poly([[x + 80, LIP + 46], [x + 130, LIP + 46], [x + 126, LIP + 58], [x + 84, LIP + 58]]), { base: P.brass, shade: P.brassShade, sd: 4, lw: 2.4 });
  }

  // blueprint under the gun
  const bp = poly(jit([[cx - 430, BT + 22], [cx + 260, BT + 14], [cx + 300, LIP - 22], [cx - 470, LIP - 12]], 2, r));
  c.fillStyle = "rgba(13,5,34,0.5)"; c.save(); c.translate(7, 8); c.fill(bp); c.restore();
  cel(c, bp, { base: "#1b2a9c", lw: 3, hi: "#3a55d8", hw: 3 }, (k) => {
    k.strokeStyle = "#2f48c8"; k.lineWidth = 1.6;
    for (let x = cx - 480; x < cx + 320; x += 36) { k.beginPath(); k.moveTo(x, BT); k.lineTo(x - 14, LIP); k.stroke(); }
    for (let y = BT + 30; y < LIP; y += 26) { k.beginPath(); k.moveTo(cx - 500, y); k.lineTo(cx + 320, y - 6); k.stroke(); }
    // a foreshortened schematic of the gun
    k.save(); k.translate(cx - 300, BT + 44); k.transform(0.5, -0.008, -0.1, 0.24, 0, 0);
    k.strokeStyle = P.cyan; k.lineWidth = 9; k.lineJoin = "round";
    k.stroke(poly([[40, 106], [58, 74], [520, 72], [562, 140], [514, 198], [250, 198], [216, 298], [206, 382], [98, 396], [84, 290], [70, 140]]));
    k.stroke(oval(432, 306, 92, 92, 0, 12)); k.stroke(poly([[540, 94], [654, 97], [654, 147], [540, 150]]));
    k.setLineDash([24, 18]); k.stroke(poly([[690, 60], [860, 60], [860, 180], [690, 180]])); k.stroke(poly([[236, -30], [420, -30], [420, 50], [236, 50]])); k.setLineDash([]);
    k.restore();
    for (const [tx, ty, s] of [[cx - 400, BT + 60, "FIG. 7"], [cx + 110, BT + 124, "8 SLOTS"], [cx + 60, BT + 50, "PROOF 3"]] as [number, number, string][]) text(k, s, tx, ty, 11, { fill: P.cyan, ink: null, weight: 2.4, skew: 0.3 });
  });
  // anvil and hammer at the forge end
  const ax = 96, ay = BT + 70;
  c.fillStyle = "rgba(13,5,34,0.55)"; c.fill(oval(ax + 70, ay + 6, 130, 22, 0, 10));
  cel(c, poly([[ax - 60, ay - 96], [ax + 110, ay - 100], [ax + 190, ay - 84], [ax + 112, ay - 62], [ax + 86, ay - 34], [ax + 110, ay], [ax - 20, ay + 4], [ax + 6, ay - 34], [ax - 24, ay - 62], [ax - 62, ay - 70]]), { base: "#3f3aa0", shade: "#1a0f4a", sd: 14, hi: "#aab4ff", hw: 4, lw: 4, rim: P.furnace, rimDir: [-1, 0.2], rw: 6, rim2: P.cyan, rim2Dir: [1, 0.4] });
  taper(c, [[ax + 150, ay + 30], [ax + 230, ay - 6], [ax + 300, ay - 30]], 15, P.ink, 0, 0); taper(c, [[ax + 152, ay + 29], [ax + 230, ay - 7], [ax + 298, ay - 30]], 8, "#c81e74", 0, 0);
  cel(c, poly([[ax + 284, ay - 62], [ax + 322, ay - 48], [ax + 304, ay - 2], [ax + 266, ay - 16]]), { base: "#5350b4", shade: "#2a1f6e", sd: 8, hi: "#aab4ff", hw: 3, lw: 3.4, rim: P.furnace, rimDir: [-1, 0], rw: 4 });
  // loose parts on the right of the bench
  const ox = cx + 380;
  c.fillStyle = "rgba(13,5,34,0.5)"; c.fill(oval(ox + 60, BT + 92, 120, 16, 0, 10));
  cel(c, poly([[ox, BT + 40], [ox + 96, BT + 36], [ox + 100, BT + 86], [ox + 2, BT + 90]]), { base: "#a41e68", shade: "#5e1050", sd: 8, hi: P.pink, hw: 3, lw: 3.4 }, (k) => { text(k, "ROUNDS", ox + 12, BT + 74, 11, { fill: P.pink, ink: null, weight: 2.6 }); });
  for (let i = 0; i < 5; i++) {
    const bx = ox + 120 + i * 22, by = BT + 88 - (i % 2) * 6;
    cel(c, poly([[bx, by - 34], [bx + 4, by - 48], [bx + 8, by - 54], [bx + 12, by - 48], [bx + 16, by - 34], [bx + 16, by], [bx, by]]), { base: P.brass, shade: P.brassShade, sd: 5, hi: P.brassHi, hw: 2, lw: 2.6, rim: P.cyan, rimDir: [1, 0], rw: 2 });
  }
  void hatch; void blob;
}

// ---- part art for the cards, drawn in a ~150x90 box centred on 0,0 ----
function artRocketRack(c: Ctx, t: number): void {
  const steel = { base: "#5350b4", shade: "#2a1f6e", sd: 7, hi: "#aab4ff", hw: 2.4, lw: 2.6 };
  for (let i = 0; i < 3; i++) {
    const y = -26 + i * 20;
    cel(c, poly([[-62, y], [22, y - 1], [22, y + 15], [-62, y + 16]]), steel);
    c.fillStyle = P.ink; c.fill(oval(22, y + 7.5, 4.5, 7, 0, 8));
  }
  for (const x of [-48, -8]) cel(c, poly([[x, -32], [x + 12, -32], [x + 12, 36], [x, 36]]), { base: P.brass, shade: P.brassShade, sd: 4, hi: P.brassHi, hw: 2, lw: 2.4 });
  const rx = 36 + ((t * 30) % 12);
  taper(c, [[rx - 34, -18], [rx - 14, -18], [rx, -18]], 13, P.furnace, 0.8, 0.02); taper(c, [[rx - 24, -18], [rx, -18]], 6, P.acid, 0.8, 0.02);
  cel(c, poly([[rx, -24], [rx + 24, -24], [rx + 36, -18], [rx + 24, -12], [rx, -12]]), { base: P.white, shade: "#b9a2ff", sd: 4, lw: 2.4 }, (k) => { k.fillStyle = P.magenta; k.fill(poly([[rx + 22, -26], [rx + 38, -18], [rx + 22, -10]])); });
  c.fillStyle = P.magenta; c.fill(poly([[rx, -24], [rx - 8, -32], [rx + 8, -24]])); c.fill(poly([[rx, -12], [rx - 8, -4], [rx + 8, -12]]));
}
function artBuckmaw(c: Ctx): void {
  cel(c, poly([[-64, -13], [0, -16], [44, -38], [56, -38], [56, 38], [44, 38], [0, 16], [-64, 13]]), { base: P.brass, shade: P.brassShade, sd: 9, hi: P.brassHi, hw: 3, lw: 3 }, (k) => {
    for (const x of [-40, -14]) { k.fillStyle = P.brassShade; k.fillRect(x, -20, 7, 40); }
  });
  cel(c, oval(54, 0, 9, 34, 0, 10), { base: "#1a0f4a", lw: 2.6 });
  c.fillStyle = P.white;
  for (let i = 0; i < 5; i++) { c.fill(poly([[48, -32 + i * 13], [62, -27 + i * 13], [48, -22 + i * 13]])); }
  for (let i = 0; i < 6; i++) { const a = -0.55 + i * 0.22, d = 30 + (i % 2) * 12; cel(c, oval(62 + Math.cos(a) * d, Math.sin(a) * d * 1.5, 4.5, 4.5, 0, 6), { base: P.acid, lw: 2 }); }
}
function artThunderRail(c: Ctx, t: number): void {
  const r = rng(3 + Math.floor(t * 9));
  c.fillStyle = P.cyan; c.globalAlpha = 0.25; c.fill(poly([[-70, -9], [80, -6], [80, 6], [-70, 9]])); c.globalAlpha = 1;
  for (const s of [-1, 1]) cel(c, poly([[-66, s * 12], [58, s * 10], [70, s * 15], [58, s * 22], [-66, s * 24]]), { base: "#1f9ab8", shade: "#14507e", sd: 5, hi: P.ice, hw: 2.4, lw: 2.8 });
  for (const x of [-52, -14, 24]) cel(c, poly([[x, -29], [x + 13, -29], [x + 13, 29], [x, 29]]), { base: P.brass, shade: P.brassShade, sd: 4, hi: P.brassHi, hw: 2, lw: 2.4 });
  bolt(c, [-40, 0], [78, (r() - 0.5) * 8], r, 2.6, P.cyan, 0.1, 8);
  c.fillStyle = P.white; c.fill(star(76, 0, 16, 4, 4, t * 3));
}

interface Part { name: string[]; rarity: string; col: string; does: string; cost: string; art: (c: Ctx, t: number) => void }
const BARRELS: Part[] = [
  { name: ["BUCKMAW"], rarity: "STOCK", col: P.cyan, does: "Six pellets in a wide fan that hurl the front rank of the horde back.", cost: "Each pellet does 40%. Short range.", art: artBuckmaw },
  { name: ["ROCKET", "RACK"], rarity: "TOOLED", col: P.magenta, does: "Every shot is a micro-rocket: it swerves toward the horde and bursts.", cost: "Each rocket uses two rounds.", art: artRocketRack },
  { name: ["THUNDER", "RAIL"], rarity: "SIGNED", col: P.brass, does: "Every shot is a rail: an instant beam that pierces everything to the wall.", cost: "Fires less than half as fast.", art: artThunderRail },
];

function card(c: Ctx, x: number, y: number, p: Part, t: number, hot: boolean, i: number): void {
  const w = 174, h = 252;
  c.save(); c.translate(x + w / 2, y + h / 2 - (hot ? 12 + Math.sin(t * 4) * 3 : 0)); c.rotate((i - 1) * 0.035 + (hot ? -0.01 : 0)); c.translate(-w / 2, -h / 2);
  const frame = poly([[6, 0], [w, 4], [w - 6, h], [0, h - 5]]);
  c.save(); c.translate(hot ? 10 : 6, hot ? 12 : 7); c.fillStyle = hot ? P.acid : p.col; c.fill(frame); c.restore();
  c.lineJoin = "miter"; c.strokeStyle = P.ink; c.lineWidth = 8; c.stroke(frame);
  c.fillStyle = "#1a0b40"; c.fill(frame);
  c.save(); c.clip(frame);
  // art window with a burst behind the part
  const win = poly([[0, 30], [w, 34], [w, 130], [0, 122]]);
  c.fillStyle = p.col; c.fill(win);
  c.save(); c.clip(win);
  speedLines(c, w / 2, 82, 30, 200, 26, rng(i + 2), "rgba(18,8,34,0.3)", 16);
  c.fillStyle = "rgba(255,251,238,0.5)"; c.fill(star(w / 2, 82, 70, 46, 10, i));
  c.restore();
  c.strokeStyle = P.ink; c.lineWidth = 4; c.stroke(win);
  c.save(); c.translate(w / 2 - 8, 80); c.scale(0.9, 0.9); p.art(c, t); c.restore();
  // header
  text(c, p.rarity, 14, 22, 11, { fill: p.col, ink: null, weight: 2.8 });
  text(c, "BARREL", w - 12, 23, 9, { fill: "#9a6cf0", ink: null, weight: 2.2, align: "r" });
  // name
  let ny = 156;
  for (const line of p.name) { const size = Math.min(21, (21 * (w - 30)) / Math.max(1, textW(line, 21))); text(c, line, 14, ny, p.name.length > 1 ? 18 : size, { fill: P.white, hi: p.col === P.brass ? P.brassHi : P.white, shadow: p.col, so: 2.5, ink: null, weight: 4.4 }); ny += 24; }
  ny = p.name.length > 1 ? 198 : 180;
  ny += body(c, p.does, 14, ny, 12, "#e6dcff", w - 24, "left", 1.2);
  body(c, p.cost, 14, ny + 3, 11, P.pink, w - 24, "left", 1.2);
  c.restore();
  if (p.rarity === "SIGNED") { c.strokeStyle = P.brass; c.lineWidth = 2.4; c.stroke(poly([[11, 6], [w - 5, 9], [w - 11, h - 5], [5, h - 10]])); }
  if (hot) {
    c.strokeStyle = P.acid; c.lineWidth = 4; c.stroke(frame);
    panel(c, w - 96, h - 16, 100, 30, { skew: 0.3, fill: P.acid, slab: P.ink, so: 4 });
    text(c, "FIT IT", w - 78, h + 7, 15, { fill: P.ink, ink: null, weight: 3.6 });
  }
  // "stamped" proof mark
  c.save(); c.translate(w - 26, 52); c.rotate(0.3);
  c.strokeStyle = P.ink; c.lineWidth = 6; c.stroke(oval(0, 0, 17, 17, 0, 10)); c.strokeStyle = P.brassHi; c.lineWidth = 2.6; c.stroke(oval(0, 0, 17, 17, 0, 10));
  c.fillStyle = P.ink; c.fill(star(0, 0, 14, 6, 5, -1.57)); c.fillStyle = P.brassHi; c.fill(star(0, 0, 10.5, 4.2, 5, -1.57));
  c.restore();
  c.restore();
}

function slotOutline(c: Ctx, p: Path2D, t: number, col: string, active: boolean): void {
  c.save();
  c.fillStyle = col; c.globalAlpha = active ? 0.16 + 0.08 * Math.sin(t * 6) : 0.07; c.fill(p); c.globalAlpha = 1;
  c.lineJoin = "round"; c.lineCap = "round";
  c.setLineDash(active ? [16, 10] : [3, 13]); c.lineDashOffset = -t * (active ? 46 : 22);
  c.strokeStyle = P.ink; c.lineWidth = active ? 11 : 10; c.stroke(p);
  c.strokeStyle = col; c.lineWidth = active ? 5 : 5.5; c.stroke(p);
  c.restore();
}

function tag(c: Ctx, x: number, y: number, label: string, kind: "empty" | "fit" | "active", align: "l" | "r" = "l"): void {
  const size = 12, w = textW(label, size) + 26, x0 = align === "r" ? x - w : x;
  const fill = kind === "fit" ? P.brass : kind === "active" ? P.magenta : P.ink;
  panel(c, x0, y, w, 24, { skew: 0.3, fill, slab: kind === "empty" ? P.acid : P.ink, so: 3.5, lw: 2.4 });
  text(c, label, x0 + 15, y + 18, size, { fill: kind === "empty" ? P.acid : kind === "fit" ? P.ink : P.white, ink: null, weight: 3 });
}

export const smithy: Scene = {
  bake,
  draw(c, W, H, t, baked) {
    const cx = W / 2, gx = gunX(W);
    if (baked) c.drawImage(baked, 0, 0, W, H);
    const G = (x: number, y: number): Pt => [gx + x * GS, GY + y * GS];
    const GP = (pts: Pt[]): Pt[] => pts.map(([x, y]) => G(x, y));

    // forge fire, sparks and the sign
    fire(c, 150, BT - 34, 2.1, t);
    c.fillStyle = "#170b28"; for (let i = 0; i < 6; i++) c.fill(oval(84 + i * 26, BT - 30 + (i % 2) * 5, 18, 12, i, 7));
    for (let i = 0; i < 6; i++) { c.fillStyle = P.furnace; c.fill(oval(90 + i * 25, BT - 34 + (i % 2) * 5, 6, 3, i, 6)); }
    const rs = rng(4);
    for (let i = 0; i < 26; i++) {
      const ph = (t * (0.25 + rs() * 0.4) + rs()) % 1, sx = 110 + rs() * 90 + ph * (80 + rs() * 240), sy = BT - 80 - ph * (160 + rs() * 380) + Math.sin(ph * 9 + i) * 14, sz = (1 - ph) * (2 + rs() * 3.5);
      c.fillStyle = i % 3 ? P.furnace : P.acid; c.fill(poly([[sx - sz, sy], [sx, sy - sz * 1.4], [sx + sz, sy], [sx, sy + sz]]));
    }
    steam(c, cx + 520, 420, t, 0.2, 4, 90);
    const fl = Math.sin(t * 29) * Math.sin(t * 6.1) > 0.8 ? 0.3 : 1;
    neonText(c, "PROOF HOUSE", W - 170, 610, 19, P.magenta, fl);
    neon(c, poly([[W - 310, 622], [W - 30, 620]], false), P.cyan, 2, 1);

    // stand post (behind the gun)
    const post = G(600, 150);
    cel(c, poly([[post[0] - 13, post[1]], [post[0] + 13, post[1]], [post[0] + 16, BT + 40], [post[0] - 16, BT + 40]]), { base: "#5350b4", shade: "#2a1f6e", sd: 9, hi: "#aab4ff", hw: 3, lw: 3.4 });
    cel(c, poly([[post[0] - 42, BT + 30], [post[0] + 42, BT + 30], [post[0] + 50, BT + 52], [post[0] - 50, BT + 52]]), { base: P.brass, shade: P.brassShade, sd: 6, hi: P.brassHi, hw: 3, lw: 3.4 });
    cel(c, poly([[post[0] - 30, post[1] - 8], [post[0] + 30, post[1] - 20], [post[0] + 30, post[1] + 6], [post[0] - 30, post[1] + 14]]), { base: P.brass, shade: P.brassShade, sd: 6, hi: P.brassHi, hw: 3, lw: 3.4 });
    // gun shadow on the bench
    c.fillStyle = "rgba(13,5,34,0.5)"; c.fill(oval(gx + 300, BT + 28, 330, 20, 0, 12));

    // the gun
    c.save(); c.translate(gx, GY); c.scale(GS, GS);
    drawGun(c, { lw: 4.6, drum: true, tesla: true, t, rimR: P.cyan, rimL: P.furnace });
    c.restore();
    // tesla light on the wall behind: flat plate, re-seeded with the arcs
    // charm chain hanging from the lanyard ring
    const ring = G(62, 424);
    for (let i = 0; i < 4; i++) { c.strokeStyle = P.ink; c.lineWidth = 5; c.stroke(oval(ring[0] - 6 - i * 5, ring[1] + i * 11, 4, 6.5, 0.5, 8)); c.strokeStyle = P.brass; c.lineWidth = 2; c.stroke(oval(ring[0] - 6 - i * 5, ring[1] + i * 11, 4, 6.5, 0.5, 8)); }

    // ---- slots ----
    const empty: [string, Path2D, Pt, "l" | "r"][] = [
      ["SIGHT", poly(GP(SLOTS.sight!)), G(250, -40), "l"],
      ["ACTION", poly(GP(SLOTS.action!)), G(-6, 10), "r"],
      ["GRIP", poly(GP(SLOTS.grip!)), G(40, 250), "r"],
      ["CHARM", oval(...G(14, 470), 34, 34, 0, 12), G(60, 500), "l"],
      ["ROUND", poly(GP([[596, 420], [596, 340], [612, 306], [626, 290], [640, 306], [656, 340], [656, 420]])), G(668, 400), "l"],
    ];
    for (const [name, path, at, al] of empty) {
      slotOutline(c, path, t, P.acid, false);
      tag(c, at[0], at[1], "+ " + name, "empty", al);
    }
    // fitted
    tag(c, ...G(500, 396), "KETTLE DRUM", "fit");
    tag(c, ...G(716, 196), "TESLA COIL", "fit");
    // the open slot: barrel
    const bar = poly(GP(SLOTS.barrel!));
    slotOutline(c, bar, t, P.magenta, true);
    const b0 = G(610, 62), tray: Pt = [cx + 146, 200];
    const lead = poly([b0, [b0[0], tray[1] + 40], [b0[0] + 30, tray[1]], tray], false);
    c.lineJoin = "miter"; c.strokeStyle = P.ink; c.lineWidth = 10; c.stroke(lead); c.strokeStyle = P.magenta; c.lineWidth = 4.5; c.stroke(lead);
    c.fillStyle = P.ink; c.fill(star(b0[0], b0[1], 12, 12, 2, 0)); c.fillStyle = P.white; c.fill(star(b0[0], b0[1], 7, 7, 2, 0));
    tag(c, ...G(434, 22), "BARREL", "active");

    // ---- picker tray ----
    const tx = cx + 152, ty = 62;
    text(c, "FIT A BARREL", tx + 8, ty - 22, 17, { fill: P.white, shadow: P.magenta, so: 2.4, weight: 4.2, lw: 2.4 });
    body(c, "3 stamped  ·  the form a shot takes", tx + 196, ty - 22, 13, P.ice);
    BARRELS.forEach((p, i) => { if (i !== 1) card(c, tx + i * 186, ty + (i === 2 ? 8 : 0), p, t, false, i); });
    card(c, tx + 186, ty + 4, BARRELS[1]!, t, true, 1);

    // ---- header ----
    panel(c, 22, 18, 330, 66, { skew: -0.22, fill: P.ink, slab: P.furnace, edge: "#44208a", tilt: -3 });
    text(c, "THE SMITHY", 46, 64, 30, { fill: P.white, hi: P.brassHi, shadow: "#44208a", ink: null, weight: 6.5 });
    panel(c, 22, 100, 286, 60, { skew: -0.2, fill: "rgba(18,8,34,0.88)", slab: "#44208a", so: 4, tilt: -2 });
    body(c, "RUN 12 ENDED ON FLOOR 4", 40, 124, 13, P.ice);
    body(c, "STAMPED", 40, 146, 13, P.brassHi);
    text(c, "7/40", 112, 148, 15, { fill: P.brass, ink: null, weight: 3.6 });
    for (let i = 0; i < 10; i++) { c.fillStyle = i < 2 ? P.brass : "#44208a"; c.fill(poly([[186 + i * 10, 148], [189 + i * 10, 134], [195 + i * 10, 134], [192 + i * 10, 148]])); }

    // ---- climb ----
    const bx = W - 372, by = H - 112, pulse = (Math.sin(t * 3) + 1) / 2;
    panel(c, bx, by, 330, 78, { skew: 0.3, fill: P.acid, slab: P.magenta, so: 8 + pulse * 3, lw: 4, tilt: -5 });
    text(c, "CLIMB", bx + 50, by + 58, 42, { fill: P.ink, ink: null, weight: 10 });
    for (let i = 0; i < 3; i++) { const ax = bx + 236 + i * 26 + ((t * 30) % 8), ay = by + 16 - i * 1.2; c.globalAlpha = 0.4 + i * 0.3; c.fillStyle = P.ink; c.fill(poly([[ax, ay], [ax + 13, ay], [ax + 31, ay + 21], [ax + 13, ay + 42], [ax, ay + 42], [ax + 18, ay + 21]])); }
    c.globalAlpha = 1;
    body(c, "ENTER  ·  START RUN 13", W - 40, H - 14, 13, P.ice, 0, "right");
    body(c, "CLICK A DOTTED SLOT TO FIT A STAMPED PART   ·   RIGHT-CLICK A FITTED PART TO TAKE IT OFF", 34, H - 14, 13, "#b9a2ff");
    void TAU;
  },
};
