import index from "./index.html";
import mocks from "./mocks/index.html";
import mockA from "./mocks/a.html";
import mockB from "./mocks/b.html";
import mockC from "./mocks/c.html";

const server = Bun.serve({
  port: Number(process.env.PORT ?? 4317),
  hostname: process.env.HOST ?? "0.0.0.0",
  routes: { "/": index, "/og.png": () => new Response(Bun.file(`${import.meta.dir}/public/og.png`)), "/mock": mocks, "/mock/a": mockA, "/mock/b": mockB, "/mock/c": mockC },
  development: process.env.NODE_ENV !== "production" && { hmr: false, console: true },
});
console.log(`Brass & Soot → http://localhost:${server.port}/`);
