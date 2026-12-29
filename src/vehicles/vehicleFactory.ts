import * as THREE from "three";
import type { VehicleActionState, VehicleId, VehicleRig } from "../types/game";
import {
  box,
  createUtilityFleetRig,
  makeMaterials,
  rigAsVehicle,
  updateGrime,
  type FleetRigParts,
} from "./utilityFleet";

export interface VehicleCustomization {
  /** Body paint as a CSS hex string or numeric Three.js hex value. */
  paintColor?: string | number;
  /** Garage dirt amount in [0, 1]. */
  dirtLevel?: number;
  /** Optional per-part visibility for bumper, exhaust, beacon, and wheel-cap. */
  attachedParts?: Partial<Record<"bumper" | "exhaust" | "beacon" | "wheel-cap", boolean>>;
  /** Alias accepted by garage screens that store detached parts as booleans. */
  parts?: Partial<Record<"bumper" | "exhaust" | "beacon" | "wheel-cap", boolean>>;
}

const LABELS: Record<VehicleId, string> = {
  front_loader: "Front Loader", dump_truck: "Dump Truck", bulldozer: "Bulldozer",
  tow_truck: "Tow Truck", excavator: "Excavator", mobile_crane: "Mobile Crane",
  road_grader: "Road Grader", cement_truck: "Cement Mixer", roller: "Steel Drum Roller", paver: "Asphalt Paver",
};

const WORK_VEHICLES = new Set<VehicleId>([
  "tow_truck", "mobile_crane", "road_grader", "paver", "roller", "cement_truck",
]);

function parsePaint(value: string | number | undefined): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value !== "string") return undefined;
  const parsed = Number.parseInt(value.replace(/^#/, ""), 16);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function addGarageParts(_group: THREE.Group, rig: FleetRigParts, materials: ReturnType<typeof makeMaterials>): void {
  const bumper = new THREE.Group(); bumper.name = "detachable-bumper";
  box(bumper, [1.8, 0.18, 0.2], [0, 0.62, 1.78], materials.metal);
  rig.group.add(bumper);
  rig.parts.bumper = bumper;

  const exhaust = new THREE.Group(); exhaust.name = "detachable-exhaust";
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.15, 10), materials.metal);
  pipe.position.set(0.68, 1.88, -0.78); pipe.castShadow = true; exhaust.add(pipe);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.075, 0.12, 10), materials.dark);
  tip.position.set(0.68, 2.48, -0.78); exhaust.add(tip);
  rig.group.add(exhaust); rig.parts.exhaust = exhaust;

  const beacon = new THREE.Group(); beacon.name = "detachable-beacon";
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.2, 12), new THREE.MeshStandardMaterial({ color: 0xffa500, emissive: 0x7a3300 }));
  lens.position.set(-0.38, 2.33, 0.78); beacon.add(lens); rig.group.add(beacon);
  rig.parts.beacon = beacon;
  rig.beacons.push(lens);

  const caps = Object.entries(rig.parts).filter(([key]) => key.startsWith("wheel-cap-")).map(([, object]) => object);
  rig.parts["wheel-cap"] = new THREE.Group();
  rig.parts["wheel-cap"].name = "detachable-wheel-caps";
  // The actual caps remain attached to their wheels; this group is the control handle.
  rig.parts["wheel-cap"].userData.targets = caps;
}

function addGrimeMeshes(group: THREE.Group, materials: ReturnType<typeof makeMaterials>, rig: FleetRigParts): void {
  // Thin tinted shells provide a visible, continuously washable dust layer over the body.
  const shell = new THREE.Mesh(new THREE.BoxGeometry(1.59, 0.57, 2.5), materials.grime);
  shell.position.set(0, 1.06, 0.12); shell.renderOrder = 2; shell.name = "washable-grime";
  group.add(shell); rig.grime.push(materials.grime);
}

function applyParts(rig: FleetRigParts, customization: VehicleCustomization): void {
  const overrides = { ...customization.parts, ...customization.attachedParts };
  for (const key of ["bumper", "exhaust", "beacon", "wheel-cap"] as const) {
    if (overrides[key] === undefined) continue;
    const object = rig.parts[key];
    if (!object) continue;
    object.visible = overrides[key] ?? true;
    if (key === "wheel-cap") {
      const targets = object.userData.targets as THREE.Object3D[] | undefined;
      targets?.forEach((target) => { target.visible = overrides[key] ?? true; });
    }
  }
}

/** Build any of the ten fleet vehicles with +Z forward and smooth articulated motion. */
export function createVehicle(id: VehicleId, customization: VehicleCustomization = {}): VehicleRig {
  const group = new THREE.Group();
  group.name = `vehicle-${id}`;
  const materials = makeMaterials();
  const rig: FleetRigParts = {
    group,
    bodyPaint: [],
    wheels: [],
    beacons: [],
    headlights: [],
    parts: {},
    cabCameraAnchor: new THREE.Object3D(),
    grime: [],
    animate: () => undefined,
  };
  createUtilityFleetRig(id, rig, materials);

  // Windshield frame and interior details make the first-person anchor useful in every rig.
  const dash = box(group, [0.86, 0.12, 0.23], [0, 1.48, 1.39], materials.dark);
  dash.name = "cab-dashboard";
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 8, 16), materials.dark);
  wheel.position.set(0, 1.65, 1.43); wheel.rotation.x = Math.PI / 2; group.add(wheel);
  rig.cabCameraAnchor.position.set(0, 1.76, 1.25);
  rig.cabCameraAnchor.rotation.y = Math.PI;
  rig.cabCameraAnchor.name = "first-person-cab-camera";
  group.add(rig.cabCameraAnchor);

  const lampMaterial = new THREE.MeshStandardMaterial({ color: 0xfff0a8, emissive: 0x5b4b12, metalness: 0.1 });
  for (const x of [-0.48, 0.48]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), lampMaterial);
    lamp.position.set(x, 0.95, 1.79); group.add(lamp);
    const light = new THREE.SpotLight(0xffedb0, 1.4, 13, Math.PI / 5, 0.4, 1.2);
    light.position.set(x, 1.02, 1.84); light.target.position.set(x, 0.6, 5); group.add(light, light.target);
    rig.headlights.push(light);
  }
  addGarageParts(group, rig, materials);
  addGrimeMeshes(group, materials, rig);

  const paint = parsePaint(customization.paintColor);
  if (paint !== undefined) for (const material of rig.bodyPaint) material.color.setHex(paint >>> 0);
  updateGrime(rig.grime, customization.dirtLevel ?? 0);
  applyParts(rig, customization);

  const animateBase = rig.animate;
  rig.animate = (dt, speed, state) => {
    const safeDt = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0;
    const safeSpeed = Number.isFinite(speed) ? speed : 0;
    const safeState: VehicleActionState = {
      working: Boolean(state?.working),
      workProgress: Number.isFinite(state?.workProgress) ? THREE.MathUtils.clamp(state.workProgress, 0, 1) : 0,
      carryingLoad: Boolean(state?.carryingLoad),
      loadLabel: state?.loadLabel,
    };
    const rotation = safeSpeed * safeDt * 1.9;
    for (const moving of rig.wheels) {
      if (moving instanceof THREE.Mesh) moving.rotation.x += rotation;
      else if (moving.children.length > 0) moving.rotation.x += rotation;
    }
    animateBase(safeDt, safeSpeed, safeState);
    const now = performance.now() * 0.006;
    rig.beacons.forEach((beacon, index) => {
      const mat = beacon.material;
      if (mat instanceof THREE.MeshStandardMaterial) mat.emissiveIntensity = 0.55 + 0.45 * Math.sin(now + index * 0.7);
    });
  };
  return rigAsVehicle(id, LABELS[id], rig);
}

export { WORK_VEHICLES };
