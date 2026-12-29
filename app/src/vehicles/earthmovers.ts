import * as THREE from "three";
import type { VehicleActionState, VehicleRig } from "../types/game";
import {
  TONKA_COLORS,
  addGroundShadow,
  addHeadlights,
  animateWheelsAndBeacon,
  buildCab,
  buildExhaustStack,
  buildHydraulicCylinder,
  buildTrackPod,
  buildWheel,
  createVehicleMaterials,
  disposeVehicleHierarchy,
  makeMesh,
  stepWorkPhase,
} from "./vehiclePrimitives";

export interface EarthmoverOptions {
  paintHex?: number;
}

export interface ArticulatedVehicleRig extends VehicleRig {
  /** Triggers a one-shot smooth attachment work cycle. */
  triggerWork: () => void;
  /** Sets the attachment work phase directly in [0, 1]. */
  setWorkPhase: (phase: number) => void;
}

function applyPaintAndDirt(
  paintMat: THREE.MeshStandardMaterial,
  baseHexRef: { value: number },
  dirtRef: { value: number }
): void {
  const baseColor = new THREE.Color(baseHexRef.value);
  const mudColor = new THREE.Color(TONKA_COLORS.dirt);
  paintMat.color.copy(baseColor).lerp(mudColor, dirtRef.value * 0.52);
  paintMat.roughness = THREE.MathUtils.lerp(0.32, 0.85, dirtRef.value);
  paintMat.metalness = THREE.MathUtils.lerp(0.38, 0.12, dirtRef.value);
}

/**
 * 1. FRONT LOADER (+Z forward)
 * Features 4 chunky treaded wheels, rear engine bay + chrome exhaust, ROPS cab,
 * dual hydraulic lift arms, curling scoop bucket with teeth, and visible ore payload.
 */
export function createFrontLoaderRig(
  options: EarthmoverOptions = {}
): ArticulatedVehicleRig {
  const baseHex = { value: options.paintHex ?? TONKA_COLORS.yellow };
  const dirtLevel = { value: 0 };
  const mats = createVehicleMaterials(baseHex.value);

  const group = new THREE.Group();
  group.name = "front_loader";
  addGroundShadow(group, 2.7, 4.4, mats);

  // Main heavy-steel lower chassis
  const chassis = makeMesh(
    new THREE.BoxGeometry(1.45, 0.55, 3.1),
    mats.blackMetal,
    mats
  );
  chassis.position.set(0, 0.82, -0.1);
  group.add(chassis);

  // Rear yellow engine hood & counterweight (-Z)
  const engineHood = makeMesh(
    new THREE.BoxGeometry(1.52, 0.92, 1.35),
    mats.paint,
    mats
  );
  engineHood.position.set(0, 1.36, -0.95);
  group.add(engineHood);

  const rearGrille = makeMesh(
    new THREE.BoxGeometry(1.3, 0.65, 0.08),
    mats.charcoal,
    mats
  );
  rearGrille.position.set(0, 1.32, -1.64);
  group.add(rearGrille);

  const exhaust = buildExhaustStack(0.85, mats);
  exhaust.position.set(-0.48, 1.82, -1.15);
  group.add(exhaust);

  // 4 chunky treaded wheels with yellow hubs
  const wheelRadius = 0.62;
  const wheelWidth = 0.44;
  const wheels: THREE.Object3D[] = [];
  const wheelPositions: Array<[number, number, "left" | "right"]> = [
    [0.98, 0.95, "left"],
    [-0.98, 0.95, "right"],
    [0.98, -0.95, "left"],
    [-0.98, -0.95, "right"],
  ];
  for (const [wx, wz, side] of wheelPositions) {
    const wheel = buildWheel(wheelRadius, wheelWidth, mats, side);
    wheel.position.set(wx, wheelRadius, wz);
    group.add(wheel);
    wheels.push(wheel);
  }

  // Mid-front cab (+Z)
  const { cab, cabCameraAnchor, beacon } = buildCab(1.38, 1.25, 1.22, mats);
  cab.position.set(0, 1.1, 0.25);
  group.add(cab);

  const headlights = addHeadlights(group, mats, 1.16, 1.46, 0.52);

  // Dual lift arms pivot (+Z)
  const liftArms = new THREE.Group();
  liftArms.name = "liftArms";
  liftArms.position.set(0, 1.42, 0.52);
  group.add(liftArms);

  const armGeo = new THREE.BoxGeometry(0.18, 0.22, 1.85);
  for (const sx of [-1, 1]) {
    const arm = makeMesh(armGeo, mats.paint, mats);
    arm.position.set(sx * 0.68, -0.14, 0.88);
    arm.rotation.x = 0.22;
    liftArms.add(arm);
  }

  const crossBeam = makeMesh(
    new THREE.BoxGeometry(1.42, 0.18, 0.2),
    mats.blackMetal,
    mats
  );
  crossBeam.position.set(0, -0.22, 1.25);
  liftArms.add(crossBeam);

  // Hydraulic lift cylinders
  const liftCylinders = new THREE.Group();
  for (const sx of [-1, 1]) {
    const { cylinder } = buildHydraulicCylinder(0.72, 0.58, 0.065, mats);
    cylinder.position.set(sx * 0.54, 1.05, 0.55);
    cylinder.rotation.x = Math.PI * 0.36;
    liftCylinders.add(cylinder);
  }
  group.add(liftCylinders);

  // Curling scoop bucket at tip of lift arms
  const bucketPivot = new THREE.Group();
  bucketPivot.name = "bucketPivot";
  bucketPivot.position.set(0, -0.45, 1.72);
  liftArms.add(bucketPivot);

  const bucketBack = makeMesh(
    new THREE.BoxGeometry(1.88, 0.62, 0.12),
    mats.blackMetal,
    mats
  );
  bucketBack.position.set(0, 0.28, 0.06);
  bucketPivot.add(bucketBack);

  const bucketBottom = makeMesh(
    new THREE.BoxGeometry(1.88, 0.12, 0.78),
    mats.blackMetal,
    mats
  );
  bucketBottom.position.set(0, 0.02, 0.42);
  bucketPivot.add(bucketBottom);

  for (const sx of [-1, 1]) {
    const cheek = makeMesh(
      new THREE.BoxGeometry(0.1, 0.58, 0.76),
      mats.paint,
      mats
    );
    cheek.position.set(sx * 0.9, 0.26, 0.4);
    bucketPivot.add(cheek);
  }

  // Steel bucket teeth facing +Z
  const toothGeo = new THREE.ConeGeometry(0.06, 0.22, 6);
  toothGeo.rotateX(Math.PI / 2);
  for (let i = -2; i <= 2; i++) {
    const tooth = makeMesh(toothGeo, mats.steel, mats);
    tooth.position.set(i * 0.34, 0.02, 0.88);
    bucketPivot.add(tooth);
  }

  // Visible ore payload inside bucket
  const payload = new THREE.Group();
  payload.name = "payload";
  const orePositions: Array<[number, number, number, number]> = [
    [0, 0.22, 0.4, 0.32],
    [-0.42, 0.18, 0.42, 0.24],
    [0.44, 0.19, 0.38, 0.25],
    [-0.18, 0.32, 0.32, 0.2],
    [0.2, 0.31, 0.34, 0.21],
  ];
  for (const [ox, oy, oz, r] of orePositions) {
    const chunk = makeMesh(
      new THREE.DodecahedronGeometry(r, 0),
      mats.ore,
      mats
    );
    chunk.position.set(ox, oy, oz);
    payload.add(chunk);
  }
  payload.visible = false;
  bucketPivot.add(payload);

  let elapsed = 0;
  let workPhase = 0;
  let triggerTimer = 0;

  return {
    id: "front_loader",
    label: "Tonka Front Loader",
    group,
    cabCameraAnchor,
    wheels,
    beacons: [beacon],
    headlights,
    parts: {
      liftArms,
      bucketPivot,
      liftCylinders,
      payload,
    },
    boundsRadius: 2.35,
    maxSpeed: 10.5,
    turnSpeed: 2.4,
    triggerWork: () => {
      triggerTimer = 0.85;
    },
    setWorkPhase: (phase: number) => {
      workPhase = THREE.MathUtils.clamp(phase, 0, 1);
    },
    updateAnimation: (dt: number, speed: number, state: VehicleActionState) => {
      elapsed += dt;
      animateWheelsAndBeacon(dt, speed, wheels, mats, elapsed);

      const stepped = stepWorkPhase(workPhase, dt, state, triggerTimer);
      workPhase = stepped.phase;
      triggerTimer = stepped.triggerTimer;

      // Raise lift arms up and curl/dump bucket smoothly
      const liftAngle = -workPhase * 0.72;
      liftArms.rotation.x = liftAngle;
      liftCylinders.rotation.x = liftAngle * 0.35;

      // Curl inward during scoop, tip forward near peak
      const curlAngle =
        workPhase < 0.55
          ? -workPhase * 0.65
          : THREE.MathUtils.lerp(-0.36, 0.65, (workPhase - 0.55) / 0.45);
      bucketPivot.rotation.x = curlAngle;

      payload.visible = state.carryingLoad;
    },
    setPaintColor: (hex: number) => {
      baseHex.value = hex;
      applyPaintAndDirt(mats.paint, baseHex, dirtLevel);
    },
    setDirtLevel: (level: number) => {
      dirtLevel.value = THREE.MathUtils.clamp(level, 0, 1);
      applyPaintAndDirt(mats.paint, baseHex, dirtLevel);
    },
    dispose: () => disposeVehicleHierarchy(group, mats),
  };
}

/**
 * 2. DUMP TRUCK (+Z forward)
 * Features 6-wheel heavy chassis, forward cab, dual chrome exhausts,
 * rear-hinged hydraulic dump bed, and tipping ore/gravel payload.
 */
export function createDumpTruckRig(
  options: EarthmoverOptions = {}
): ArticulatedVehicleRig {
  const baseHex = { value: options.paintHex ?? TONKA_COLORS.yellow };
  const dirtLevel = { value: 0 };
  const mats = createVehicleMaterials(baseHex.value);

  const group = new THREE.Group();
  group.name = "dump_truck";
  addGroundShadow(group, 2.8, 5.2, mats);

  // Heavy chassis frame
  const chassis = makeMesh(
    new THREE.BoxGeometry(1.48, 0.48, 4.35),
    mats.blackMetal,
    mats
  );
  chassis.position.set(0, 0.74, -0.05);
  group.add(chassis);

  // Front yellow engine nose (+Z)
  const nose = makeMesh(
    new THREE.BoxGeometry(1.56, 0.78, 0.92),
    mats.paint,
    mats
  );
  nose.position.set(0, 1.24, 1.66);
  group.add(nose);

  const grille = makeMesh(
    new THREE.BoxGeometry(1.18, 0.54, 0.08),
    mats.chrome,
    mats
  );
  grille.position.set(0, 1.22, 2.13);
  group.add(grille);

  const bumper = makeMesh(
    new THREE.BoxGeometry(1.88, 0.24, 0.22),
    mats.blackMetal,
    mats
  );
  bumper.position.set(0, 0.72, 2.18);
  group.add(bumper);

  // Forward cab (+Z)
  const { cab, cabCameraAnchor, beacon } = buildCab(1.52, 1.28, 1.18, mats);
  cab.position.set(0, 1.0, 0.82);
  group.add(cab);

  // Dual vertical chrome exhausts behind cab
  for (const sx of [-1, 1]) {
    const exhaust = buildExhaustStack(1.35, mats);
    exhaust.position.set(sx * 0.84, 1.0, 0.16);
    group.add(exhaust);
  }

  const headlights = addHeadlights(group, mats, 1.02, 2.12, 0.64);

  // 6 heavy treaded wheels (front steered + tandem rear)
  const wheelRadius = 0.56;
  const wheelWidth = 0.42;
  const wheels: THREE.Object3D[] = [];
  const axleZ = [1.55, -0.58, -1.78];
  for (const wz of axleZ) {
    for (const [wx, side] of [
      [0.98, "left"] as const,
      [-0.98, "right"] as const,
    ]) {
      const wheel = buildWheel(wheelRadius, wheelWidth, mats, side);
      wheel.position.set(wx, wheelRadius, wz);
      group.add(wheel);
      wheels.push(wheel);
    }
  }

  // Hydraulic hoist cylinder under bed
  const { cylinder: hoistCylinder, rod: hoistRod } = buildHydraulicCylinder(
    0.85,
    0.85,
    0.09,
    mats
  );
  hoistCylinder.position.set(0, 0.92, 0.05);
  hoistCylinder.rotation.x = -Math.PI * 0.12;
  group.add(hoistCylinder);

  // Rear-hinged tilting dump bed (-Z hinge so front lifts up)
  const dumpBedPivot = new THREE.Group();
  dumpBedPivot.name = "dumpBedPivot";
  dumpBedPivot.position.set(0, 1.02, -1.95);
  group.add(dumpBedPivot);

  const bedFloor = makeMesh(
    new THREE.BoxGeometry(1.94, 0.16, 2.48),
    mats.charcoal,
    mats
  );
  bedFloor.position.set(0, 0.08, 1.12);
  dumpBedPivot.add(bedFloor);

  for (const sx of [-1, 1]) {
    const sideWall = makeMesh(
      new THREE.BoxGeometry(0.14, 0.88, 2.48),
      mats.paint,
      mats
    );
    sideWall.position.set(sx * 0.94, 0.52, 1.12);
    dumpBedPivot.add(sideWall);
  }

  // Front bulkhead + cab shield overhang
  const frontWall = makeMesh(
    new THREE.BoxGeometry(1.94, 0.95, 0.14),
    mats.paint,
    mats
  );
  frontWall.position.set(0, 0.54, 2.3);
  dumpBedPivot.add(frontWall);

  const cabShield = makeMesh(
    new THREE.BoxGeometry(1.96, 0.12, 0.65),
    mats.paint,
    mats
  );
  cabShield.position.set(0, 1.04, 2.55);
  cabShield.rotation.x = 0.12;
  dumpBedPivot.add(cabShield);

  // Tailgate
  const tailgate = makeMesh(
    new THREE.BoxGeometry(1.86, 0.68, 0.12),
    mats.blackMetal,
    mats
  );
  tailgate.position.set(0, 0.44, -0.08);
  dumpBedPivot.add(tailgate);

  // Tipping ore/gravel payload inside dump bed
  const payload = new THREE.Group();
  payload.name = "payload";
  const mound = makeMesh(
    new THREE.BoxGeometry(1.62, 0.52, 1.95),
    mats.ore,
    mats
  );
  mound.position.set(0, 0.42, 1.12);
  payload.add(mound);

  for (let i = 0; i < 6; i++) {
    const rock = makeMesh(
      new THREE.DodecahedronGeometry(0.24, 0),
      i % 2 === 0 ? mats.ore : mats.dirt,
      mats
    );
    rock.position.set(((i % 3) - 1) * 0.46, 0.72, 0.65 + Math.floor(i / 3) * 0.78);
    payload.add(rock);
  }
  payload.visible = false;
  dumpBedPivot.add(payload);

  let elapsed = 0;
  let workPhase = 0;
  let triggerTimer = 0;

  return {
    id: "dump_truck",
    label: "Tonka Dump Truck",
    group,
    cabCameraAnchor,
    wheels,
    beacons: [beacon],
    headlights,
    parts: {
      dumpBedPivot,
      hoistCylinder,
      payload,
    },
    boundsRadius: 2.65,
    maxSpeed: 12.0,
    turnSpeed: 2.1,
    triggerWork: () => {
      triggerTimer = 0.85;
    },
    setWorkPhase: (phase: number) => {
      workPhase = THREE.MathUtils.clamp(phase, 0, 1);
    },
    updateAnimation: (dt: number, speed: number, state: VehicleActionState) => {
      elapsed += dt;
      animateWheelsAndBeacon(dt, speed, wheels, mats, elapsed);

      const stepped = stepWorkPhase(workPhase, dt, state, triggerTimer);
      workPhase = stepped.phase;
      triggerTimer = stepped.triggerTimer;

      // Positive X rotation lifts front (+Z) of rear-hinged dump bed up
      const tiltAngle = workPhase * 0.68;
      dumpBedPivot.rotation.x = tiltAngle;
      hoistRod.position.y = 0.92 + workPhase * 0.72;

      payload.visible = state.carryingLoad;
      payload.position.z = -workPhase * 0.55;
      payload.position.y = -workPhase * 0.14;
    },
    setPaintColor: (hex: number) => {
      baseHex.value = hex;
      applyPaintAndDirt(mats.paint, baseHex, dirtLevel);
    },
    setDirtLevel: (level: number) => {
      dirtLevel.value = THREE.MathUtils.clamp(level, 0, 1);
      applyPaintAndDirt(mats.paint, baseHex, dirtLevel);
    },
    dispose: () => disposeVehicleHierarchy(group, mats),
  };
}

/**
 * 3. BULLDOZER (+Z forward)
 * Features tracked undercarriage (animated rollers + scrolling track belts),
 * heavy yellow engine hood, ROPS cab, push arms, and raising/tilting dozer/snowplow blade.
 */
export function createBulldozerRig(
  options: EarthmoverOptions = {}
): ArticulatedVehicleRig {
  const baseHex = { value: options.paintHex ?? TONKA_COLORS.yellow };
  const dirtLevel = { value: 0 };
  const mats = createVehicleMaterials(baseHex.value);

  const group = new THREE.Group();
  group.name = "bulldozer";
  addGroundShadow(group, 3.0, 4.3, mats);

  // Tracked undercarriage (left + right pods)
  const wheels: THREE.Object3D[] = [];
  for (const sx of [-1, 1]) {
    const { pod, rollers } = buildTrackPod(2.85, 0.72, 0.52, mats);
    pod.position.set(sx * 0.96, 0.36, -0.15);
    group.add(pod);
    for (const roller of rollers) {
      roller.userData.radius = 0.36;
      wheels.push(roller);
    }
  }

  // Main armored chassis + engine hood (+Z)
  const body = makeMesh(
    new THREE.BoxGeometry(1.36, 0.76, 2.55),
    mats.paint,
    mats
  );
  body.position.set(0, 0.98, -0.05);
  group.add(body);

  const grille = makeMesh(
    new THREE.BoxGeometry(1.12, 0.58, 0.1),
    mats.charcoal,
    mats
  );
  grille.position.set(0, 1.0, 1.24);
  group.add(grille);

  const exhaust = buildExhaustStack(0.95, mats);
  exhaust.position.set(0.38, 1.36, 0.65);
  group.add(exhaust);

  // ROPS cab toward rear-center
  const { cab, cabCameraAnchor, beacon } = buildCab(1.32, 1.18, 1.15, mats);
  cab.position.set(0, 1.34, -0.58);
  group.add(cab);

  const headlights = addHeadlights(group, mats, 1.26, 1.24, 0.45);

  // Push arms + raising/tilting dozer blade (+Z)
  const bladePivot = new THREE.Group();
  bladePivot.name = "bladePivot";
  bladePivot.position.set(0, 0.52, -0.15);
  group.add(bladePivot);

  for (const sx of [-1, 1]) {
    const pushArm = makeMesh(
      new THREE.BoxGeometry(0.16, 0.18, 1.85),
      mats.blackMetal,
      mats
    );
    pushArm.position.set(sx * 0.98, -0.05, 0.92);
    bladePivot.add(pushArm);
  }

  const bladeTiltPivot = new THREE.Group();
  bladeTiltPivot.name = "bladeTiltPivot";
  bladeTiltPivot.position.set(0, 0.12, 1.86);
  bladePivot.add(bladeTiltPivot);

  // Curved steel moldboard
  const bladeFace = makeMesh(
    new THREE.BoxGeometry(2.72, 0.96, 0.18),
    mats.paint,
    mats
  );
  bladeFace.position.set(0, 0.16, 0.04);
  bladeFace.rotation.x = -0.16;
  bladeTiltPivot.add(bladeFace);

  const cuttingEdge = makeMesh(
    new THREE.BoxGeometry(2.76, 0.16, 0.22),
    mats.blackMetal,
    mats
  );
  cuttingEdge.position.set(0, -0.28, 0.14);
  bladeTiltPivot.add(cuttingEdge);

  for (const sx of [-1, 1]) {
    const endBit = makeMesh(
      new THREE.BoxGeometry(0.12, 0.96, 0.34),
      mats.blackMetal,
      mats
    );
    endBit.position.set(sx * 1.36, 0.16, 0.12);
    bladeTiltPivot.add(endBit);
  }

  // Hydraulic blade lift cylinders
  const bladeCylinders = new THREE.Group();
  for (const sx of [-1, 1]) {
    const { cylinder } = buildHydraulicCylinder(0.68, 0.52, 0.06, mats);
    cylinder.position.set(sx * 0.54, 1.05, 1.15);
    cylinder.rotation.x = Math.PI * 0.38;
    bladeCylinders.add(cylinder);
  }
  group.add(bladeCylinders);

  let elapsed = 0;
  let workPhase = 0;
  let triggerTimer = 0;

  return {
    id: "bulldozer",
    label: "Tonka Bulldozer",
    group,
    cabCameraAnchor,
    wheels,
    beacons: [beacon],
    headlights,
    parts: {
      bladePivot,
      bladeTiltPivot,
      bladeCylinders,
    },
    boundsRadius: 2.35,
    maxSpeed: 8.8,
    turnSpeed: 2.5,
    triggerWork: () => {
      triggerTimer = 0.85;
    },
    setWorkPhase: (phase: number) => {
      workPhase = THREE.MathUtils.clamp(phase, 0, 1);
    },
    updateAnimation: (dt: number, speed: number, state: VehicleActionState) => {
      elapsed += dt;
      animateWheelsAndBeacon(dt, speed, wheels, mats, elapsed, 0.55);

      const stepped = stepWorkPhase(workPhase, dt, state, triggerTimer);
      workPhase = stepped.phase;
      triggerTimer = stepped.triggerTimer;

      // Raise & tilt blade smoothly
      bladePivot.rotation.x = -workPhase * 0.34;
      bladeTiltPivot.rotation.x = workPhase * 0.28;
      bladeTiltPivot.rotation.z = Math.sin(workPhase * Math.PI) * 0.1;
      bladeCylinders.rotation.x = -workPhase * 0.22;
    },
    setPaintColor: (hex: number) => {
      baseHex.value = hex;
      applyPaintAndDirt(mats.paint, baseHex, dirtLevel);
    },
    setDirtLevel: (level: number) => {
      dirtLevel.value = THREE.MathUtils.clamp(level, 0, 1);
      applyPaintAndDirt(mats.paint, baseHex, dirtLevel);
    },
    dispose: () => disposeVehicleHierarchy(group, mats),
  };
}

/**
 * 4. EXCAVATOR (+Z forward)
 * Features tracked undercarriage, 360-degree rotating upper turret,
 * counterweight + cab, and 3-joint articulated boom/stick/bucket with payload.
 */
export function createExcavatorRig(
  options: EarthmoverOptions = {}
): ArticulatedVehicleRig {
  const baseHex = { value: options.paintHex ?? TONKA_COLORS.yellow };
  const dirtLevel = { value: 0 };
  const mats = createVehicleMaterials(baseHex.value);

  const group = new THREE.Group();
  group.name = "excavator";
  addGroundShadow(group, 3.0, 4.8, mats);

  // Tracked undercarriage
  const wheels: THREE.Object3D[] = [];
  for (const sx of [-1, 1]) {
    const { pod, rollers } = buildTrackPod(2.9, 0.68, 0.5, mats);
    pod.position.set(sx * 0.98, 0.34, 0);
    group.add(pod);
    for (const roller of rollers) {
      roller.userData.radius = 0.34;
      wheels.push(roller);
    }
  }

  const slewRing = makeMesh(
    new THREE.CylinderGeometry(0.78, 0.84, 0.28, 16),
    mats.blackMetal,
    mats
  );
  slewRing.position.set(0, 0.72, 0);
  group.add(slewRing);

  // 360-degree rotating upper turret
  const turretPivot = new THREE.Group();
  turretPivot.name = "turretPivot";
  turretPivot.position.set(0, 0.86, 0);
  group.add(turretPivot);

  const deck = makeMesh(
    new THREE.BoxGeometry(1.92, 0.32, 2.25),
    mats.blackMetal,
    mats
  );
  deck.position.set(0, 0.16, -0.15);
  turretPivot.add(deck);

  // Rear engine housing & counterweight (-Z)
  const counterweight = makeMesh(
    new THREE.BoxGeometry(1.94, 0.82, 0.95),
    mats.paint,
    mats
  );
  counterweight.position.set(0, 0.68, -0.82);
  turretPivot.add(counterweight);

  const exhaust = buildExhaustStack(0.75, mats);
  exhaust.position.set(-0.62, 1.08, -0.78);
  turretPivot.add(exhaust);

  // Operator cab on left side of turret (+X in +Z-forward frame)
  const { cab, cabCameraAnchor, beacon } = buildCab(0.96, 1.24, 1.24, mats);
  cab.position.set(0.46, 0.32, 0.35);
  turretPivot.add(cab);

  const headlights = addHeadlights(turretPivot, mats, 0.56, 0.98, 0.56);

  // Joint 1: Main Boom (+Z)
  const boomPivot = new THREE.Group();
  boomPivot.name = "boomPivot";
  boomPivot.position.set(-0.22, 0.58, 0.45);
  turretPivot.add(boomPivot);

  const boomLower = makeMesh(
    new THREE.BoxGeometry(0.28, 0.34, 1.65),
    mats.paint,
    mats
  );
  boomLower.position.set(0, 0.62, 0.62);
  boomLower.rotation.x = -Math.PI * 0.28;
  boomPivot.add(boomLower);

  const boomUpper = makeMesh(
    new THREE.BoxGeometry(0.26, 0.3, 1.15),
    mats.paint,
    mats
  );
  boomUpper.position.set(0, 1.24, 1.56);
  boomUpper.rotation.x = 0.24;
  boomPivot.add(boomUpper);

  const { cylinder: boomCyl } = buildHydraulicCylinder(0.75, 0.55, 0.06, mats);
  boomCyl.position.set(0, 0.15, 0.25);
  boomCyl.rotation.x = Math.PI * 0.24;
  boomPivot.add(boomCyl);

  // Joint 2: Dipper Stick
  const stickPivot = new THREE.Group();
  stickPivot.name = "stickPivot";
  stickPivot.position.set(0, 1.1, 2.08);
  boomPivot.add(stickPivot);

  const stick = makeMesh(
    new THREE.BoxGeometry(0.22, 1.48, 0.24),
    mats.paint,
    mats
  );
  stick.position.set(0, -0.68, 0.08);
  stick.rotation.x = -0.14;
  stickPivot.add(stick);

  const { cylinder: stickCyl } = buildHydraulicCylinder(0.55, 0.45, 0.05, mats);
  stickCyl.position.set(0, 0.32, -0.24);
  stickCyl.rotation.x = Math.PI * 0.72;
  stickPivot.add(stickCyl);

  // Joint 3: Excavator Bucket
  const bucketPivot = new THREE.Group();
  bucketPivot.name = "bucketPivot";
  bucketPivot.position.set(0, -1.36, 0.18);
  stickPivot.add(bucketPivot);

  const bucketBody = makeMesh(
    new THREE.BoxGeometry(0.64, 0.48, 0.56),
    mats.blackMetal,
    mats
  );
  bucketBody.position.set(0, -0.14, 0.22);
  bucketPivot.add(bucketBody);

  const toothGeo = new THREE.ConeGeometry(0.05, 0.18, 6);
  toothGeo.rotateX(Math.PI / 2);
  for (let i = -1; i <= 1; i++) {
    const tooth = makeMesh(toothGeo, mats.steel, mats);
    tooth.position.set(i * 0.2, -0.32, 0.52);
    bucketPivot.add(tooth);
  }

  // Visible ore/dirt payload inside excavator bucket
  const payload = new THREE.Group();
  payload.name = "payload";
  const dirtMound = makeMesh(
    new THREE.DodecahedronGeometry(0.26, 0),
    mats.dirt,
    mats
  );
  dirtMound.position.set(0, -0.04, 0.28);
  payload.add(dirtMound);
  payload.visible = false;
  bucketPivot.add(payload);

  let elapsed = 0;
  let workPhase = 0;
  let triggerTimer = 0;

  return {
    id: "excavator",
    label: "Tonka Excavator",
    group,
    cabCameraAnchor,
    wheels,
    beacons: [beacon],
    headlights,
    parts: {
      turretPivot,
      boomPivot,
      stickPivot,
      bucketPivot,
      payload,
    },
    boundsRadius: 2.55,
    maxSpeed: 7.5,
    turnSpeed: 2.2,
    triggerWork: () => {
      triggerTimer = 0.85;
    },
    setWorkPhase: (phase: number) => {
      workPhase = THREE.MathUtils.clamp(phase, 0, 1);
    },
    updateAnimation: (dt: number, speed: number, state: VehicleActionState) => {
      elapsed += dt;
      animateWheelsAndBeacon(dt, speed, wheels, mats, elapsed, 0.55);

      const stepped = stepWorkPhase(workPhase, dt, state, triggerTimer);
      workPhase = stepped.phase;
      triggerTimer = stepped.triggerTimer;

      // Smooth 3-joint digging & turret swing cycle
      turretPivot.rotation.y = Math.sin(workPhase * Math.PI * 2) * 0.42;
      boomPivot.rotation.x = Math.sin(workPhase * Math.PI) * 0.34;
      stickPivot.rotation.x = -0.32 + Math.sin(workPhase * Math.PI * 1.4) * 0.48;
      bucketPivot.rotation.x = -0.25 + workPhase * 0.95;

      payload.visible = state.carryingLoad;
    },
    setPaintColor: (hex: number) => {
      baseHex.value = hex;
      applyPaintAndDirt(mats.paint, baseHex, dirtLevel);
    },
    setDirtLevel: (level: number) => {
      dirtLevel.value = THREE.MathUtils.clamp(level, 0, 1);
      applyPaintAndDirt(mats.paint, baseHex, dirtLevel);
    },
    dispose: () => disposeVehicleHierarchy(group, mats),
  };
}

export type EarthmoverVehicleId =
  | "front_loader"
  | "dump_truck"
  | "bulldozer"
  | "excavator";

/**
 * Factory for the 4 core articulated earthmover rigs.
 */
export function createEarthmoverRig(
  id: EarthmoverVehicleId,
  options: EarthmoverOptions = {}
): ArticulatedVehicleRig {
  switch (id) {
    case "front_loader":
      return createFrontLoaderRig(options);
    case "dump_truck":
      return createDumpTruckRig(options);
    case "bulldozer":
      return createBulldozerRig(options);
    case "excavator":
      return createExcavatorRig(options);
  }
}
