import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Alchemy from "alchemy";
import * as Effect from "effect/Effect";

export default Alchemy.Stack(
  "Gunner",
  {
    providers: Cloudflare.providers(),
    // Like the other games, deployment state is kept per stage in .alchemy/.
    state: Alchemy.localState(),
  },
  Effect.gen(function* () {
    const { stage } = yield* Alchemy.Stack;
    const site = yield* Cloudflare.Website.StaticSite("Site", {
      name: stage === "prod" ? "gunner" : `gunner-${stage.toLowerCase().replace(/[^a-z0-9-]/g, "-")}`,
      command: "bun scripts/build.ts",
      outdir: "dist",
      domain: stage === "prod" ? "gunner.codybarr.dev" : undefined,
      memo: { include: ["index.html", "src/**", "public/**", "scripts/build.ts", "package.json", "bun.lock"] },
      assets: {
        // index.html uses Cloudflare's default revalidation; only hashed bundles are immutable; link previews may keep
        // the share card for a day.
        headers: "/static/*\n  Cache-Control: public, max-age=31536000, immutable\n/og.png\n  Cache-Control: public, max-age=86400\n",
        htmlHandling: "auto-trailing-slash",
        notFoundHandling: "none",
      },
    });

    return { url: site.url };
  }),
);
