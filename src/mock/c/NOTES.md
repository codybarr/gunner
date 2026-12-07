# Mock C: Pop-print cel

Saturated anime cel on cream paper, printed like a riso comic. Views: `/mock/c?view=start|smithy|title` (`&t=3.05` freezes the clock).

**Palette.** Paper `#f8eeda` / `#efdfbf`, kraft `#d9b98a`, ink `#1a1530`, soot `#2b2350`; red `#e8322a`, cobalt `#2348d9`, sunflower `#ffc41f`, pink `#ff4d97`, mint `#35d3a4`; tints sky `#8fb4ff`, blush `#ffb3cf`, pale mint `#b9efdc`, orange `#f5871f`.
In play, red is kept for "this will hurt you" (the tells, the boss mark; pink shadows borrow it only as an overprint). Soot bodies are the only dark masses on the floor.

**Line and shade** (`ink.ts`). Every shape is a hand-built path with seeded jitter (`blob`/`box`/`oval`), never a clean primitive.
`cel()` = colour plate shifted ~1.7 px off the line (misregistration) → one shadow crescent on the lower right (flat overprint colour, or halftone dots) → optional rim light on the upper left → ink line, heavier on the shadow side.
Loose strokes use `ink()`, a tapered brush polygon. Highlights are one crisp white dash + dot. Light is always upper-left. Line boil re-rolls the jitter at 6 fps.

**UI.** No panels: torn-paper labels, masking tape, die-cut stickers (white border + drop shadow), rubber stamps, a punched ticket for the climb, real rounds for ammo, dotted marching outlines for empty slots.
All lettering is a stroke alphabet drawn with a round marker (`text()`): no font files, and it wobbles like the art.

**Cost to ship at 60 fps / 300 enemies (honest).** The mock redraws every actor as ~15 `cel()` calls (2 clips + 4–6 fills each) per frame. It holds 60 fps with 11 bodies in headless Chromium at 1440×900; it would not with 300.
For the game: bake each enemy kind to a sprite atlas at boot (3 boil frames × 2–3 poses × rim colour, drawn once with this kit at device scale) and draw instanced quads; the hit flash is a white-tinted copy.
Floors, walls, props and all graded halftone (`tone()`) are baked per room into one texture, as here. HUD lettering should be cached per string.
Risks: (1) halftone dots moiré or shimmer under camera scroll and non-integer scale, so keep them in baked world-space textures; (2) line boil is free with atlas frames but triples atlas memory, and 300 bodies boiling in sync reads as flicker (offset the phase per instance);
(3) a busy printed floor may fight readability at horde density: untested, this mock shows 10 enemies, not 300; (4) clip + `multiply` leaked bounding boxes in Chromium's Canvas2D, so overprint colours are precomputed (`over()`).
