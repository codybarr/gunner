import { cp, rm } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const outdir = resolve(root, "dist");
await rm(outdir, { recursive: true, force: true });

// Publish only the game. The /mock routes belong to the local Bun server.
const result = await Bun.build({
  entrypoints: [resolve(root, "index.html")],
  outdir,
  target: "browser",
  env: "disable",
  minify: true,
  naming: { asset: "static/[name]-[hash].[ext]", chunk: "static/[name]-[hash].[ext]" },
});
if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

// public/ as is: the share card (og.png, made by `mise run og`)
await cp(resolve(root, "public"), outdir, { recursive: true });

const bytes = result.outputs.reduce((total, output) => total + output.size, 0);
console.log(`${result.outputs.length} files (${(bytes / 1024).toFixed(0)} KiB) → dist/`);
