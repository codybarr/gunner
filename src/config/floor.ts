// Floors, rooms and the climb (workstream D). Every number here shows in the tuning panel.
export const floor = {
  /** threat budget of a horde room: budgetBase + budgetPerFloor × depth, split over its waves */
  budgetBase: 12, budgetPerFloor: 8,
  /** waves in a horde room: wavesBase + wavesPerFloor × (depth - 1), at most wavesMax */
  wavesBase: 2, wavesPerFloor: 0.25, wavesMax: 4,
  /** seconds between a wave dying and the next rising */ waveGap: 2.0,
  riseTime: 0.8,
  /** rooms on the floor's one path (start and stair included): roomsBase + roomsPerFloor × depth, at most pathMax.
   *  There are no side rooms: a floor is a single chain from start to stair (design.md, "Procedural floors"). */
  roomsBase: 3.5, roomsPerFloor: 0.5, pathMax: 6,
  /** the cache room (the last horde room before the stair): budget multiplier, the brass cache (pickups × value) and a
   *  life pip it drops when cleared. This is the old side room's reward, moved onto the path. */
  cacheBudgetMult: 1.25, cachePickups: 8, cacheValue: 3, cachePip: 1,
  /** the stair room's budget multiplier */ stairBudgetMult: 1.25,
  /** room rectangles, walls included */
  roomMinW: 24, roomMinH: 16, roomMaxW: 40, roomMaxH: 28,
  /** the path climbs: each next room is up or onward (one horizontal side per floor), never back. turnChance: chance
   *  that a step changes heading; stepsMax: most up-steps and most onward-steps per floor; drift: how far (tiles) a room
   *  may slide up or onward against its neighbour across the step; gapMin..gapMax: the corridor between two rooms */
  turnChance: 0.5, stepsMax: 3, drift: 8, gapMin: 2, gapMax: 6,
  /** doorway width in tiles */ doorWidth: 3,
  /** vents: how many, how far from every door, from each other and from the stair */
  ventsMin: 2, ventsMax: 4, ventDoorDist: 6, ventSpacing: 6, ventStairDist: 4,
  /** room generator weights: open hall, pillared hall, cave arena, ring, cross */
  genWeights: { open: 3, pillars: 3, cave: 3, ring: 2, cross: 2 },
  /** cave arena: a rounded blob filling the room (superellipse, edge noise in tiles) with rock clusters for cover
   *  (count per 100 interior tiles), smoothed; smallest share of the interior left open */
  caveEdge: 1.5, caveRocks: 0.6, caveSteps: 2, caveMinOpen: 0.55,
  /** seconds standing on an open stair before it takes you (or press interact) */ stairHold: 0.5,
};
