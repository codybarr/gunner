// The renderer: three.js, an orthographic camera, one baked sprite sheet, one instanced batch per layer.
// Layers back to front: floor mesh, splats, ground (shadows, zones, props), bodies (depth from feet y),
// bullets, particles. About six draw calls. Reads SimState; never writes it.
import * as THREE from "three";
import { BF, BulletLook, Element, Pose, Team, Tile, ZoneKind, type Renderer, type SimState, type Vec2 } from "../core/types";
import { config } from "../config";
import { createBatch, put, type Batch } from "./batch";
import { COL, refreshColors } from "./colors";
import { createFloorMesh } from "./floorMesh";
import { createFx } from "./fx";
import { DRAWN_LOOK_R, DRAWN_R, drawSheet, S, SHEET_SIZE, SPR, sheetChanged } from "./sheet";

/** True while this returns the Canvas2D stub (main.ts then shows no separate debug overlay). */
export const RENDERER_IS_STUB = false;

const DT = 1 / 60;
const Z_GROUND = 2, Z_BULLETS = 7;
/** bodies: z = Z_BODY_TOP − feetY · Z_BODY_STEP, so lower on screen is nearer. Floors are ≤ 192 tall. */
const Z_BODY_TOP = 6.2, Z_BODY_STEP = 0.01;

const WALK = [
  [S.drudge0, S.drudge1], [S.skitter0, S.skitter1], [S.ramhorn0, S.ramhorn1], [S.cinder0, S.cinder1],
] as const;
const BULLET_SPR = [
  S.bRound, S.bPellet, S.bSlug, S.bBell, S.bShard, S.bClot, S.bMag,
  S.bSaw, S.bMissile, S.bFlame, S.bRing, S.bShell, S.bBomblet, S.bMine, S.bBee, S.bDrone, S.bGhost,
];
/** looks that point along their flight; the others spin (at their own rate, below) */
const BULLET_ALIGNED = [false, false, true, false, true, false, true, false, true, true, false, false, false, false, true, false, false];
/** spin rate per look, rad/s (0 = still) */
const BULLET_SPIN = [9, 9, 0, 9, 0, 9, 0, 26, 0, 0, 22, 5, 12, 0, 0, 0, 0];
/** looks drawn in their own colours (tint white) */
const OWN_COLOURS = [false, false, false, false, false, false, false, false, false, false, false, false, false, false, true, true, false];
const WHITE3 = new Float32Array([1, 1, 1]);
const Z_TOP_RETICLE = 9.06;

export interface RenderInfo { particles: number; splats: number; instances: number; sheetRedraws: number; floorBuilds: number }

export function createRenderer(canvas: HTMLCanvasElement): Renderer & { info(): RenderInfo; gl: WebGLRenderingContext | WebGL2RenderingContext; sheet: HTMLCanvasElement } {
  THREE.ColorManagement.enabled = false;
  const gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false });
  gl.outputColorSpace = THREE.LinearSRGBColorSpace;
  gl.sortObjects = true;   // by renderOrder only: every layer is opaque, one object each
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 100);
  camera.position.set(0, 0, 50);

  refreshColors();
  const sheetCanvas = drawSheet();
  sheetChanged();
  const tex = new THREE.CanvasTexture(sheetCanvas);
  tex.flipY = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.premultiplyAlpha = false;
  void SHEET_SIZE;

  const floorMesh = createFloorMesh(tex);
  const splats = createBatch(Math.max(1, config.render.maxSplats | 0), tex, 1);
  const ground = createBatch(512 + 256 + 128 * 2 + 64, tex, 2);
  const bodies = createBatch(512 * 2 + 256 + 16, tex, 3);
  const bullets = createBatch(1024, tex, 4);
  const particles = createBatch(Math.max(16, config.render.maxParticles | 0), tex, 5);
  const top = createBatch(4096, tex, 6);
  const batches: Batch[] = [splats, ground, bodies, bullets, particles, top];
  scene.add(floorMesh.mesh);
  for (const b of batches) scene.add(b.mesh);
  const fx = createFx();

  // camera state (world units, +y down)
  let cssW = 1, cssH = 1, dpr = 1, scale = 1;
  let camX = 0, camY = 0, camInit = false;
  let viewX = 0, viewY = 0;           // what was drawn last frame, shake excluded
  let builtVersion = -1, builtFloor: unknown = null, builtStair = false, builtTiles: Uint8Array | null = null;
  let sheetCheckT = 0, sheetRedraws = 0, floorBuilds = 0;
  let lastCalls = 0;
  let shakeT = 0;
  let frameNo = 0;

  // enemies rise from a puff: when did each uid first appear (render memory, keyed by uid)
  const SEEN = 2048;
  const seenUid = new Uint32Array(SEEN), seenT = new Float32Array(SEEN);
  seenUid.fill(0xffffffff);

  function resize(w: number, h: number, d: number): void {
    cssW = w; cssH = h; dpr = d;
    gl.setPixelRatio(d);
    gl.setSize(w, h, true);
  }

  function sprite(bt: Batch, id: number, x: number, y: number, z: number, rot: number, sx: number, sy: number,
    r: number, g: number, b: number, flash: number): void {
    const o = id * 8;
    put(bt, x, y, z, rot, SPR[o + 4]! * sx, SPR[o + 5]! * sy, SPR[o + 6]!, SPR[o + 7]!,
      SPR[o]!, SPR[o + 1]!, SPR[o + 2]!, SPR[o + 3]!, r, g, b, flash);
  }
  function spriteC(bt: Batch, id: number, x: number, y: number, z: number, rot: number, sx: number, sy: number, c: Float32Array, flash = 0): void {
    sprite(bt, id, x, y, z, rot, sx, sy, c[0]!, c[1]!, c[2]!, flash);
  }

  /** Body cropped to its top `k` (0..1), feet on the ground: rising out of the floor. */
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

  function drawZones(s: SimState): void {
    const z = s.zones;
    for (let i = 0; i < z.n; i++) {
      if (z.dead[i]) continue;
      const kind = z.kind[i]!, zx = z.x[i]!, zy = z.y[i]!, r = z.r[i]!, t = z.t[i]!, delay = z.delay[i]!;
      const hurtsYou = (z.team[i]! & Team.HurtsPlayer) !== 0;
      const c = hurtsYou ? COL.vermilion : kind === ZoneKind.Fire ? COL.flame : COL.brass;
      const k = r / 1.85;
      if (kind === ZoneKind.LineTell) {
        const dx = z.x2[i]! - zx, dy = z.y2[i]! - zy, len = Math.sqrt(dx * dx + dy * dy);
        const o = S.tellLine * 8, fill = delay > 0 ? Math.min(1, t / delay) : 1;
        put(ground, zx, zy, Z_GROUND, -Math.atan2(dy, dx), len, r * 2, 0, 0.5,
          SPR[o]! + (SPR[o + 2]! - SPR[o]!) * 0.15, SPR[o + 1]!, SPR[o + 2]! - (SPR[o + 2]! - SPR[o]!) * 0.15, SPR[o + 3]!, c[0]!, c[1]!, c[2]!, 0);
        // how long until it goes: a darker bar growing along the line
        put(ground, zx, zy, Z_GROUND, -Math.atan2(dy, dx), len * fill, r * 0.7, 0, 0.5,
          SPR[o]! + (SPR[o + 2]! - SPR[o]!) * 0.15, SPR[o + 1]! + (SPR[o + 3]! - SPR[o + 1]!) * 0.45,
          SPR[o + 2]! - (SPR[o + 2]! - SPR[o]!) * 0.15, SPR[o + 1]! + (SPR[o + 3]! - SPR[o + 1]!) * 0.55,
          c[0]! * 0.7, c[1]! * 0.7, c[2]! * 0.7, 0);
      } else if (kind === ZoneKind.Fire) {
        const f = ((s.time * 6 + i) | 0) & 1 ? S.fire1 : S.fire0;
        spriteC(ground, f, zx, zy, Z_GROUND, 0, r, r, c);
      } else if (kind === ZoneKind.Vortex) {
        // a singularity: a spinning spiral that swells in and collapses at the end
        const life = t / Math.max(0.01, delay + z.dur[i]!), swell = life < 0.15 ? life / 0.15 : life > 0.85 ? (1 - life) / 0.15 : 1;
        const k2 = r * (0.65 + 0.35 * swell);
        spriteC(ground, S.vortex, zx, zy, Z_GROUND, s.time * 7, k2, k2 * 0.8, COL.grav);
        spriteC(top, S.vortex, zx, zy - 0.05, 9.01, -s.time * 11, k2 * 0.45, k2 * 0.36, COL.grav);
        fx.suck(zx, zy, r);
      } else if (kind === ZoneKind.Strike) {
        // a called strike: the brass ring, a disc filling it, and a target mark spinning in
        const fill = delay > 0 ? Math.min(1, t / delay) : 1;
        spriteC(ground, S.tellDisc, zx, zy, Z_GROUND, 0, k * fill * 0.94, k * fill * 0.94, c);
        spriteC(ground, S.tellRing, zx, zy, Z_GROUND, 0, k, k, c);
        spriteC(top, S.reticle, zx, zy, Z_TOP_RETICLE, s.time * 4, r * (1.6 - fill * 0.7), r * (1.6 - fill * 0.7), COL.brassLight);
      } else if (kind === ZoneKind.Blast && t >= delay) {
        spriteC(ground, S.blastStar, zx, zy, Z_GROUND, s.time * 3, r * 1.05, r * 1.05, c);
      } else {
        // Tell, or a Blast still counting down: the ring, and a disc filling it
        const fill = delay > 0 ? Math.min(1, t / delay) : 1;
        spriteC(ground, S.tellDisc, zx, zy, Z_GROUND, 0, k * fill * 0.94, k * fill * 0.94, c);
        spriteC(ground, S.tellRing, zx, zy, Z_GROUND, 0, k, k, c);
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
      const face = en.face[i]! < 0 ? -1 : 1;
      const slot = uid & (SEEN - 1);
      if (seenUid[slot] !== uid) { seenUid[slot] = uid; seenT[slot] = time; }
      const pose = en.pose[i]!;
      let flash = en.flash[i]! > 0 ? 1 : 0;
      let tr = 1, tg = 1, tb = 1;
      if (!flash) {
        if (pose === Pose.Frozen) { tr = COL.ice[0]!; tg = COL.ice[1]!; tb = COL.ice[2]!; flash = -0.65; }
        else if (en.shock[i]! > 0 && ((time * 18 + uid) | 0) % 4 === 0) { tr = COL.volt[0]!; tg = COL.volt[1]!; tb = COL.volt[2]!; flash = -0.55; }
        else if (en.burn[i]! > 0) { tr = COL.ember[0]!; tg = COL.ember[1]!; tb = COL.ember[2]!; flash = -0.35; }
      }
      if (en.burn[i]! > 0 && fxBudget > 0 && ((frameNo + uid) & 7) === 0) { fx.flameAt(ex, ey - r * 0.8); fxBudget--; }
      if (en.shock[i]! > 0 && fxBudget > 0 && ((frameNo + uid * 3) & 15) === 0) { fx.crackle(ex, ey - r); fxBudget--; }
      if (en.mark[i]! > 0) spriteC(top, S.reticle, ex, ey - r * 0.9, Z_TOP_RETICLE, time * 1.5 + uid, r * 2.2, r * 2.2, COL.brassLight);
      // shadow
      spriteC(ground, S.shadow, ex, feet, Z_GROUND, 0, r * 2.3, r * 2.3, COL.shadow);
      let id: number;
      const w = WALK[k4]!;
      if (pose === Pose.Windup) id = kind === 2 ? S.ramhornWindup : kind === 3 ? S.cinderWindup : w[0];
      else if (pose === Pose.Attack) id = kind === 2 ? S.ramhornAttack : kind === 3 ? S.cinderWindup : w[1];
      else if (pose === Pose.Walk) id = w[((time * walkFps + uid * 0.37) | 0) & 1]!;
      else id = w[0];
      if (pose === Pose.Rise) {
        const k = Math.min(1, Math.max(0.05, (time - seenT[slot]!) / riseTime));
        rising(id, ex, feet, z, sc * face, sc, k, flash);
        sprite(bodies, S.puff, ex, feet + 0.06, z - 0.001, 0, sc * (1.3 - k * 0.6), sc * (1.0 - k * 0.5), 1, 1, 1, 0);   // behind: the body climbs out of it
        continue;
      }
      sprite(bodies, id, ex, feet, z, 0, sc * face, sc, tr, tg, tb, flash);
      if (pose === Pose.Stun) spriteC(bodies, S.stun, ex, feet - 1.25 * sc * (kind === 1 ? 0.5 : 1), z, 0, 1, 1, COL.mark);
    }

    // pickups
    const pk = s.pickups;
    for (let i = 0; i < pk.n; i++) {
      if (pk.dead[i]) continue;
      const px = pk.x[i]! + pk.vx[i]! * a, py = pk.y[i]! + pk.vy[i]! * a;
      const bob = Math.abs(Math.sin(pk.age[i]! * 5 + i)) * 0.08;
      spriteC(ground, S.shadow, px, py + 0.1, Z_GROUND, 0, 0.32, 0.32, COL.shadow);
      sprite(bodies, pk.kind[i] === 1 ? S.pip : S.brass, px, py - 0.06 - bob, Z_BODY_TOP - (py + 0.1) * Z_BODY_STEP, 0, 1, 1, 1, 1, 1, 0);
    }

    // the player and the gun
    const p = s.player;
    const px = p.x + p.vx * a, py = p.y + p.vy * a;
    const feet = py + p.r * 0.75;
    const z = Z_BODY_TOP - feet * Z_BODY_STEP;
    const moving = p.vx * p.vx + p.vy * p.vy > 0.5;
    const pid = moving ? (((time * walkFps * 1.4) | 0) & 1 ? S.player1 : S.player2) : S.player0;
    const pface = Math.cos(p.aim) < 0 ? -1 : 1;
    let pflash = p.flash > 0 ? 1 : 0;
    if (!pflash && p.safe > 0 && ((time * 14) | 0) & 1) pflash = 0.45;
    const psc = p.r / 0.35;
    spriteC(ground, S.shadow, px, feet, Z_GROUND, 0, 0.75 * psc, 0.75 * psc, COL.shadow);
    sprite(bodies, pid, px, feet, z, 0, psc * pface, psc, 1, 1, 1, pflash);
    const gx = px + Math.cos(p.aim) * 0.22, gy = py - 0.12 + Math.sin(p.aim) * 0.16;
    const gz = Math.sin(p.aim) < -0.2 ? z - 0.0005 : z + 0.0005;   // behind the body when aiming up
    const gun = s.gun, heat = gun.stats.mag > 0 ? gun.heat : 0;
    if (heat > 0) sprite(bodies, S.pistol, gx, gy, gz, -p.aim, 1, pface, COL.flame[0]!, COL.flame[1]!, COL.flame[2]!, -Math.min(0.85, heat));
    else sprite(bodies, S.pistol, gx, gy, gz, -p.aim, 1, pface, 1, 1, 1, 0);
    const mx = px + Math.cos(p.aim) * 0.75, my = py - 0.12 + Math.sin(p.aim) * 0.6;
    if (heat > 0.4 && (frameNo & 3) === 0) fx.steam(gx, gy - 0.1);
    if (gun.charge > 0) {
      const k = gun.charge, full = k >= 0.999;
      spriteC(top, S.orb, mx, my, Z_TOP_RETICLE, time * 6, 0.35 + k * 0.9 + (full ? Math.sin(time * 40) * 0.12 : 0), 0.35 + k * 0.9, full ? COL.voltCore : COL.volt);
      if ((frameNo & 1) === 0) fx.charge(mx, my, k);
    }

    // the bench by an open stair
    const f = s.floor;
    if (f.stairOpen) {
      const sx = Math.floor(f.stairX), sy = Math.floor(f.stairY);
      const right = sx + 2 < f.w && f.tiles[sy * f.w + sx + 2] === Tile.Floor && f.tiles[sy * f.w + sx + 1] === Tile.Floor;
      const left = sx - 2 >= 0 && f.tiles[sy * f.w + sx - 2] === Tile.Floor && f.tiles[sy * f.w + sx - 1] === Tile.Floor;
      if (right || left) {
        const bx = sx + 0.5 + (right ? 1.6 : -1.6), by = sy + 0.75;
        spriteC(ground, S.shadow, bx, by, Z_GROUND, 0, 1.8, 1.4, COL.shadow);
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
    const b = s.bullets, time = s.time, p = s.player;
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
      if (fl & BF.Lob) {
        // a lob arcs: a shadow on the ground where it is, the shell up in the air
        const age = b.age[i]!, life = Math.max(0, b.life[i]!), u = age / Math.max(1e-3, age + life);
        const hgt = Math.sin(Math.PI * u) * (look === BulletLook.Shell ? 2.4 : 1.3);
        spriteC(ground, S.shadow, bx, by + 0.1, Z_GROUND, 0, 0.5, 0.5, COL.shadow);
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
          spriteC(ground, S.shadow, bx, b.y[i]! + 0.15, Z_GROUND, 0, 0.45, 0.45, COL.shadow);
          break;
        case BulletLook.Ghost: {
          const face = Math.cos(p.aim) < 0 ? -1 : 1;
          by -= 0.35;
          rot = -p.aim; sc = 1; sy = face;
          break;
        }
        case BulletLook.Mine: {
          const blink = ((time * 4 + i) | 0) & 1;
          spriteC(bullets, BULLET_SPR[look]!, bx, by, Z_BULLETS, 0, sc, sc, c, blink ? 0.4 : 0);
          continue;
        }
      }
      spriteC(bullets, BULLET_SPR[look]!, bx, by, Z_BULLETS, rot, sc, sy, c);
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
    camera.left = cx - hw; camera.right = cx + hw;
    camera.top = -cy + hh; camera.bottom = -cy - hh;
    camera.updateProjectionMatrix();
  }

  function draw(s: SimState, alpha: number, dtReal: number): void {
    const a = alpha * DT;
    sheetCheckT -= dtReal;
    if (sheetCheckT <= 0) {
      sheetCheckT = 0.25;
      if (sheetChanged()) {
        try {
          refreshColors();
          drawSheet();
          tex.needsUpdate = true;
          builtVersion = -1;
          sheetRedraws++;
        } catch (e) {
          console.warn(String(e));   // e.g. pxPerTile too big for the sheet: keep drawing with what is there
        }
      }
    }
    const f = s.floor;
    if (f.version !== builtVersion || f !== builtFloor || f.stairOpen !== builtStair || f.tiles !== builtTiles) {
      floorMesh.build(f);
      builtVersion = f.version; builtFloor = f; builtStair = f.stairOpen; builtTiles = f.tiles;
      floorBuilds++;
    }
    frameNo = (frameNo + 1) | 0;
    fx.update(s, dtReal);
    updateCamera(s, a, dtReal);
    for (let i = 0; i < batches.length; i++) batches[i]!.reset();
    drawZones(s);
    drawBodies(s, a);
    drawBullets(s, a);
    fx.draw(particles, splats);
    fx.drawTop(top);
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
    dispose() {
      floorMesh.dispose();
      for (const b of batches) { b.mesh.geometry.dispose(); (b.mesh.material as THREE.Material).dispose(); }
      tex.dispose();
      gl.dispose();
    },
  };
}
