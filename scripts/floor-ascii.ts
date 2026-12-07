// Print a generated floor as ASCII: bun scripts/floor-ascii.ts [seed] [depth]
//   # wall   . floor   + door   S stair   v vent   @ start   (space) void   0-9a-z: room ids at their middles
import { Tile, type Floor } from "../src/core/types";
import { generateFloor, lastPlan } from "../src/sim/floor/gen";
import { GEN_NAMES } from "../src/sim/floor/roomgen";
import { createSimState } from "../src/sim/state";

const CH: Record<number, string> = {
  [Tile.Void]: " ", [Tile.Floor]: ".", [Tile.Wall]: "#", [Tile.Door]: "+", [Tile.Stair]: "S", [Tile.Vent]: "v", [Tile.Slag]: "~",
};

export function floorAscii(f: Floor): string {
  const rows: string[][] = [];
  for (let y = 0; y < f.h; y++) {
    const row: string[] = [];
    for (let x = 0; x < f.w; x++) row.push(CH[f.tiles[y * f.w + x]!] ?? "?");
    rows.push(row);
  }
  for (const r of f.rooms) rows[r.cy]![r.cx] = r.id.toString(36);
  rows[Math.floor(f.startY)]![Math.floor(f.startX)] = "@";
  return rows.map((r) => r.join("").trimEnd()).join("\n");
}

if (import.meta.main) {
  const seed = Number(process.argv[2] ?? 7), depth = Number(process.argv[3] ?? 1);
  const s = createSimState(seed);
  s.run.seed = seed;
  generateFloor(s, depth);
  const f = s.floor;
  console.log(`seed ${seed}, depth ${depth}: ${f.w}×${f.h} tiles, ${f.rooms.length} rooms, ${f.doors.length} doors, climbing ${lastPlan.dirX > 0 ? "right" : "left"} by ${lastPlan.steps.join("")}`);
  for (const r of f.rooms)
    console.log(`  room ${r.id.toString(36)}: ${r.kind.padEnd(5)} ${GEN_NAMES[lastPlan.gens[r.id]!]!.padEnd(7)} ${r.w}×${r.h}  budget ${r.budget}, ${r.waves} waves, ${r.vents.length} vents`);
  console.log(floorAscii(f));
}
