// Workstream E: the bench, the smithy, the save, the UI. Every number here shows in the tuning panel.
export const meta = {
  proofEvery: 3,          // every Nth bench of a run is a proof bench (the pick is stamped)
  fitCap: 2,              // stamped parts the starting pistol may carry at first
  fitCapMax: 4,           // ...and at most, ever
  patchUpPips: 2,         // life healed by taking nothing at a bench
  rerollCost: 15,         // brass for the first reroll of a run
  rerollGrowth: 10,       // ...and this much more for each one after
  rarityNear: [70, 25, 5],   // stock / tooled / signed weights on floor 1 (signed is never offered on floor 1)
  rarityFar: [40, 40, 20],   // ...on floor `farDepth` and beyond; linear between
  farDepth: 9,
  emptySlotWeight: 2,     // an empty slot on the gun counts this much when the three slots are drawn
  declinedWeight: 0.5,    // a part shown and passed on this run comes up this much as often
  hudHz: 15,              // DOM writes per second at most (only on change)
  toastSeconds: 3,        // how long the hallmark toast stays
};
