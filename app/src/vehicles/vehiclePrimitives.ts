import * as THREE from "three";
import type { VehicleActionState } from "../types/game";

/**
 * Iconic 1996 Tonka Construction color palette.
 */
export const TONKA_COLORS = {
  yellow: 0xf6b900,
  yellowBright: 0xffc81a,
  black: 0x1b1d21,
  charcoal: 0x2c3036,
  rubber: 0x16181c,
  chrome: 0xdbe2ea,
  steel: 0x5c6470,
  glass: 0x1c3144,
  amber: 0xff9d00,
  headlight: 0xfff5cf,
  tailLight: 0xd9261c,
  ore: 0x7c3424,
  dirt: 0x6b4c2f,
} as const;

/**
 * Shared material set for a single vehicle instance so paint/dirt/beacons can be
 * mutated per-vehicle and disposed cleanly without leaking GPU resources.
 */
export interface VehicleMaterialSet {
  paint: THREE.MeshStandardMaterial;
  blackMetal: THREE.MeshStandardMaterial;
  charcoal: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  tread: THREE.MeshStandardMaterial;
  trackBelt: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  steel: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  beacon: THREE.MeshStandardMaterial;
  headlightLens: THREE.MeshStandardMaterial;
  tailLightLens: THREE.MeshStandardMaterial;
  ore: THREE.MeshStandardMaterial;
  dirt: THREE.MeshStandardMaterial;
  shadow: THREE.MeshBasicMaterial;
  paintableMeshes: THREE.Mesh[];
  textures: THREE.Texture[];
  dispose: () => void;
}

/**
 * Creates an offscreen canvas texture for chunky rubber tire treads.
 */
function createTireTreadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#17191d";
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = "#2b2f36";
    for (let y = 0; y < 128; y += 16) {
      ctx.fillRect(4, y + 2, 54, 10);
      ctx.fillRect(70, y + 8, 54, 10);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates an offscreen canvas texture for steel tracked undercarriage belts.
 */
function createTrackBeltTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#1d2025";
    ctx.fillRect(0, 0, 128, 256);
    for (let y = 0; y < 256; y += 24) {
      ctx.fillStyle = "#343942";
      ctx.fillRect(6, y + 2, 116, 14);
      ctx.fillStyle = "#101216";
      ctx.fillRect(10, y + 16, 108, 4);
      ctx.fillStyle = "#4c535e";
      ctx.fillRect(22, y + 5, 16, 8);
      ctx.fillRect(90, y + 5, 16, 8);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates a soft radial ground contact shadow texture.
 */
function createShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 12, 64, 64, 62);
    grad.addColorStop(0, "rgba(0, 0, 0, 0.55)");
    grad.addColorStop(0.6, "rgba(0, 0, 0, 0.28)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

/**
 * Creates a per-vehicle PBR material set with Tonka yellow-and-black heavy-metal finishes.
 */
export function createVehicleMaterials(
  initialPaintHex: number = TONKA_COLORS.yellow
): VehicleMaterialSet {
  const treadTex = createTireTreadTexture();
  const trackTex = createTrackBeltTexture();
  const shadowTex = createShadowTexture();

  const paint = new THREE.MeshStandardMaterial({
    color: initialPaintHex,
    metalness: 0.38,
    roughness: 0.32,
  });

  const blackMetal = new THREE.MeshStandardMaterial({
    color: TONKA_COLORS.black,
    metalness: 0.45,
    roughness: 0.48,
  });

  const charcoal = new THREE.MeshStandardMaterial({
    color: TONKA_COLORS.charcoal,
    metalness: 0.4,
    roughness: 0.55,
  });

  const rubber = new THREE.MeshStandardMaterial({
    color: TONKA_COLORS.rubber,
    metalness: 0.08,
    roughness: 0.88,
  });

  const tread = new THREE.MeshStandardMaterial({
    map: treadTex,
    metalness: 0.08,
    roughness: 0.86,
  });

  const trackBelt = new THREE.MeshStandardMaterial({
    map: trackTex,
    metalness: 0.52,
    roughness: 0.58,
  });

  const chrome = new THREE.MeshStandardMaterial({
    color: TONKA_COLORS.chrome,
    metalness: 0.92,
    roughness: 0.14,
  });

  const steel = new THREE.MeshStandardMaterial({
    color: TONKA_COLORS.steel,
    metalness: 0.7,
    roughness: 0.36,
  });

  const glass = new THREE.MeshStandardMaterial({
    color: TONKA_COLORS.glass,
    metalness: 0.2,
    roughness: 0.12,
    transparent: true,
    opacity: 0.62,
  });

  const beacon = new THREE.MeshStandardMaterial({
    color: TONKA_COLORS.amber,
    emissive: TONKA_COLORS.amber,
    emissiveIntensity: 0.65,
    metalness: 0.15,
    roughness: 0.2,
  });

  const headlightLens = new THREE.MeshStandardMaterial({
    color: TONKA_COLORS.headlight,
    emissive: TONKA_COLORS.headlight,
    emissiveIntensity: 0.9,
    roughness: 0.15,
  });

  const tailLightLens = new THREE.MeshStandardMaterial({
    color: TONKA_COLORS.tailLight,
    emissive: TONKA_COLORS.tailLight,
    emissiveIntensity: 0.45,
    roughness: 0.25,
  });

  const ore = new THREE.MeshStandardMaterial({
    color: TONKA_COLORS.ore,
    metalness: 0.18,
    roughness: 0.85,
  });

  const dirt = new THREE.MeshStandardMaterial({
    color: TONKA_COLORS.dirt,
    metalness: 0.05,
    roughness: 0.92,
  });

  const shadow = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
  });

  const textures = [treadTex, trackTex, shadowTex];
  const allMaterials: THREE.Material[] = [
    paint,
    blackMetal,
    charcoal,
    rubber,
    tread,
    trackBelt,
    chrome,
    steel,
    glass,
    beacon,
    headlightLens,
    tailLightLens,
    ore,
    dirt,
    shadow,
  ];

  return {
    paint,
    blackMetal,
    charcoal,
    rubber,
    tread,
    trackBelt,
    chrome,
    steel,
    glass,
    beacon,
    headlightLens,
    tailLightLens,
    ore,
    dirt,
    shadow,
    paintableMeshes: [],
    textures,
    dispose: () => {
      for (const tex of textures) tex.dispose();
      for (const mat of allMaterials) mat.dispose();
    },
  };
}

/**
 * Helper to create a shadow-casting mesh and optionally register it as paintable.
 */
export function makeMesh(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  mats?: VehicleMaterialSet,
  castShadow = true,
  receiveShadow = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  if (mats && material === mats.paint) {
    mats.paintableMeshes.push(mesh);
  }
  return mesh;
}

/**
 * Builds a chunky treaded wheel with yellow Tonka hub, lug bolts, and rubber tread lugs.
 * Rotates cleanly around its local X axis when driven forward (+Z).
 */
export function buildWheel(
  radius: number,
  width: number,
  mats: VehicleMaterialSet,
  side: "left" | "right"
): THREE.Group {
  const wheel = new THREE.Group();
  wheel.userData.radius = radius;

  // Main tire cylinder (axis aligned to X)
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = makeMesh(tireGeo, mats.tread, mats);
  wheel.add(tire);

  // Raised rubber tread blocks around circumference so rotation is unmistakable
  const lugCount = 12;
  const lugGeo = new THREE.BoxGeometry(width * 0.92, radius * 0.14, radius * 0.16);
  for (let i = 0; i < lugCount; i++) {
    const angle = (i / lugCount) * Math.PI * 2;
    const lug = makeMesh(lugGeo, mats.rubber, mats, true, false);
    lug.position.set(
      0,
      Math.cos(angle) * (radius * 0.97),
      Math.sin(angle) * (radius * 0.97)
    );
    lug.rotation.x = -angle;
    wheel.add(lug);
  }

  // Yellow Tonka steel rim + center hubcap facing outward
  const outwardSign = side === "left" ? 1 : -1;
  const rimGeo = new THREE.CylinderGeometry(
    radius * 0.56,
    radius * 0.56,
    width + 0.04,
    16
  );
  rimGeo.rotateZ(Math.PI / 2);
  const rim = makeMesh(rimGeo, mats.paint, mats);
  wheel.add(rim);

  const hubGeo = new THREE.CylinderGeometry(
    radius * 0.24,
    radius * 0.28,
    width + 0.1,
    12
  );
  hubGeo.rotateZ(Math.PI / 2);
  const hub = makeMesh(hubGeo, mats.blackMetal, mats);
  hub.position.x = outwardSign * 0.02;
  wheel.add(hub);

  // 5 chrome lug bolts on the outer rim face
  const boltGeo = new THREE.CylinderGeometry(
    radius * 0.045,
    radius * 0.045,
    0.05,
    8
  );
  boltGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const bolt = makeMesh(boltGeo, mats.chrome, mats, false, false);
    bolt.position.set(
      outwardSign * (width * 0.5 + 0.02),
      Math.cos(a) * radius * 0.38,
      Math.sin(a) * radius * 0.38
    );
    wheel.add(bolt);
  }

  return wheel;
}

/**
 * Builds a single tracked undercarriage pod (left or right) with sprockets,
 * bottom rollers, steel frame, and animated track belt.
 */
export function buildTrackPod(
  length: number,
  height: number,
  width: number,
  mats: VehicleMaterialSet
): { pod: THREE.Group; rollers: THREE.Object3D[] } {
  const pod = new THREE.Group();
  const rollers: THREE.Object3D[] = [];
  const endRadius = height * 0.5;
  const span = Math.max(0.4, length - height);

  // Center track belt box
  const beltBox = makeMesh(
    new THREE.BoxGeometry(width, height, span),
    mats.trackBelt,
    mats
  );
  pod.add(beltBox);

  // Front and rear rounded track ends (aligned along X)
  const endGeo = new THREE.CylinderGeometry(endRadius, endRadius, width, 16);
  endGeo.rotateZ(Math.PI / 2);

  const frontEnd = makeMesh(endGeo, mats.trackBelt, mats);
  frontEnd.position.z = span * 0.5;
  pod.add(frontEnd);
  rollers.push(frontEnd);

  const rearEnd = makeMesh(endGeo, mats.trackBelt, mats);
  rearEnd.position.z = -span * 0.5;
  pod.add(rearEnd);
  rollers.push(rearEnd);

  // Inner yellow/black track frame rail
  const frameRail = makeMesh(
    new THREE.BoxGeometry(width * 1.06, height * 0.42, span * 0.92),
    mats.blackMetal,
    mats
  );
  pod.add(frameRail);

  const yellowGuard = makeMesh(
    new THREE.BoxGeometry(width * 1.08, height * 0.16, span * 0.72),
    mats.paint,
    mats
  );
  yellowGuard.position.y = height * 0.08;
  pod.add(yellowGuard);

  // Sprocket hubs
  const sprocketGeo = new THREE.CylinderGeometry(
    endRadius * 0.64,
    endRadius * 0.64,
    width + 0.06,
    12
  );
  sprocketGeo.rotateZ(Math.PI / 2);
  const frontSprocket = makeMesh(sprocketGeo, mats.steel, mats);
  frontSprocket.position.z = span * 0.5;
  pod.add(frontSprocket);
  rollers.push(frontSprocket);

  const rearSprocket = makeMesh(sprocketGeo, mats.steel, mats);
  rearSprocket.position.z = -span * 0.5;
  pod.add(rearSprocket);
  rollers.push(rearSprocket);

  return { pod, rollers };
}

export interface CabBuildResult {
  cab: THREE.Group;
  cabCameraAnchor: THREE.Object3D;
  beacon: THREE.Mesh;
}

/**
 * Builds a chunky Tonka heavy-metal cab with tinted glass windows, driver silhouette,
 * steering wheel, roll pillars, flashing amber beacon, and +Z-facing cabCameraAnchor.
 */
export function buildCab(
  width: number,
  height: number,
  depth: number,
  mats: VehicleMaterialSet,
  options: { openBack?: boolean; roofYellow?: boolean } = {}
): CabBuildResult {
  const cab = new THREE.Group();

  // Lower cab tub
  const lowerTub = makeMesh(
    new THREE.BoxGeometry(width, height * 0.36, depth),
    mats.paint,
    mats
  );
  lowerTub.position.y = height * 0.18;
  cab.add(lowerTub);

  // Tinted glass enclosure
  const glassBox = makeMesh(
    new THREE.BoxGeometry(width * 0.92, height * 0.54, depth * 0.9),
    mats.glass,
    mats,
    false,
    false
  );
  glassBox.position.y = height * 0.62;
  cab.add(glassBox);

  // 4 black steel corner ROPS pillars
  const pillarGeo = new THREE.BoxGeometry(0.11, height * 0.58, 0.11);
  const px = width * 0.46;
  const pz = depth * 0.45;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pillar = makeMesh(pillarGeo, mats.blackMetal, mats);
      pillar.position.set(sx * px, height * 0.62, sz * pz);
      cab.add(pillar);
    }
  }

  // Roof cap
  const roofMat = options.roofYellow === false ? mats.blackMetal : mats.paint;
  const roof = makeMesh(
    new THREE.BoxGeometry(width * 1.04, height * 0.12, depth * 1.04),
    roofMat,
    mats
  );
  roof.position.y = height * 0.94;
  cab.add(roof);

  // Driver silhouette (seat + torso + hard hat)
  const seat = makeMesh(
    new THREE.BoxGeometry(width * 0.36, height * 0.34, depth * 0.28),
    mats.charcoal,
    mats,
    false,
    false
  );
  seat.position.set(0, height * 0.4, -depth * 0.12);
  cab.add(seat);

  const torso = makeMesh(
    new THREE.BoxGeometry(width * 0.28, height * 0.28, depth * 0.2),
    mats.blackMetal,
    mats,
    false,
    false
  );
  torso.position.set(0, height * 0.54, -depth * 0.04);
  cab.add(torso);

  const head = makeMesh(
    new THREE.SphereGeometry(Math.min(width, depth) * 0.13, 10, 10),
    mats.charcoal,
    mats,
    false,
    false
  );
  head.position.set(0, height * 0.74, -depth * 0.02);
  cab.add(head);

  const hardHat = makeMesh(
    new THREE.CylinderGeometry(
      Math.min(width, depth) * 0.16,
      Math.min(width, depth) * 0.17,
      0.08,
      10
    ),
    mats.paint,
    mats,
    false,
    false
  );
  hardHat.position.set(0, height * 0.8, -depth * 0.02);
  cab.add(hardHat);

  // Steering wheel inside cab facing +Z
  const steeringWheel = makeMesh(
    new THREE.TorusGeometry(Math.min(width, depth) * 0.14, 0.03, 6, 12),
    mats.blackMetal,
    mats,
    false,
    false
  );
  steeringWheel.position.set(0, height * 0.52, depth * 0.22);
  steeringWheel.rotation.x = -Math.PI * 0.32;
  cab.add(steeringWheel);

  // Flashing amber roof beacon
  const beaconBase = makeMesh(
    new THREE.CylinderGeometry(0.11, 0.13, 0.06, 10),
    mats.blackMetal,
    mats
  );
  beaconBase.position.set(0, height * 1.03, 0);
  cab.add(beaconBase);

  const beacon = makeMesh(
    new THREE.CylinderGeometry(0.085, 0.095, 0.14, 12),
    mats.beacon,
    mats,
    false,
    false
  );
  beacon.position.set(0, height * 1.12, 0);
  cab.add(beacon);

  // First-person cab camera anchor looking +Z forward
  const cabCameraAnchor = new THREE.Object3D();
  cabCameraAnchor.name = "cabCameraAnchor";
  cabCameraAnchor.position.set(0, height * 0.72, depth * 0.18);
  cab.add(cabCameraAnchor);

  return { cab, cabCameraAnchor, beacon };
}

/**
 * Builds a vertical chrome exhaust stack with perforated heat shield and angled tip.
 */
export function buildExhaustStack(
  height: number,
  mats: VehicleMaterialSet
): THREE.Group {
  const stack = new THREE.Group();
  const pipe = makeMesh(
    new THREE.CylinderGeometry(0.065, 0.075, height, 10),
    mats.chrome,
    mats
  );
  pipe.position.y = height * 0.5;
  stack.add(pipe);

  const shield = makeMesh(
    new THREE.CylinderGeometry(0.095, 0.095, height * 0.55, 10),
    mats.charcoal,
    mats
  );
  shield.position.y = height * 0.38;
  stack.add(shield);

  const tip = makeMesh(
    new THREE.CylinderGeometry(0.065, 0.075, 0.16, 10),
    mats.chrome,
    mats
  );
  tip.position.set(0, height + 0.05, -0.04);
  tip.rotation.x = -Math.PI * 0.22;
  stack.add(tip);

  return stack;
}

/**
 * Adds a pair of front headlights (+Z facing) with emissive lenses and SpotLights
 * whose targets are attached to the vehicle group so they always aim +Z forward.
 */
export function addHeadlights(
  parent: THREE.Group,
  mats: VehicleMaterialSet,
  y: number,
  z: number,
  halfSpanX: number
): THREE.SpotLight[] {
  const lights: THREE.SpotLight[] = [];
  const housingGeo = new THREE.BoxGeometry(0.22, 0.16, 0.12);
  const lensGeo = new THREE.BoxGeometry(0.18, 0.12, 0.04);

  for (const sx of [-1, 1]) {
    const x = sx * halfSpanX;
    const housing = makeMesh(housingGeo, mats.blackMetal, mats, false, false);
    housing.position.set(x, y, z);
    parent.add(housing);

    const lens = makeMesh(lensGeo, mats.headlightLens, mats, false, false);
    lens.position.set(x, y, z + 0.055);
    parent.add(lens);

    const spot = new THREE.SpotLight(0xfff1c4, 1.2, 16, Math.PI * 0.22, 0.5, 1.4);
    spot.position.set(x, y, z + 0.08);
    spot.target.position.set(x, Math.max(0, y - 0.6), z + 8);
    parent.add(spot);
    parent.add(spot.target);
    lights.push(spot);
  }

  return lights;
}

/**
 * Builds a two-part telescoping hydraulic cylinder (outer barrel + chrome piston rod).
 */
export function buildHydraulicCylinder(
  barrelLength: number,
  rodLength: number,
  radius: number,
  mats: VehicleMaterialSet
): { cylinder: THREE.Group; rod: THREE.Mesh } {
  const cylinder = new THREE.Group();
  const barrel = makeMesh(
    new THREE.CylinderGeometry(radius, radius, barrelLength, 10),
    mats.blackMetal,
    mats
  );
  barrel.position.y = barrelLength * 0.5;
  cylinder.add(barrel);

  const rod = makeMesh(
    new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, rodLength, 10),
    mats.chrome,
    mats
  );
  rod.position.y = barrelLength + rodLength * 0.35;
  cylinder.add(rod);

  return { cylinder, rod };
}

/**
 * Adds a soft ground contact shadow decal slightly above Y=0 under the vehicle.
 */
export function addGroundShadow(
  parent: THREE.Group,
  width: number,
  length: number,
  mats: VehicleMaterialSet
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width, length);
  geo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(geo, mats.shadow);
  shadow.position.y = 0.02;
  shadow.renderOrder = -1;
  parent.add(shadow);
  return shadow;
}

/**
 * Shared animation helper: rotates wheels proportionally to forward speed,
 * scrolls track belt texture if present, and pulses the amber roof beacon.
 */
export function animateWheelsAndBeacon(
  dt: number,
  speed: number,
  wheels: THREE.Object3D[],
  mats: VehicleMaterialSet,
  elapsed: number,
  trackSpeedScale = 0.45
): void {
  for (const wheel of wheels) {
    const r = (wheel.userData.radius as number | undefined) ?? 0.5;
    wheel.rotation.x += (speed / r) * dt;
  }
  if (mats.trackBelt.map) {
    mats.trackBelt.map.offset.y =
      (mats.trackBelt.map.offset.y - speed * dt * trackSpeedScale) % 1;
  }
  // Flashing amber warning beacon pulse
  const pulse = 0.45 + 0.85 * Math.max(0, Math.sin(elapsed * 7.5));
  mats.beacon.emissiveIntensity = pulse;
}

/**
 * Smoothly advances or returns a normalized [0..1] work phase for attachment animations.
 */
export function stepWorkPhase(
  currentPhase: number,
  dt: number,
  state: VehicleActionState,
  triggerTimer: number
): { phase: number; triggerTimer: number } {
  let nextTrigger = Math.max(0, triggerTimer - dt);
  if (state.working) {
    if (state.workProgress > 0) {
      return { phase: THREE.MathUtils.clamp(state.workProgress, 0, 1), triggerTimer: nextTrigger };
    }
    return { phase: (currentPhase + dt * 1.4) % 1, triggerTimer: nextTrigger };
  }
  if (nextTrigger > 0) {
    // One-shot triggerWork() cycle
    const p = 1 - nextTrigger / 0.85;
    return { phase: Math.sin(THREE.MathUtils.clamp(p, 0, 1) * Math.PI), triggerTimer: nextTrigger };
  }
  // Smoothly relax back to rest pose
  const relaxed = THREE.MathUtils.lerp(currentPhase, 0, Math.min(1, dt * 6));
  return { phase: relaxed < 0.002 ? 0 : relaxed, triggerTimer: 0 };
}

/**
 * Disposes all geometries inside a Three.js hierarchy alongside the vehicle's materials.
 */
export function disposeVehicleHierarchy(
  root: THREE.Object3D,
  mats: VehicleMaterialSet
): void {
  const disposed = new Set<THREE.BufferGeometry>();
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !disposed.has(obj.geometry)) {
      obj.geometry.dispose();
      disposed.add(obj.geometry);
    }
  });
  mats.dispose();
}
