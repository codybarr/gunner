// STUB (D): one wave on entry; the stair opens when the room is clear.
import { emit } from "../../core/events";
import { Ev, type SimState } from "../../core/types";
import { config } from "../../config";
import { aliveCount } from "../enemies/api";
import { spawnWave } from "../enemies/spawner";
import { roomAt } from "./tiles";

let onStair = 0;

/** Called by generateFloor. */
export function resetFloorState(): void {
  onStair = 0;
}

export function updateFloor(s: SimState, dt: number): void {
  const f = s.floor, p = s.player;
  const id = roomAt(f, p.x, p.y);
  const room = id >= 0 ? f.rooms[id] : undefined;
  if (room && room.state === "unseen" && room.kind !== "start") {
    room.state = "active";
    room.wave = 1;
    emit(s.events, Ev.RoomLock, room.cx, room.cy, room.id);
    emit(s.events, Ev.WaveStart, room.cx, room.cy, 1, room.waves);
    spawnWave(s, room, room.budget);
  } else if (room && room.state === "active" && aliveCount(s) === 0) {
    room.state = "clear";
    emit(s.events, Ev.RoomClear, room.cx, room.cy, room.id);
    if (room.kind === "stair" && !f.stairOpen) {
      f.stairOpen = true;
      emit(s.events, Ev.StairOpen, f.stairX, f.stairY);
    }
  }
  if (f.stairOpen && Math.floor(p.x) === Math.floor(f.stairX) && Math.floor(p.y) === Math.floor(f.stairY)) {
    onStair += dt;
    if (s.input.interact || onStair >= config.floor.stairHold) s.run.phase = "bench";
  } else onStair = 0;
}
