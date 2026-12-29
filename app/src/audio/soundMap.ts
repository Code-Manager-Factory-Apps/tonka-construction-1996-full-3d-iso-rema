import type { GarageBayId, SceneId } from "../types/game";
import type {
  Iso96AmbientKey,
  Iso96SfxKey,
  Iso96SoundKey,
  NamedSfxKey,
} from "../types/iso96";

/**
 * Procedural Web Audio foley presets paired with curated 1996 ISO96 MP3 clips
 * so every named Tonka action has unmistakable tactile audio feedback even when
 * `iso96_sounds_mp3.json` only bundles the base `AMBNT1..14`, `LOAD`, and `SFX1..7` clips.
 */
export type FoleyPreset =
  | "air_horn"
  | "blade_scrape"
  | "cement_pour"
  | "crane_hoist_up"
  | "crane_hoist_down"
  | "engine_rev"
  | "engine_off"
  | "helicopter_rotor"
  | "latch_snap"
  | "lever_clunk"
  | "water_splash"
  | "spray_paint"
  | "thud_metal"
  | "thud_stone"
  | "time_clock"
  | "part_attach"
  | "wrench_ratchet"
  | "wrong_part"
  | "btn_click_1"
  | "btn_click_2"
  | "btn_click_3"
  | "page_open"
  | "page_turn";

export interface NamedSfxSpec {
  /** Curated fallback clip from `iso96_sounds_mp3.json` (`LOAD`, `SFX1..SFX7`). */
  isoClip?: Iso96SfxKey;
  /** Procedural Web Audio foley synthesizer preset. */
  synthPreset: FoleyPreset;
  /** Relative playback volume in [0, 1]. */
  volume: number;
  /** Minimum interval in ms between consecutive triggers to prevent audio spam. */
  minIntervalMs?: number;
}

/**
 * Scene-to-ambient loop mapping aligned with 1996 TONKA.ISO module numbers.
 */
export const SCENE_AMBIENT_MAP: Record<SceneId, Iso96AmbientKey | null> = {
  title: "AMBNT10",
  hub: "AMBNT10",
  quarry: "AMBNT1",
  avalanche: "AMBNT2",
  desert: "AMBNT3",
  city_park: "AMBNT4",
  city_castle: "AMBNT5",
  city_skyscraper: "AMBNT6",
  city_map: "AMBNT11",
  garage: "AMBNT12",
  time_card: "AMBNT13",
  certificate: "AMBNT14",
};

/**
 * Per-bay ambient loops for the 3D Tonka Garage (modules 07, 08, 09).
 */
export const GARAGE_BAY_AMBIENT_MAP: Record<GarageBayId, Iso96AmbientKey> = {
  monster_truck: "AMBNT7",
  dozer: "AMBNT8",
  grader: "AMBNT9",
};

/**
 * Complete catalog of all 23 named 1996 Tonka SFX keys.
 * AudioEngine checks for an exact key in `iso96_sounds_mp3.json` first,
 * then layers the curated `isoClip` and `synthPreset` from this table.
 */
export const NAMED_SFX_MAP: Record<NamedSfxKey, NamedSfxSpec> = {
  HORN: { synthPreset: "air_horn", volume: 0.72, minIntervalMs: 180 },
  BLADE: {
    isoClip: "SFX2",
    synthPreset: "blade_scrape",
    volume: 0.55,
    minIntervalMs: 140,
  },
  CEMENT: {
    isoClip: "SFX3",
    synthPreset: "cement_pour",
    volume: 0.62,
    minIntervalMs: 220,
  },
  CRANE1: {
    isoClip: "SFX4",
    synthPreset: "crane_hoist_up",
    volume: 0.58,
    minIntervalMs: 180,
  },
  CRANE2: {
    isoClip: "SFX4",
    synthPreset: "crane_hoist_down",
    volume: 0.58,
    minIntervalMs: 180,
  },
  DRIVEON1: {
    isoClip: "LOAD",
    synthPreset: "engine_rev",
    volume: 0.6,
    minIntervalMs: 250,
  },
  DRVOFF1: {
    synthPreset: "engine_off",
    volume: 0.5,
    minIntervalMs: 250,
  },
  HLICPTR: {
    isoClip: "SFX5",
    synthPreset: "helicopter_rotor",
    volume: 0.48,
    minIntervalMs: 300,
  },
  LATCH: {
    isoClip: "SFX1",
    synthPreset: "latch_snap",
    volume: 0.6,
    minIntervalMs: 90,
  },
  LEVER: {
    isoClip: "SFX1",
    synthPreset: "lever_clunk",
    volume: 0.6,
    minIntervalMs: 90,
  },
  SPLASH: {
    isoClip: "SFX6",
    synthPreset: "water_splash",
    volume: 0.62,
    minIntervalMs: 160,
  },
  SPRAY: {
    synthPreset: "spray_paint",
    volume: 0.54,
    minIntervalMs: 120,
  },
  THUDMTL: {
    isoClip: "SFX7",
    synthPreset: "thud_metal",
    volume: 0.68,
    minIntervalMs: 100,
  },
  THUDSTON: {
    isoClip: "SFX7",
    synthPreset: "thud_stone",
    volume: 0.7,
    minIntervalMs: 100,
  },
  TIMECLOK: {
    isoClip: "SFX1",
    synthPreset: "time_clock",
    volume: 0.7,
    minIntervalMs: 200,
  },
  TRKPART: {
    isoClip: "SFX2",
    synthPreset: "part_attach",
    volume: 0.64,
    minIntervalMs: 120,
  },
  WRENCH: {
    isoClip: "SFX1",
    synthPreset: "wrench_ratchet",
    volume: 0.62,
    minIntervalMs: 110,
  },
  WRNGPART: {
    synthPreset: "wrong_part",
    volume: 0.58,
    minIntervalMs: 180,
  },
  BTNCLIK1: {
    isoClip: "SFX1",
    synthPreset: "btn_click_1",
    volume: 0.52,
    minIntervalMs: 50,
  },
  BTNCLIK2: {
    isoClip: "SFX1",
    synthPreset: "btn_click_2",
    volume: 0.52,
    minIntervalMs: 50,
  },
  BTNCLIK3: {
    isoClip: "SFX1",
    synthPreset: "btn_click_3",
    volume: 0.52,
    minIntervalMs: 50,
  },
  PAGEOPEN: {
    synthPreset: "page_open",
    volume: 0.55,
    minIntervalMs: 150,
  },
  PAGETURN: {
    synthPreset: "page_turn",
    volume: 0.5,
    minIntervalMs: 120,
  },
};

const ISO96_AMBIENT_SET = new Set<string>([
  "AMBNT1",
  "AMBNT2",
  "AMBNT3",
  "AMBNT4",
  "AMBNT5",
  "AMBNT6",
  "AMBNT7",
  "AMBNT8",
  "AMBNT9",
  "AMBNT10",
  "AMBNT11",
  "AMBNT12",
  "AMBNT13",
  "AMBNT14",
]);

const ISO96_SFX_SET = new Set<string>([
  "LOAD",
  "SFX1",
  "SFX2",
  "SFX3",
  "SFX4",
  "SFX5",
  "SFX6",
  "SFX7",
]);

export function isIso96AmbientKey(key: string): key is Iso96AmbientKey {
  return ISO96_AMBIENT_SET.has(key);
}

export function isIso96SoundKey(key: string): key is Iso96SoundKey {
  return ISO96_AMBIENT_SET.has(key) || ISO96_SFX_SET.has(key);
}

export function isNamedSfxKey(key: string): key is NamedSfxKey {
  return Object.prototype.hasOwnProperty.call(NAMED_SFX_MAP, key);
}
