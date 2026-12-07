// `mise run status`: is the dev server up, and every URL it serves (localhost and LAN).
import { networkInterfaces } from "node:os";

const PORT = Number(process.env.PORT ?? 4317);
const base = `http://localhost:${PORT}`;
const up = await fetch(base + "/", { signal: AbortSignal.timeout(1500) })
  .then((r) => r.ok)
  .catch(() => false);

if (!up) {
  console.log(`dev server: not running on :${PORT} (start it with \`mise run start\`)`);
  process.exit(1);
}

console.log(`dev server: running on :${PORT}`);
console.log(`  local    ${base}/`);
for (const [iface, addrs] of Object.entries(networkInterfaces())) {
  for (const a of addrs ?? []) {
    if (a.family === "IPv4" && !a.internal) console.log(`  network  http://${a.address}:${PORT}/   (${iface})`);
  }
}
