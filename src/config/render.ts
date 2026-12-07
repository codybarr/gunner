// Workstream A: the renderer's tunables. Changing `inkPx`, `pxPerTile` or any palette colour redraws the sheets.

/**
 * The house palette: "neon soot" (style mock B, docs/design.md). Strings are CSS colours; read by sheet.ts, world.ts
 * and floorMesh.ts. Ink is violet-black, never grey. Brass is yours. Vermilion is danger and nothing else; magenta is
 * for bodies and flashes and stays off the floor (it sits too close to vermilion).
 */
export const neonSoot = {
  void: "#08030f",
  // floor plates: four close tones picked per plate, a bevel toward the light, the gap between plates
  floorA: "#361a78", floorB: "#3c1e85", floorC: "#31176f", floorD: "#40218c",
  floorHi: "#5b36b8", floorLo: "#220f55", floorGap: "#170a36",
  floorShade: "#0e0522",                       // hard shadow a wall or a prop casts on the floor (drawn at shadowAlpha)
  wallTop: "#1c0e3c", wallTopHi: "#4c2aa6",
  wallFace: "#371a7c", wallFaceB: "#3e1f8a", wallFaceC: "#321672", wallFaceShade: "#2a1260", wallFaceHi: "#5a36b8",
  ink: "#120822",
  soot: "#170b28", sootShade: "#0a0416", sootHi: "#2c1650",     // the horde: body, its ink, its one highlight
  mark: "#ece6ff", markShade: "#a593ea",       // the one pale mark each kind wears
  coat: "#f2ff3a", coatShade: "#e39a14",       // the gunsmith's jacket
  hat: "#2b23b8", hatShade: "#170d5e",         // hair
  skin: "#ffd9b0", skinShade: "#f28f86", cloth: "#4a30c0", clothShade: "#24115c", boot: "#33208f",
  brass: "#ffc02e", brassShade: "#c2651c", brassLight: "#fff4b8",
  vermilion: "#ff3a1c", vermilionShade: "#a8200e",
  shadow: "#0a041a",                           // flat ellipse under feet (drawn at shadowAlpha)
  splat: "#12071f", splatHi: "#3a1d7a",
  door: "#5350b4", doorShade: "#2a1f6e", doorHi: "#aab4ff",
  vent: "#0a0416",
  ice: "#b4f8ff", ember: "#ff8a1c",
  // the loud parts: player effects, never vermilion (that means "this will hurt you")
  volt: "#19e3ff", voltCore: "#fffbee", flame: "#ff8a1c", frost: "#b4f8ff", grav: "#b48cff", steam: "#cdbcff", steel: "#c9d0ff",
  // neon and the rims
  magenta: "#ff2e88", magentaShade: "#b0146a", pink: "#ff8cc0", cyan: "#19e3ff", acid: "#f2ff3a", white: "#fffbee",
  pipe: "#1f9ab8", pipeShade: "#14507e", steelDark: "#3d3a78", haze: "#9a6cf0",
};

export const render = {
  viewTiles: 15, pxPerTile: 96, inkPx: 5, maxDpr: 2, lookAhead: 0.18, camLag: 0.12,
  shake: 1, hitFlash: 0.07, splats: true, maxParticles: 1024,
  /** most splats kept for a room; the oldest is replaced */ maxSplats: 256,
  /** trauma added (0..1) and how fast it decays per second */ shakeHurt: 0.55, shakeBlast: 0.35, shakeDecay: 1.6,
  /** largest shake offset, tiles */ shakeMax: 0.45,
  /** furthest the look-ahead may pull the camera, tiles */ lookAheadMax: 3.5,
  /** walk-cycle frames per second */ walkFps: 7,
  /** soot shards per kill */ inkBurst: 7,
  casings: true,
  /** hit-stop: seconds of slowed time on a hurt, on a kill by a bell shot or a blast; time scale while it lasts; least gap between two */
  hitStopHurt: 0.09, hitStopKill: 0.05, hitStopScale: 0.1, hitStopGap: 0.35,
  /** a blast must kill this many at once to hit-stop (a blast-every-shot gun would stutter) */ hitStopBlastKills: 3,

  // ---- the look: fixed alphas (flat stacked shapes, never a gradient)
  /** shadows under feet and behind walls */ shadowAlpha: 0.6,
  /** a tell's fill, and the part of it that has run down */ tellAlpha: 0.16, tellFillAlpha: 0.24,
  /** strength of the hard-edged pools of light the walls throw on the floor (0 = none) */ lightAlpha: 0.2,
  /** how much dressing a room gets (puddles, hatches, grates; pipes, signs, props on the walls); 0 = bare */ floorDecor: 1, wallDecor: 1,
  /** bullet trail length, × the baked length */ trailLen: 1,

  // ---- juice (all pooled; the caps are what may be on screen at once)
  /** impact stars on a hit; a bigger one with speed lines on a crit or a kill */ impactStars: true,
  /** radial speed-line bursts alive at once */ burstMax: 6,
  /** sound-effect lettering ("KRAK!"): on or off, most on screen, seconds each lives, least seconds between two, size */
  sfx: true, sfxMax: 4, sfxLife: 0.42, sfxGap: 0.22, sfxScale: 1,
  /** damage numbers: on or off, most on screen, seconds each lives, most started per frame, smallest damage shown */
  dmgNumbers: true, dmgMax: 20, dmgLife: 0.45, dmgPerFrame: 2, dmgMin: 2,
  /** speed lines thrown behind a dash */ dashLines: 7,
  /** the white flash frame on a hurt or a big blast: its alpha (0 = off), seconds it lasts, least seconds between two */
  screenFlash: 0.16, screenFlashTime: 0.05, screenFlashGap: 0.4,
  palette: neonSoot,
};
