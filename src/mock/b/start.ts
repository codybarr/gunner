// Style mock B, view 1: the first room of a run. The room is baked once; bodies, effects and HUD are drawn per frame.
import { brassBit, drudge, hero, ramhorn, skitter, splat } from "./actors";
import { drawGun } from "./gun";
import { P, TAU, blob, body, cel, crescent, hatch, jit, oval, panel, poly, rng, speedLines, star, taper, text, textW, type Ctx, type Pt, type Scene } from "./kit";

const WT = 30, WB = 204; // wall cap and wall base (floor starts here)

function neon(c: Ctx, p: Path2D, color: string, w = 5, on = 1): void {
  c.lineCap = "round"; c.lineJoin = "round";
  c.strokeStyle = P.ink; c.lineWidth = w * 2.4; c.stroke(p);
  c.globalAlpha = 0.3 * on; c.strokeStyle = color; c.lineWidth = w * 3.4; c.stroke(p);
  c.globalAlpha = 0.35 + 0.65 * on; c.lineWidth = w * 1.5; c.stroke(p);
  c.globalAlpha = on; c.strokeStyle = P.white; c.lineWidth = w * 0.5; c.stroke(p);
  c.globalAlpha = 1;
}
function neonText(c: Ctx, s: string, x: number, y: number, size: number, color: string, on = 1, align: "l" | "c" | "r" = "c"): void {
  const wt = size * 0.13;
  c.globalAlpha = 0.3 * on; text(c, s, x, y, size, { fill: color, ink: null, weight: wt * 3.6, align, skew: 0 });
  c.globalAlpha = 0.35 + 0.65 * on; text(c, s, x, y, size, { fill: color, ink: null, weight: wt * 1.7, align, skew: 0 });
  c.globalAlpha = on; text(c, s, x, y, size, { fill: P.white, ink: null, weight: wt * 0.6, align, skew: 0 });
  c.globalAlpha = 1;
}

/** A hard-edged pool of coloured light thrown on the floor from the wall. */
function pool(c: Ctx, x: number, w0: number, w1: number, len: number, color: string, a = 0.2): void {
  c.save();
  c.globalCompositeOperation = "screen";
  c.fillStyle = color;
  c.globalAlpha = a; c.fill(poly([[x - w0, WB], [x + w0, WB], [x + w1, WB + len], [x - w1, WB + len]]));
  c.globalAlpha = a * 0.9; c.fill(poly([[x - w0 * 0.7, WB], [x + w0 * 0.7, WB], [x + w1 * 0.55, WB + len * 0.6], [x - w1 * 0.55, WB + len * 0.6]]));
  c.restore();
}

function shadowOf(c: Ctx, pts: Pt[]): void { c.fillStyle = "rgba(14,5,34,0.55)"; c.fill(poly(pts)); }

function crate(c: Ctx, x: number, y: number, w: number, h: number, d: number, top: string, front: string, dark: string, r: () => number): void {
  shadowOf(c, [[x + w, y], [x + w + d * 1.1, y - d * 0.3], [x + w + d * 1.1, y - h - d * 0.5], [x + w, y - h]]);
  const f = poly(jit([[x, y - h], [x + w, y - h], [x + w, y], [x, y]], 1.5, r));
  const tp = poly(jit([[x + 5, y - h - d], [x + w + 5, y - h - d], [x + w, y - h], [x, y - h]], 1.5, r));
  cel(c, f, { base: front, shade: dark, sd: 9, lw: 3, rim: P.cyan, rimDir: [1, 0], rw: 3 }, (k) => {
    k.fillStyle = dark; k.fillRect(x, y - h, w, 7); k.fillRect(x, y - 9, w, 9);
    taper(k, [[x + 6, y - h + 10], [x + w * 0.5, y - h * 0.5], [x + w - 6, y - 12]], 7, dark, 0.1, 0.1);
  });
  cel(c, tp, { base: top, hi: P.white, hw: 2, lw: 3 }, (k) => {
    for (let i = 1; i < 3; i++) taper(k, [[x + (w * i) / 3 + 4, y - h - d], [x + (w * i) / 3, y - h]], 2.5, front, 0.2, 0.2);
  });
}

function barrel(c: Ctx, x: number, y: number, r: number, h: number, base: string, shade: string, top: string, stripe: string): void {
  shadowOf(c, [[x + r * 0.6, y + r * 0.2], [x + r * 2.2, y - r * 0.5], [x + r * 2.2, y - h - r * 0.2], [x + r, y - h]]);
  const b = new Path2D();
  b.moveTo(x - r, y - h); b.lineTo(x - r, y); b.quadraticCurveTo(x, y + r * 0.7, x + r, y); b.lineTo(x + r, y - h); b.closePath();
  cel(c, b, { base, shade, sd: r * 0.55, hi: P.haze, hw: 3, lw: 3, rim: P.cyan, rimDir: [1, 0], rw: 3, light: [-1, 0] }, (k) => {
    k.fillStyle = stripe; k.fillRect(x - r, y - h * 0.62, r * 2, h * 0.2);
    k.fillStyle = P.ink; k.fillRect(x - r, y - h * 0.3, r * 2, 3.5); k.fillRect(x - r, y - h * 0.72, r * 2, 3.5);
  });
  cel(c, oval(x, y - h, r, r * 0.42, 0, 12), { base: top, hi: P.white, hw: 2, lw: 3 }, (k) => {
    k.strokeStyle = shade; k.lineWidth = 3; k.stroke(oval(x, y - h, r * 0.66, r * 0.26, 0, 10));
    k.fillStyle = P.ink; k.fill(oval(x + r * 0.3, y - h + 1, 4, 2.4, 0, 6));
  });
}

function bake(c: Ctx, W: number, H: number): void {
  const r = rng(22), cx = W / 2;

  // ---- floor: riveted plates, three tones, bevelled toward the light ----
  c.fillStyle = "#170a36"; c.fillRect(0, 0, W, H);
  const tones = ["#361a78", "#3c1e85", "#31176f", "#40218c", "#371b7b"];
  const pw = 136, ph = 94;
  for (let row = 0, y = WB - 12; y < H + ph; y += ph, row++) {
    for (let x = -((row % 2) * pw) / 2 - 24; x < W + pw; x += pw) {
      const p = poly(jit([[x + 3, y + 3], [x + pw - 3, y + 3], [x + pw - 3, y + ph - 3], [x + 3, y + ph - 3]], 2.4, r));
      c.fillStyle = tones[(r() * tones.length) | 0]!; c.fill(p);
      c.save(); c.clip(p);
      crescent(c, p, -3, -3, "#5b36b8"); crescent(c, p, 3.5, 3.5, "#220f55");
      if (r() < 0.3) hatch(c, null, [x + r() * 60, y + r() * 40, 50 + r() * 40, 30 + r() * 30], 7, "#2a1262", 1.6);
      if (r() < 0.2) { const sx = x + 20 + r() * 80, sy = y + 15 + r() * 50; taper(c, [[sx, sy], [sx + 20 + r() * 30, sy + 12 * (r() - 0.5)], [sx + 44 + r() * 30, sy + 30 * (r() - 0.3)]], 3.4, "#1c0c46", 0.1, 0.8); }
      if (r() < 0.6) for (const [qx, qy] of [[x + 13, y + 13], [x + pw - 13, y + 13], [x + pw - 13, y + ph - 13], [x + 13, y + ph - 13]] as Pt[]) {
        c.fillStyle = "#220f55"; c.fill(oval(qx + 1, qy + 1.2, 3.6, 3.6, 0, 6)); c.fillStyle = "#6a44cc"; c.fill(oval(qx, qy, 2.4, 2.4, 0, 6));
      }
      c.restore();
    }
  }
  // stencilled room number and hazard apron by the door
  c.globalAlpha = 0.55; text(c, "01", cx - 40, H - 250, 170, { fill: "#4c2aa6", ink: null, weight: 30, skew: 0.3, align: "c" }); c.globalAlpha = 1;
  const apron = poly([[cx - 190, WB], [cx + 190, WB], [cx + 214, WB + 40], [cx - 214, WB + 40]]);
  c.fillStyle = "#1a0b3c"; c.fill(apron);
  c.save(); c.clip(apron); c.fillStyle = P.acid; c.globalAlpha = 0.9;
  for (let x = cx - 260; x < cx + 260; x += 44) c.fill(poly([[x, WB + 42], [x + 22, WB + 42], [x + 56, WB - 2], [x + 34, WB - 2]]));
  c.globalAlpha = 1; c.fillStyle = "#31176f";
  for (let i = 0; i < 26; i++) c.fill(oval(cx - 200 + r() * 400, WB + r() * 40, 4 + r() * 12, 2 + r() * 5, r(), 6));
  c.restore();

  // worn painted guide line and a big maintenance hatch
  const guide: Pt[] = [[-10, H * 0.5 + 120], [cx - 420, H * 0.5 + 126], [cx - 300, H * 0.5 + 196], [cx + 240, H * 0.5 + 204], [cx + 330, H * 0.5 + 130], [W + 10, H * 0.5 + 124]];
  c.lineJoin = "miter"; c.setLineDash([70, 14, 26, 18]); c.strokeStyle = "#1a0b3c"; c.lineWidth = 15; c.stroke(poly(guide, false));
  c.strokeStyle = "#1fa0c4"; c.lineWidth = 9; c.globalAlpha = 0.8; c.stroke(poly(guide, false)); c.globalAlpha = 1; c.setLineDash([]);
  const hx0 = cx + 40, hy0 = WB + 150;
  cel(c, oval(hx0, hy0, 150, 62, 0, 16), { base: "#2a1466", shade: "#1a0b3c", sd: 5, hi: "#6a44cc", hw: 3, lw: 3.4 }, (k) => {
    k.strokeStyle = "#170a36"; k.lineWidth = 5; k.stroke(oval(hx0, hy0, 120, 49, 0, 16));
    k.strokeStyle = "#5b36b8"; k.lineWidth = 2; k.stroke(oval(hx0 - 1, hy0 - 1.5, 120, 49, 0, 16));
    hatch(k, oval(hx0, hy0, 112, 44, 0, 16), [hx0 - 120, hy0 - 50, 240, 100], 15, "#3c1e85", 6);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; k.fillStyle = "#6a44cc"; k.fill(oval(hx0 + Math.cos(a) * 135, hy0 + Math.sin(a) * 55, 4, 3, 0, 6)); }
  });

  // puddles: dark mirrors with hard neon streaks
  const puddle = (x: number, y: number, rx: number, ry: number, cols: string[]): void => {
    const pts: Pt[] = [];
    for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU, k = 0.7 + r() * 0.55; pts.push([x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]); }
    const p = blob(pts);
    c.fillStyle = "#12072c"; c.fill(p);
    c.save(); c.clip(p);
    cols.forEach((col, i) => { c.fillStyle = col; c.globalAlpha = 0.75; const sx = x - rx * 0.6 + i * rx * 0.5 + r() * 20; c.fill(poly([[sx, y - ry], [sx + 9 + r() * 12, y - ry], [sx + 2 + r() * 10, y + ry], [sx - 6, y + ry]])); });
    c.globalAlpha = 1; crescent(c, p, 2.5, 3, "#7a55dc");
    c.restore();
  };
  puddle(cx - 360, WB + 120, 90, 30, [P.cyan, P.ice, P.cyan]);
  puddle(cx + 300, WB + 90, 110, 26, [P.magenta, P.pink]);
  puddle(cx + 60, H - 190, 120, 34, [P.magenta, P.cyan, P.acid]);
  puddle(W - 250, H - 330, 80, 24, [P.furnace, P.acid]);
  puddle(210, H - 260, 70, 22, [P.cyan]);

  // old ink splats
  splat(c, cx + 150, H * 0.5 + 150, 26, 3); splat(c, cx - 330, H - 150, 20, 8);

  // light thrown from the wall
  c.fillStyle = "rgba(14,5,34,0.6)"; c.fill(poly([[0, WB], [W, WB], [W, WB + 22], [0, WB + 30]]));
  pool(c, cx - 366, 90, 240, 330, P.cyan, 0.17);
  pool(c, cx + 300, 90, 230, 300, P.magenta, 0.2);
  pool(c, W - 120, 60, 210, 260, P.furnace, 0.26);
  pool(c, cx, 80, 130, 120, P.acid, 0.1);

  // ---- back wall ----
  c.fillStyle = "#2a1260"; c.fillRect(0, WT, W, WB - WT);
  for (let row = 0, y = WT; y < WB - 30; y += 21, row++) {
    for (let x = -((row % 2) * 30) - 10; x < W; ) {
      const bw = 44 + r() * 26;
      c.fillStyle = ["#371a7c", "#3e1f8a", "#321672", "#45249a"][(r() * 4) | 0]!;
      c.fillRect(x + 2, y + 2, bw - 3, 17);
      c.fillStyle = "#5a36b8"; c.fillRect(x + 2, y + 2, bw - 3, 2.4);
      if (r() < 0.08) { c.fillStyle = "#1c0c46"; c.fillRect(x + 2, y + 2, bw - 3, 17); }
      x += bw;
    }
  }
  // grime: big hard shadow shapes dropping from the cap
  c.fillStyle = "rgba(20,8,48,0.5)";
  for (let x = 0; x < W; x += 90 + r() * 120) c.fill(poly([[x, WT], [x + 60 + r() * 90, WT], [x + 40 + r() * 40, WT + 40 + r() * 70], [x + 14, WT + 26 + r() * 40]]));
  // skirting
  c.fillStyle = "#170a36"; c.fillRect(0, WB - 30, W, 30);
  c.fillStyle = "#4c2aa6"; c.fillRect(0, WB - 30, W, 3);
  // pillars
  for (const px of [70, cx - 520, cx - 272, cx + 130, cx + 480, W - 230]) {
    cel(c, poly([[px, WT - 4], [px + 40, WT - 4], [px + 42, WB + 5], [px - 2, WB + 5]]), { base: "#4a27a4", shade: "#22105a", sd: 12, hi: "#8a66ee", hw: 3, lw: 3.2, light: [-1, 0] }, (k) => {
      for (let y = WT + 22; y < WB; y += 44) { k.fillStyle = P.ink; k.fill(oval(px + 12, y, 3.6, 3.6, 0, 6)); k.fillStyle = "#8a66ee"; k.fill(oval(px + 11, y - 1, 2, 2, 0, 6)); }
    });
  }
  // wall cap
  c.fillStyle = "#0d051c"; c.fillRect(0, 0, W, WT);
  taper(c, [[-20, WT], [W * 0.3, WT + 1.5], [W * 0.7, WT - 1], [W + 20, WT]], 6, P.ink, 0, 0);
  taper(c, [[-20, WT - 5], [W * 0.5, WT - 6], [W + 20, WT - 5]], 2.5, "#4c2aa6", 0, 0);
  taper(c, [[-20, WB + 2], [W * 0.25, WB + 4], [W * 0.6, WB + 1], [W + 20, WB + 3]], 7, P.ink, 0, 0);

  // pipes along the wall
  const pipe = (y: number, th: number, base: string, shade: string, hi: string, x0 = -10, x1 = W + 10): void => {
    cel(c, poly([[x0, y], [x1, y + 1], [x1, y + th + 1], [x0, y + th]]), { base, shade, sd: th * 0.45, hi, hw: 2.4, lw: 3, light: [0, -1] });
    for (let x = x0 + 80 + r() * 60; x < x1 - 30; x += 190 + r() * 80)
      cel(c, poly([[x, y - 4], [x + 15, y - 4], [x + 15, y + th + 5], [x, y + th + 5]]), { base: shade, hi, hw: 2, lw: 2.6 });
  };
  pipe(50, 20, "#1f9ab8", "#14507e", P.ice);
  pipe(78, 9, P.brass, P.brassShade, P.brassHi, -10, cx - 210);
  pipe(150, 12, "#b0246e", "#5e1050", P.pink, cx + 150, W + 10);
  // drooping cables
  for (const [a, b, sag] of [[cx - 520, cx - 272, 34], [cx + 130, cx + 480, 44], [80, cx - 520, 26]] as [number, number, number][])
    taper(c, [[a + 20, WT + 6], [(a + b) / 2, WT + 6 + sag], [b + 20, WT + 6]], 4, P.ink, 0, 0);

  // door: a barred shutter
  const dw = 110;
  cel(c, poly([[cx - dw - 16, WT + 4], [cx + dw + 16, WT + 4], [cx + dw + 20, WB + 4], [cx - dw - 20, WB + 4]]), { base: "#5350b4", shade: "#2a1f6e", sd: 10, hi: "#aab4ff", hw: 3, lw: 3.6 });
  cel(c, poly([[cx - dw, WT + 22], [cx + dw, WT + 22], [cx + dw, WB + 2], [cx - dw, WB + 2]]), { base: "#241056", lw: 3 }, (k) => {
    for (let y = WT + 30; y < WB; y += 15) { k.fillStyle = "#37207e"; k.fillRect(cx - dw, y, dw * 2, 9); k.fillStyle = "#5a3fb8"; k.fillRect(cx - dw, y, dw * 2, 2.4); }
  });
  for (const s of [-1, 1]) taper(c, [[cx - s * (dw - 6), WT + 34], [cx, (WT + WB) / 2 + 12], [cx + s * (dw - 6), WB - 12]], 15, P.ink, 0, 0);
  for (const s of [-1, 1]) taper(c, [[cx - s * (dw - 6), WT + 33], [cx, (WT + WB) / 2 + 11], [cx + s * (dw - 6), WB - 13]], 8, "#5350b4", 0, 0);
  cel(c, oval(cx, (WT + WB) / 2 + 12, 20, 20, 0, 8), { base: P.brass, shade: P.brassShade, sd: 7, hi: P.brassHi, hw: 3, lw: 3 });
  c.fillStyle = P.ink; c.fill(poly([[cx - 4, (WT + WB) / 2 + 4], [cx + 4, (WT + WB) / 2 + 4], [cx + 6, (WT + WB) / 2 + 22], [cx - 6, (WT + WB) / 2 + 22]]));

  // vents the horde pours from
  for (const vx of [cx - 212, cx + 305]) {
    cel(c, oval(vx, 122, 50, 50, 0, 12), { base: "#5350b4", shade: "#2a1f6e", sd: 9, hi: "#aab4ff", hw: 3, lw: 3.6 });
    cel(c, oval(vx, 122, 38, 38, 0, 12), { base: "#0a0416", lw: 2.6 }, (k) => {
      for (let i = -2; i <= 2; i++) { k.fillStyle = "#3d3a78"; k.fill(poly([[vx + i * 17 - 4, 80], [vx + i * 17 + 3, 80], [vx + i * 17 + 5, 164], [vx + i * 17 - 3, 164]])); }
    });
    for (let i = 0; i < 6; i++) { const sx = vx - 34 + i * 14 + r() * 6; taper(c, [[sx, 150], [sx + r() * 4 - 2, 176 + r() * 14], [sx + r() * 6 - 3, 196 + r() * 26]], 9 + r() * 6, "#0d051c", 0.02, 0.85); }
    splat(c, vx, WB + 26, 30, vx);
  }

  // furnace hatch (far right)
  const fx = W - 120;
  cel(c, poly([[fx - 66, WB + 3], [fx - 66, 96], [fx - 40, 62], [fx + 40, 62], [fx + 66, 96], [fx + 66, WB + 3]]), { base: "#5350b4", shade: "#2a1f6e", sd: 9, hi: "#aab4ff", hw: 3, lw: 3.6 });
  cel(c, poly([[fx - 46, WB - 6], [fx - 46, 104], [fx - 28, 82], [fx + 28, 82], [fx + 46, 104], [fx + 46, WB - 6]]), { base: P.furnace, lw: 3 }, (k) => {
    k.fillStyle = P.acid; k.fill(blob([[fx - 30, WB], [fx - 26, 130], [fx, 108], [26 + fx, 130], [fx + 30, WB]]));
    k.fillStyle = P.white; k.fill(blob([[fx - 14, WB], [fx - 12, 158], [fx, 144], [12 + fx, 158], [fx + 14, WB]]));
    for (let i = -1; i <= 1; i++) { k.fillStyle = P.ink; k.fillRect(fx + i * 24 - 4, 80, 8, 130); }
    k.fillRect(fx - 50, 128, 100, 7);
  });

  // sign boards (the tubes themselves are drawn live so they can flicker)
  cel(c, poly([[cx - 452, 86], [cx - 280, 83], [cx - 278, 146], [cx - 450, 149]]), { base: "#12072c", lw: 3.4, hi: "#4c2aa6", hw: 2.5 });
  cel(c, poly([[cx + 176, 44], [cx + 262, 46], [cx + 260, 182], [cx + 178, 180]]), { base: "#12072c", lw: 3.4, hi: "#4c2aa6", hw: 2.5 });
  cel(c, poly([[cx - 56, WT - 22], [cx + 56, WT - 22], [cx + 52, WT + 14], [cx - 52, WT + 14]]), { base: "#12072c", lw: 3 });

  // ---- props ----
  // left service pipe with a valve, running down the room edge
  cel(c, poly([[10, WB - 40], [44, WB - 40], [46, H + 10], [8, H + 10]]), { base: "#1f9ab8", shade: "#14507e", sd: 13, hi: P.ice, hw: 3, lw: 3.4, light: [-1, 0], rim: P.magenta, rimDir: [1, 0], rw: 3 });
  for (let y = WB + 60; y < H; y += 170) cel(c, poly([[4, y], [52, y], [52, y + 18], [4, y + 18]]), { base: "#14507e", hi: P.ice, hw: 2.4, lw: 3 });
  cel(c, oval(62, WB + 150, 24, 24, 0, 8), { base: P.magenta, shade: "#8c1456", sd: 7, hi: P.pink, hw: 3, lw: 3 }, (k) => { k.fillStyle = "#12072c"; for (let i = 0; i < 4; i++) k.fill(oval(62 + Math.cos(i * 1.57 + 0.78) * 12, WB + 150 + Math.sin(i * 1.57 + 0.78) * 12, 6, 6, 0, 6)); });

  crate(c, 92, WB + 96, 104, 70, 46, "#2bb6cf", "#1c7696", "#124a74", r);
  crate(c, 210, WB + 70, 74, 52, 36, "#e0388c", "#a41e68", "#5e1050", r);
  crate(c, 112, WB + 12, 62, 44, 30, "#e0388c", "#a41e68", "#5e1050", r);
  barrel(c, 322, WB + 60, 26, 58, "#5350b4", "#2a1f6e", "#7f86d8", P.acid);
  barrel(c, W - 250, WB + 110, 27, 60, "#1c7696", "#124a74", "#2bb6cf", P.magenta);
  barrel(c, W - 196, WB + 142, 27, 60, "#5350b4", "#2a1f6e", "#7f86d8", P.acid);
  // coal cart
  const kx = cx + 380, ky = WB + 92;
  shadowOf(c, [[kx + 120, ky], [kx + 170, ky - 14], [kx + 170, ky - 70], [kx + 120, ky - 60]]);
  for (const wx of [kx + 22, kx + 98]) cel(c, oval(wx, ky + 2, 15, 15, 0, 9), { base: "#2a1f6e", hi: "#7f86d8", hw: 3, lw: 3 });
  cel(c, poly([[kx - 6, ky - 60], [kx + 126, ky - 60], [kx + 114, ky - 4], [kx + 6, ky - 4]]), { base: "#5350b4", shade: "#2a1f6e", sd: 12, hi: "#aab4ff", hw: 3, lw: 3.4, rim: P.furnace, rimDir: [1, 0], rw: 4 }, (k) => { k.fillStyle = P.ink; k.fillRect(kx - 10, ky - 40, 150, 5); });
  cel(c, blob([[kx - 2, ky - 58], [kx + 16, ky - 84], [kx + 48, ky - 92], [kx + 84, ky - 88], [kx + 112, ky - 76], [kx + 122, ky - 58]]), { base: "#170b28", hi: "#3a1d7a", hw: 6, lw: 3 }, (k) => {
    for (const [ex, ey] of [[kx + 30, ky - 70], [kx + 70, ky - 78], [kx + 96, ky - 66]] as Pt[]) { k.fillStyle = P.furnace; k.fill(oval(ex, ey, 7, 4, 0.3, 6)); k.fillStyle = P.acid; k.fill(oval(ex, ey, 3, 1.8, 0.3, 6)); }
  });
  // floor grate
  const gx = cx - 330, gy = H * 0.5 + 250;
  cel(c, poly([[gx, gy], [gx + 130, gy - 2], [gx + 138, gy + 54], [gx - 8, gy + 56]]), { base: "#0a0416", lw: 3.4 }, (k) => {
    for (let i = 0; i < 9; i++) { k.fillStyle = "#5350b4"; k.fillRect(gx - 4 + i * 16, gy - 4, 7, 64); k.fillStyle = "#aab4ff"; k.fillRect(gx - 4 + i * 16, gy - 4, 2, 64); }
  });
  // brazier drum (fire is live)
  const bx = cx + 215, by = H - 96;
  barrel(c, bx, by, 34, 46, "#3d3a78", "#1a0f4a", "#12072c", P.furnace);
  c.save(); c.globalCompositeOperation = "screen"; c.fillStyle = P.furnace; c.globalAlpha = 0.22; c.fill(oval(bx, by + 6, 150, 62, 0, 12)); c.globalAlpha = 0.2; c.fill(oval(bx, by + 4, 90, 36, 0, 10)); c.restore();
  // scattered bolts and spent brass
  for (let i = 0; i < 40; i++) {
    const x = r() * W, y = WB + 40 + r() * (H - WB - 60);
    c.fillStyle = r() < 0.4 ? "#8a66ee" : "#12072c"; c.fill(oval(x, y, 2 + r() * 3, 1.5 + r() * 2, r() * 3, 5));
  }
}

// ---- live layer ----
interface Mob { k: "d" | "s" | "r"; x: number; y: number; seed: number; s?: number }

function tellLane(c: Ctx, x: number, y: number, ang: number, len: number, t: number): void {
  const hw = 36, prog = (t * 0.8) % 1;
  c.save(); c.translate(x, y); c.rotate(ang); c.transform(1, 0, 0, 0.82, 0, 0);
  c.fillStyle = P.danger;
  c.globalAlpha = 0.2; c.fillRect(60, -hw, len, hw * 2);
  c.globalAlpha = 0.28; c.fillRect(60, -hw, len * prog, hw * 2);
  c.globalAlpha = 1;
  for (const s of [-1, 1]) for (let d = 60; d < len + 60; d += 46) c.fillRect(d, s * hw - 2.5, 30, 5);
  for (let i = 0; i < 9; i++) {
    const d = 70 + ((i * 78 + t * 240) % len);
    c.globalAlpha = 0.95 - (d / len) * 0.5;
    c.fill(poly([[d, -hw + 9], [d + 15, -hw + 9], [d + 38, 0], [d + 15, hw - 9], [d, hw - 9], [d + 23, 0]]));
  }
  c.globalAlpha = 1;
  c.fill(poly([[len + 60, -hw - 14], [len + 112, 0], [len + 60, hw + 14]]));
  c.restore();
}

function fire(c: Ctx, x: number, y: number, s: number, t: number): void {
  const fl = (ph: number, w: number, h: number, col: string): void => {
    const a = Math.sin(t * 9 + ph) * 5 * s, b = Math.sin(t * 13 + ph * 2) * 4 * s;
    c.fillStyle = col;
    c.fill(blob([[x - w, y], [x - w * 0.9 + b, y - h * 0.5], [x - w * 0.2 + a, y - h * 0.7], [x + a * 1.6, y - h - b], [x + w * 0.4 + b, y - h * 0.6], [x + w * 0.95, y - h * 0.4 + a], [x + w, y]]));
  };
  fl(0, 30 * s, 62 * s, P.furnace); fl(1.7, 21 * s, 44 * s, P.acid); fl(3.1, 11 * s, 26 * s, P.white);
}

function steam(c: Ctx, x: number, y: number, t: number, seed: number, n = 5, rise = 110): void {
  for (let i = 0; i < n; i++) {
    const ph = (t * 0.35 + i / n + seed) % 1;
    const px = x + Math.sin(ph * 5 + i * 2 + seed) * 16 + ph * 22, py = y - ph * rise, rr = 9 + ph * 24;
    c.globalAlpha = ph < 0.55 ? 0.5 : ph < 0.8 ? 0.3 : 0.14;
    c.fillStyle = "#b9a2ff"; c.fill(oval(px, py, rr, rr * 0.8, i, 7));
    c.fillStyle = "#ece6ff"; c.fill(oval(px - rr * 0.22, py - rr * 0.22, rr * 0.55, rr * 0.42, i, 6));
  }
  c.globalAlpha = 1;
}

function bullet(c: Ctx, x: number, y: number, ang: number, len = 86): void {
  c.save(); c.translate(x, y); c.rotate(ang);
  taper(c, [[-len, 0], [-len * 0.4, 0], [6, 0]], 13, P.ink, 0.6, 0.02);
  taper(c, [[-len + 6, 0], [-len * 0.4, 0], [4, 0]], 8.5, P.brass, 0.6, 0.02);
  taper(c, [[-len * 0.6, 0], [0, 0]], 3.6, P.acid, 0.6, 0.02);
  c.fillStyle = P.white; c.fill(poly([[-9, -4.2], [6, -3], [12, 0], [6, 3], [-9, 4.2]]));
  c.restore();
}

function muzzleFlash(c: Ctx, x: number, y: number, ang: number, k: number): void {
  if (k <= 0.02) return;
  c.save(); c.translate(x, y); c.rotate(ang); c.scale(0.55 + k * 0.6, 0.55 + k * 0.6);
  const sh = (s: number): Path2D => poly([[-8 * s, 0], [4 * s, -10 * s], [-2 * s, -34 * s], [20 * s, -14 * s], [34 * s, -30 * s], [38 * s, -9 * s], [92 * s, 0], [38 * s, 9 * s], [34 * s, 30 * s], [20 * s, 14 * s], [-2 * s, 34 * s], [4 * s, 10 * s]]);
  c.lineJoin = "miter"; c.strokeStyle = P.ink; c.lineWidth = 7; c.stroke(sh(1));
  c.fillStyle = P.magenta; c.fill(sh(1));
  c.save(); c.translate(3, 0); c.fillStyle = P.acid; c.fill(sh(0.8)); c.fillStyle = P.white; c.fill(sh(0.5)); c.restore();
  c.restore();
}

function impact(c: Ctx, x: number, y: number, k: number, shot: number): void {
  const r = rng(40 + shot);
  const rot = r() * TAU, s = 0.5 + k * 0.28;
  c.save(); c.translate(x, y);
  speedLines(c, 0, 0, 96 * s, 190, 22, r, "rgba(255,251,238,0.5)", 5);
  c.lineJoin = "miter"; c.miterLimit = 10;
  const big = star(0, 0, 74 * s, 24 * s, 9, rot, r);
  c.strokeStyle = P.ink; c.lineWidth = 8; c.stroke(big);
  c.fillStyle = P.magenta; c.fill(big);
  c.fillStyle = P.acid; c.fill(star(0, 0, 54 * s, 18 * s, 9, rot + 0.1, r));
  c.fillStyle = P.white; c.fill(star(0, 0, 36 * s, 13 * s, 8, rot, r));
  for (let i = 0; i < 9; i++) {
    const a = r() * TAU, d0 = 60 * s + r() * 20, d1 = d0 + 30 + r() * 60 * s;
    taper(c, [[Math.cos(a) * d0, Math.sin(a) * d0], [Math.cos(a) * d1, Math.sin(a) * d1]], 6, i % 3 ? P.acid : P.white, 0.1, 0.9);
  }
  for (let i = 0; i < 6; i++) { // soot shards knocked off the body
    const a = -0.9 + r() * 1.8, d = 70 + r() * 70, px = Math.cos(a) * d, py = Math.sin(a) * d - 10;
    c.fillStyle = "#0a0416"; c.fill(poly([[px, py], [px + 12 + r() * 10, py - 5], [px + 5, py + 9 + r() * 6]]));
  }
  c.restore();
}

function hud(c: Ctx, W: number, H: number, t: number): void {
  // ---- floor plate (top left) ----
  panel(c, 22, 18, 262, 62, { skew: -0.22, fill: P.ink, slab: P.magenta, edge: "#44208a", tilt: -3 });
  text(c, "FLOOR 1", 44, 62, 30, { fill: P.white, hi: P.ice, shadow: "#44208a", ink: null, weight: 6.5 });
  body(c, "THE COALWAY  ·  ROOM 1 / 5", 300, 44, 13, P.ice);
  // climb track: rooms, bench, floor 2, bench, proof
  const tx = 40, ty = 128;
  panel(c, 18, 112, 268, 48, { skew: -0.2, fill: "rgba(18,8,34,0.88)", slab: "#44208a", so: 4, tilt: -2 });
  taper(c, [[tx, ty], [tx + 120, ty - 1], [tx + 226, ty - 3]], 2.4, "#6a37c4", 0, 0);
  for (let i = 0; i < 5; i++) {
    const p = star(tx + 4 + i * 17, ty, 6.5, 6.5, 2, 0);
    c.strokeStyle = P.ink; c.lineWidth = 3.5; c.stroke(p); c.fillStyle = i === 0 ? P.acid : "#6a37c4"; c.fill(p);
  }
  const node = (x: number, label: string, col: string, big = false): void => {
    const y = ty - (x - tx) * 0.012;
    const p = star(x, y, big ? 13 : 9, big ? 7 : 8, big ? 8 : 3, big ? t * 0.5 : 0.52);
    c.strokeStyle = P.ink; c.lineWidth = 4; c.lineJoin = "round"; c.stroke(p); c.fillStyle = col; c.fill(p);
    text(c, label, x, y + 23, 7.5, { fill: col, ink: null, weight: 1.9, align: "c", skew: 0.15 });
  };
  node(tx + 104, "BENCH", "#9a6cf0"); node(tx + 146, "F2", "#9a6cf0"); node(tx + 186, "BENCH", "#9a6cf0"); node(tx + 232, "PROOF", P.brass, true);

  // ---- wave banner (top centre) ----
  const cx = W / 2;
  const wy = H - 62;
  panel(c, cx - 150, wy, 290, 34, { skew: 0.3, fill: P.acid, slab: P.ink, so: 5 });
  text(c, "WAVE 1/3", cx - 126, wy + 27, 19, { fill: P.ink, ink: null, weight: 4.4 });
  for (let i = 0; i < 9; i++) { c.fillStyle = i < 8 ? P.ink : "rgba(18,8,34,0.25)"; c.fill(poly([[cx + 30 + i * 10, wy + 26], [cx + 34 + i * 10, wy + 8], [cx + 39 + i * 10, wy + 8], [cx + 35 + i * 10, wy + 26]])); }

  // ---- brass (top right) ----
  panel(c, W - 232, 18, 196, 58, { skew: 0.22, fill: P.ink, slab: P.brass, edge: "#44208a", tilt: 3 });
  brassBit(c, W - 190, 48, 17, t * 0.4, 0);
  text(c, "047", W - 56, 62, 30, { fill: P.brass, hi: P.brassHi, ink: null, weight: 6.5, align: "r" });
  body(c, "BRASS", W - 40, 100, 13, P.brassHi, 0, "right");

  // ---- life + dash: strapped to the belt (bottom left) ----
  const by = H - 96;
  panel(c, -30, by, 500, 66, { skew: 0.34, fill: P.ink, slab: P.magenta, tilt: -7, so: 7 });
  c.fillStyle = "#44208a"; for (let i = 0; i < 4; i++) c.fill(oval(18 + i * 150, by + 58 + i * 4.2 - 6, 4, 4, 0, 6));
  text(c, "LIFE", 30, by - 6, 13, { fill: P.pink, weight: 3.2, lw: 2 });
  for (let i = 0; i < 6; i++) {
    const x = 30 + i * 46, y = by + 13 - 5 + i * 1.3;
    const p = poly([[x + 12, y], [x + 46, y + 1], [x + 34, y + 38], [x, y + 37]]);
    if (i < 5) cel(c, p, { base: P.magenta, shade: "#a01060", sd: 7, hi: P.pink, hw: 3, lw: 2.6, ink: "#44208a" }, (k) => { k.fillStyle = P.white; k.fill(poly([[x + 16, y + 5], [x + 26, y + 5], [x + 21, y + 17], [x + 12, y + 17]])); });
    else { c.fillStyle = "#2a1356"; c.fill(p); c.setLineDash([5, 4]); c.strokeStyle = "#a01060"; c.lineWidth = 2.4; c.stroke(p); c.setLineDash([]); }
  }
  text(c, "DASH", 322, by - 2, 13, { fill: P.ice, weight: 3.2, lw: 2 });
  for (let i = 0; i < 3; i++) {
    const x = 322 + i * 34, y = by + 12 + i * 1.2;
    const p = poly([[x, y], [x + 16, y], [x + 34, y + 19], [x + 16, y + 38], [x, y + 38], [x + 18, y + 19]]);
    if (i < 2) cel(c, p, { base: P.cyan, shade: "#0c8fc4", sd: 6, hi: P.white, hw: 2.4, lw: 2.4, ink: "#44208a" });
    else { c.fillStyle = "#2a1356"; c.fill(p); c.save(); c.clip(p); c.fillStyle = P.cyan; c.globalAlpha = 0.8; c.fillRect(x, y + 38 - 38 * ((t * 0.5) % 1), 40, 40); c.restore(); }
  }

  // ---- ammo bandolier + gun readout (bottom right) ----
  panel(c, W - 462, by + 4, 500, 66, { skew: -0.34, fill: P.ink, slab: P.acid, tilt: 7, so: 7 });
  for (let i = 0; i < 8; i++) {
    const x = W - 432 + i * 34, y = by + 3 + i * -1.2 + 4, live = i < 6;
    const cs = poly([[x, y + 20], [x + 20, y + 20], [x + 20, y + 52], [x, y + 52]]);
    const tip = poly([[x + 2, y + 20], [x + 5, y + 7], [x + 10, y + 1], [x + 15, y + 7], [x + 18, y + 20]]);
    if (live) {
      cel(c, tip, { base: "#ff8f2e", shade: "#b23a1c", sd: 4, hi: "#ffe2a0", hw: 2, lw: 2.2, ink: "#44208a" });
      cel(c, cs, { base: P.brass, shade: P.brassShade, sd: 6, hi: P.brassHi, hw: 2.6, lw: 2.2, ink: "#44208a" }, (k) => { k.fillStyle = P.brassShade; k.fillRect(x, y + 46, 20, 3); });
    } else { c.setLineDash([4, 4]); c.strokeStyle = "#6a37c4"; c.lineWidth = 2.2; c.stroke(cs); c.stroke(tip); c.setLineDash([]); }
  }
  text(c, "6", W - 124, by + 54, 44, { fill: P.acid, hi: P.white, ink: null, weight: 10 });
  text(c, "/8", W - 84, by + 54, 22, { fill: "#9a6cf0", ink: null, weight: 5 });
  body(c, "R  RELOAD", W - 34, by + 88, 12, P.ice, 0, "right");
  // gun readout
  const gx = W - 420, gy = by - 122;
  panel(c, gx - 14, gy - 4, 402, 106, { skew: -0.12, fill: "rgba(18,8,34,0.86)", slab: "#44208a", tilt: 4, so: 5 });
  c.save(); c.translate(gx + 6, gy + 12); c.scale(0.2, 0.2); drawGun(c, { lw: 11, detail: false }); c.restore();
  text(c, "PLAIN PISTOL", gx + 164, gy + 24, 13, { fill: P.brass, weight: 3.2, lw: 2 });
  const slots = ["BRL", "ACT", "MAG", "RND", "MUZ", "SGT", "GRP", "CHM"];
  slots.forEach((s, i) => {
    const x = gx + 160 + (i % 4) * 56, y = gy + 38 + Math.floor(i / 4) * 30 + (i % 4) * 0.8;
    const p = poly([[x + 6, y], [x + 52, y], [x + 46, y + 23], [x, y + 23]]);
    c.fillStyle = "#2a1356"; c.fill(p);
    c.setLineDash([5, 4]); c.lineDashOffset = -t * 8; c.strokeStyle = "#9a6cf0"; c.lineWidth = 2; c.stroke(p); c.setLineDash([]);
    text(c, s, x + 27, y + 17, 10, { fill: "#9a6cf0", ink: null, weight: 2.4, align: "c", skew: 0.2 });
  });
}

export const start: Scene = {
  bake,
  draw(c, W, H, t, baked) {
    const cx = W / 2, cy = H / 2 + 50;
    if (baked) c.drawImage(baked, 0, 0, W, H);
    const flick = (seed: number): number => { const v = Math.sin(t * 31 + seed) * Math.sin(t * 7.7 + seed * 3); return v > 0.82 ? 0.25 : 1; };

    // neon tubes
    neon(c, poly([[cx - 443, 93], [cx - 288, 90], [cx - 286, 139], [cx - 443, 142]]), P.cyan, 2.6, 1);
    neonText(c, "FORGE 7", cx - 365, 127, 21, P.cyan, flick(1));
    neonText(c, "HOT", cx + 219, 78, 15, P.magenta, 1);
    const fl2 = flick(5);
    neon(c, blob([[cx + 219, 92], [cx + 240, 124], [cx + 232, 152], [cx + 219, 162], [cx + 206, 152], [cx + 198, 124]]), P.magenta, 3.4, fl2);
    neon(c, blob([[cx + 219, 122], [cx + 228, 140], [cx + 219, 152], [cx + 210, 140]]), P.acid, 2.2, fl2);
    neonText(c, "LOCKED", cx, WT + 7, 11, P.magenta, 0.7 + 0.3 * Math.sin(t * 6));
    for (const s of [-1, 1]) neon(c, poly([[cx + s * 136, WT + 30], [cx + s * 136, WB - 24]], false), P.magenta, 3, 0.75 + 0.25 * Math.sin(t * 6));

    // actors
    const hx = cx - 150, hy = cy + 30;
    const target: Pt = [hx + 372, hy - 116];
    const aim = Math.atan2(target[1] - 62 - (hy - 78), target[0] - (hx + 60));
    const period = 0.42, shot = Math.floor(t / period), ph = (t / period) % 1;
    const kick = Math.max(0, 1 - ph * 2.6);
    const ram: Pt = [hx - 400, hy - 70];
    const mobs: Mob[] = [
      { k: "d", x: target[0], y: target[1], seed: 1 }, { k: "d", x: hx + 520, y: hy + 10, seed: 2 }, { k: "d", x: hx + 420, y: hy + 150, seed: 3, s: 1.06 },
      { k: "d", x: cx - 205, y: WB + 52, seed: 4, s: 0.92 }, { k: "d", x: hx + 640, y: hy - 130, seed: 5 },
      { k: "s", x: hx - 250, y: hy + 150, seed: 1 }, { k: "s", x: hx - 330, y: hy + 208, seed: 2 }, { k: "s", x: hx - 200, y: hy + 236, seed: 3 }, { k: "s", x: hx + 250, y: hy + 220, seed: 4 },
      { k: "r", x: ram[0], y: ram[1], seed: 0 },
    ];

    // floor marks under bodies
    tellLane(c, ram[0], ram[1] - 6, Math.atan2(hy - ram[1], hx - ram[0]), 620, t);
    splat(c, hx + 190, hy + 96, 30, 5);
    for (const [bx, by2, rr] of [[hx + 176, hy + 86, 9], [hx + 214, hy + 104, 7], [hx + 196, hy + 116, 6]] as [number, number, number][]) brassBit(c, bx, by2, rr, bx, (Math.sin(t * 3 + bx) + 1) / 2);
    text(c, "+3", hx + 236, hy + 84, 17, { fill: P.brass, hi: P.brassHi, weight: 4, lw: 2.4, rot: -0.12 });
    // hero's ground ring: ammo ticks and dash arc, worn at the feet
    c.save(); c.translate(hx, hy + 2); c.scale(1, 0.34);
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * 0.18 + (i / 7) * Math.PI * 0.64;
      c.fillStyle = P.ink; c.fill(poly([[Math.cos(a - 0.05) * 66, Math.sin(a - 0.05) * 66], [Math.cos(a + 0.05) * 66, Math.sin(a + 0.05) * 66], [Math.cos(a + 0.05) * 92, Math.sin(a + 0.05) * 92], [Math.cos(a - 0.05) * 92, Math.sin(a - 0.05) * 92]]));
      c.fillStyle = i >= 2 ? P.brass : "#44208a"; c.fill(poly([[Math.cos(a - 0.035) * 70, Math.sin(a - 0.035) * 70], [Math.cos(a + 0.035) * 70, Math.sin(a + 0.035) * 70], [Math.cos(a + 0.035) * 88, Math.sin(a + 0.035) * 88], [Math.cos(a - 0.035) * 88, Math.sin(a - 0.035) * 88]]));
    }
    c.restore();
    // muzzle light on the floor
    c.save(); c.globalCompositeOperation = "screen"; c.fillStyle = P.acid; c.globalAlpha = 0.1 + 0.16 * kick; c.fill(oval(hx + 70, hy + 4, 150, 54, 0, 12)); c.restore();

    // bodies, back to front
    const order: { y: number; f: () => void }[] = mobs.map((m) => ({
      y: m.y,
      f: () => {
        const face = m.x > hx ? -1 : 1;
        if (m.k === "d") drudge(c, m.x, m.y, face, t, m.seed * 2.1, m.s ?? 1, m.seed === 1 ? Math.max(0, 1 - Math.abs(ph - 0.5) * 9) : 0);
        else if (m.k === "s") skitter(c, m.x, m.y, face, t, m.seed * 1.7, 1.05);
        else ramhorn(c, m.x, m.y, face, t, 1, 1);
      },
    }));
    let muzzle: Pt = [0, 0];
    order.push({ y: hy, f: () => { muzzle = hero(c, hx, hy, aim, t, 1.22, kick); } });
    order.sort((a, b) => a.y - b.y).forEach((o) => o.f());

    // brazier fire, steam, vent soot
    fire(c, cx + 215, H - 142, 1, t);
    steam(c, cx - 265, H * 0.5 + 262, t, 0.3);
    steam(c, 70, WB + 130, t, 0.7, 4, 80);
    for (const vx of [cx - 212, cx + 305]) for (let i = 0; i < 5; i++) {
      const p2 = (t * 0.5 + i / 5 + vx) % 1;
      c.globalAlpha = 0.85 * (1 - p2); c.fillStyle = "#0a0416"; c.fill(oval(vx - 24 + i * 12 + Math.sin(p2 * 6 + i) * 8, 150 + p2 * 90, 11 - p2 * 6, 13 - p2 * 6, i, 6));
    }
    c.globalAlpha = 1;

    // shots
    const ang = aim, hit: Pt = [target[0] - 34, target[1] - 44];
    const dist = Math.hypot(hit[0] - muzzle[0], hit[1] - muzzle[1]);
    for (let i = 0; i < 2; i++) {
      const d = ((ph + i) / 2) * dist;
      if (d > 60) bullet(c, muzzle[0] + Math.cos(ang) * d, muzzle[1] + Math.sin(ang) * d, ang, Math.min(96, d - 30));
    }
    // ejected casings
    for (let i = 0; i < 3; i++) {
      const q = (ph * 0.5 + i * 0.33) % 1, ex = hx + 78 + q * 46 + i * 5, ey = hy - 84 - Math.sin(q * Math.PI) * 50 + q * 84;
      c.save(); c.translate(ex, ey); c.rotate(q * 9 + i);
      cel(c, poly([[-7, -3.5], [7, -3.5], [7, 3.5], [-7, 3.5]]), { base: P.brass, shade: P.brassShade, sd: 3, hi: P.brassHi, hw: 1.5, lw: 2 });
      c.restore();
    }
    impact(c, hit[0], hit[1], Math.max(0.35, 1 - Math.abs(ph - 0.5) * 3), shot);
    muzzleFlash(c, muzzle[0], muzzle[1], ang, Math.max(0.4, kick));
    text(c, "KRAK!", hit[0] + 40, hit[1] - 100, 40, { fill: P.acid, hi: P.white, shadow: P.magenta, weight: 10, rot: -0.2, bounce: 0.1, seed: shot % 3 });
    text(c, "14", hit[0] - 74, hit[1] - 70, 24, { fill: P.white, weight: 5.5, rot: 0.1 });

    // drifting soot and embers
    const r = rng(9);
    for (let i = 0; i < 46; i++) {
      const bx = r() * W, by2 = r() * H, sp = 14 + r() * 30, sz = 1.5 + r() * 3.5, em = r() < 0.3;
      const x = (bx + Math.sin(t * 0.7 + i) * 20 + t * 9) % W, y = (((by2 - t * sp) % H) + H) % H;
      c.fillStyle = em ? (i % 2 ? P.furnace : P.acid) : "#0a0416";
      c.fill(poly([[x - sz, y], [x, y - sz * 1.3], [x + sz, y], [x, y + sz * 0.9]]));
    }

    // foreground girders and hanging cable: dark frames with neon rims
    const girder = (pts: Pt[], rimc: string, dir: Pt): void => cel(c, poly(pts), { base: "#0d051c", lw: 4, rim: rimc, rimDir: dir, rw: 4 });
    girder([[-20, H - 250], [40, H - 280], [250, H + 30], [150, H + 30]], P.magenta, [0.4, -1]);
    girder([[W + 20, H - 300], [W - 50, H - 330], [W - 310, H + 30], [W - 200, H + 30]], P.cyan, [-0.4, -1]);
    // corner vignette: hard wedges + hatching, never a soft gradient
    c.fillStyle = "rgba(13,5,28,0.5)";
    c.fill(poly([[W, 0], [W - 260, 0], [W, 170]])); c.fill(poly([[0, H], [0, H - 330], [90, H]]));
    hatch(c, poly([[0, 0], [300, 0], [0, 230]]), [0, 0, 300, 230], 9, "rgba(13,5,28,0.5)", 3);

    hud(c, W, H, t);
  },
};

export { neon, neonText, fire, steam };
void textW;
