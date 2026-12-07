import type { GunStats } from "../core/types";

const base: GunStats = { damage: 10, interval: 0.22, auto: false, burst: 1, burstInterval: 0.07, charge: 0, chargeMult: 1,
  pellets: 1, fan: 0, spread: 0.03, bulletSpeed: 22, range: 14, bulletR: 0.14,
  mag: 8, reload: 1.1, perShot: 1, pierce: 0, bounce: 0, bounceGain: 0, homing: 0,
  knockback: 4, recoil: 0, critChance: 0, critMult: 2, element: 0, elementPower: 0, flags: 0, look: 0,
  moveMult: 1, dashCdMult: 1, maxHp: 6, armour: 0 };

export const gun = {
  base,
  maxGen: 2, maxChildrenPerShot: 24,
  burnDps: 6, burnTime: 3, chillSlow: 0.15, chillStacksToFreeze: 4, freezeTime: 1.5, shockArcs: 2, shockRange: 3.5, markBonus: 0.5 };
