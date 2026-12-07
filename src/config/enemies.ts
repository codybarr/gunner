// Workstream C: everything that shapes how the horde feels. Walked by the tuning panel.
export interface EnemyKindConfig {
  name: string; hp: number; speed: number; r: number; cost: number; touch: number; firstFloor: number;
  /** relative chance the spawner picks this kind (among kinds with firstFloor ≤ depth) */ weight: number;
  // Skitter
  packMin?: number; packMax?: number; weaveAmp?: number; weaveHz?: number;
  // Ramhorn
  windup?: number; chargeSpeed?: number; chargeRange?: number; chargeTime?: number; chargeCd?: number;
  wallStun?: number; recover?: number; trampleDmg?: number; trampleKnock?: number;
  // Cinderpot
  fuse?: number; blastR?: number; fuseRange?: number; blastDmg?: number; deathFuse?: number; burnPower?: number; blastKnock?: number;
}

export const enemies = {
  maxAlive: 300, maxProjectiles: 8, hpPerFloor: 0.1, flowHz: 6, separation: 0.8, slagChance: 0.03,
  /** added to slagChance per floor past the first */ slagPerFloor: 0.01,
  /** slagged: hp × slagHp, radius × slagSize */ slagHp: 3, slagSize: 1.3,
  /** spatial hash cell, tiles */ hashCell: 2,
  /** flow field gives up past this many steps from the player */ flowMaxDist: 120,
  /** within this many tiles and in sight, steer straight at the player */ chaseDist: 3,
  /** knockback velocity decay rate, 1/s */ knockDecay: 8,
  /** a crowded body slows down: speed / (1 + crowdDamp × overlap) so the front of a pile doesn't crush */ crowdDamp: 4,
  /** extra position-only separation passes after movement; each costs about a third of the AI pass */ relaxPasses: 2,
  /** how hard bodies are pushed out of the player's circle (fraction of the overlap per tick) */ playerPush: 0.5,
  /** extra reach for touch damage, tiles */ touchSlack: 0.05,
  /** blast damage to the player, pips */ blastPips: 1,
  /** fire zones hurt every this many seconds */ fireEvery: 0.5,
  kinds: [ /* index = EnemyKind */
    { name: "Drudge",    hp: 30,  speed: 2.6, r: 0.42, cost: 1,   touch: 1, firstFloor: 1, weight: 10 },
    { name: "Skitter",   hp: 8,   speed: 5.4, r: 0.28, cost: 0.5, touch: 1, firstFloor: 1, weight: 2,
      packMin: 6, packMax: 10, weaveAmp: 0.7, weaveHz: 1.4 },
    { name: "Ramhorn",   hp: 90,  speed: 2.0, r: 0.6,  cost: 4,   touch: 1, firstFloor: 2, weight: 2,
      windup: 0.7, chargeSpeed: 15, chargeRange: 9, chargeTime: 0.9, chargeCd: 2.5, wallStun: 1.0, recover: 0.4,
      trampleDmg: 25, trampleKnock: 9 },
    { name: "Cinderpot", hp: 40,  speed: 3.0, r: 0.5,  cost: 3,   touch: 0, firstFloor: 2, weight: 2,
      fuse: 0.8, blastR: 2.4, fuseRange: 1.6, blastDmg: 35, deathFuse: 0.6, burnPower: 1, blastKnock: 6 },
    /* rows present, not spawned in the spike (firstFloor 99) */
    { name: "Bulwark",    hp: 120, speed: 1.6, r: 0.65, cost: 5, touch: 1, firstFloor: 99, weight: 1 },
    { name: "Lobber",     hp: 40,  speed: 2.2, r: 0.45, cost: 4, touch: 1, firstFloor: 99, weight: 1 },
    { name: "Broodsack",  hp: 150, speed: 0,   r: 0.8,  cost: 6, touch: 1, firstFloor: 99, weight: 1 },
    { name: "Bellwether", hp: 60,  speed: 2.0, r: 0.5,  cost: 5, touch: 1, firstFloor: 99, weight: 1 },
  ] as EnemyKindConfig[],
};
