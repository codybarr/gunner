// Neon soot: the smithy's room, painted once per size: brick wall, the arched window onto the undercity, the forge,
// shelves, the lamp, the bench with its blueprint mat and anvil. From style mock B.
import { cityscape } from "./city";
import { P, cel, jit, oval, poly, rng, taper, text, type Ctx, type Pt } from "./kit";

export const BT = 636, LIP = 800; // bench top edge, bench front lip (design units)

export function bakeForge(c: Ctx, W: number, H: number): void {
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
}
