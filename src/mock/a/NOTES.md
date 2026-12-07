# Mock A: "Sunlit gunsmith's town"
- **Palette:** ink `#2b1a3a` (plum, never black) · sky-teal `#19b6c9`/`#0c6f86` · tangerine `#ff8a1f`/`#e2551a` · leaf
  `#4fbf3a`/`#1f7d4a`/`#b9ea4e` · sunflower `#ffd23f` · brass `#f2b632`/`#b56a1e`/`#fff0a0` · blued steel `#3f72b8` · soot
  `#2c2238` + pale pot `#fbecc9` · shade is a violet multiply `rgba(156,122,216,.47)`, never grey · vermilion `#ff3b1f` only for tells.
- **Line:** no bare primitives: hand-placed splines and bowed "cut" rects. Outlines are stroked twice, the second offset
  down-right, so weight swells on the shadow side; detail lines are tapered brush strokes.
- **Shade:** flat base + hard shade crescent (lower right) + thin warm rim (upper left), cut by offsetting the shape against
  itself; metal gets one crisp glint. The horde carries a tangerine rim so dark bodies read on a busy floor.
- **Backgrounds:** painted, ink-light: gradients, dabs, grain, violet shade, warm window patches, light shafts, dust motes.
- **UI:** diegetic, no panels: hearts on a cord, a boot token for dash, a brass pouch, the climb as a knotted rope, the gun in a
  leather tool roll, parts as pegged cards and tied tags. Lettering is the system sans, round-stroked and jittered per glyph.

**Cost in the real game (60 fps, 300 enemies).** The mock holds 16.7 ms frames headless, but it redraws ~10 enemies as paths
every frame; that does not scale and is not how it would ship.
- *Baked at boot:* every sprite with cel and rim already in it; floor, wall and prop tiles as an atlas. The mock paints each room
  as one bespoke picture; procedural floors need that split into tiles and props, which is the main cost. Flipped sprites need a
  second baked copy (light stays upper-left).
- *Per frame:* today's instanced quads plus 2-4 additive shaft quads, ~70 motes and one overlay: about +3 draw calls (budget 16).
- *Risky:* per-enemy wobble and smoke need 3-4 baked frames each; bodies are not relit crossing light patches; shafts over 300
  dark bodies can wash out the read (cap alpha); the busy floor competes with vermilion tells; cache HUD lettering.
