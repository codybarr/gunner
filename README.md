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

## Query flags

| Flag | Does |
| --- | --- |
| `autostart=1` | Skip the smithy and start a run. |
| `seed=<n>` | Run seed. |
| `bot=1` | `src/dev/bot.ts` plays. |
| `scene=stress` | 300 enemies, 600 bullets (`src/dev/stress.ts`); god mode. |
| `debug=1` | The Canvas2D debug view over the game. |
| `god=1` | The player can't be hurt. |
| `nogui=1` | No tuning panel (` toggles it otherwise). |
| `proofEvery=<n>` | Override `config.meta.proofEvery`. |

`window.__game = { game, renderer, config, stats }`; `stats = { fps, frameMs, simMs, enemies, bullets, calls }` at 4 Hz.

## Budgets

| | Budget | Measured |
| --- | --- | --- |
| Whole frame | ≤ 16.7 ms median | (integration) |
| Simulation | ≤ 4 ms | (integration) |
| Render (GPU) | ≤ 4 ms | (integration) |
| Draw calls | ≤ 16 | (integration) |
