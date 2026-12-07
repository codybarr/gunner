// src/config.ts : the one object the tuning panel walks. Each section is a file owned by one workstream.
import { player } from "./config/player";
import { gun } from "./config/gun";
import { enemies } from "./config/enemies";
import { floor } from "./config/floor";
import { render } from "./config/render";
import { meta } from "./config/meta";
export const config = { player, gun, enemies, floor, render, meta };
export const TUNING_KEY = "brass-soot.tuning.v4";   // bump when changed defaults must override saved tuning
