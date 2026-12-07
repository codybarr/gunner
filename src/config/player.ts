export const player = { speed: 6.5, radius: 0.35, maxHp: 6, safeAfterHurt: 1.0,
  dashSpeed: 18, dashTime: 0.16, dashCd: 0.9, dashSafe: 0.2, pickupRadius: 2.2,
  /** knockback the player takes from a hit, tiles/s */ hurtKick: 6,
  /** recoil and hit kicks decay at this rate (1/s) */ kickDecay: 10,
  /** pickups: brass per kill (slagged ×slagBrass), chance a kill drops a life pip */
  brassPerKill: 1, slagBrass: 5, pipChance: 0.015, slagPipChance: 0.25,
  magnetSpeed: 12, pickupLife: 30 };
