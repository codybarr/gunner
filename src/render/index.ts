// The renderer: three.js, an orthographic camera, two atlases baked at boot (sprites, world), one instanced batch per
// layer. Layers back to front: floor mesh, its shadows and light (blended), splats, ground (blended: shadows, tells,
// zones, doors, the stair), bodies (depth from feet y), bullets, particles, top (blended: lightning, rails, speed
// lines, lettering, numbers). Eight draw calls. Reads SimState; never writes it.
import * as THREE from "three";
import { BF, BulletLook, Element, Pose, Team, Tile, ZoneKind, type Renderer, type SimState, type Vec2 } from "../core/types";
import { config } from "../config";
import { TINT, createBatch, put, shared, type Batch } from "./batch";
import { COL, refreshColors } from "./colors";
import { createFloorMesh } from "./floorMesh";
import { createFx } from "./fx";
import { ARM_LEN, DASH_LEN, DRAWN_LOOK_R, DRAWN_R, MUZZLE_LEN, S, SPR, TINTED, drawSheet, sheetChanged } from "./sheet";
import { drawWorld } from "./world";

/** True while this returns the Canvas2D stub (main.ts then shows no separate debug overlay). */
export const RENDERER_IS_STUB = false;

const DT = 1 / 60;
const Z_GROUND = 2, Z_BULLETS = 7, Z_TOP = 9;
/** bodies: z = Z_BODY_TOP − feetY · Z_BODY_STEP, so lower on screen is nearer. Floors are ≤ 192 tall. */
const Z_BODY_TOP = 6.2, Z_BODY_STEP = 0.01;

/** walk frames per enemy kind, facing right (the left-facing copy is id + 1) */
const WALK = [
  [S.drudge0, S.drudge1], [S.skitter0, S.skitter1], [S.ramhorn0, S.ramhorn1], [S.cinder0, S.cinder1],
] as const;
const BULLET_SPR = [
  S.bRound, S.bPellet, S.bSlug, S.bBell, S.bShard, S.bClot, S.bMag,
  S.bSaw, S.bMissile, S.bFlame, S.bRing, S.bShell, S.bBomblet, S.bMine, S.bBee, S.bDrone, S.bGhost,
];
/** looks that point along their flight; the others spin (at their own rate, below) */
const BULLET_ALIGNED = [true, true, true, false, true, false, false, false, true, true, false, false, false, false, true, false, false];
/** looks that are a comet: their trail is `trailLen` long */
const BULLET_COMET = [true, true, true, false, false, false, false, false, false, false, false, false, false, false, false, false, false];
/** spin rate per look, rad/s (0 = still) */
const BULLET_SPIN = [0, 0, 0, 5, 0, 9, 14, 26, 0, 0, 22, 5, 12, 0, 0, 0, 0];
/** looks drawn in their own colours (tint white) */
const OWN_COLOURS = [false, false, false, false, false, false, true, false, false, false, false, false, false, false, true, true, false];
const WHITE3 = new Float32Array([1, 1, 1]);

export interface RenderInfo { particles: number; splats: number; instances: number; sheetRedraws: number; floorBuilds: number }

export function createRenderer(canvas: HTMLCanvasElement): Renderer & { info(): RenderInfo; gl: WebGLRenderingContext | WebGL2RenderingContext; sheet: HTMLCanvasElement; world: HTMLCanvasElement } {
  THREE.ColorManagement.enabled = false;
  const gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false });
  gl.outputColorSpace = THREE.LinearSRGBColorSpace;
  gl.sortObjects = true;   // by renderOrder only: one object per layer
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 100);
  camera.position.set(0, 0, 50);

  function atlas(c: HTMLCanvasElement): THREE.CanvasTexture {
    const t = new THREE.CanvasTexture(c);
    t.flipY = false;
    t.colorSpace = THREE.NoColorSpace;
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.premultiplyAlpha = true;   // fixed alphas baked into the sheet filter cleanly; the shaders divide it back out
    return t;
  }
  function syncColors(): void {
    refreshColors();
    shared.ink.value.setRGB(COL.ink[0]!, COL.ink[1]!, COL.ink[2]!);
    shared.hot.value.setRGB(COL.white[0]!, COL.white[1]!, COL.white[2]!);
  }
  syncColors();
  const sheetCanvas = drawSheet(), worldCanvas = drawWorld();
  sheetChanged();
  const tex = atlas(sheetCanvas), worldTex = atlas(worldCanvas);

  const floorMesh = createFloorMesh(worldTex);
  const splats = createBatch(Math.max(1, config.render.maxSplats | 0), tex, 2);
  const ground = createBatch(2048, tex, 3, true);
  const bodies = createBatch(512 * 2 + 256 + 16, tex, 4);
  const bullets = createBatch(1024, tex, 5);
  const particles = createBatch(Math.max(16, config.render.maxParticles | 0), tex, 6);
  const top = createBatch(4096, tex, 7, true);
  const batches: Batch[] = [splats, ground, bodies, bullets, particles, top];
  scene.add(floorMesh.mesh, floorMesh.overlay);
  for (const b of batches) scene.add(b.mesh);
  const fx = createFx();

  // camera state (world units, +y down)
  let cssW = 1, cssH = 1, dpr = 1, scale = 1;
  let camX = 0, camY = 0, camInit = false;
  let viewX = 0, viewY = 0;           // what was drawn last frame, shake excluded
  let viewW = 1, viewH = 1, viewCX = 0, viewCY = 0;
  let builtVersion = -1, builtFloor: unknown = null, builtTiles: Uint8Array | null = null, builtSum = -1;
  let sheetCheckT = 0, sheetRedraws = 0, floorBuilds = 0;
  let lastCalls = 0;
  let shakeT = 0;
  let frameNo = 0;

  // enemies rise from soot: when did each uid first appear (render memory, keyed by uid)
  const SEEN = 2048;
  const seenUid = new Uint32Array(SEEN), seenT = new Float32Array(SEEN);
  seenUid.fill(0xffffffff);

  function resize(w: number, h: number, d: number): void {
    cssW = w; cssH = h; dpr = d;
    gl.setPixelRatio(d);
    gl.setSize(w, h, true);
  }

  /** `mode`: the flash (opaque batches) or the alpha (blended ones); tint-space sprites are flagged here. */
  function sprite(bt: Batch, id: number, x: number, y: number, z: number, rot: number, sx: number, sy: number,
    r: number, g: number, b: number, mode: number): void {
    const o = id * 8;
    put(bt, x, y, z, rot, SPR[o + 4]! * sx, SPR[o + 5]! * sy, SPR[o + 6]!, SPR[o + 7]!,
      SPR[o]!, SPR[o + 1]!, SPR[o + 2]!, SPR[o + 3]!, r, g, b, TINTED[id]! ? mode + TINT : mode);
  }
  function spriteC(bt: Batch, id: number, x: number, y: number, z: number, rot: number, sx: number, sy: number, c: Float32Array, mode: number): void {
    sprite(bt, id, x, y, z, rot, sx, sy, c[0]!, c[1]!, c[2]!, mode);
  }
  /** a flat quad from the sheet's solid texel, pivot (ax, 0.5) */
  function slab(bt: Batch, x: number, y: number, rot: number, w: number, h: number, ax: number, c: Float32Array, mode: number): void {
    const o = S.solid * 8;
    put(bt, x, y, Z_GROUND, rot, w, h, ax, 0.5, SPR[o]!, SPR[o + 1]!, SPR[o + 2]!, SPR[o + 3]!, c[0]!, c[1]!, c[2]!, mode);
  }
  function shadow(x: number, y: number, sx: number, sy: number): void {
    sprite(ground, S.shadow, x, y, Z_GROUND, 0, sx, sy, 1, 1, 1, config.render.shadowAlpha);
  }

  /** Body cropped to its top `k` (0..1), feet on the ground: rising out of the soot. */
  function rising(id: number, x: number, y: number, z: number, sx: number, sy: number, k: number, flash: number): void {
    const o = id * 8;
    const v0 = SPR[o + 1]!, v1 = SPR[o + 3]!, ay = SPR[o + 7]!;
    // keep the rows above the pivot only, scaled by k, from the top
    const vPivot = v1 - (v1 - v0) * ay;
    const vCut = v0 + (vPivot - v0) * k;
    const hAbove = SPR[o + 5]! * (1 - ay) * sy * k;
    put(bodies, x, y, z, 0, SPR[o + 4]! * sx, hAbove, SPR[o + 6]!, 0,
      SPR[o]!, v0, SPR[o + 2]!, vCut, 1, 1, 1, flash);
  }

  /** A lane tell: a flat fill, the part that has run down, dashed edges, chevrons racing along it, an arrowhead. */
  function lane(x0: number, y0: number, x1: number, y1: number, r: number, fill: number, time: number, c: Float32Array): void {
    const rc = config.render;
    const dx = x1 - x0, dy = y1 - y0, len = Math.sqrt(dx * dx + dy * dy);
    if (len < 0.05) return;
    const ux = dx / len, uy = dy / len, rot = -Math.atan2(dy, dx);
    slab(ground, x0, y0, rot, len, r * 2, 0, c, rc.tellAlpha);
    slab(ground, x0, y0, rot, len * fill, r * 2, 0, c, rc.tellFillAlpha);
    // dashed edges: the dash sprite cropped to the lane's length, so dashes never stretch
    const o = S.tellDash * 8, sw = SPR[o + 4]!, padL = sw * SPR[o + 6]!, dl = Math.min(len, DASH_LEN), w = padL + dl;
    const uEnd = SPR[o]! + (SPR[o + 2]! - SPR[o]!) * (w / sw);
    for (let side = -1; side <= 1; side += 2) {
      put(ground, x0 - uy * r * side, y0 + ux * r * side, Z_GROUND, rot, w * (len / dl), SPR[o + 5]!, padL / w, 0.5,
        SPR[o]!, SPR[o + 1]!, uEnd, SPR[o + 3]!, c[0]!, c[1]!, c[2]!, TINT + 1);
    }
    const k = r / 0.5, gap = 1.3, run = (time * 4) % gap;
    for (let d = run; d < len - 0.5 * k; d += gap) {
      sprite(ground, S.tellChevron, x0 + ux * d, y0 + uy * d, Z_GROUND, rot, k, k, c[0]!, c[1]!, c[2]!, 0.95 - (d / len) * 0.5);
    }
    sprite(ground, S.tellHead, x1, y1, Z_GROUND, rot, k * 0.8, k * 0.8, c[0]!, c[1]!, c[2]!, 1);
  }

  function drawZones(s: SimState): void {
    const z = s.zones, rc = config.render;
    for (let i = 0; i < z.n; i++) {
      if (z.dead[i]) continue;
      const kind = z.kind[i]!, zx = z.x[i]!, zy = z.y[i]!, r = z.r[i]!, t = z.t[i]!, delay = z.delay[i]!;
      const hurtsYou = (z.team[i]! & Team.HurtsPlayer) !== 0;
      const c = hurtsYou ? COL.vermilion : kind === ZoneKind.Fire ? COL.flame : COL.brass;
      const k = r / 1.98;
      const fill = delay > 0 ? Math.min(1, t / delay) : 1;
      if (kind === ZoneKind.LineTell) {
        lane(zx, zy, z.x2[i]!, z.y2[i]!, r, fill, s.time, c);
      } else if (kind === ZoneKind.Fire) {
        const f = ((s.time * 6 + i) | 0) & 1 ? S.fire1 : S.fire0;
        spriteC(ground, f, zx, zy, Z_GROUND, 0, r, r, c, 1);
      } else if (kind === ZoneKind.Vortex) {
        // a singularity: a spinning spiral that swells in and collapses at the end
        const life = t / Math.max(0.01, delay + z.dur[i]!), swell = life < 0.15 ? life / 0.15 : life > 0.85 ? (1 - life) / 0.15 : 1;
        const k2 = r * (0.65 + 0.35 * swell);
        spriteC(ground, S.tellDisc, zx, zy, Z_GROUND, 0, k2 * 0.5, k2 * 0.4, COL.grav, 0.16);
        spriteC(ground, S.vortex, zx, zy, Z_GROUND, s.time * 7, k2, k2 * 0.8, COL.grav, 1);
        spriteC(top, S.vortex, zx, zy - 0.05, Z_TOP, -s.time * 11, k2 * 0.45, k2 * 0.36, COL.grav, 1);
        fx.suck(zx, zy, r);
      } else if (kind === ZoneKind.Blast && t >= delay) {
        spriteC(ground, S.blastStar, zx, zy, Z_GROUND, s.time * 3, r * 1.05, r * 1.05, c, 1);
      } else {
        // Tell, Strike, or a Blast still counting down: a flat disc, the part that has run down, a dashed ring turning
        spriteC(ground, S.tellDisc, zx, zy, Z_GROUND, 0, k, k, c, rc.tellAlpha);
        spriteC(ground, S.tellDisc, zx, zy, Z_GROUND, 0, k * fill, k * fill, c, rc.tellFillAlpha);
        spriteC(ground, S.tellRing, zx, zy, Z_GROUND, s.time * 0.8 + i, k, k, c, 1);
        // a called strike: a target mark spinning in
        if (kind === ZoneKind.Strike) spriteC(top, S.reticle, zx, zy, Z_TOP, s.time * 4, r * (1.6 - fill * 0.7), r * (1.6 - fill * 0.7), COL.brassLight, 1);
      }
    }
  }

  /** Shut doors and the stair: they change during a floor, so they are drawn live over the baked floor. */
  function drawFixtures(s: SimState): void {
    const f = s.floor, w = f.w;
    for (let i = 0; i < f.doors.length; i++) {
      const d = f.doors[i]!;
      const id = d.w >= d.h ? S.doorFace : S.doorTop;
      for (let y = d.y; y < d.y + d.h; y++) for (let x = d.x; x < d.x + d.w; x++) {
        if (f.solid[y * w + x]) sprite(ground, id, x + 0.5, y + 0.5, Z_GROUND, 0, 1, 1, 1, 1, 1, 1);
      }
    }
    const sx = Math.floor(f.stairX), sy = Math.floor(f.stairY);
    if (sx >= 0 && sy >= 0 && sx < w && sy < f.h && f.tiles[sy * w + sx] === Tile.Stair) {
      sprite(ground, f.stairOpen ? S.stairOpen : S.stairClosed, sx + 0.5, sy + 0.5, Z_GROUND, 0, 1, 1, 1, 1, 1, 1);
      // an open stair is lit: two flat slabs of brass light
      if (f.stairOpen) {
        spriteC(ground, S.tellDisc, sx + 0.5, sy + 0.5, Z_GROUND, 0, 0.75, 0.6, COL.brass, 0.14);
        spriteC(ground, S.tellDisc, sx + 0.5, sy + 0.5, Z_GROUND, 0, 0.45, 0.36, COL.brass, 0.16);
      }
    }
  }

  function drawBodies(s: SimState, a: number): void {
    const en = s.enemies, time = s.time, walkFps = config.render.walkFps, riseTime = config.floor.riseTime;
    let fxBudget = 14;
    for (let i = 0; i < en.n; i++) {
      if (en.dead[i]) continue;
      const kind = en.kind[i]!, r = en.r[i]!, uid = en.uid[i]!;
      const ex = en.x[i]! + en.vx[i]! * a, ey = en.y[i]! + en.vy[i]! * a;
      const k4 = kind < 4 ? kind : 0;
      const sc = r / DRAWN_R[k4]!;
      const feet = ey + r * 0.6;
      const z = Z_BODY_TOP - feet * Z_BODY_STEP;
      const left = en.face[i]! < 0 ? 1 : 0;
      const slot = uid & (SEEN - 1);
      if (seenUid[slot] !== uid) { seenUid[slot] = uid; seenT[slot] = time; }
      const pose = en.pose[i]!;
      let flash = en.flash[i]! > 0 ? 0.94 : 0;
      let tr = 1, tg = 1, tb = 1;
      if (!flash) {
        if (pose === Pose.Frozen) { tr = COL.ice[0]!; tg = COL.ice[1]!; tb = COL.ice[2]!; flash = -0.7; }
        else if (en.shock[i]! > 0 && ((time * 18 + uid) | 0) % 4 === 0) { tr = COL.volt[0]!; tg = COL.volt[1]!; tb = COL.volt[2]!; flash = -0.6; }
        else if (en.burn[i]! > 0) { tr = COL.ember[0]!; tg = COL.ember[1]!; tb = COL.ember[2]!; flash = -0.16; }
      }
      if (en.burn[i]! > 0 && fxBudget > 0 && ((frameNo + uid) & 7) === 0) { fx.flameAt(ex, ey - r * 0.8); fxBudget--; }
      if (en.shock[i]! > 0 && fxBudget > 0 && ((frameNo + uid * 3) & 15) === 0) { fx.crackle(ex, ey - r); fxBudget--; }
      if (en.mark[i]! > 0) spriteC(top, S.reticle, ex, ey - r * 0.9, Z_TOP, time * 1.5 + uid, r * 2.2, r * 2.2, COL.acid, 1);
      shadow(ex, feet, r * 2.3, r * 2.3);
      let id: number;
      const w = WALK[k4]!;
      if (pose === Pose.Windup) id = kind === 2 ? S.ramhornWindup : kind === 3 ? S.cinderWindup : w[0];
      else if (pose === Pose.Attack) id = kind === 2 ? S.ramhornAttack : kind === 3 ? S.cinderWindup : w[1];
      else if (pose === Pose.Walk) id = w[((time * walkFps + uid * 0.37) | 0) & 1]!;
      else id = w[0];
      id += left;
      if (pose === Pose.Rise) {
        const k = Math.min(1, Math.max(0.05, (time - seenT[slot]!) / riseTime));
        sprite(bodies, S.puff, ex, feet + 0.04, z - 0.001, 0, sc * (1.15 - k * 0.35), sc * (1.0 - k * 0.3), 1, 1, 1, 0);   // behind: the body climbs out of it
        rising(id, ex, feet, z, sc, sc, k, flash);
        continue;
      }
      sprite(bodies, id, ex, feet, z, 0, sc, sc, tr, tg, tb, flash);
      if (pose === Pose.Stun) sprite(bodies, S.stun, ex, feet - 1.35 * sc * (kind === 1 ? 0.45 : 1), z, 0, 1, 1, 1, 1, 1, 0);
    }

    // pickups
    const pk = s.pickups;
    for (let i = 0; i < pk.n; i++) {
      if (pk.dead[i]) continue;
      const px = pk.x[i]! + pk.vx[i]! * a, py = pk.y[i]! + pk.vy[i]! * a;
      const bob = Math.abs(Math.sin(pk.age[i]! * 5 + i)) * 0.08;
      shadow(px, py + 0.1, 0.34, 0.34);
      sprite(bodies, pk.kind[i] === 1 ? S.pip : S.brass, px, py - 0.06 - bob, Z_BODY_TOP - (py + 0.1) * Z_BODY_STEP, 0, 1, 1, 1, 1, 1, 0);
    }

    // the gunsmith and the gun
    const p = s.player;
    const px = p.x + p.vx * a, py = p.y + p.vy * a;
    const psc = p.r / 0.35;
    const feet = py + p.r * 0.75;
    const z = Z_BODY_TOP - feet * Z_BODY_STEP;
    const moving = p.vx * p.vx + p.vy * p.vy > 0.5;
    const ca = Math.cos(p.aim), sa = Math.sin(p.aim);
    const left = ca < 0 ? 1 : 0, pface = left ? -1 : 1;
    const pid = (moving ? (((time * walkFps * 1.4) | 0) & 1 ? S.hero1 : S.hero2) : S.hero0) + left;
    let pflash = p.flash > 0 ? 0.94 : 0;
    if (!pflash && p.safe > 0 && ((time * 14) | 0) & 1) pflash = 0.5;
    shadow(px, feet, 0.82 * psc, 0.82 * psc);
    sprite(bodies, pid, px, feet, z, 0, psc, psc, 1, 1, 1, pflash);
    // the gun arm reaches from the shoulder to the hand; the pistol turns in the hand
    const shx = px + pface * 0.12 * psc, shy = feet - 0.68 * psc;
    const hx = px + ca * 0.3 * psc, hy = py - 0.2 * psc + sa * 0.24 * psc;
    const adx = hx - shx, ady = hy - shy, alen = Math.sqrt(adx * adx + ady * ady);
    const gz = sa < -0.2 ? z - 0.0005 : z + 0.0005;   // behind the body when aiming up
    const gun = s.gun, heat = gun.stats.mag > 0 ? gun.heat : 0;
    sprite(bodies, S.arm, shx, shy, gz, -Math.atan2(ady, adx), (alen / ARM_LEN) * psc, psc, 1, 1, 1, pflash);
    if (heat > 0) sprite(bodies, S.pistol, hx, hy, gz, -p.aim, psc, psc * pface, COL.flame[0]!, COL.flame[1]!, COL.flame[2]!, -Math.min(0.85, heat));
    else sprite(bodies, S.pistol, hx, hy, gz, -p.aim, psc, psc * pface, 1, 1, 1, pflash);
    const mx = hx + ca * MUZZLE_LEN * psc, my = hy + sa * MUZZLE_LEN * psc;
    if (heat > 0.4 && (frameNo & 3) === 0) fx.steam(hx, hy - 0.1);
    if (gun.charge > 0) {
      const k = gun.charge, full = k >= 0.999;
      spriteC(top, S.tellDisc, mx, my, Z_TOP, 0, 0.12 + k * 0.3, 0.12 + k * 0.3, COL.volt, 0.3);
      spriteC(top, S.orb, mx, my, Z_TOP, time * 6, 0.35 + k * 0.9 + (full ? Math.sin(time * 40) * 0.12 : 0), 0.35 + k * 0.9, full ? COL.white : COL.volt, 1);
      if ((frameNo & 1) === 0) fx.charge(mx, my, k);
    }

    // the bench by an open stair
    const f = s.floor;
    if (f.stairOpen) {
      const sx = Math.floor(f.stairX), sy = Math.floor(f.stairY);
      const right = sx + 2 < f.w && f.tiles[sy * f.w + sx + 2] === Tile.Floor && f.tiles[sy * f.w + sx + 1] === Tile.Floor;
      const lft = sx - 2 >= 0 && f.tiles[sy * f.w + sx - 2] === Tile.Floor && f.tiles[sy * f.w + sx - 1] === Tile.Floor;
      if (right || lft) {
        const bx = sx + 0.5 + (right ? 1.7 : -1.7), by = sy + 0.75;
        shadow(bx, by, 2.1, 1.5);
        sprite(bodies, S.bench, bx, by, Z_BODY_TOP - by * Z_BODY_STEP, 0, 1, 1, 1, 1, 1, 0);
      }
    }
  }

  function bulletColour(look: number, element: number, enemy: boolean): Float32Array {
    if (enemy) return COL.vermilion;
    if (OWN_COLOURS[look]) return WHITE3;
    if (look === BulletLook.Flame) return COL.flame;
    if (look === BulletLook.Ghost) return COL.frost;
    if (look === BulletLook.Mine) return element === Element.Shock ? COL.volt : COL.brass;
    if (element === Element.Burn) return COL.flame;
    if (element === Element.Chill) return COL.frost;
    if (element === Element.Shock) return COL.volt;
    if (look === BulletLook.Saw || look === BulletLook.Ring) return COL.steel;
    return COL.brass;
  }

  function drawBullets(s: SimState, a: number): void {
    const b = s.bullets, time = s.time, p = s.player, trailLen = config.render.trailLen;
    let trails = 40;
    for (let i = 0; i < b.n; i++) {
      if (b.dead[i]) continue;
      const look = b.look[i]! < BULLET_SPR.length ? b.look[i]! : 0;
      const bvx = b.vx[i]!, bvy = b.vy[i]!, fl = b.flags[i]!;
      let bx = b.x[i]! + bvx * a, by = b.y[i]! + bvy * a;
      const enemy = (fl & BF.Enemy) !== 0 || look === BulletLook.Clot;
      const c = bulletColour(look, b.element[i]!, enemy);
      let sc = b.r[i]! / (DRAWN_LOOK_R[look] ?? 0.14);
      let rot = BULLET_ALIGNED[look] ? -Math.atan2(bvy, bvx) : time * BULLET_SPIN[look]! + i;
      let sy = sc;
      if (BULLET_COMET[look]) {
        // a comet: the trail shortens to nothing as the bullet stops (a hanging round is just its head)
        const v2 = bvx * bvx + bvy * bvy;
        sc *= v2 > 36 ? trailLen : trailLen * (0.35 + 0.65 * (v2 / 36));
      }
      if (fl & BF.Lob) {
        // a lob arcs: a shadow on the ground where it is, the shell up in the air
        const age = b.age[i]!, life = Math.max(0, b.life[i]!), u = age / Math.max(1e-3, age + life);
        const hgt = Math.sin(Math.PI * u) * (look === BulletLook.Shell ? 2.4 : 1.3);
        shadow(bx, by + 0.1, 0.5, 0.5);
        by -= hgt;
        if (look === BulletLook.Shell) sc *= 1.6 + hgt * 0.25;
        sy = sc;
      }
      switch (look) {
        case BulletLook.Flame: {
          const g = Math.min(1.6, 0.55 + b.age[i]! * 4.5);
          sc *= g; sy = sc * (((time * 30 + i) | 0) & 1 ? 0.85 : 1);
          break;
        }
        case BulletLook.Missile:
          if (trails > 0 && ((frameNo + i) & 1) === 0) {
            const v = Math.sqrt(bvx * bvx + bvy * bvy) || 1;
            fx.trail(bx - (bvx / v) * 0.3, by - (bvy / v) * 0.3, true);
            trails--;
          }
          break;
        case BulletLook.Bee:
          sy = sc * (((time * 40 + i) | 0) & 1 ? 0.7 : 1);
          break;
        case BulletLook.Drone:
          by -= 0.55 + Math.sin(time * 5 + i) * 0.08;
          sc = 1; sy = 1; rot = 0;
          shadow(bx, b.y[i]! + 0.15, 0.45, 0.45);
          break;
        case BulletLook.Ghost: {
          const face = Math.cos(p.aim) < 0 ? -1 : 1;
          by -= 0.35;
          rot = -p.aim; sc = 1; sy = face;
          break;
        }
        case BulletLook.Mine: {
          const blink = ((time * 4 + i) | 0) & 1;
          spriteC(bullets, BULLET_SPR[look]!, bx, by, Z_BULLETS, 0, sc, sc, c, blink ? 0.5 : 0);
          continue;
        }
      }
      spriteC(bullets, BULLET_SPR[look]!, bx, by, Z_BULLETS, rot, sc, sy, c, 0);
    }
  }

  function updateCamera(s: SimState, a: number, dt: number): void {
    const p = s.player, rc = config.render;
    const px = p.x + p.vx * a, py = p.y + p.vy * a;
    let ax = (s.input.aimX - px) * rc.lookAhead, ay = (s.input.aimY - py) * rc.lookAhead;
    const al = Math.sqrt(ax * ax + ay * ay);
    if (al > rc.lookAheadMax) { ax *= rc.lookAheadMax / al; ay *= rc.lookAheadMax / al; }
    if (!(al === al)) { ax = 0; ay = 0; }
    const tx = px + ax, ty = py + ay;
    const dx = tx - camX, dy = ty - camY;
    if (!camInit || dx * dx + dy * dy > 400) { camX = tx; camY = ty; camInit = true; }
    else {
      const k = rc.camLag > 0 ? 1 - Math.exp(-dt / rc.camLag) : 1;
      camX += dx * k; camY += dy * k;
    }
    shakeT += dt;
    const tr = fx.trauma * fx.trauma * rc.shake * rc.shakeMax;
    const shx = tr * (Math.sin(shakeT * 47.3) * 0.6 + Math.sin(shakeT * 91.7 + 1.3) * 0.4);
    const shy = tr * (Math.sin(shakeT * 53.9 + 2.1) * 0.6 + Math.sin(shakeT * 83.1 + 0.4) * 0.4);
    scale = cssH / rc.viewTiles;
    // snap to device pixels so the baked ink never shimmers
    const snap = scale * dpr;
    viewX = camX; viewY = camY;
    const cx = Math.round((camX + shx) * snap) / snap, cy = Math.round((camY + shy) * snap) / snap;
    const hh = rc.viewTiles / 2, hw = hh * (cssW / cssH);
    viewCX = cx; viewCY = cy; viewW = hw * 2; viewH = hh * 2;
    camera.left = cx - hw; camera.right = cx + hw;
    camera.top = -cy + hh; camera.bottom = -cy - hh;
    camera.updateProjectionMatrix();
  }

  /** A cheap sum of the tiles, taken only when floor.version moves: doors shutting must not rebuild the floor. */
  function tileSum(t: Uint8Array): number {
    let h = 0;
    for (let i = 0; i < t.length; i++) h = (Math.imul(h, 31) + t[i]!) | 0;
    return h;
  }

  function draw(s: SimState, alpha: number, dtReal: number): void {
    const a = alpha * DT;
    sheetCheckT -= dtReal;
    if (sheetCheckT <= 0) {
      sheetCheckT = 0.25;
      if (sheetChanged()) {
        try {
          syncColors();
          drawSheet();
          drawWorld();
          tex.needsUpdate = true;
          worldTex.needsUpdate = true;
          builtFloor = null;
          sheetRedraws++;
        } catch (e) {
          console.warn(String(e));   // e.g. pxPerTile too big for the sheet: keep drawing with what is there
        }
      }
    }
    const f = s.floor;
    let rebuild = f !== builtFloor || f.tiles !== builtTiles;
    if (!rebuild && f.version !== builtVersion) { builtVersion = f.version; rebuild = tileSum(f.tiles) !== builtSum; }
    if (rebuild) {
      floorMesh.build(f);
      builtVersion = f.version; builtFloor = f; builtTiles = f.tiles; builtSum = tileSum(f.tiles);
      floorBuilds++;
    }
    frameNo = (frameNo + 1) | 0;
    fx.update(s, dtReal);
    updateCamera(s, a, dtReal);
    for (let i = 0; i < batches.length; i++) batches[i]!.reset();
    drawFixtures(s);
    drawZones(s);
    drawBodies(s, a);
    drawBullets(s, a);
    fx.draw(particles, splats);
    fx.drawTop(top, viewCX, viewCY, viewW, viewH);
    for (let i = 0; i < batches.length; i++) batches[i]!.commit();
    gl.setClearColor(clear.setRGB(COL.void[0]!, COL.void[1]!, COL.void[2]!), 1);
    gl.render(scene, camera);
    lastCalls = gl.info.render.calls;
  }
  const clear = new THREE.Color();

  return {
    resize,
    draw,
    screenToWorld(sx: number, sy: number, out: Vec2): Vec2 {
      const sc = cssH / config.render.viewTiles;
      out.x = viewX + (sx - cssW / 2) / sc;
      out.y = viewY + (sy - cssH / 2) / sc;
      return out;
    },
    calls: () => lastCalls,
    info: () => ({
      particles: fx.count(), splats: fx.splatCount(),
      instances: splats.n + ground.n + bodies.n + bullets.n + particles.n + top.n,
      sheetRedraws, floorBuilds,
    }),
    gl: gl.getContext(),
    sheet: sheetCanvas,
    world: worldCanvas,
    dispose() {
      floorMesh.dispose();
      for (const b of batches) { b.mesh.geometry.dispose(); (b.mesh.material as THREE.Material).dispose(); }
      tex.dispose(); worldTex.dispose();
      gl.dispose();
    },
  };
}
