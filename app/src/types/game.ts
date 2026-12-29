import type * as THREE from "three";
import type {
  Iso96AmbientKey,
  Iso96SoundKey,
  Iso96WorldData,
  NamedSfxKey,
} from "./iso96";

/**
 * All navigable 3D scenes and UI overlays in the remaster.
 */
export type SceneId =
  | "title"
  | "hub"
  | "city_map"
  | "quarry"
  | "avalanche"
  | "desert"
  | "city_park"
  | "city_castle"
  | "city_skyscraper"
  | "garage"
  | "time_card"
  | "certificate";

/**
 * The 7 interactive job/garage sites that track progress and award certificates.
 */
export type SiteId =
  | "quarry"
  | "avalanche"
  | "desert"
  | "city_park"
  | "city_castle"
  | "city_skyscraper"
  | "garage";

/**
 * Authentic 1996 Tonka Construction certificates (modules 61..68).
 */
export type CertificateId =
  | "quarry_master"
  | "mount_tonka_rescue"
  | "master_road_builder"
  | "city_park_dedication"
  | "master_stonemason"
  | "construction_engineer"
  | "master_tonka_mechanic"
  | "master_builder";

/**
 * Articulated 3D Tonka vehicle fleet identifiers.
 */
export type VehicleId =
  | "front_loader"
  | "dump_truck"
  | "bulldozer"
  | "tow_truck"
  | "excavator"
  | "mobile_crane"
  | "road_grader"
  | "cement_truck"
  | "roller"
  | "paver";

export type CameraMode = "chase" | "overview" | "cab";

export interface InputState {
  /** Forward/reverse throttle in [-1, 1] (+1 forward, -1 reverse). */
  forward: number;
  /** Non-inverted steering in [-1, 1] (+1 left / CCW yaw, -1 right / CW yaw). */
  turn: number;
  /** Continuous work/action hold state (Space / WORK button). */
  work: boolean;
  /** Rising-edge trigger for single-press work actions. */
  workJustPressed: boolean;
  /** Rising-edge trigger for horn (H / HORN button). */
  hornJustPressed: boolean;
  /** Rising-edge trigger for camera mode cycle (C / CAM button). */
  cameraToggleJustPressed: boolean;
  /** Optional click/tap-to-drive target in world space. */
  waypoint: { x: number; y: number; z: number } | null;
}

export interface VehicleActionState {
  working: boolean;
  /** Normalized progress [0, 1] of the current animation cycle. */
  workProgress: number;
  carryingLoad: boolean;
  loadLabel?: string;
}

export interface VehicleRig {
  id: VehicleId;
  label: string;
  group: THREE.Group;
  cabCameraAnchor: THREE.Object3D;
  wheels: THREE.Object3D[];
  beacons: THREE.Mesh[];
  headlights: THREE.SpotLight[];
  parts: Record<string, THREE.Object3D>;
  boundsRadius: number;
  maxSpeed: number;
  turnSpeed: number;
  updateAnimation: (
    dt: number,
    speed: number,
    state: VehicleActionState
  ) => void;
  setPaintColor?: (hex: number) => void;
  setDirtLevel?: (level: number) => void;
  dispose: () => void;
}

export interface PlacedDecoration {
  id: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
}

export interface SiteProgress {
  completed: boolean;
  stageIndex: number;
  totalStages: number;
  score: number;
  discoveredSecrets: string[];
  unlockedDecorations: string[];
  placedDecorations: PlacedDecoration[];
  completedAt?: string;
}

export type GarageBayId = "monster_truck" | "dozer" | "grader";

export interface GarageState {
  activeBay: GarageBayId;
  attachedParts: Record<GarageBayId, string[]>;
  boltedParts: Record<GarageBayId, string[]>;
  paintHex: Record<GarageBayId, string>;
  /** 0 = freshly washed, 1 = muddy. */
  dirtLevel: Record<GarageBayId, number>;
  cabViewActive: boolean;
}

export interface PlayerProfile {
  slotIndex: 0 | 1 | 2 | 3;
  name: string;
  createdAt: string;
  updatedAt: string;
  sites: Record<SiteId, SiteProgress>;
  certificates: CertificateId[];
  garage: GarageState;
  muted: boolean;
}

export interface HudSnapshot {
  sceneId: SceneId;
  moduleNumber: number;
  sceneTitle: string;
  objectiveText: string;
  helperTip: string;
  stageIndex: number;
  totalStages: number;
  progressPercent: number;
  activeVehicle: VehicleId | null;
  availableVehicles: VehicleId[];
  cameraMode: CameraMode;
  canWork: boolean;
  workLabel: string;
  carryingLoad: boolean;
  siteCompleted: boolean;
  pendingCertificate: CertificateId | null;
  showHelp: boolean;
  muted: boolean;
  audioUnlocked: boolean;
}

export interface SceneInitContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  worldData: Iso96WorldData | null;
  profile: PlayerProfile;
  onNavigate: (
    sceneId: SceneId,
    options?: { certificateId?: CertificateId }
  ) => void;
  onHudUpdate: (patch: Partial<HudSnapshot>) => void;
  onSiteProgress: (
    siteId: SiteId,
    updater: (prev: SiteProgress) => SiteProgress
  ) => void;
  onGarageUpdate: (updater: (prev: GarageState) => GarageState) => void;
  onUnlockCertificate: (certId: CertificateId) => void;
  onPlaySfx: (sfx: NamedSfxKey | Iso96SoundKey) => void;
  onPlayAmbient: (ambient: Iso96AmbientKey | null) => void;
}

export interface SceneController {
  id: SceneId;
  moduleNumber: number;
  mount: (ctx: SceneInitContext) => void | Promise<void>;
  update: (dt: number, input: InputState) => void;
  onPointerDown?: (
    ndcX: number,
    ndcY: number,
    raycaster: THREE.Raycaster
  ) => void;
  onVehicleSelect?: (vehicleId: VehicleId) => void;
  onCameraModeChange?: (mode: CameraMode) => void;
  onResize?: (width: number, height: number) => void;
  dispose: () => void;
}
