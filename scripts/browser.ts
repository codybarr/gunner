// Launch headless Chromium the way Echoes' scripts do. Always close it (also on error paths).
import { chromium, type Browser } from "playwright-core";

const LINUX = process.platform === "linux";

export function launchBrowser(): Promise<Browser> {
  return chromium.launch({
    ...(LINUX ? { executablePath: process.env.CHROMIUM ?? "/usr/sbin/chromium" } : { channel: "chrome" }),
    headless: true,
    args: [...(LINUX ? [] : ["--use-angle=metal"]), "--enable-gpu", "--ignore-gpu-blocklist", "--enable-precise-memory-info"],
  });
}

/** `--name value` from argv. */
export function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1]! : fallback;
}
