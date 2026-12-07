// The floor: one merged mesh per floor, built from floor.tiles. Rebuilt only when floor.version (or the sheet) changes.
// Floor tiles in two close bands (by tile hash), wall tops and faces, hard wall shadows on the floor below and to the
// right (the light comes from the upper left), an ink quad along every floor/wall edge, doors, stair and vents.
import * as THREE from "three";
import { Tile, type Floor } from "../core/types";
import { config } from "../config";
import { S, SPR } from "./sheet";

const VERT = /* glsl */ `
attribute vec3 position;
attribute vec2 uv;
attribute vec3 color;
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
varying vec2 vUv;
varying vec3 vColor;
void main() {
  vUv = uv; vColor = color;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D map;
varying vec2 vUv;
varying vec3 vColor;
void main() {
  vec4 t = texture2D(map, vUv);
  if (t.a < 0.5) discard;
  gl_FragColor = vec4(t.rgb * vColor, 1.0);
}`;

export interface FloorMesh { mesh: THREE.Mesh; build(f: Floor): void; dispose(): void }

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

export function createFloorMesh(map: THREE.Texture): FloorMesh {
  const geo = new THREE.BufferGeometry();
  const mat = new THREE.RawShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { map: { value: map } } });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 0;
  mesh.matrixAutoUpdate = false;

  let pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  let su = 0, sv = 0;

  /** A quad over world rect [x0,x1]×[y0,y1] (+y down), solid colour. */
  function quad(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
    rect(x0, y0, x1, y1, su, sv, su, sv, c);
  }
  function rect(x0: number, y0: number, x1: number, y1: number, u0: number, v0: number, u1: number, v1: number, c: RGB): void {
    const b = pos.length / 3;
    pos.push(x0, -y1, 0, x1, -y1, 0, x1, -y0, 0, x0, -y0, 0);
    uv.push(u0, v1, u1, v1, u1, v0, u0, v0);
    for (let k = 0; k < 4; k++) col.push(c[0], c[1], c[2]);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  /** A sprite centred on (cx, cy), at its own world size. */
  function sprite(id: number, cx: number, cy: number): void {
    const o = id * 8, w = SPR[o + 4]!, h = SPR[o + 5]!, ax = SPR[o + 6]!, ay = SPR[o + 7]!;
    const x0 = cx - w * ax, y1 = cy + h * ay;
    rect(x0, y1 - h, x0 + w, y1, SPR[o]!, SPR[o + 1]!, SPR[o + 2]!, SPR[o + 3]!, WHITE);
  }
  const WHITE: RGB = [1, 1, 1];

  function build(f: Floor): void {
    const pal = config.render.palette, lw = config.render.inkPx / config.render.pxPerTile;
    const C = {
      floorA: rgb(pal.floorA), floorB: rgb(pal.floorB), shade: rgb(pal.floorShade),
      top: rgb(pal.wallTop), face: rgb(pal.wallFace), faceShade: rgb(pal.wallFaceShade), ink: rgb(pal.ink),
      door: rgb(pal.door), doorShade: rgb(pal.doorShade), brass: rgb(pal.brass), ember: rgb(pal.ember), verm: rgb(pal.vermilion),
    };
    su = (SPR[S.solid * 8]! + SPR[S.solid * 8 + 2]!) / 2;
    sv = (SPR[S.solid * 8 + 1]! + SPR[S.solid * 8 + 3]!) / 2;
    geo.dispose(); // frees the old GPU buffers; the geometry re-uploads on the next render
    pos = []; uv = []; col = []; idx = [];
    const w = f.w, h = f.h, T = f.tiles;
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? Tile.Void : T[y * w + x]!);
    const isWall = (t: number) => t === Tile.Wall;
    const shadeW = 0.24, faceTop = 0.42;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const t = T[y * w + x]!;
        if (t === Tile.Void) continue;
        if (isWall(t)) {
          const faced = !isWall(at(x, y + 1));   // the camera sees every south face, over floor or void
          if (faced) {
            quad(x, y, x + 1, y + faceTop, C.top);
            quad(x, y + faceTop, x + 1, y + 1, C.face);
            quad(x, y + 0.86, x + 1, y + 1, C.faceShade);
            quad(x, y + faceTop - lw / 2, x + 1, y + faceTop + lw / 2, C.ink);
            quad(x, y + 1 - lw, x + 1, y + 1, C.ink);
          } else {
            quad(x, y, x + 1, y + 1, C.top);
          }
          // ink on every edge of the wall top that meets anything not wall
          if (!isWall(at(x, y - 1))) quad(x, y, x + 1, y + lw, C.ink);
          if (!isWall(at(x - 1, y))) quad(x, y, x + lw, y + 1, C.ink);
          if (!isWall(at(x + 1, y))) quad(x + 1 - lw, y, x + 1, y + 1, C.ink);
          continue;
        }
        // walkable: floor band first
        quad(x, y, x + 1, y + 1, hash(x, y) < 0.35 ? C.floorB : C.floorA);
        const wallUp = isWall(at(x, y - 1)), wallLeft = isWall(at(x - 1, y));
        if (wallUp) quad(x, y, x + 1, y + shadeW, C.shade);
        if (wallLeft) quad(x, y, x + shadeW, y + 1, C.shade);
        if (!wallUp && !wallLeft && isWall(at(x - 1, y - 1))) quad(x, y, x + shadeW, y + shadeW, C.shade);
        if (t === Tile.Door && f.solid[y * w + x]) {
          quad(x - lw, y - lw, x + 1 + lw, y + 1 + lw, C.ink);
          quad(x, y, x + 1, y + 1, C.doorShade);
          quad(x, y, x + 0.88, y + 0.84, C.door);
          quad(x + 0.42, y, x + 0.5, y + 1, C.ink);
        } else if (t === Tile.Stair) {
          sprite(f.stairOpen ? S.stairOpen : S.stairClosed, x + 0.5, y + 0.5);
        } else if (t === Tile.Vent) {
          sprite(S.vent, x + 0.5, y + 0.5);
        } else if (t === Tile.Slag) {
          quad(x + 0.08, y + 0.08, x + 0.92, y + 0.92, C.ink);
          quad(x + 0.08 + lw, y + 0.08 + lw, x + 0.92 - lw, y + 0.92 - lw, C.ember);
          quad(x + 0.3, y + 0.45, x + 0.7, y + 0.55, C.verm);
        }
      }
    }
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(uv), 2));
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(col), 3));
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
    pos = []; uv = []; col = []; idx = [];
  }

  return {
    mesh, build,
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
