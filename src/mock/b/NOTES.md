# Style mock B: neon soot, shonen action

`/mock/b?view=start|smithy|title` (`&t=2.3` freezes time). All art is Canvas2D code, no image or font files.

**Palette.** Ink `#120822` (violet-black, never grey); world `#1c0d38` `#2a1356` `#44208a` `#6a37c4`; neon magenta `#ff2e88`, cyan `#19e3ff`, acid `#f2ff3a`; brass (yours) `#ffc02e` / `#c2651c` / `#fff4b8`; furnace `#ff8a1c`; danger, tells only `#ff3a1c`; soot `#170b28` + mask `#ece6ff`; white-hot `#fffbee`.

**Line and shade.** Light from the upper left. Every form: ink stroked twice, the second pass shifted down-right (heavier on the shadow side) + flat base + one hard shade crescent + one crisp highlight crescent + up to two rim crescents (magenta left, cyan right). A crescent is the shape minus an offset copy of itself (`kit.ts` `cel`/`crescent`), so any silhouette shades itself. Free lines are tapered brush polygons; corners are jittered. Glow is stacked flat shapes at fixed alpha; floor light is hard-edged `screen` polygons. No blur, no gradients; hatching, not halftone.

**UI.** Slanted manga-frame panels with an offset colour slab; a drawn angular stroke alphabet for display type (system narrow sans only for small running text); life and dash on a belt strap, ammo as cartridges in a bandolier and as ticks at the hero's feet; sound-effect lettering and impact stars on hits. Smithy slots are marching dotted outlines round the gun; parts are cards with a rarity slab.

**Cost to bring into the game (60 fps, 300 enemies).** Not measured at scale: the mock holds 60 fps with 10 bodies, each redrawn every frame with `Path2D` clips and even-odd fills. That path will not scale to 300. The look survives only if shaded things are **baked at boot** into atlases: each enemy kind x 4-6 frames (flip for facing) + a flat-white hit frame, hero frames, part art, the glyph set, and each room's floor/walls once per room (the mock already does this). Per frame is then sprites/instanced quads plus cheap flat polygons: tell lanes, tapered bullet trails, muzzle and impact stars, lightning polylines.

**Risks.** Rim light is baked, so it cannot follow real lights (keep magenta-left/cyan-right fixed). `screen` light pools and big alpha plates are overdraw: keep them in the baked room layer and cap live ones. Lightning and SFX lettering need a pool and an on-screen cap or a kill chain turns to noise. World magenta sits close to danger vermilion; keep magenta off the floor. Wobble must be baked per frame set or lines boil.
