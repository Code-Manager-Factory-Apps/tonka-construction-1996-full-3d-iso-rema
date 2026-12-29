import * as THREE from "three";
import type {
  Iso96Point2D,
  Iso96SceneMetadata,
  Iso96WorldData,
} from "../types/iso96";

const WORLD_DATA_URL = "/data/iso96_world_data.json";

let cachedWorldData: Iso96WorldData | null = null;
let inFlightPromise: Promise<Iso96WorldData | null> | null = null;

export interface SplineMappingOptions {
  /** Multiplier from 1996 2D X coordinate to 3D world X. Default: 0.45 */
  scaleX?: number;
  /** Multiplier from 1996 2D Y coordinate to 3D world Z. Default: 0.45 */
  scaleZ?: number;
  /** World X offset applied after scaling. Default: 0 */
  offsetX?: number;
  /** Constant 3D elevation Y. Default: 0.15 */
  offsetY?: number;
  /** World Z offset applied after scaling. Default: 0 */
  offsetZ?: number;
  /** Center the resulting spline around its bounding-box midpoint in XZ. Default: true */
  centerXZ?: boolean;
  /** Close the spline loop. Default: false */
  closed?: boolean;
}

const DEFAULT_MAPPING: Required<SplineMappingOptions> = {
  scaleX: 0.45,
  scaleZ: 0.45,
  offsetX: 0,
  offsetY: 0.15,
  offsetZ: 0,
  centerXZ: true,
  closed: false,
};

/**
 * Loads `/data/iso96_world_data.json` with caching and retry-on-failure semantics.
 * If an earlier fetch failed, subsequent calls retry cleanly.
 */
export async function loadIso96WorldData(
  forceRetry = false
): Promise<Iso96WorldData | null> {
  if (cachedWorldData && !forceRetry) {
    return cachedWorldData;
  }
  if (inFlightPromise && !forceRetry) {
    return inFlightPromise;
  }
  if (typeof fetch !== "function") {
    return null;
  }

  inFlightPromise = (async () => {
    try {
      const response = await fetch(WORLD_DATA_URL, { cache: "force-cache" });
      if (!response.ok) {
        return null;
      }
      const data = (await response.json()) as Iso96WorldData;
      if (
        data &&
        typeof data === "object" &&
        data.paths &&
        data.positions &&
        data.scenes
      ) {
        cachedWorldData = data;
        return cachedWorldData;
      }
      return null;
    } catch {
      return null;
    } finally {
      inFlightPromise = null;
    }
  })();

  return inFlightPromise;
}

/**
 * Returns the cached `Iso96WorldData` synchronously if already loaded.
 */
export function getCachedIso96WorldData(): Iso96WorldData | null {
  return cachedWorldData;
}

/**
 * Clears the cached world data (useful for tests or explicit reload).
 */
export function resetIso96WorldDataCache(): void {
  cachedWorldData = null;
  inFlightPromise = null;
}

/**
 * Maps a single 1996 2D coordinate into a 3D world `THREE.Vector3`.
 */
export function map2DPointTo3D(
  pt: Iso96Point2D,
  options?: SplineMappingOptions
): THREE.Vector3 {
  const cfg = { ...DEFAULT_MAPPING, ...options };
  return new THREE.Vector3(
    pt.x * cfg.scaleX + cfg.offsetX,
    cfg.offsetY,
    pt.y * cfg.scaleZ + cfg.offsetZ
  );
}

/**
 * Converts a 1996 path (`PATH11..PATH62`) into an array of valid `THREE.CatmullRomCurve3`
 * segments. Always returns at least one valid 3D spline even if the source segment
 * has fewer than 2 distinct points or `worldData` is unavailable.
 */
export function buildSplineSegmentsFromPath(
  worldData: Iso96WorldData | null,
  pathKey: string,
  options?: SplineMappingOptions
): THREE.CatmullRomCurve3[] {
  const cfg = { ...DEFAULT_MAPPING, ...options };
  const normalizedKey = pathKey.trim().toLowerCase();
  const pathData = worldData?.paths?.[normalizedKey];

  if (!pathData || !Array.isArray(pathData.segments) || pathData.segments.length === 0) {
    return [createFallbackSpline(cfg)];
  }

  const allRawPoints = pathData.segments.flat();
  const center = cfg.centerXZ
    ? compute2DCenter(allRawPoints)
    : { x: 0, y: 0 };

  const curves: THREE.CatmullRomCurve3[] = [];
  for (const segment of pathData.segments) {
    const pts3D = toUnique3DPoints(segment, center, cfg);
    if (pts3D.length === 0) continue;
    if (pts3D.length === 1) {
      const first = pts3D[0]!;
      pts3D.push(new THREE.Vector3(first.x + 0.5, first.y, first.z));
    }
    curves.push(
      new THREE.CatmullRomCurve3(pts3D, cfg.closed, "catmullrom", 0.5)
    );
  }

  return curves.length > 0 ? curves : [createFallbackSpline(cfg)];
}

/**
 * Flattens all segments of a 1996 path (`PATH11..PATH62`) into a single valid
 * `THREE.CatmullRomCurve3` suitable for vehicle patrol/ambient driving loops.
 */
export function buildCombinedSplineFromPath(
  worldData: Iso96WorldData | null,
  pathKey: string,
  options?: SplineMappingOptions
): THREE.CatmullRomCurve3 {
  const cfg = { ...DEFAULT_MAPPING, ...options };
  const normalizedKey = pathKey.trim().toLowerCase();
  const pathData = worldData?.paths?.[normalizedKey];

  if (!pathData || !Array.isArray(pathData.segments)) {
    return createFallbackSpline(cfg);
  }

  const rawPoints = pathData.segments.flat();
  if (rawPoints.length === 0) {
    return createFallbackSpline(cfg);
  }

  const center = cfg.centerXZ ? compute2DCenter(rawPoints) : { x: 0, y: 0 };
  const pts3D = toUnique3DPoints(rawPoints, center, cfg);

  if (pts3D.length === 0) {
    return createFallbackSpline(cfg);
  }
  if (pts3D.length === 1) {
    const first = pts3D[0]!;
    pts3D.push(new THREE.Vector3(first.x + 1.0, first.y, first.z));
  }

  return new THREE.CatmullRomCurve3(pts3D, cfg.closed, "catmullrom", 0.5);
}

/**
 * Maps a 1996 position table (`excavt`, `fload`, `frames02`, `frames04`) into 3D world points.
 */
export function getPositionTable3D(
  worldData: Iso96WorldData | null,
  tableKey: string,
  options?: SplineMappingOptions
): THREE.Vector3[] {
  const cfg = { ...DEFAULT_MAPPING, ...options };
  const normalizedKey = tableKey.trim().toLowerCase();
  const table = worldData?.positions?.[normalizedKey];
  if (!table || !Array.isArray(table.points) || table.points.length === 0) {
    return [];
  }

  const center = cfg.centerXZ
    ? compute2DCenter(table.points)
    : { x: 0, y: 0 };

  return table.points.map(
    (pt) =>
      new THREE.Vector3(
        (pt.x - center.x) * cfg.scaleX + cfg.offsetX,
        cfg.offsetY,
        (pt.y - center.y) * cfg.scaleZ + cfg.offsetZ
      )
  );
}

/**
 * Looks up 1996 module metadata (`module01..module91`) by numeric module ID.
 */
export function getSceneMetadata(
  worldData: Iso96WorldData | null,
  moduleNumber: number
): Iso96SceneMetadata | null {
  if (!worldData?.scenes) return null;
  const key = `module${String(moduleNumber).padStart(2, "0")}`;
  return worldData.scenes[key] ?? null;
}

/**
 * Lists all available path keys in the loaded `Iso96WorldData`.
 */
export function listAvailablePathKeys(
  worldData: Iso96WorldData | null
): string[] {
  if (!worldData?.paths) return [];
  return Object.keys(worldData.paths);
}

function compute2DCenter(points: Iso96Point2D[]): Iso96Point2D {
  if (points.length === 0) return { x: 0, y: 0 };
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    x: (minX + maxX) * 0.5,
    y: (minY + maxY) * 0.5,
  };
}

function toUnique3DPoints(
  points: Iso96Point2D[],
  center: Iso96Point2D,
  cfg: Required<SplineMappingOptions>
): THREE.Vector3[] {
  const result: THREE.Vector3[] = [];
  const epsSq = 1e-4;

  for (const pt of points) {
    const v = new THREE.Vector3(
      (pt.x - center.x) * cfg.scaleX + cfg.offsetX,
      cfg.offsetY,
      (pt.y - center.y) * cfg.scaleZ + cfg.offsetZ
    );
    const prev = result[result.length - 1];
    if (!prev || prev.distanceToSquared(v) > epsSq) {
      result.push(v);
    }
  }
  return result;
}

function createFallbackSpline(
  cfg: Required<SplineMappingOptions>
): THREE.CatmullRomCurve3 {
  const y = cfg.offsetY;
  const pts = [
    new THREE.Vector3(cfg.offsetX - 8, y, cfg.offsetZ - 4),
    new THREE.Vector3(cfg.offsetX + 8, y, cfg.offsetZ - 4),
    new THREE.Vector3(cfg.offsetX + 8, y, cfg.offsetZ + 4),
    new THREE.Vector3(cfg.offsetX - 8, y, cfg.offsetZ + 4),
  ];
  return new THREE.CatmullRomCurve3(pts, cfg.closed, "catmullrom", 0.5);
}
