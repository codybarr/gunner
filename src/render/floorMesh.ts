// The floor: two merged meshes per floor, built once from floor.tiles and floor.rooms out of the world atlas.
//   base     opaque, painted back to front: riveted plates, painted lines, puddles, hatches, grates, wall tops, tall
//            brick wall faces with their pipes, pillars, vents, neon signs and props
//   overlay  blended over it: hard wall and prop shadows, and the hard-edged pools of light the walls throw
// Doors and the stair change during a floor, so the renderer draws those live; nothing here is rebuilt in a room.
// A wall whose south side is open shows its face. With wall or void above it the face is tall (FACE_H) and covers
// the tile above: nothing walks there, so nothing is hidden. Everything else keeps the flat top-down footprint.
import * as THREE from "three";
import { Tile, type Floor } from "../core/types";
import { config } from "../config";
import { rng, type Rnd } from "./ink";
import { CAP_H, DEBRIS, FACES, FACE_H, PLATES, PLATE_H, PLATE_W, PUDDLES, SHORT_FACE, SIGNS, TOPS, W, WBOX, WSPR } from "./world";

const VERT = /* glsl */ `
attribute vec3 position;
attribute vec2 uv;
attribute vec4 color;
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
varying vec2 vUv;
varying vec4 vColor;
void main() {
  vUv = uv; vColor = color;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D map;
varying vec2 vUv;
varying vec4 vColor;
void main() {
  vec4 t = texture2D(map, vUv);
  if (t.a < 0.5) discard;
  gl_FragColor = vec4(t.rgb / t.a * vColor.rgb, 1.0);
}`;
/** Premultiplied: colour.a = 0 adds light, colour.a > 0 lays a flat shade. */
const FRAG_OVER = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec4 vColor;
void main() { gl_FragColor = vColor; }`;

export interface FloorMesh { mesh: THREE.Mesh; overlay: THREE.Mesh; build(f: Floor): void; dispose(): void }

type RGB = [number, number, number];
function rgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
function hash(x: number, y: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const WHITE: RGB = [1, 1, 1];

/** A growable vertex stream: positions, uvs, colours, indices. */
class Stream {
  pos: number[] = []; uv: number[] = []; col: number[] = []; idx: number[] = [];
  quad4(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number,
    u0: number, v0: number, u1: number, v1: number, r: number, g: number, b: number, a: number): void {
    // corners clockwise from the top left, world space (+y down)
    const i = this.pos.length / 3;
    this.pos.push(dx, -dy, 0, cx, -cy, 0, bx, -by, 0, ax, -ay, 0);
    this.uv.push(u0, v1, u1, v1, u1, v0, u0, v0);
    for (let k = 0; k < 4; k++) this.col.push(r, g, b, a);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  rect(x0: number, y0: number, x1: number, y1: number, u0: number, v0: number, u1: number, v1: number, c: RGB, a = 1): void {
    this.quad4(x0, y0, x1, y0, x1, y1, x0, y1, u0, v0, u1, v1, c[0], c[1], c[2], a);
  }
  into(geo: THREE.BufferGeometry): void {
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(this.col), 4));
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(this.idx), 1));
  }
}

export function createFloorMesh(map: THREE.Texture): FloorMesh {
  const geo = new THREE.BufferGeometry(), geoOver = new THREE.BufferGeometry();
  const mat = new THREE.RawShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { map: { value: map } }, side: THREE.DoubleSide });
  const matOver = new THREE.RawShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG_OVER, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: false,   // not `transparent`: renderOrder alone decides when it is drawn
   
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(geo, mat), overlay = new THREE.Mesh(geoOver, matOver);
  for (const m of [mesh, overlay]) { m.frustumCulled = false; m.matrixAutoUpdate = false; }
  mesh.renderOrder = 0; overlay.renderOrder = 1;

  function build(f: Floor): void {
    const rc = config.render, pal = rc.palette;
    const B = new Stream(), O = new Stream();
    const w = f.w, h = f.h, T = f.tiles;
    const su = (WSPR[W.solid! * 8]! + WSPR[W.solid! * 8 + 2]!) / 2, sv = (WSPR[W.solid! * 8 + 1]! + WSPR[W.solid! * 8 + 3]!) / 2;
    const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? Tile.Void : T[y * w + x]!);
    const isWall = (x: number, y: number): boolean => at(x, y) === Tile.Wall;
    const walk = (x: number, y: number): boolean => { const t = at(x, y); return t !== Tile.Void && t !== Tile.Wall; };
    /** nothing walks here: a tall face may cover it */
    const dead = (x: number, y: number): boolean => { const t = at(x, y); return t === Tile.Void || t === Tile.Wall; };
    const faced = (x: number, y: number): boolean => isWall(x, y) && !isWall(x, y + 1);
    const tall = (x: number, y: number): boolean => faced(x, y) && dead(x, y - 1);

    // ---- helpers over the atlas
    const solid = (x0: number, y0: number, x1: number, y1: number, c: RGB): void => B.rect(x0, y0, x1, y1, su, sv, su, sv, c);
    /** an atlas entry at its own size, its pivot at (x, y) */
    const spr = (id: number, x: number, y: number, flip = false): void => {
      const o = id * 8, sw = WSPR[o + 4]!, sh = WSPR[o + 5]!, ax = WSPR[o + 6]!, ay = WSPR[o + 7]!;
      const x0 = flip ? x + sw * ax : x - sw * ax, x1 = flip ? x0 - sw : x0 + sw, y1 = y + sh * ay;
      B.rect(x0, y1 - sh, x1, y1, WSPR[o]!, WSPR[o + 1]!, WSPR[o + 2]!, WSPR[o + 3]!, WHITE);
    };
    /** part of an entry's exact box (fractions of it), over a world rect */
    const box = (id: number, x0: number, y0: number, x1: number, y1: number, fu0 = 0, fv0 = 0, fu1 = 1, fv1 = 1): void => {
      const o = id * 4, u0 = WBOX[o]!, v0 = WBOX[o + 1]!, du = WBOX[o + 2]! - u0, dv = WBOX[o + 3]! - v0;
      B.rect(x0, y0, x1, y1, u0 + du * fu0, v0 + dv * fv0, u0 + du * fu1, v0 + dv * fv1, WHITE);
    };
    const shadeC = rgb(pal.floorShade), shadeA = rc.shadowAlpha;
    const shade4 = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number, k = 1): void => {
      const a = shadeA * k;
      O.quad4(ax, ay, bx, by, cx, cy, dx, dy, 0, 0, 0, 0, shadeC[0] * a, shadeC[1] * a, shadeC[2] * a, a);
    };
    const shade = (x0: number, y0: number, x1: number, y1: number): void => shade4(x0, y0, x1, y0, x1, y1, x0, y1);
    /** how far light may fall down column x from row y0 before it meets something that is not floor */
    const reach = (x: number, y0: number, max: number): number => {
      const tx = Math.floor(x);
      let n = 0;
      while (n < max && walk(tx, Math.floor(y0 + n))) n++;
      return Math.min(max, n);
    };
    /** a hard-edged pool of light thrown down the floor from a wall's foot: two stacked flat trapezoids */
    const pool = (cx: number, y0: number, w0: number, w1: number, len: number, hex: string, k = 1): void => {
      // cool light adds; furnace light is laid flat instead (added to violet it would go magenta, too close to danger)
      const warm = hex === pal.ember;
      const c = rgb(hex), a = rc.lightAlpha * k;
      if (a <= 0) return;
      for (let layer = 0; layer < 2; layer++) {
        const ww0 = layer ? w0 * 0.7 : w0, ww1 = layer ? w1 * 0.55 : w1, ll = layer ? len * 0.6 : len, aa = layer ? a * 0.9 : a;
        const step = 0.5, xa = Math.floor((cx - ww1) / step) * step;
        const edge = (x: number): number => Math.max(cx - ww1, Math.min(cx + ww1, x));
        // the lit shape at x runs from top(x) down to y0 + ll
        const topAt = (x: number): number => { const d = Math.abs(x - cx); return d <= ww0 ? y0 : y0 + ((d - ww0) / Math.max(1e-3, ww1 - ww0)) * ll; };
        for (let x = xa; x < cx + ww1; x += step) {
          const l = edge(x), r = edge(x + step);
          if (r - l < 0.01) continue;
          const bot = y0 + Math.min(ll, reach((l + r) / 2, y0, Math.ceil(ll) + 1));
          const tl = Math.min(bot, topAt(l)), tr = Math.min(bot, topAt(r));
          if (bot - Math.min(tl, tr) < 0.05) continue;
          O.quad4(l, tl, r, tr, r, bot, l, bot, 0, 0, 0, 0, c[0] * aa, c[1] * aa, c[2] * aa, warm ? aa : 0);
        }
      }
    };

    // ---- 1. plates: 3 × 2 tiles, every other row shifted half a plate; clipped to the tiles that are walked on
    for (let pr = 0; pr * PLATE_H < h; pr++) {
      const Y0 = pr * PLATE_H, off = (pr & 1) * (PLATE_W / 2);
      for (let pc = 0; pc * PLATE_W - off < w; pc++) {
        const X0 = pc * PLATE_W - off, id = W.plate0! + ((hash(pc, pr) * PLATES) | 0);
        for (let ty = Y0; ty < Y0 + PLATE_H && ty < h; ty++) {
          const txa = Math.max(0, Math.floor(X0)), txb = Math.min(w - 1, Math.ceil(X0 + PLATE_W) - 1);
          let run = -1;
          for (let tx = txa; tx <= txb + 1; tx++) {
            const ok = tx <= txb && walk(tx, ty);
            if (ok && run < 0) run = tx;
            if (!ok && run >= 0) {
              const x0 = Math.max(X0, run), x1 = Math.min(X0 + PLATE_W, tx);
              box(id, x0, ty, x1, ty + 1, (x0 - X0) / PLATE_W, (ty - Y0) / PLATE_H, (x1 - X0) / PLATE_W, (ty + 1 - Y0) / PLATE_H);
              run = -1;
            }
          }
        }
      }
    }

    // ---- 2. what is painted and let into the floor
    const used = new Uint8Array(w * h);
    /** all plain floor, nothing there yet: then claim it */
    const claim = (x0: number, y0: number, x1: number, y1: number): boolean => {
      const ax = Math.floor(x0), ay = Math.floor(y0), bx = Math.ceil(x1) - 1, by = Math.ceil(y1) - 1;
      for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) if (at(x, y) !== Tile.Floor || used[y * w + x]) return false;
      for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) used[y * w + x] = 1;
      return true;
    };
    const lineC = rgb("#2484b5"), lineD = rgb("#1a0b3c");
    /** a worn painted guide line: dashes along a straight run, only where there is floor */
    const guide = (x0: number, y0: number, x1: number, y1: number): void => {
      const len = Math.abs(x1 - x0) + Math.abs(y1 - y0), horiz = y0 === y1, sgn = (horiz ? x1 - x0 : y1 - y0) < 0 ? -1 : 1;
      const pat = [1.2, 0.25, 0.45, 0.3];
      let d = 0, k = 0;
      while (d < len) {
        const l = Math.min(pat[k % 4]!, len - d);
        if (k % 2 === 0) {
          const a = d * sgn, b = (d + l) * sgn;
          const ax = horiz ? x0 + Math.min(a, b) : x0 - 0.075, bx = horiz ? x0 + Math.max(a, b) : x0 + 0.075;
          const ay = horiz ? y0 - 0.075 : y0 + Math.min(a, b), by = horiz ? y0 + 0.075 : y0 + Math.max(a, b);
          const mx = Math.floor((ax + bx) / 2), my = Math.floor((ay + by) / 2);
          if (at(mx, my) === Tile.Floor && at(Math.floor(ax), Math.floor(ay)) === Tile.Floor && at(Math.floor(bx), Math.floor(by)) === Tile.Floor && hash(mx * 7 + k, my) > 0.12) {
            solid(ax - 0.05, ay - 0.05, bx + 0.05, by + 0.05, lineD);
            solid(ax, ay, bx, by, lineC);
          }
        }
        d += l; k++;
      }
    };
    const decor = Math.max(0, rc.floorDecor);
    for (const room of f.rooms) {
      const r = rng((f.seed ^ Math.imul(room.id + 1, 2654435761)) >>> 0);
      const ix0 = room.x + 1, iy0 = room.y + 1, iw = room.w - 2, ih = room.h - 2, area = iw * ih;
      // the painted way through: from every door to the middle of the room
      for (const di of room.doors) {
        const d = f.doors[di];
        if (!d) continue;
        const dcx = d.x + d.w / 2, dcy = d.y + d.h / 2;
        if (d.w >= d.h) { guide(dcx, dcy, dcx, room.cy + 0.5); guide(dcx, room.cy + 0.5, room.cx + 0.5, room.cy + 0.5); }
        else { guide(dcx, dcy, room.cx + 0.5, dcy); guide(room.cx + 0.5, dcy, room.cx + 0.5, room.cy + 0.5); }
      }
      if (decor <= 0) continue;
      const tryPlace = (n: number, hw: number, hh: number, place: (x: number, y: number) => void): void => {
        for (let k = 0, tries = 0; k < n && tries < n * 8; tries++) {
          const x = ix0 + hw + r() * Math.max(0, iw - hw * 2), y = iy0 + hh + r() * Math.max(0, ih - hh * 2);
          if (!claim(x - hw, y - hh, x + hw, y + hh)) continue;
          place(x, y); k++;
        }
      };
      // the stencilled room number
      const label = String(room.id + 1).padStart(2, "0");
      tryPlace(1, 1.9, 1.3, (x, y) => { for (let i = 0; i < 2; i++) spr(W.num0! + Number(label[i]), x - 0.85 + i * 1.7, y + 1.05); });
      if (r() < 0.75 * decor) tryPlace(1, 2.7, 1.2, (x, y) => spr(W.hatch!, x, y));
      tryPlace(Math.round((area / 70) * decor), 1.9, 0.6, (x, y) => spr(W.puddle0! + ((r() * PUDDLES) | 0), x, y, r() < 0.5));
      tryPlace(Math.round((area / 150) * decor), 1.3, 0.65, (x, y) => spr(W.grate!, x, y));
      tryPlace(Math.round((area / 190) * decor), 1.0, 0.5, (x, y) => {
        spr(W.stripLight!, x, y);
        // its light: two flat slabs on the plates round it
        const c = rgb(pal.cyan), a = rc.lightAlpha;
        O.quad4(x - 1.5, y - 0.75, x + 1.5, y - 0.75, x + 1.9, y + 0.75, x - 1.9, y + 0.75, 0, 0, 0, 0, c[0] * a * 0.6, c[1] * a * 0.6, c[2] * a * 0.6, 0);
        O.quad4(x - 1.0, y - 0.4, x + 1.0, y - 0.4, x + 1.2, y + 0.4, x - 1.2, y + 0.4, 0, 0, 0, 0, c[0] * a * 0.6, c[1] * a * 0.6, c[2] * a * 0.6, 0);
      });
      // bolts, grit, old ink: no claim, they sit anywhere on plain floor
      for (let k = 0, n = Math.round((area / 14) * decor); k < n; k++) {
        const x = ix0 + r() * iw, y = iy0 + r() * ih;
        if (at(Math.floor(x), Math.floor(y)) !== Tile.Floor || at(Math.floor(x - 0.5), Math.floor(y)) !== Tile.Floor || at(Math.floor(x + 0.5), Math.floor(y)) !== Tile.Floor) continue;
        spr(W.debris0! + ((r() * DEBRIS) | 0), x, y, r() < 0.5);
      }
      // shafts of light from above: hard-edged slabs across the plates
      for (let k = 0, n = Math.round((area / 130) * decor); k < n; k++) {
        const x = ix0 + 3 + r() * Math.max(0, iw - 6), y = iy0 + 2 + r() * Math.max(0, ih - 4), sw = 1.6 + r() * 1.6, sh = 1.2 + r() * 1.2, sk = 0.9;
        let clear = true;
        for (let ty = Math.floor(y - sh); ty <= Math.floor(y + sh) && clear; ty++) for (let tx = Math.floor(x - sw - sk); tx <= Math.floor(x + sw + sk); tx++) if (!walk(tx, ty)) { clear = false; break; }
        if (!clear) continue;
        const c = rgb(r() < 0.6 ? pal.cyan : r() < 0.5 ? pal.acid : pal.haze), a = rc.lightAlpha * 0.45;
        O.quad4(x - sw + sk, y - sh, x + sw + sk, y - sh, x + sw - sk, y + sh, x - sw - sk, y + sh, 0, 0, 0, 0, c[0] * a, c[1] * a, c[2] * a, 0);
        O.quad4(x - sw * 0.55 + sk * 0.6, y - sh * 0.6, x + sw * 0.55 + sk * 0.6, y - sh * 0.6, x + sw * 0.55 - sk * 0.6, y + sh * 0.6, x - sw * 0.55 - sk * 0.6, y + sh * 0.6, 0, 0, 0, 0, c[0] * a, c[1] * a, c[2] * a, 0);
      }
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const t = T[y * w + x]!;
      if (t === Tile.Door) box(W.apron!, x, y, x + 1, y + 1);
      else if (t === Tile.Vent) spr(W.floorVent!, x + 0.5, y + 0.5);
      else if (t === Tile.Slag) spr(W.slag!, x + 0.5, y + 0.5);
    }

    // ---- 3. wall tops, a lit line on the edges that catch the light
    const hi = rgb(pal.wallTopHi), ink = rgb(pal.ink), lw = 0.06;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!isWall(x, y)) continue;
      box(W.top0! + ((hash(x, y) * TOPS) | 0), x, y, x + 1, y + 1);
      if (walk(x, y - 1)) { solid(x, y, x + 1, y + lw * 1.6, ink); solid(x, y + lw * 0.5, x + 1, y + lw * 1.3, hi); }
      if (walk(x - 1, y)) { solid(x, y, x + lw * 1.6, y + 1, ink); solid(x + lw * 0.5, y, x + lw * 1.3, y + 1, hi); }
      if (walk(x + 1, y)) solid(x + 1 - lw, y, x + 1, y + 1, ink);
    }

    // ---- 4. wall faces and what hangs on them, row by row so nearer rows paint over farther ones
    const wallDecor = Math.max(0, rc.wallDecor);
    const capC = rgb(pal.wallTop);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!faced(x, y)) continue;
        const id = W.face0! + ((hash(x * 3 + 1, y) * FACES) | 0);
        if (tall(x, y)) {
          const top = y + 1 - FACE_H;
          box(id, x, top, x + 1, y + 1);
          solid(x, top - CAP_H, x + 1, top, capC);
          solid(x, top - 0.09, x + 1, top - 0.045, hi);
          solid(x, top - 0.045, x + 1, top + 0.03, ink);
        } else {
          const top = y + 1 - SHORT_FACE;
          box(id, x, top, x + 1, y + 1, 0, 1 - SHORT_FACE / FACE_H, 1, 1);
          solid(x, top - 0.03, x + 1, top + 0.03, ink);
        }
        solid(x, y + 1 - 0.035, x + 1, y + 1 + 0.035, ink);
        // the ends of a face: an ink edge where the wall stops
        if (!faced(x - 1, y)) solid(x - 0.03, y + 1 - (tall(x, y) ? FACE_H : SHORT_FACE), x + 0.03, y + 1, ink);
        if (!faced(x + 1, y)) solid(x + 0.97, y + 1 - (tall(x, y) ? FACE_H : SHORT_FACE), x + 1.03, y + 1, ink);
      }
      // dress each run of tall face
      for (let x = 0; x < w; x++) {
        if (!tall(x, y)) continue;
        let x1 = x;
        while (x1 < w && tall(x1, y)) x1++;
        if (wallDecor > 0) dress(y, x, x1);
        x = x1;
      }
    }

    function dress(y: number, x0: number, x1: number): void {
      const L = x1 - x0, foot = y + 1;
      const r: Rnd = rng((f.seed ^ Math.imul(y + 3, 73856093) ^ Math.imul(x0 + 7, 19349663)) >>> 0);
      const floorBelow = (xa: number, xb: number): boolean => {
        for (let tx = Math.floor(xa); tx <= Math.floor(xb); tx++) if (at(tx, y + 1) !== Tile.Floor) return false;
        return true;
      };
      if (L >= 3 && r() < 0.9 * wallDecor) for (let tx = x0; tx < x1; tx++) spr(hash(tx, y * 5) < 0.22 ? W.pipeCyanClamp! : W.pipeCyan!, tx, foot - 1.5);
      if (L >= 5 && r() < 0.6 * wallDecor) { const n = Math.floor(L * (0.3 + r() * 0.5)); for (let tx = x0; tx < x0 + n; tx++) spr(W.pipeBrass!, tx, foot - 1.22); }
      if (L >= 5 && r() < 0.5 * wallDecor) { const n = Math.floor(L * (0.25 + r() * 0.4)); for (let tx = x1 - n; tx < x1; tx++) spr(W.pipePink!, tx, foot - 0.56); }
      if (L < 2) return;
      const pillars: number[] = [x0 + 0.38];
      let bay = x0 + 0.76, furnace = false, lastKind = -1;
      while (bay < x1 - 1.4) {
        const bw = Math.min(x1 - 0.76 - bay, 3.2 + r() * 2.4), cx = bay + bw / 2;
        let kind = (r() * 7) | 0;
        if (kind === lastKind) kind = (kind + 1) % 7;
        lastKind = kind;
        if (r() > wallDecor) kind = -1;
        const open = floorBelow(cx - 1.3, cx + 1.3);
        if (kind === 0 || kind === 1) {
          // a neon sign, and the pool it throws
          let si = (r() * SIGNS.length) | 0;
          if (SIGNS[si]!.w > bw - 0.2) si = 1;
          const s = SIGNS[si]!;
          if (s.w <= bw - 0.1) {
            spr(W.sign0! + si, cx, foot - (s.h > 1.2 ? 0.16 : 0.44));
            const col = s.color === "cyan" ? pal.cyan : s.color === "acid" ? pal.acid : s.color === "ember" ? pal.ember : "";
            if (col && open) pool(cx, foot, s.w * 0.45, s.w * 0.45 + 1.6, 4.6 + r() * 1.4, col, col === pal.acid ? 0.6 : 0.85);
          }
        } else if (kind === 2 && bw >= 1.5) {
          spr(W.wallVent!, cx, foot - 0.12);
        } else if (kind === 3 && bw >= 2.5 && !furnace && open) {
          furnace = true;
          spr(W.furnace!, cx, foot);
          pool(cx, foot, 0.8, 2.6, 4.2, pal.ember, 1.3);
        } else if (kind === 4 && open) {
          // crates stacked against the wall
          const a = r() < 0.5;
          if (bw >= 2.6) {
            shade4(cx + 0.35, foot + 0.3, cx + 0.95, foot + 0.12, cx + 0.95, foot - 1.0, cx + 0.35, foot - 0.85);
            spr(a ? W.crateA! : W.crateB!, cx - 0.45, foot + 0.3);
            shade4(cx + 1.15, foot + 0.4, cx + 1.6, foot + 0.27, cx + 1.6, foot - 0.5, cx + 1.15, foot - 0.4);
            spr(a ? W.crateC! : W.crateA!, cx + 0.6, foot + 0.4, !a);
          } else spr(W.crateB!, cx, foot + 0.34);
        } else if (kind === 5 && open) {
          if (bw >= 2.4 && r() < 0.5) { spr(W.cart!, cx, foot + 0.2); pool(cx, foot + 0.3, 0.5, 1.4, 1.6, pal.ember, 0.5); }
          else {
            shade4(cx + 0.1, foot + 0.38, cx + 0.62, foot + 0.2, cx + 0.62, foot - 0.75, cx + 0.1, foot - 0.6);
            spr(r() < 0.5 ? W.barrelA! : W.barrelB!, cx - 0.3, foot + 0.12);
            if (bw >= 2) spr(r() < 0.5 ? W.barrelA! : W.barrelB!, cx + 0.5, foot + 0.2);
          }
        } else if (kind === 6) {
          spr(W.lamp!, cx, foot - 1.0);
          if (open) pool(cx, foot, 0.5, 2.1, 3.8 + r(), r() < 0.5 ? pal.ice : pal.acid, 0.7);
          if (bw >= 2 && r() < 0.5 && open) { spr(W.brazier!, cx + 0.9, foot + 0.1); pool(cx + 0.9, foot + 0.2, 0.6, 1.8, 2.2, pal.ember, 0.8); }
        }
        if (r() < 0.25 * wallDecor) spr(W.valve!, bay + 0.45, foot - 1.5 + 0.02);
        bay += bw + 0.76;
        if (bay - 0.38 < x1 - 0.5) pillars.push(bay - 0.38);
      }
      pillars.push(x1 - 0.38);
      for (let i = 0; i < pillars.length; i++) {
        spr(W.pillar!, pillars[i]!, foot);
        if (i > 0 && pillars[i]! - pillars[i - 1]! > 3.2 && r() < 0.5 * wallDecor) {
          // a cable sagging between two pillars
          const o = W.cable! * 8, a = pillars[i - 1]!, b = pillars[i]!;
          B.rect(a, foot - FACE_H + 0.02, b, foot - FACE_H + 0.02 + WSPR[o + 5]!, WSPR[o]!, WSPR[o + 1]!, WSPR[o + 2]!, WSPR[o + 3]!, WHITE);
        }
      }
    }

    // ---- 5. hard shadows: under every wall face, and to the right of every wall (the light is upper left)
    const sw = 0.36;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!walk(x, y)) continue;
      const up = isWall(x, y - 1), left = isWall(x - 1, y);
      if (up) shade(x, y, x + 1, y + sw);
      if (left) shade(x, up ? y + sw : y, x + sw * 0.8, y + 1);
      if (!up && !left && isWall(x - 1, y - 1)) shade4(x, y, x + sw * 0.8, y, x + sw * 0.8, y + sw, x, y + sw);
    }

    B.into(geo); O.into(geoOver);
  }

  return {
    mesh, overlay,
    build(f) {
      geo.dispose(); geoOver.dispose();   // frees the old GPU buffers; the geometry re-uploads on the next render
      build(f);
    },
    dispose() { geo.dispose(); geoOver.dispose(); mat.dispose(); matOver.dispose(); },
  };
}
