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

  // ── parts ──
  scatterPellets: 5, scatterFan: 0.6, scatterDmg: 0.4, scatterRange: 0.5,
  longboreSpeed: 1.4, longboreRange: 1.4, longboreInterval: 1.25,
  twinGap: 0.22,
  /** Hookbore's teardrop: range × this; it reaches 0.4 × that along the aim, 0.12 × to each side */ hookboreRange: 1.3,
  fanHammerInterval: 0.5, fanHammerDmg: 0.85, fanOpenRate: 0.15, fanOpenMax: 0.35,
  threeTapInterval: 2.6, threeTapGap: 0.06,
  slowHandCharge: 1.2, slowHandMult: 4, slowHandTap: 0.5, slowHandSize: 1.8, slowHandPierce: 2,
  heartbeatBeat: 0.32, searStride: 1.6,
  drumMag: 3, drumReload: 2, drumMove: 0.6,
  thrownMagSize: 0.67, thrownFlight: 0.45, thrownR0: 1.0, thrownRPerRound: 0.3, thrownDmg0: 1.5, thrownDmgPerRound: 0.6,
  lastWordMult: 4, lastWordOthers: 0.85,
  cinderDmg: 0.8, rimeKnock: 0.35, galvanicDmg: 0.8,
  seedCount: 3, seedDmg: 0.35, seedFan: 0.7,
  glassDmg: 0.7, glassShards: 4, glassShardDmg: 0.45,
  ricochetBounce: 2, ricochetGain: 0.25, ricochetDmg: 0.9,
  bellowsShove: 14, bellowsSelf: 3, hangTime: 4,
  whistlerHoming: 5, whistlerSpeed: 0.7,
  blastCapRange: 0.67,
  calmStill: 0.5, calmMult: 2.5, calmMovingSpread: 0.05,
  crowdR: 4, crowdPer: 0.08, crowdMax: 1.2, crowdAlone: 0.8,
  sootUnmarked: 0.85, sootMarkR: 3, sootRefresh: 0.3,
  slideCd: 0.6, slideRounds: 3, slideDash: 0.7,
  kickerDmg: 1.2, kickerRecoil: 7,
  knuckleDmg: 25, knuckleThrow: 14, knuckleStun: 0.5, knuckleSafe: 0.5,
  bellEvery: 5, bellSize: 3, bellOthers: 0.9,
  secondDelay: 0.4, secondMult: 0.5, secondOwn: 0.75, secondOrbit: 1.1,
  glassCharmMult: 2, glassCharmHp: 2,
  slagHeat: 0.07, slagCool: 0.6, slagLock: 2, slagRingR: 3.2, slagRingDmg: 8,
  notchFrom: 0.67, notchClose: 0.8,
  executeBelow: 0.25, executeAbove: 0.75,
  anchorMove: 0.85, gloveFrom: 0.45, gloveTo: 0.65, gloveJam: 1.5,
  grudgeTime: 1.5, grudgeSlow: 0.5, grudgeMult: 2,
  powderTime: 3,
  lodestoneEvery: 25, lodestoneRing: 12, lodestoneMagnet: 18, lodestoneReroll: 2,
};
