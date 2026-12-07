import type { GunStats } from "../core/types";

const base: GunStats = { damage: 10, interval: 0.22, auto: false, burst: 1, burstInterval: 0.07, charge: 0, chargeMult: 1,
  pellets: 1, fan: 0, spread: 0.03, bulletSpeed: 22, range: 14, bulletR: 0.14,
  mag: 8, reload: 1.1, perShot: 1, pierce: 0, bounce: 0, bounceGain: 0, homing: 0,
  knockback: 4, recoil: 0, critChance: 0, critMult: 2, element: 0, elementPower: 0, flags: 0, look: 0,
  moveMult: 1, dashCdMult: 1, maxHp: 6, armour: 0 };

export const gun = {
  base,
  /** a child of a child (gen ≥ maxGen) gets NoHooks and stops spawning */
  maxGen: 2, maxChildrenPerShot: 24,
  /** the bullet pool is never filled past this; parts' spawns fail softly above it */
  bulletSoftCap: 960,
  homingRetarget: 6, homingRange: 9,

  // ── statuses ──
  burnDps: 6, burnTime: 3, burnSpreadR: 1.6,
  chillSlow: 0.15, chillDecay: 0.5, chillStacksToFreeze: 4, freezeTime: 1.5,
  shardCount: 5, shardDmg: 6, shardSpeed: 12, shardRange: 3,
  shockTime: 2.5, shockArcs: 2, shockRange: 3.5, arcMult: 0.5, arcFireR: 1.0, arcFireTime: 2,
  markTime: 4, markBonus: 0.5, markPassR: 6, markSpreadR: 2.5,
  steamR: 2.2, steamDmg: 18,
  /** burning ground lights what stands in it every this many seconds */ groundIgniteEvery: 0.25,

  // ── blasts ──
  blastR: 1.4, blastDmg: 0.9, blastKnock: 6,
  /** zones are shared with the horde's tells: parts stop adding fire zones above this */ zoneSoftCap: 96,

  // ── shared engines of the loud parts ──
  /** a grinding bullet (saw, flame, orbiter) hits at most once per this many seconds, and may hit the same body again after grindRehit */
  grindEvery: 0.07, grindRehit: 0.3,
  /** rails: sweep step along the beam, tiles; most enemies one rail may strike */ railStep: 0.3, railMaxHits: 64,
  /** seeking missiles and bees: turn rate rad/s; accelerating rockets: speed gain per second (× start) and top speed (× start) */
  seekTurn: 7, seekRange: 14, accelRate: 3.5, accelMax: 3.2, /** no rocket flies faster (tiles/s): faster would skip bodies */ accelTop: 26,
  /** lightning: the most arcs any one chain may make, and how many chains may start per tick (all parts together) */
  chainMax: 12, chainsPerTick: 6,
  /** singularities: pull speed at the edge, tiles/s; reach × r; most alive at once */ vortexPull: 9, vortexReach: 1.6, maxVortices: 8,
  /** brass speed when a part pulls it from anywhere (GunExtra.magnetAll) */ magnetAllSpeed: 18,
  /** most bees, mines and temporary orbit saws alive at once */ maxBees: 12, maxMines: 12, maxTempSaws: 10,
  /** drag on flames and bomblets (per second) */ flameDrag: 5,

  // ── barrel ──
  buckPellets: 6, buckFan: 0.8, buckDmg: 0.42, buckRange: 0.5, buckKnock: 2.4,
  /** Hookbore's ring blade: range × this; it reaches 0.4 × that along the aim, 0.12 × to each side */ hookboreRange: 1.3,
  hookInterval: 1.3, hookDmg: 0.75, hookR: 0.26,
  sawSpeed: 0.5, sawRange: 1.5, sawBounce: 3, sawInterval: 1.4, sawDmg: 0.6, sawR: 0.32,
  rocketSpeed: 0.4, rocketDmg: 1.3, rocketHoming: 2.2, /** seconds a rocket flies */ rocketLife: 0.75,
  railInterval: 2.4, railMag: 0.5, railDmg: 1.4, railRange: 1.8,

  // ── action ──
  gatlingSpin: 1.5, gatlingSpinDown: 0.6, gatlingMax: 5, gatlingDmg: 0.65, gatlingMag: 3, gatlingSpread: 0.09,
  ripperBurst: 6, ripperGap: 0.035, ripperInterval: 2.8, ripperSweep: 0.07, ripperMag: 1.5,
  capCharge: 1.0, capMult: 5, capTap: 0.6, capSize: 2.2,
  drumBeat: 0.2, drumNova: 12, drumNovaDmg: 0.6,
  odHeatPerShot: 0.05, odTime: 3, odRate: 3, odPierce: 2, odNova: 16, odVentR: 3, odVentDmg: 2, odLock: 1,

  // ── magazine ──
  thrownMagSize: 0.75, thrownFlight: 0.45, thrownR0: 1.2, thrownRPerRound: 0.3, thrownDmg0: 1.5, thrownDmgPerRound: 0.6,
  novaMagRing: 16, novaMagReload: 1.3, novaMagDmg: 0.8,
  leydenMax: 10, leydenRange: 8, leydenJumps: 2, leydenJump: 3.2, leydenDmg: 1.2, leydenReload: 1.2,
  frostR: 4, frostReload: 1.5, frostMove: 0.5, frostDmg: 0.5,
  salvoMax: 12, salvoReload: 2, salvoDmg: 1.6, salvoSpeed: 6, salvoLife: 2.6, salvoR: 1.4,

  // ── round ──
  cinderDmg: 0.8, rimeKnock: 0.35,
  seedCount: 3, seedDmg: 0.35, seedFan: 0.7,
  clusterCount: 4, clusterDmg: 0.75, clusterRange: 0.8, clusterSpeed: 7, clusterBlast: 0.7,
  singR: 2.2, singTime: 1.0, singPop: 1.5, singDmg: 0.7, singPopR: 1.6,

  // ── muzzle ──
  coneR: 3.2, coneHalf: 0.6, coneDmg: 0.5, coneKnock: 16, coneStun: 0.25, coneEvery: 0.12, coneSelf: 2.5,
  blastCapRange: 0.67,
  flameCount: 5, flameSpeed: 11, flameSpread: 0.38, flameLife: 0.34, flameDmg: 0.3, flameR: 0.32, flameEvery: 0.06, flamerRange: 0.8,
  coilRange: 6, coilJumps: 4, coilJump: 3.2, coilDmg: 0.6, coilEvery: 0.12, coilBullet: 0.8,
  mortarEvery: 3, mortarFlight: 0.8, mortarR: 2.8, mortarDmg: 4, mortarMin: 3.4, mortarMax: 11,

  // ── sight ──
  seekerHoming: 8, seekerSpeed: 0.75,
  sootUnmarked: 0.85, sootMarkR: 4, sootCount: 3, sootEvery: 0.25,
  lockR: 3, lockMax: 4, lockEvery: 5, lockRange: 12, lockDmg: 1.4, lockBullet: 0.9,
  strikeEvery: 3, strikeDelay: 0.9, strikeR: 2.2, strikeDmg: 5, strikeFire: 2.5, strikeBullet: 0.85,
  executeBelow: 0.25, executeAbove: 0.75, executeShards: 6, executeShardDmg: 0.6,

  // ── grip ──
  heelsEvery: 0.6, heelsR: 0.9, heelsTime: 3, heelsCd: 1.2, heelsDash: 1.3,
  stompR: 2.6, stompDmg: 1.5, stompKnock: 16, stompStun: 0.6, stompSafe: 0.5,
  blinkDist: 5, blinkWidth: 0.8, blinkDmg: 1.5, blinkCd: 1.3,
  mineCount: 3, mineLife: 8, mineR: 0.35, mineDmg: 2.5, mineBlastR: 1.8, mineCd: 1.25,
  stormRing: 12, stormCd: 0.5, stormDmg: 0.7,

  // ── charm ──
  sawOrbitN: 2, sawOrbitR: 1.6, sawOrbitSpin: 4.5, sawOrbitDmg: 0.5, sawOrbitMove: 0.9,
  haloEvery: 0.7, haloR: 4.5, haloTargets: 2, haloJumps: 1, haloDmg: 0.8,
  droneEvery: 0.33, droneRange: 9, droneMult: 0.5, droneOrbit: 1.3, droneSpin: 0.9, droneOwn: 0.85,
  beeSpeed: 9, beeLife: 5, beePierce: 2, beeDmg: 0.7, hiveOwn: 0.9,
  secondDelay: 0.4, secondMult: 0.5, secondOwn: 0.75, secondOrbit: 1.1, secondSpin: 2.5,

  // ── hallmarks ──
  stormFrontArcs: 2, horizonScale: 3, horizonTime: 2, horizonPop: 3, steamMult: 2, domeR: 5, domeMax: 12,
  tempSawLife: 3, tempSawR: 2.3, hiveMindLife: 2,
};
