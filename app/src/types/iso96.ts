/**
 * Shared TypeScript contracts for the authentic 1996 TONKA.ISO asset pack
 * (`data/iso96_world_data.json` and `audio/iso96_sounds_mp3.json`).
 */

export interface Iso96Point2D {
  x: number;
  y: number;
}

export interface Iso96PathData {
  file: string;
  type: "path";
  segments: Iso96Point2D[][];
  total_points: number;
}

export interface Iso96PositionTable {
  file: string;
  type: "positions";
  point_count: number;
  points: Iso96Point2D[];
}

export interface Iso96SceneEntry {
  index: number;
  type: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
  flag: number;
  frames: number;
  nav_module: number;
}

export interface Iso96SceneMetadata {
  module_id: number;
  entry_count: number;
  bg_width: number;
  bg_height: number;
  entries: Iso96SceneEntry[];
  background_original_path?: string;
}

export interface Iso96WorldData {
  paths: Record<string, Iso96PathData>;
  positions: Record<string, Iso96PositionTable>;
  scenes: Record<string, Iso96SceneMetadata>;
}

export type Iso96AmbientKey =
  | "AMBNT1"
  | "AMBNT2"
  | "AMBNT3"
  | "AMBNT4"
  | "AMBNT5"
  | "AMBNT6"
  | "AMBNT7"
  | "AMBNT8"
  | "AMBNT9"
  | "AMBNT10"
  | "AMBNT11"
  | "AMBNT12"
  | "AMBNT13"
  | "AMBNT14";

export type Iso96SfxKey =
  | "LOAD"
  | "SFX1"
  | "SFX2"
  | "SFX3"
  | "SFX4"
  | "SFX5"
  | "SFX6"
  | "SFX7";

export type Iso96SoundKey = Iso96AmbientKey | Iso96SfxKey;

export type Iso96SoundsMap = Partial<Record<string, string>> &
  Record<Iso96SoundKey, string>;

export type NamedSfxKey =
  | "HORN"
  | "BLADE"
  | "CEMENT"
  | "CRANE1"
  | "CRANE2"
  | "DRIVEON1"
  | "DRVOFF1"
  | "HLICPTR"
  | "LATCH"
  | "LEVER"
  | "SPLASH"
  | "SPRAY"
  | "THUDMTL"
  | "THUDSTON"
  | "TIMECLOK"
  | "TRKPART"
  | "WRENCH"
  | "WRNGPART"
  | "BTNCLIK1"
  | "BTNCLIK2"
  | "BTNCLIK3"
  | "PAGEOPEN"
  | "PAGETURN";
