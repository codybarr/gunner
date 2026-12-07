// Canvas2D debug view: tiles, circles, lines. The stub renderer until A's lands; afterwards the `?debug=1` overlay.
import { BF, Tile, ZoneKind, type Renderer, type SimState, type Vec2 } from "../core/types";
import { config } from "../config";

const DT = 1 / 60;

/** `overlay`: draw no floor or background, only outlines, so the real renderer shows through. */
export function createDebugDraw(canvas: HTMLCanvasElement, overlay = false): Renderer {
  const ctx = canvas.getContext("2d")!;
  let cssW = 1, cssH = 1, dpr = 1;
  let camX = 0, camY = 0, scale = 32;

  function resize(w: number, h: number, d: number): void {
    cssW = w; cssH = h; dpr = d;
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
  }

  function circle(x: number, y: number, r: number): void {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }

  function draw(s: SimState, alpha: number, _dtReal: number): void {
    const f = s.floor, p = s.player, a = alpha * DT;
    scale = cssH / config.render.viewTiles;
    camX = p.x + p.vx * a;
    camY = p.y + p.vy * a;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    if (!overlay) {
      ctx.fillStyle = "#101216";
      ctx.fillRect(0, 0, cssW, cssH);
    }
    // world transform: 1 unit = 1 tile, +y down
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (cssW / 2 - camX * scale), dpr * (cssH / 2 - camY * scale));
    ctx.lineWidth = 1.5 / scale;
    const hw = cssW / 2 / scale + 1, hh = cssH / 2 / scale + 1;
    const x0 = Math.max(0, Math.floor(camX - hw)), x1 = Math.min(f.w - 1, Math.ceil(camX + hw));
    const y0 = Math.max(0, Math.floor(camY - hh)), y1 = Math.min(f.h - 1, Math.ceil(camY + hh));
    if (!overlay) {
      for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
          const t = f.tiles[ty * f.w + tx];
          if (t === Tile.Void) continue;
          ctx.fillStyle =
            t === Tile.Wall ? "#3a3f4a" :
            t === Tile.Door ? (f.solid[ty * f.w + tx] ? "#6b4a2a" : "#2a2d33") :
            t === Tile.Stair ? (f.stairOpen ? "#d4a017" : "#5a4a20") :
            t === Tile.Vent ? "#4a2020" :
            t === Tile.Slag ? "#7a3010" :
            ((tx + ty) & 1) ? "#262a31" : "#23272d";
          ctx.fillRect(tx, ty, 1.02, 1.02);
        }
      }
    }
    // zones
    const z = s.zones;
    ctx.strokeStyle = "#e0452a";
    for (let i = 0; i < z.n; i++) {
      if (z.kind[i] === ZoneKind.LineTell) {
        ctx.beginPath();
        ctx.moveTo(z.x[i]!, z.y[i]!);
        ctx.lineTo(z.x2[i]!, z.y2[i]!);
        ctx.stroke();
      } else {
        circle(z.x[i]!, z.y[i]!, z.r[i]!);
        ctx.stroke();
      }
    }
    // pickups
    const pk = s.pickups;
    ctx.fillStyle = "#d4a017";
    for (let i = 0; i < pk.n; i++) {
      circle(pk.x[i]!, pk.y[i]!, pk.kind[i] === 0 ? 0.12 : 0.2);
      ctx.fill();
    }
    // enemies
    const en = s.enemies;
    for (let i = 0; i < en.n; i++) {
      if (en.dead[i]) continue;
      ctx.fillStyle = en.flash[i]! > 0 ? "#ffffff" : en.burn[i]! > 0 ? "#5a2a1a" : "#15151a";
      circle(en.x[i]! + en.vx[i]! * a, en.y[i]! + en.vy[i]! * a, en.r[i]!);
      ctx.fill();
      ctx.strokeStyle = "#c8c8d0";
      ctx.stroke();
    }
    // player
    const px = p.x + p.vx * a, py = p.y + p.vy * a;
    ctx.fillStyle = p.flash > 0 ? "#ffffff" : p.safe > 0 ? "#f0d080" : "#d4a017";
    circle(px, py, p.r);
    ctx.fill();
    ctx.strokeStyle = "#000000";
    ctx.stroke();
    ctx.strokeStyle = "#d4a017";
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(p.aim) * 0.9, py + Math.sin(p.aim) * 0.9);
    ctx.stroke();
    // bullets
    const b = s.bullets;
    for (let i = 0; i < b.n; i++) {
      ctx.fillStyle = b.flags[i]! & BF.Enemy ? "#e0452a" : "#ffd24a";
      circle(b.x[i]! + b.vx[i]! * a, b.y[i]! + b.vy[i]! * a, b.r[i]!);
      ctx.fill();
    }
  }

  return {
    resize,
    draw,
    screenToWorld(sx: number, sy: number, out: Vec2): Vec2 {
      out.x = camX + (sx - cssW / 2) / scale;
      out.y = camY + (sy - cssH / 2) / scale;
      return out;
    },
    calls: () => 0,
    dispose() {},
  };
}
