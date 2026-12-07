# AGENTS.md: rules for anyone (human or agent) changing Brass & Soot

## 1. Performance is a hard requirement: 60 fps, always

The game must hold **60 fps or better on a modern laptop browser**, with 300 enemies alive.
No feature, effect or part is worth dropping below that.

**Budgets** (the worst room: 300 enemies, 600 bullets, 1,000 particles; from `docs/design.md`,
"The frame budget"; current numbers live in the README and are filled in at integration):

| | Budget |
| --- | --- |
| Whole frame (rAF interval) | ≤ 16.7 ms median, no regular spikes |
| Simulation (JS) | ≤ 4 ms |
| Render (GPU) | ≤ 4 ms |
| Draw calls | ≤ 16 |
| Allocations in the frame | none |

**Every change that adds per-frame work must be measured before and after** with
`bun run bench` (shaders, layers, particles, new per-tick queries, UI that updates often).
Put the numbers in your report. A change that pushes a budget over is not done until it's
back under, or the user has decided (see 2).

### Measuring correctly

* **Run `bun run bench` with no other headless browser alive.** Every headless page runs the
  full game loop and competes for the same CPU and GPU, and the numbers mean nothing.
* **Close your test browser the moment a check finishes** (`await browser.close()`, also on
  error paths). Functional checks (smoke, screenshots, e2e) may run side by side; only the
  bench needs the machine to itself.
* Close the user's own game tabs too, or ask them to.

### Rules of thumb that keep us under budget

* **No per-frame allocation** in `src/sim/**` or `src/render/**`: no object or array literals,
  closures, spreads or string building inside `update`/`draw`. Scratch objects at module
  scope.
* **Pools are fixed-size typed arrays** (`src/core/pools.ts`). Rows `[0, n)` are alive; set
  `dead[i]` and `endTick` swap-removes. Never keep an index across ticks.
* **Throttle UI**: write to the DOM at ≤ 15 Hz, and only when something changed.
* Instance everything that repeats; the whole frame is about eight draw calls.
* Prefer work done once (the sprite sheet, the floor mesh) over work every frame.

## 2. Tell the user the trade-offs

When something costs frame time, memory or load time, or conflicts with something the user
asked for before, **say so plainly, with numbers when you have them**, and give the cheaper
options too. Do this before building it if the cost is large or the choice is genuinely
theirs; in the summary if it's small and you took the cheap path. Never silently accept a
regression.

## 3. Project conventions

* **Commit to `master`.** No feature branches, integration branches or PRs unless the user
  asks. Agents in parallel worktrees merge back into `master` when done. Conventional Commits;
  no Claude attribution in commits.
* Bun + TypeScript strict. `bun check` and `bun test` pass before anything is called done.
* Dev server: `mise run start` (pitchfork daemon `brass`, `bun --hot`, port 4317, on the LAN);
  `mise run status` lists its URLs. Don't restart it for code changes. Agents testing on their
  own use `PORT=3001 bun --hot server.ts` (3001-3005) and stop it afterwards.
* **The simulation never imports the DOM or three.js.** `src/sim/**`, `src/meta/**` and
  `src/game.ts` are plain TypeScript; the renderer and UI only read state.
* **Rules are tested with `bun test`**, headless (`tests/helpers.ts`: `makeGame`, `runTicks`).
* **The contracts in `src/core/types.ts` are frozen.** Change them only additively, and say so
  first in your report.
* Everything that shapes feel goes in `src/config/<section>.ts` (one file per workstream,
  gathered in `src/config.ts`) and shows in the tuning panel. Bump `TUNING_KEY` when changed
  defaults must override saved tuning.
* **Art style is "ink & cel"**: flat base, one hard shade shape, even ink outline, brass for
  what's yours, vermilion only for danger. **All art is code**: sprites are drawn at boot with
  Canvas2D into one sheet. No image or font files from elsewhere.
* **Design direction** is in `docs/design.md` (mechanics first: parts, progression,
  discovery). Read it before proposing or judging a feature.
* Original work only: genre conventions are fine, but no names, characters, art or UI from
  any other game.
