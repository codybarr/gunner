export interface EnemyKindConfig {
  name: string; hp: number; speed: number; r: number; cost: number; touch: number; firstFloor: number;
  windup?: number; chargeSpeed?: number; fuse?: number; blastR?: number;
}

export const enemies = { maxAlive: 300, maxProjectiles: 8, hpPerFloor: 0.1, flowHz: 6, separation: 0.6, slagChance: 0.03,
  kinds: [ /* index = EnemyKind */
    { name: "Drudge",    hp: 30,  speed: 2.6, r: 0.42, cost: 1,   touch: 1, firstFloor: 1 },
    { name: "Skitter",   hp: 8,   speed: 5.4, r: 0.28, cost: 0.5, touch: 1, firstFloor: 1 },
    { name: "Ramhorn",   hp: 90,  speed: 2.0, r: 0.6,  cost: 4,   touch: 1, firstFloor: 2, windup: 0.7, chargeSpeed: 15 },
    { name: "Cinderpot", hp: 40,  speed: 3.0, r: 0.5,  cost: 3,   touch: 0, firstFloor: 2, fuse: 0.8, blastR: 2.4 },
    /* rows present, not spawned in the spike (firstFloor 99) */
    { name: "Bulwark",    hp: 120, speed: 1.6, r: 0.65, cost: 5, touch: 1, firstFloor: 99 },
    { name: "Lobber",     hp: 40,  speed: 2.2, r: 0.45, cost: 4, touch: 1, firstFloor: 99 },
    { name: "Broodsack",  hp: 150, speed: 0,   r: 0.8,  cost: 6, touch: 1, firstFloor: 99 },
    { name: "Bellwether", hp: 60,  speed: 2.0, r: 0.5,  cost: 5, touch: 1, firstFloor: 99 },
  ] as EnemyKindConfig[] };
