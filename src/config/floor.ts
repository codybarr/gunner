// Floors, rooms and the climb (workstream D). Every number here shows in the tuning panel.
export const floor = {
  /** threat budget of a horde room: budgetBase + budgetPerFloor × depth, split over its waves */
  budgetBase: 12, budgetPerFloor: 8,
  /** waves in a horde room: wavesBase + wavesPerFloor × (depth - 1), at most wavesMax */
  wavesBase: 2, wavesPerFloor: 0.25, wavesMax: 4,
  /** seconds between a wave dying and the next rising */ waveGap: 2.0,
  riseTime: 0.8,
  /** rooms on the main path (start and stair included): roomsBase + roomsPerFloor × depth, at most pathMax */
  roomsBase: 3.5, roomsPerFloor: 0.5, pathMax: 6,
  /** side rooms off the main path: sideMin, plus one more (up to sideMax) with chance sideChance + sideChancePerFloor × depth */
  sideMin: 1, sideMax: 2, sideChance: 0.2, sideChancePerFloor: 0.08,
  /** side rooms: budget multiplier, the brass cache (pickups × value) and a life pip on clear */
  sideBudgetMult: 1.5, cachePickups: 8, cacheValue: 3, sidePip: 1,
  /** the stair room's budget multiplier */ stairBudgetMult: 1.25,
  /** room rectangles, walls included */
  roomMinW: 24, roomMinH: 16, roomMaxW: 40, roomMaxH: 28,
  /** the coarse grid is gridMax × gridMax cells; each column is as wide as its widest room plus a gap of gapMin..gapMax
   *  tiles (the shortest corridor), each row as tall as its tallest room plus a gap */
  gridMax: 4, gapMin: 2, gapMax: 6,
  /** doorway width in tiles */ doorWidth: 3,
  /** vents: how many, how far from every door, from each other and from the stair */
  ventsMin: 2, ventsMax: 4, ventDoorDist: 6, ventSpacing: 6, ventStairDist: 4,
  /** room generator weights: open hall, pillared hall, cellular cave, ring, cross */
  genWeights: { open: 3, pillars: 3, cave: 3, ring: 2, cross: 2 },
  /** cellular cave: initial wall chance, smoothing steps, smallest share of the interior left open */
  caveFill: 0.44, caveSteps: 4, caveMinOpen: 0.42,
  /** seconds standing on an open stair before it takes you (or press interact) */ stairHold: 0.5,
};
