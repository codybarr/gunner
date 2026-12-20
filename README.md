# Brass & Soot (spike)

A top-down rogue-lite gun game in the ink & cel style. Design: `docs/design.md`. Build plan:
`docs/spike-plan.md`. House rules: `AGENTS.md`.

## Run

```sh
bun install
mise run start              # background via pitchfork → http://localhost:4317/ and the LAN
mise run status             # every URL it serves (local, LAN, tailscale)
mise run stop
mise run dev                # same server in the foreground
bun check && bun test
bun run smoke -- --url "http://localhost:4317/?autostart=1&bot=1&seed=7" --out shots
bun run bench               # alone on the machine
```

## Hosting

The production game at [gunner.codybarr.dev](https://gunner.codybarr.dev) is an assets-only
Cloudflare Worker managed by `alchemy.run.ts`. The `/mock` pages stay on the dev server.

```sh
bun run build                    # build the game into dist/
bunx alchemy login               # one-time Cloudflare login (select the codybarr.dev account)
mise run deploy --dry-run        # preview the production plan
mise run deploy                  # deploy prod; prompts before applying
mise run deploy -s live_$USER     # preview on workers.dev without touching the custom domain
mise run og                      # regenerate public/og.png (the link-preview card) from the title screen
```

Alchemy stores per-stage deploy state locally in `.alchemy/`. Keep it for future deploys.

## Query flags

| Flag | Does |
| --- | --- |
| `autostart=1` | Skip the smithy and start a run. |
| `seed=<n>` | Run seed; later climbs in the same tab are n+1, n+2… |
| `bot=1` | `src/dev/bot.ts` plays. |
| `scene=stress` | 300 enemies, 600 bullets (`src/dev/stress.ts`); god mode. |
| `debug=1` | The Canvas2D debug view over the game. |
| `god=1` | The player can't be hurt. |
| `nogui=1` | No tuning panel (` toggles it otherwise). |
| `proofEvery=<n>` | Override `config.meta.proofEvery`. |
| `give=<id,id>` | Fit these parts at the start (ids from `PART_LOOKS` in `src/sim/gun/parts/index.ts`); with `bot=1` the bot takes nothing at benches. |
| `horde=<n>` | Keep n Drudges and Skitters rising round the player (real play against a crowd; bench and screenshots). |

`window.__game = { game, renderer, config, stats }`; `stats = { fps, frameMs, simMs, enemies, bullets, calls }` at 4 Hz.

## Budgets

Measured 2026-12-06 after the loud-parts rebuild, headless Chromium (ANGLE on an RTX 5070), 1440×900 at DPR 2,
`bun run bench` alone on the machine. *Stress*: `?scene=stress` (300 enemies, 600 bullets, 1,024 particles, 256
splats). *Play*: `?autostart=1&bot=1&seed=7&god=1&horde=300` for 60 s (300 bodies kept round the player) with the
worst stacked gun from the soak test, Buckmaw + Gatling Crank + Kettle Drum + Cluster Rounds + Flamer Nozzle +
Lock-on Pod + Storm Step + Clockwork Drone (`--give`); the lightning gun (Thunder Rail + Drumfire + Leyden Jar +
Seedshot + Tesla Coil + Strike Caller + Mine Spurs + Tesla Halo) measured 0.41 ms sim, 0.19 ms render, 6 calls.

| | Budget | Stress | Play (60 s, 300 bodies) |
| --- | --- | --- | --- |
| Whole frame (rAF median / p95) | ≤ 16.7 ms median | 16.70 / 16.70 ms | 16.70 / 16.80 ms |
| Worst frame after the first second | ≤ 33 ms | 16.8 ms | 16.8 ms (0 over 33) |
| Simulation (JS) | ≤ 4 ms | 0.31 ms median, 0.41 worst | 0.36 ms median, 0.48 worst |
| Render (CPU submit + GPU, forced readback) | ≤ 4 ms | 0.17 ms | 0.16 ms |
| Draw calls | ≤ 16 | 8 | 8 at most |
| JS heap over 30 s | flat or slow saw-tooth (< 1 MB/s) | +0.02 MB/s, saw-tooth 9–13 MB | +0.03 MB/s, saw-tooth 10–13 MB |

The frame is vsync-bound: every budget has about 10× headroom on this machine.

```sh
bun run bench -- --url "http://localhost:3001/?scene=stress&nogui=1" --seconds 30
bun run bench -- --url "http://localhost:3001/?autostart=1&bot=1&seed=7&god=1&nogui=1&horde=300" --seconds 60 \
  --give buckmaw,gatling,nova-mag,cluster-rounds,flamer,lock-on,storm-step,drone
bun scripts/part-shots.ts --url http://localhost:3001 --out shots/parts   # guns mid-fight against a horde
bun run e2e -- --url http://localhost:3001 --out shots/e2e      # the browser end-to-end journey
```
