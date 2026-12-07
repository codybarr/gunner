// updateFloor: rooms lock when entered, waves rise, rooms clear, the stair opens and takes you up.
import { emit } from "../../core/events";
import { Ev, PickupKind, type Room, type SimState } from "../../core/types";
import { config } from "../../config";
import { aliveCount } from "../enemies/api";
import { spawnWave } from "../enemies/spawner";
import { runOnRoomClear } from "../gun/hooks";
import { spawnPickup } from "../pickups";
import { refreshSolid, roomAt } from "./tiles";

/** Seconds on the open stair. */
let onStair = 0;
/** The room fighting now, or -1. */
let active = -1;
/** Seconds since the last wave died. */
let gapT = 0;

/** Called by generateFloor. */
export function resetFloorState(): void {
  onStair = 0;
  active = -1;
  gapT = 0;
}

/**
 * The cache room of a floor of `n` rooms: the last horde room before the stair (the stair itself on a two-room floor).
 * Floors are a single path with no side rooms, so the side room's brass cache and life pip pay out here instead.
 */
export function cacheRoomId(n: number): number {
  return n >= 3 ? n - 2 : n - 1;
}

/** The room fighting now, or -1 (for tests and the UI). */
export function activeRoom(): number {
  return active;
}

function setDoors(s: SimState, room: Room, open: boolean): void {
  const f = s.floor;
  for (let i = 0; i < room.doors.length; i++) f.doors[room.doors[i]!]!.open = open;
  refreshSolid(f);
}

/** The player's whole body is inside the room's walls (not in the doorway). */
function fullyInside(s: SimState, room: Room): boolean {
  const p = s.player, r = p.r;
  return p.x - r >= room.x + 1 && p.x + r <= room.x + room.w - 1 && p.y - r >= room.y + 1 && p.y + r <= room.y + room.h - 1;
}

function startWave(s: SimState, room: Room): void {
  room.wave++;
  emit(s.events, Ev.WaveStart, room.cx + 0.5, room.cy + 0.5, room.wave, room.waves);
  spawnWave(s, room, room.budget / room.waves);
}

function clearRoom(s: SimState, room: Room): void {
  const f = s.floor, c = config.floor;
  room.state = "clear";
  active = -1;
  gapT = 0;
  setDoors(s, room, true);
  emit(s.events, Ev.RoomClear, room.cx + 0.5, room.cy + 0.5, room.id);
  runOnRoomClear(s);
  if (room.id === cacheRoomId(f.rooms.length)) {
    // the brass cache, and a pip before the last fight
    for (let i = 0; i < c.cachePickups; i++) spawnPickup(s, PickupKind.Brass, room.cx + 0.5, room.cy + 0.5, c.cacheValue);
    if (c.cachePip > 0) spawnPickup(s, PickupKind.Pip, room.cx + 0.5, room.cy + 0.5, c.cachePip);
  }
  if (room.kind === "stair" && !f.stairOpen) {
    f.stairOpen = true;
    emit(s.events, Ev.StairOpen, f.stairX, f.stairY);
  }
}

export function updateFloor(s: SimState, dt: number): void {
  const f = s.floor, p = s.player;

  if (active >= 0) {
    const room = f.rooms[active]!;
    if (room.state !== "active") {
      active = -1;          // cleared from outside (debug.gotoStair)
    } else if (aliveCount(s) === 0) {
      if (room.wave >= room.waves) clearRoom(s, room);
      else if ((gapT += dt) >= config.floor.waveGap) {
        gapT = 0;
        startWave(s, room);
      }
    } else gapT = 0;
  } else {
    const id = roomAt(f, p.x, p.y);
    const room = id >= 0 ? f.rooms[id] : undefined;
    if (room && room.state === "unseen" && room.kind !== "start" && fullyInside(s, room)) {
      room.state = "active";
      room.wave = 0;
      active = room.id;
      gapT = 0;
      setDoors(s, room, false);
      emit(s.events, Ev.RoomLock, room.cx + 0.5, room.cy + 0.5, room.id);
      if (room.waves > 0) startWave(s, room);
      else clearRoom(s, room);
    }
  }

  if (f.stairOpen && Math.floor(p.x) === Math.floor(f.stairX) && Math.floor(p.y) === Math.floor(f.stairY)) {
    onStair += dt;
    if (s.input.interact || onStair >= config.floor.stairHold) s.run.phase = "bench";
  } else onStair = 0;
}
