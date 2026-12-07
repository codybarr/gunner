// Workstream A: the renderer's tunables. Changing `inkPx`, `pxPerTile` or any palette colour redraws the sheet.

/** One act's palette (the Ashpits). Strings are CSS colours; read by sheet.ts and floorMesh.ts. */
export const ashpits = {
  void: "#0d0f13",
  floorA: "#3a414c", floorB: "#373e48",       // two close bands, picked by tile hash
  floorShade: "#2b3038",                       // hard shadow a wall casts on the floor (light from upper left)
  wallTop: "#5b6371", wallFace: "#434a56", wallFaceShade: "#383e49",
  ink: "#0b0b0e",
  soot: "#2a2b33", sootShade: "#18181e",       // the horde
  mark: "#d9d2bf", markShade: "#a8a08c",       // the one pale mark each kind wears
  coat: "#cfc4a6", coatShade: "#9c9176",       // the player
  hat: "#2c2a30", hatShade: "#1e1d22",
  brass: "#d8a93a", brassShade: "#a37a22", brassLight: "#f6dc8a",
  vermilion: "#e3492b", vermilionShade: "#a92f1a",
  shadow: "#22262d",                           // flat ellipse under feet
  splat: "#2a2f38",
  door: "#5d4630", doorShade: "#45331f",
  vent: "#26292f",
  ice: "#bcd6e6", ember: "#7a3a1c",
  // the loud parts: player effects, never vermilion (that means "this will hurt you")
  volt: "#6fe6ff", voltCore: "#e9fdff", flame: "#ffb43c", frost: "#c9ecff", grav: "#a98cff", steam: "#e9e6dc", steel: "#c9ccd2",
};

export const render = {
  viewTiles: 17, pxPerTile: 96, inkPx: 5, maxDpr: 2, lookAhead: 0.18, camLag: 0.12,
  shake: 1, hitFlash: 0.07, splats: true, maxParticles: 1024,
  /** most splats kept for a room; the oldest is replaced */ maxSplats: 256,
  /** trauma added (0..1) and how fast it decays per second */ shakeHurt: 0.55, shakeBlast: 0.35, shakeDecay: 1.6,
  /** largest shake offset, tiles */ shakeMax: 0.45,
  /** furthest the look-ahead may pull the camera, tiles */ lookAheadMax: 3.5,
  /** walk-cycle frames per second */ walkFps: 7,
  /** ink droplets per kill */ inkBurst: 7,
  casings: true,
  /** hit-stop: seconds of slowed time on a hurt, on a kill by a bell shot or a blast; time scale while it lasts; least gap between two */
  hitStopHurt: 0.09, hitStopKill: 0.05, hitStopScale: 0.1, hitStopGap: 0.35,
  /** a blast must kill this many at once to hit-stop (a blast-every-shot gun would stutter) */ hitStopBlastKills: 3,
  palette: ashpits,
};
