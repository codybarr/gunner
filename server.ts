import index from "./index.html";

const server = Bun.serve({
  port: Number(process.env.PORT ?? 4317),
  hostname: process.env.HOST ?? "0.0.0.0",
  routes: { "/": index },
  development: process.env.NODE_ENV !== "production" && { hmr: false, console: true },
});
console.log(`Brass & Soot → http://localhost:${server.port}/`);
