import type { Pool } from "./types";

type Column = Float32Array | Uint8Array | Int8Array | Uint16Array | Uint32Array;
type ColumnCtor =
  | Float32ArrayConstructor
  | Uint8ArrayConstructor
  | Int8ArrayConstructor
  | Uint16ArrayConstructor
  | Uint32ArrayConstructor;

/** Build a pool of fixed capacity: one typed array per column, all listed in `cols`. */
export function makePool<S extends Record<string, ColumnCtor>>(
  cap: number,
  spec: S,
): Pool & { [K in keyof S]: InstanceType<S[K]> } {
  const cols: Column[] = [];
  const p: Record<string, unknown> = { n: 0, cap, dead: new Uint8Array(cap), cols };
  for (const k in spec) {
    const col = new spec[k]!(cap);
    p[k] = col;
    cols.push(col);
  }
  return p as Pool & { [K in keyof S]: InstanceType<S[K]> };
}

/** Claim a row (zeroed). -1 when full. */
export function alloc(p: Pool): number {
  if (p.n >= p.cap) return -1;
  const i = p.n++;
  p.dead[i] = 0;
  const cols = p.cols;
  for (let c = 0; c < cols.length; c++) cols[c]![i] = 0;
  return i;
}

/** Swap-remove every row whose `dead` byte is set. Rows [0, n) stay dense. */
export function compact(p: Pool): void {
  const cols = p.cols;
  const dead = p.dead;
  let i = 0;
  while (i < p.n) {
    if (dead[i] === 0) {
      i++;
      continue;
    }
    const last = --p.n;
    if (i !== last) {
      for (let c = 0; c < cols.length; c++) {
        const col = cols[c]!;
        col[i] = col[last]!;
      }
      dead[i] = dead[last]!;
    }
    dead[last] = 0;
  }
}

/** Empty a pool. */
export function clearPool(p: Pool): void {
  p.n = 0;
  p.dead.fill(0);
}
