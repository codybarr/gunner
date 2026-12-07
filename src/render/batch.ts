// One instanced quad layer: a single draw call. Alpha-tested, depth-written, no blending, no sorting.
// Per instance: a = (x, y, z, rot)  b = (w, h, ax, ay)  c = sheet rect (u0, v0, u1, v1)  d = (tint rgb, flash).
// x, y are world units (+y down); the shader flips y. w or h negative flips. (ax, ay) is the pivot in the quad,
// 0..1 from the left and from the bottom. flash ≥ 0 mixes toward white (the ink stays); flash < 0 replaces the colour by the
// tint (keeping ink dark) by −flash.
import * as THREE from "three";

const VERT = /* glsl */ `
attribute vec2 corner;
attribute vec4 ia;
attribute vec4 ib;
attribute vec4 ic;
attribute vec4 id;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
varying vec2 vUv;
varying vec4 vTint;
void main() {
  vec2 p = (corner - ib.zw) * ib.xy;
  float c = cos(ia.w), s = sin(ia.w);
  p = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  vec3 world = vec3(ia.x + p.x, -ia.y + p.y, ia.z);
  vUv = vec2(mix(ic.x, ic.z, corner.x), mix(ic.w, ic.y, corner.y));
  vTint = id;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;

const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D map;
varying vec2 vUv;
varying vec4 vTint;
void main() {
  vec4 t = texture2D(map, vUv);
  if (t.a < 0.5) discard;
  vec3 c = t.rgb * vTint.rgb;
  float ink = step(0.08, max(t.r, max(t.g, t.b)));   // 0 on the ink line: flashes keep their outline
  if (vTint.a >= 0.0) {
    c = mix(c, vec3(ink), vTint.a);
  } else {
    c = mix(c, vTint.rgb * ink, -vTint.a);
  }
  gl_FragColor = vec4(c, 1.0);
}`;

export interface Batch {
  mesh: THREE.Mesh;
  /** instances written this frame */
  n: number;
  readonly cap: number;
  a: Float32Array; b: Float32Array; c: Float32Array; d: Float32Array;
  /** start a frame */
  reset(): void;
  /** upload the rows written; set the draw count */
  commit(): void;
}

export function createBatch(cap: number, map: THREE.Texture, order: number): Batch {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute("corner", new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  // three needs a `position` attribute to compute counts; corners double as it
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const a = new Float32Array(cap * 4), b = new Float32Array(cap * 4), c = new Float32Array(cap * 4), d = new Float32Array(cap * 4);
  const attrs = [
    new THREE.InstancedBufferAttribute(a, 4), new THREE.InstancedBufferAttribute(b, 4),
    new THREE.InstancedBufferAttribute(c, 4), new THREE.InstancedBufferAttribute(d, 4),
  ];
  for (const at of attrs) at.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("ia", attrs[0]!);
  geo.setAttribute("ib", attrs[1]!);
  geo.setAttribute("ic", attrs[2]!);
  geo.setAttribute("id", attrs[3]!);
  geo.instanceCount = 0;
  const mat = new THREE.RawShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { map: { value: map } },
    depthTest: true, depthWrite: true, transparent: false, side: THREE.DoubleSide,   // negative w or h flips the winding
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  mesh.matrixAutoUpdate = false;
  const batch: Batch = {
    mesh, n: 0, cap, a, b, c, d,
    reset() { batch.n = 0; },
    commit() {
      const n = batch.n;
      geo.instanceCount = n;
      mesh.visible = n > 0;
      if (n === 0) return;
      for (let k = 0; k < 4; k++) {
        const at = attrs[k]!;
        at.clearUpdateRanges();
        at.addUpdateRange(0, n * 4);
        at.needsUpdate = true;
      }
    },
  };
  return batch;
}

/** Append one instance; returns false when full. Plain arguments so nothing allocates. */
export function put(
  bt: Batch, x: number, y: number, z: number, rot: number,
  w: number, h: number, ax: number, ay: number,
  u0: number, v0: number, u1: number, v1: number,
  r: number, g: number, bl: number, flash: number,
): boolean {
  const i = bt.n;
  if (i >= bt.cap) return false;
  const o = i * 4;
  const A = bt.a, B = bt.b, C = bt.c, D = bt.d;
  A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = rot;
  B[o] = w; B[o + 1] = h; B[o + 2] = ax; B[o + 3] = ay;
  C[o] = u0; C[o + 1] = v0; C[o + 2] = u1; C[o + 3] = v1;
  D[o] = r; D[o + 1] = g; D[o + 2] = bl; D[o + 3] = flash;
  bt.n = i + 1;
  return true;
}
