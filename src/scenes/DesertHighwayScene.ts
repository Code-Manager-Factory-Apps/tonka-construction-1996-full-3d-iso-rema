import * as THREE from "three";
import type {
  CameraMode,
  InputState,
  SceneController,
  SceneInitContext,
  VehicleActionState,
  VehicleId,
  VehicleRig,
} from "../types/game";
import { createExcavatorRig } from "../vehicles/earthmovers";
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
} from "../vehicles/vehiclePrimitives";

type DesertStage = 0 | 1 | 2 | 3;

interface BoulderTarget {
  id: number;
  mesh: THREE.Mesh;
  ring: THREE.Mesh;
  position: THREE.Vector3;
  cleared: boolean;
  flyVel: THREE.Vector3;
  flyTimer: number;
}

interface RoadSegmentTarget {
  id: number;
  z: number;
  roughMesh: THREE.Mesh;
  gradedMesh: THREE.Mesh;
  asphaltMesh: THREE.Mesh;
  stripeGroup: THREE.Group;
  ring: THREE.Mesh;
  graded: boolean;
  paved: boolean;
  rolled: boolean;
}

interface DesertParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface ArticulatedRoadRig extends VehicleRig {
  triggerWork: () => void;
  setWorkPhase: (phase: number) => void;
}

const STAGE_VEHICLES: VehicleId[] = [
  "excavator",
  "road_grader",
  "paver",
  "roller",
];

const SEGMENT_Z_POSITIONS = [16, 7, -2, -11, -20];

/**
 * Creates an articulated 3D Road Grader rig (+Z forward) with front steering axle,
 * long gooseneck frame, mid-mounted rotating/lowering moldboard blade, and rear tandem wheels.
 */
function createRoadGraderRig(): ArticulatedRoadRig {
  const mats = createVehicleMaterials(TONKA_COLORS.yellow);
  const group = new THREE.Group();
  group.name = "road_grader";
  addGroundShadow(group, 2.5, 5.4, mats);

  // Rear engine & tandem drive frame (-Z)
  const rearFrame = makeMesh(
    new THREE.BoxGeometry(1.42, 0.72, 1.9),
    mats.paint,
    mats
  );
  rearFrame.position.set(0, 1.05, -1.25);
  group.add(rearFrame);

  const rearGrille = makeMesh(
    new THREE.BoxGeometry(1.2, 0.56, 0.08),
    mats.charcoal,
    mats
  );
  rearGrille.position.set(0, 1.04, -2.22);
  group.add(rearGrille);

  const exhaust = buildExhaustStack(0.85, mats);
  exhaust.position.set(-0.44, 1.42, -1.55);
  group.add(exhaust);

  // Long arched gooseneck front frame (+Z)
  const gooseneck = makeMesh(
    new THREE.BoxGeometry(0.42, 0.32, 2.7),
    mats.blackMetal,
    mats
  );
  gooseneck.position.set(0, 1.28, 0.9);
  group.add(gooseneck);

  const frontAxleBeam = makeMesh(
    new THREE.BoxGeometry(1.85, 0.24, 0.28),
    mats.charcoal,
    mats
  );
  frontAxleBeam.position.set(0, 0.56, 2.1);
  group.add(frontAxleBeam);

  // 6 wheels: 2 front + 4 rear tandem
  const wheels: THREE.Object3D[] = [];
  const wheelCoords: Array<[number, number, "left" | "right", number]> = [
    [1.0, 2.1, "left", 0.54],
    [-1.0, 2.1, "right", 0.54],
    [0.98, -0.75, "left", 0.58],
    [-0.98, -0.75, "right", 0.58],
    [0.98, -1.85, "left", 0.58],
    [-0.98, -1.85, "right", 0.58],
  ];
  for (const [wx, wz, side, rad] of wheelCoords) {
    const w = buildWheel(rad, 0.36, mats, side);
    w.position.set(wx, rad, wz);
    group.add(w);
    wheels.push(w);
  }

  // Cab mounted ahead of rear engine
  const { cab, cabCameraAnchor, beacon } = buildCab(1.28, 1.22, 1.15, mats);
  cab.position.set(0, 1.42, -0.35);
  group.add(cab);

  const headlights = addHeadlights(group, mats, 0.85, 1.25, 2.18);

  // Mid-mounted turntable + moldboard grader blade
  const bladePivot = new THREE.Group();
  bladePivot.name = "bladePivot";
  bladePivot.position.set(0, 0.65, 0.72);
  group.add(bladePivot);

  const circleRing = makeMesh(
    new THREE.CylinderGeometry(0.55, 0.55, 0.14, 16),
    mats.charcoal,
    mats
  );
  circleRing.position.set(0, 0.28, 0);
  bladePivot.add(circleRing);

  const moldboard = makeMesh(
    new THREE.BoxGeometry(2.55, 0.48, 0.16),
    mats.steel,
    mats
  );
  moldboard.position.set(0, -0.14, 0);
  moldboard.rotation.y = 0.26;
  moldboard.rotation.x = 0.18;
  bladePivot.add(moldboard);

  const bladeEdge = makeMesh(
    new THREE.BoxGeometry(2.58, 0.1, 0.08),
    mats.paint,
    mats
  );
  bladeEdge.position.set(0, -0.36, 0.05);
  bladeEdge.rotation.y = 0.26;
  bladePivot.add(bladeEdge);

  const cylL = buildHydraulicCylinder(0.42, 0.36, 0.06, mats);
  cylL.cylinder.position.set(0.45, 0.92, 0.72);
  group.add(cylL.cylinder);
  const cylR = buildHydraulicCylinder(0.42, 0.36, 0.06, mats);
  cylR.cylinder.position.set(-0.45, 0.92, 0.72);
  group.add(cylR.cylinder);

  let workPhase = 0;
  let triggerTimer = 0;
  let elapsed = 0;

  return {
    id: "road_grader",
    label: "Road Grader",
    group,
    cabCameraAnchor,
    wheels,
    beacons: [beacon],
    headlights,
    parts: { bladePivot, moldboard, circleRing },
    boundsRadius: 2.7,
    maxSpeed: 10.5,
    turnSpeed: 2.1,
    triggerWork: () => {
      triggerTimer = 0.85;
    },
    setWorkPhase: (p: number) => {
      workPhase = THREE.MathUtils.clamp(p, 0, 1);
    },
    updateAnimation: (dt: number, speed: number, state: VehicleActionState) => {
      elapsed += dt;
      animateWheelsAndBeacon(dt, speed, wheels, mats, elapsed);
      const stepped = stepWorkPhase(workPhase, dt, state, triggerTimer);
      workPhase = stepped.phase;
      triggerTimer = stepped.triggerTimer;
      // Lower & angle blade when grading
      bladePivot.position.y = 0.65 - workPhase * 0.24;
      bladePivot.rotation.y = Math.sin(workPhase * Math.PI) * 0.22;
    },
    dispose: () => disposeVehicleHierarchy(group, mats),
  };
}

/**
 * Creates an articulated 3D Asphalt Paver rig (+Z forward) with tracked undercarriage,
 * front asphalt hopper, operator canopy, and rear vibrating screed bar.
 */
function createAsphaltPaverRig(): ArticulatedRoadRig {
  const mats = createVehicleMaterials(TONKA_COLORS.yellow);
  const group = new THREE.Group();
  group.name = "paver";
  addGroundShadow(group, 2.8, 4.4, mats);

  // Twin steel track pods
  const leftTrack = buildTrackPod(2.9, 0.62, 0.48, mats);
  leftTrack.pod.position.set(1.02, 0.32, 0);
  group.add(leftTrack.pod);

  const rightTrack = buildTrackPod(2.9, 0.62, 0.48, mats);
  rightTrack.pod.position.set(-1.02, 0.32, 0);
  group.add(rightTrack.pod);

  // Main deck chassis
  const deck = makeMesh(
    new THREE.BoxGeometry(1.85, 0.56, 2.7),
    mats.paint,
    mats
  );
  deck.position.set(0, 0.85, -0.1);
  group.add(deck);

  // Front open asphalt hopper (+Z)
  const hopperWallL = makeMesh(
    new THREE.BoxGeometry(0.16, 0.62, 1.35),
    mats.paint,
    mats
  );
  hopperWallL.position.set(0.92, 1.08, 1.05);
  hopperWallL.rotation.z = -0.22;
  group.add(hopperWallL);

  const hopperWallR = makeMesh(
    new THREE.BoxGeometry(0.16, 0.62, 1.35),
    mats.paint,
    mats
  );
  hopperWallR.position.set(-0.92, 1.08, 1.05);
  hopperWallR.rotation.z = 0.22;
  group.add(hopperWallR);

  const asphaltMat = new THREE.MeshStandardMaterial({
    color: 0x1b1d22,
    roughness: 0.72,
    metalness: 0.08,
  });
  const asphaltLoad = new THREE.Mesh(
    new THREE.BoxGeometry(1.48, 0.36, 1.18),
    asphaltMat
  );
  asphaltLoad.position.set(0, 1.02, 1.05);
  group.add(asphaltLoad);

  const { cab, cabCameraAnchor, beacon } = buildCab(1.32, 1.05, 1.05, mats);
  cab.position.set(0, 1.12, -0.42);
  group.add(cab);

  const exhaust = buildExhaustStack(0.75, mats);
  exhaust.position.set(0.62, 1.25, 0.05);
  group.add(exhaust);

  const headlights = addHeadlights(group, mats, 1.05, 1.25, 1.65);

  // Rear paving screed bar (-Z)
  const screed = new THREE.Group();
  screed.name = "screed";
  screed.position.set(0, 0.42, -1.65);
  group.add(screed);

  const screedPlate = makeMesh(
    new THREE.BoxGeometry(2.65, 0.34, 0.56),
    mats.charcoal,
    mats
  );
  screed.add(screedPlate);

  const screedStripe = makeMesh(
    new THREE.BoxGeometry(2.68, 0.1, 0.58),
    mats.paint,
    mats
  );
  screedStripe.position.set(0, 0.16, 0);
  screed.add(screedStripe);

  let workPhase = 0;
  let triggerTimer = 0;
  let elapsed = 0;

  return {
    id: "paver",
    label: "Asphalt Paver",
    group,
    cabCameraAnchor,
    wheels: [],
    beacons: [beacon],
    headlights,
    parts: { screed, asphaltLoad },
    boundsRadius: 2.5,
    maxSpeed: 8.8,
    turnSpeed: 2.0,
    triggerWork: () => {
      triggerTimer = 0.85;
    },
    setWorkPhase: (p: number) => {
      workPhase = THREE.MathUtils.clamp(p, 0, 1);
    },
    updateAnimation: (dt: number, speed: number, state: VehicleActionState) => {
      elapsed += dt;
      animateWheelsAndBeacon(dt, speed, [], mats, elapsed);
      const stepped = stepWorkPhase(workPhase, dt, state, triggerTimer);
      workPhase = stepped.phase;
      triggerTimer = stepped.triggerTimer;
      screed.position.y =
        0.42 -
        workPhase * 0.18 +
        (state.working || triggerTimer > 0 ? Math.sin(elapsed * 40) * 0.025 : 0);
    },
    dispose: () => {
      asphaltMat.dispose();
      disposeVehicleHierarchy(group, mats);
    },
  };
}

/**
 * Creates an articulated 3D Steel Drum Roller rig (+Z forward) with massive
 * rotating front steel drum, articulated center pivot, and rear treaded tires.
 */
function createSteelRollerRig(): ArticulatedRoadRig {
  const mats = createVehicleMaterials(TONKA_COLORS.yellow);
  const group = new THREE.Group();
  group.name = "roller";
  addGroundShadow(group, 2.6, 4.3, mats);

  // Rear tractor chassis (-Z)
  const rearBody = makeMesh(
    new THREE.BoxGeometry(1.52, 0.85, 1.85),
    mats.paint,
    mats
  );
  rearBody.position.set(0, 1.05, -0.95);
  group.add(rearBody);

  const exhaust = buildExhaustStack(0.75, mats);
  exhaust.position.set(-0.48, 1.5, -1.4);
  group.add(exhaust);

  // Rear chunky drive tires
  const wheels: THREE.Object3D[] = [];
  for (const [wx, side] of [
    [0.98, "left"],
    [-0.98, "right"],
  ] as const) {
    const w = buildWheel(0.62, 0.46, mats, side);
    w.position.set(wx, 0.62, -1.05);
    group.add(w);
    wheels.push(w);
  }

  const { cab, cabCameraAnchor, beacon } = buildCab(1.36, 1.24, 1.12, mats);
  cab.position.set(0, 1.46, -0.62);
  group.add(cab);

  const headlights = addHeadlights(group, mats, 1.0, 1.38, 0.05);

  // Front yoke & massive steel drum (+Z)
  const frontYoke = new THREE.Group();
  frontYoke.position.set(0, 0.72, 1.25);
  group.add(frontYoke);

  const yokeBar = makeMesh(
    new THREE.BoxGeometry(2.38, 0.24, 0.36),
    mats.paint,
    mats
  );
  yokeBar.position.set(0, 0.45, -0.25);
  frontYoke.add(yokeBar);

  for (const sx of [-1.14, 1.14]) {
    const arm = makeMesh(
      new THREE.BoxGeometry(0.16, 0.65, 0.42),
      mats.paint,
      mats
    );
    arm.position.set(sx, 0.16, -0.08);
    frontYoke.add(arm);
  }

  const drum = makeMesh(
    new THREE.CylinderGeometry(0.72, 0.72, 2.08, 24),
    mats.chrome,
    mats
  );
  drum.rotation.z = Math.PI / 2;
  frontYoke.add(drum);
  wheels.push(drum);

  let workPhase = 0;
  let triggerTimer = 0;
  let elapsed = 0;

  return {
    id: "roller",
    label: "Steel Drum Roller",
    group,
    cabCameraAnchor,
    wheels,
    beacons: [beacon],
    headlights,
    parts: { drum, frontYoke },
    boundsRadius: 2.4,
    maxSpeed: 9.2,
    turnSpeed: 2.2,
    triggerWork: () => {
      triggerTimer = 0.85;
    },
    setWorkPhase: (p: number) => {
      workPhase = THREE.MathUtils.clamp(p, 0, 1);
    },
    updateAnimation: (dt: number, speed: number, state: VehicleActionState) => {
      elapsed += dt;
      animateWheelsAndBeacon(dt, speed, wheels, mats, elapsed);
      const stepped = stepWorkPhase(workPhase, dt, state, triggerTimer);
      workPhase = stepped.phase;
      triggerTimer = stepped.triggerTimer;
      // Drum vibration during compaction
      drum.position.y =
        state.working || triggerTimer > 0 ? Math.sin(elapsed * 55) * 0.03 : 0;
    },
    dispose: () => disposeVehicleHierarchy(group, mats),
  };
}

/**
 * Desert Highway (module03):
 * Sunlit desert mesa and rock canyon tunnel with 4 progressive truck stages:
 * 0. Excavator clears rockfall boulders blocking the canyon tunnel (THUDSTON)
 * 1. Road Grader smooths the dusty roadbed (BLADE)
 * 2. Asphalt Paver lays fresh dark highway ribbon
 * 3. Steel Drum Roller compacts the finished striped highway -> Master Road Builder (module63).
 */
export class DesertHighwayScene implements SceneController {
  public readonly id = "desert" as const;
  public readonly moduleNumber = 3;

  private ctx: SceneInitContext | null = null;
  private root = new THREE.Group();
  private disposables: Array<{ dispose: () => void }> = [];

  private vehicles = new Map<VehicleId, VehicleRig>();
  private activeVehicleId: VehicleId = "excavator";
  private vehiclePos = new THREE.Vector3(0, 0, 19);
  private vehicleYaw = Math.PI; // Facing -Z toward the canyon tunnel
  private vehicleSpeed = 0;

  private stage: DesertStage = 0;
  private siteCompleted = false;
  private boulders: BoulderTarget[] = [];
  private roadSegments: RoadSegmentTarget[] = [];
  private particles: DesertParticle[] = [];
  private groundPickMeshes: THREE.Object3D[] = [];
  private waypointMarker: THREE.Mesh | null = null;
  private activeWaypoint: THREE.Vector3 | null = null;

  private cameraMode: CameraMode = "chase";
  private orbitYawOffset = 0;
  private orbitPitchOffset = 0.25;
  private zoomDistance = 12.5;
  private camPos = new THREE.Vector3(0, 8, 30);
  private camLook = new THREE.Vector3(0, 1.5, 10);

  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private elapsed = 0;
  private workCooldown = 0;

  private boundPointerDown: ((e: PointerEvent) => void) | null = null;
  private boundPointerMove: ((e: PointerEvent) => void) | null = null;
  private boundPointerUp: (() => void) | null = null;
  private boundWheel: ((e: WheelEvent) => void) | null = null;

  public mount(ctx: SceneInitContext): void {
    this.ctx = ctx;
    this.root = new THREE.Group();
    this.root.name = "desert_highway_root";
    ctx.scene.add(this.root);

    ctx.scene.background = new THREE.Color(0x8fd0f5);
    ctx.scene.fog = new THREE.FogExp2(0xe9c99c, 0.006);

    const saved = ctx.profile.sites.desert;
    this.siteCompleted = Boolean(saved?.completed);
    this.stage = this.siteCompleted
      ? 3
      : (THREE.MathUtils.clamp(saved?.stageIndex ?? 0, 0, 3) as DesertStage);

    this.buildLighting();
    this.buildDesertTerrainAndMesas();
    this.buildCanyonTunnel();
    this.buildRoadSegments();
    this.buildRockfallBoulders();
    this.buildWaypointMarker();
    this.buildVehicles();

    this.switchVehicle(STAGE_VEHICLES[this.stage] ?? "excavator", false);
    this.bindInputListeners(ctx.renderer.domElement);
    this.syncCameraImmediate();

    ctx.onPlayAmbient("AMBNT3");
    this.publishHud();
  }

  public update(dt: number, input: InputState): void {
    const clampedDt = Math.min(dt, 0.05);
    this.elapsed += clampedDt;
    if (this.workCooldown > 0) this.workCooldown = Math.max(0, this.workCooldown - clampedDt);

    if (input.cameraToggleJustPressed) {
      const next: CameraMode =
        this.cameraMode === "chase"
          ? "overview"
          : this.cameraMode === "overview"
            ? "cab"
            : "chase";
      this.onCameraModeChange(next);
    }

    if (input.hornJustPressed && this.ctx) {
      this.ctx.onPlaySfx("HORN");
    }

    if (input.waypoint) {
      this.activeWaypoint = new THREE.Vector3(
        input.waypoint.x,
        0,
        input.waypoint.z
      );
    }

    const activeRig = this.vehicles.get(this.activeVehicleId);
    if (activeRig) {
      this.updateVehicleDriving(clampedDt, input, activeRig);

      const actionState: VehicleActionState = {
        working: input.work || this.workCooldown > 0.35,
        workProgress: 0,
        carryingLoad: false,
      };
      activeRig.updateAnimation(clampedDt, this.vehicleSpeed, actionState);

      if (input.workJustPressed || (input.work && this.workCooldown <= 0)) {
        this.handleWorkAction(activeRig);
      }
    }

    this.updateBouldersAndTargets(clampedDt);
    this.updateParticles(clampedDt);
    this.updateCamera(clampedDt);
  }

  public onPointerDown(
    ndcX: number,
    ndcY: number,
    raycaster: THREE.Raycaster
  ): void {
    if (!this.ctx) return;
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.ctx.camera);

    // Check interactive targets first
    const boulderMeshes = this.boulders
      .filter((b) => !b.cleared)
      .map((b) => b.mesh);
    if (boulderMeshes.length > 0 && this.stage === 0) {
      const hits = raycaster.intersectObjects(boulderMeshes, false);
      if (hits.length > 0 && hits[0]) {
        const p = hits[0].point;
        this.activeWaypoint = new THREE.Vector3(p.x, 0, p.z + 3.0);
        this.ctx.onPlaySfx("BTNCLIK1");
        return;
      }
    }

    const groundHits = raycaster.intersectObjects(this.groundPickMeshes, false);
    if (groundHits.length > 0 && groundHits[0]) {
      const pt = groundHits[0].point;
      this.activeWaypoint = new THREE.Vector3(
        THREE.MathUtils.clamp(pt.x, -26, 26),
        0,
        THREE.MathUtils.clamp(pt.z, -28, 28)
      );
      this.ctx.onPlaySfx("BTNCLIK1");
    }
  }

  public onVehicleSelect(vehicleId: VehicleId): void {
    if (this.vehicles.has(vehicleId)) {
      this.switchVehicle(vehicleId, true);
    }
  }

  public onCameraModeChange(mode: CameraMode): void {
    this.cameraMode = mode;
    this.ctx?.onPlaySfx("BTNCLIK2");
    this.publishHud();
  }

  public dispose(): void {
    const dom = this.ctx?.renderer.domElement;
    if (dom) {
      if (this.boundPointerDown)
        dom.removeEventListener("pointerdown", this.boundPointerDown);
      if (this.boundPointerMove)
        dom.removeEventListener("pointermove", this.boundPointerMove);
      if (this.boundPointerUp)
        dom.removeEventListener("pointerup", this.boundPointerUp);
      if (this.boundWheel) dom.removeEventListener("wheel", this.boundWheel);
    }

    for (const v of this.vehicles.values()) {
      v.dispose();
    }
    this.vehicles.clear();

    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables = [];

    this.root.removeFromParent();
    this.ctx = null;
  }

  private buildLighting(): void {
    if (!this.ctx) return;
    const hemi = new THREE.HemisphereLight(0xfff1d6, 0xb8743d, 0.95);
    this.root.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff2d2, 1.85);
    sun.position.set(28, 42, 22);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 110;
    const d = 38;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    this.root.add(sun);
  }

  private buildDesertTerrainAndMesas(): void {
    // Sunlit sandy desert floor
    const groundGeo = new THREE.PlaneGeometry(140, 140);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0xdfb174,
      roughness: 0.92,
      metalness: 0.02,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.root.add(ground);
    this.groundPickMeshes.push(ground);
    this.disposables.push(groundGeo, groundMat);

    // Dusty highway corridor shoulders
    const shoulderGeo = new THREE.PlaneGeometry(11.5, 62);
    const shoulderMat = new THREE.MeshStandardMaterial({
      color: 0xc99658,
      roughness: 0.95,
    });
    const shoulder = new THREE.Mesh(shoulderGeo, shoulderMat);
    shoulder.rotation.x = -Math.PI / 2;
    shoulder.position.set(0, 0.015, -4);
    shoulder.receiveShadow = true;
    this.root.add(shoulder);
    this.groundPickMeshes.push(shoulder);
    this.disposables.push(shoulderGeo, shoulderMat);

    // Terraced red-rock desert mesas
    const mesaMat = new THREE.MeshStandardMaterial({
      color: 0xb95c34,
      roughness: 0.88,
      metalness: 0.04,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xd17947,
      roughness: 0.84,
    });
    this.disposables.push(mesaMat, capMat);

    const mesaSpecs: Array<[number, number, number, number]> = [
      [-26, -12, 12, 9],
      [27, -14, 14, 11],
      [-32, 14, 10, 7],
      [30, 16, 11, 6.5],
      [-18, -36, 16, 13],
      [18, -36, 16, 13],
    ];
    for (const [mx, mz, mr, mh] of mesaSpecs) {
      const baseGeo = new THREE.CylinderGeometry(mr * 0.72, mr, mh, 7);
      const base = new THREE.Mesh(baseGeo, mesaMat);
      base.position.set(mx, mh * 0.5, mz);
      base.castShadow = true;
      base.receiveShadow = true;
      this.root.add(base);

      const capGeo = new THREE.CylinderGeometry(mr * 0.62, mr * 0.72, 1.4, 7);
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(mx, mh + 0.7, mz);
      cap.castShadow = true;
      this.root.add(cap);
      this.disposables.push(baseGeo, capGeo);
    }

    // Saguaro cacti & orange construction cones
    const cactusMat = new THREE.MeshStandardMaterial({
      color: 0x3b7a44,
      roughness: 0.8,
    });
    const coneMat = new THREE.MeshStandardMaterial({
      color: 0xf46816,
      roughness: 0.5,
    });
    this.disposables.push(cactusMat, coneMat);

    const cactusCoords: Array<[number, number, number]> = [
      [-12, 18, 1.1],
      [13, 12, 0.95],
      [-14, -4, 1.2],
      [14, -8, 1.0],
      [-10, 4, 0.85],
    ];
    for (const [cx, cz, scale] of cactusCoords) {
      const trunkGeo = new THREE.CylinderGeometry(0.28 * scale, 0.32 * scale, 3.2 * scale, 8);
      const trunk = new THREE.Mesh(trunkGeo, cactusMat);
      trunk.position.set(cx, 1.6 * scale, cz);
      trunk.castShadow = true;
      this.root.add(trunk);

      const armGeo = new THREE.CylinderGeometry(0.18 * scale, 0.2 * scale, 1.2 * scale, 8);
      const arm = new THREE.Mesh(armGeo, cactusMat);
      arm.position.set(cx + 0.45 * scale, 2.0 * scale, cz);
      arm.rotation.z = -0.35;
      this.root.add(arm);
      this.disposables.push(trunkGeo, armGeo);
    }

    const coneGeo = new THREE.ConeGeometry(0.32, 0.85, 8);
    this.disposables.push(coneGeo);
    for (const cz of [20, 10, 0, -10]) {
      for (const cx of [-5.2, 5.2]) {
        const cone = new THREE.Mesh(coneGeo, coneMat);
        cone.position.set(cx, 0.42, cz);
        cone.castShadow = true;
        this.root.add(cone);
      }
    }
  }

  private buildCanyonTunnel(): void {
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xa4512e,
      roughness: 0.9,
    });
    const darkInteriorMat = new THREE.MeshStandardMaterial({
      color: 0x261d19,
      roughness: 0.95,
    });
    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0xffc13b,
      emissive: 0xff9d00,
      emissiveIntensity: 1.4,
    });
    this.disposables.push(rockMat, darkInteriorMat, lanternMat);

    const tunnelGroup = new THREE.Group();
    tunnelGroup.position.set(0, 0, -24);
    this.root.add(tunnelGroup);

    // Canyon rock walls flanking the tunnel
    const wallGeo = new THREE.BoxGeometry(10, 11, 16);
    const leftWall = new THREE.Mesh(wallGeo, rockMat);
    leftWall.position.set(-9.5, 5.5, 0);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    tunnelGroup.add(leftWall);

    const rightWall = new THREE.Mesh(wallGeo, rockMat);
    rightWall.position.set(9.5, 5.5, 0);
    rightWall.castShadow = true;
    rightWall.receiveShadow = true;
    tunnelGroup.add(rightWall);

    // Tunnel roof arch
    const roofGeo = new THREE.BoxGeometry(28, 5.5, 16);
    const roof = new THREE.Mesh(roofGeo, rockMat);
    roof.position.set(0, 8.8, 0);
    roof.castShadow = true;
    tunnelGroup.add(roof);

    // Dark tunnel interior lining
    const liningGeo = new THREE.BoxGeometry(9.2, 6.2, 15.8);
    const lining = new THREE.Mesh(liningGeo, darkInteriorMat);
    lining.position.set(0, 3.2, 0);
    tunnelGroup.add(lining);

    // Glowing yellow warning lanterns at tunnel mouth
    const lanternGeo = new THREE.SphereGeometry(0.32, 10, 10);
    for (const lx of [-4.6, 4.6]) {
      const lantern = new THREE.Mesh(lanternGeo, lanternMat);
      lantern.position.set(lx, 4.8, 8.1);
      tunnelGroup.add(lantern);
    }

    this.disposables.push(wallGeo, roofGeo, liningGeo, lanternGeo);
  }

  private buildRoadSegments(): void {
    const roughMat = new THREE.MeshStandardMaterial({
      color: 0xb78048,
      roughness: 0.96,
    });
    const gradedMat = new THREE.MeshStandardMaterial({
      color: 0x9b866d,
      roughness: 0.88,
    });
    const asphaltMat = new THREE.MeshStandardMaterial({
      color: 0x25282e,
      roughness: 0.65,
      metalness: 0.08,
    });
    const yellowLineMat = new THREE.MeshStandardMaterial({
      color: 0xf6c416,
      roughness: 0.4,
    });
    const whiteLineMat = new THREE.MeshStandardMaterial({
      color: 0xf2f4f7,
      roughness: 0.45,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffd22e,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    this.disposables.push(
      roughMat,
      gradedMat,
      asphaltMat,
      yellowLineMat,
      whiteLineMat,
      ringMat
    );

    const roughGeo = new THREE.BoxGeometry(7.2, 0.45, 8.2);
    const gradedGeo = new THREE.BoxGeometry(7.6, 0.14, 8.8);
    const asphaltGeo = new THREE.BoxGeometry(7.2, 0.18, 8.9);
    const dashGeo = new THREE.BoxGeometry(0.28, 0.03, 2.4);
    const edgeGeo = new THREE.BoxGeometry(0.18, 0.03, 8.8);
    const ringGeo = new THREE.RingGeometry(2.1, 2.5, 28);
    this.disposables.push(
      roughGeo,
      gradedGeo,
      asphaltGeo,
      dashGeo,
      edgeGeo,
      ringGeo
    );

    this.roadSegments = SEGMENT_Z_POSITIONS.map((z, idx) => {
      const graded = this.siteCompleted || this.stage > 1;
      const paved = this.siteCompleted || this.stage > 2;
      const rolled = this.siteCompleted;

      const roughMesh = new THREE.Mesh(roughGeo, roughMat);
      roughMesh.position.set(0, 0.22, z);
      roughMesh.visible = !graded;
      roughMesh.receiveShadow = true;
      this.root.add(roughMesh);

      const gradedMesh = new THREE.Mesh(gradedGeo, gradedMat);
      gradedMesh.position.set(0, 0.07, z);
      gradedMesh.visible = graded && !paved;
      gradedMesh.receiveShadow = true;
      this.root.add(gradedMesh);

      const asphaltMesh = new THREE.Mesh(asphaltGeo, asphaltMat);
      asphaltMesh.position.set(0, 0.1, z);
      asphaltMesh.visible = paved;
      asphaltMesh.receiveShadow = true;
      this.root.add(asphaltMesh);

      const stripeGroup = new THREE.Group();
      stripeGroup.position.set(0, 0.2, z);
      stripeGroup.visible = rolled;
      const centerDash1 = new THREE.Mesh(dashGeo, yellowLineMat);
      centerDash1.position.set(0, 0, -2.1);
      const centerDash2 = new THREE.Mesh(dashGeo, yellowLineMat);
      centerDash2.position.set(0, 0, 2.1);
      const leftEdge = new THREE.Mesh(edgeGeo, whiteLineMat);
      leftEdge.position.set(-3.2, 0, 0);
      const rightEdge = new THREE.Mesh(edgeGeo, whiteLineMat);
      rightEdge.position.set(3.2, 0, 0);
      stripeGroup.add(centerDash1, centerDash2, leftEdge, rightEdge);
      this.root.add(stripeGroup);

      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, 0.28, z);
      ring.visible = false;
      this.root.add(ring);

      return {
        id: idx,
        z,
        roughMesh,
        gradedMesh,
        asphaltMesh,
        stripeGroup,
        ring,
        graded,
        paved,
        rolled,
      };
    });
  }

  private buildRockfallBoulders(): void {
    const boulderGeo = new THREE.DodecahedronGeometry(1.45, 0);
    const boulderMat = new THREE.MeshStandardMaterial({
      color: 0x994a2b,
      roughness: 0.9,
      flatShading: true,
    });
    const ringGeo = new THREE.RingGeometry(1.7, 2.15, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffb800,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });
    this.disposables.push(boulderGeo, boulderMat, ringGeo, ringMat);

    const coords: Array<[number, number]> = [
      [-2.2, -14.5],
      [0.2, -15.6],
      [2.4, -14.2],
      [-1.1, -16.8],
      [1.5, -17.0],
    ];

    const alreadyCleared = this.siteCompleted || this.stage > 0;
    this.boulders = coords.map(([bx, bz], idx) => {
      const mesh = new THREE.Mesh(boulderGeo, boulderMat);
      mesh.position.set(bx, 1.15, bz);
      mesh.rotation.set(idx * 0.7, idx * 1.1, 0.3);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.visible = !alreadyCleared;
      this.root.add(mesh);

      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(bx, 0.08, bz);
      ring.visible = !alreadyCleared;
      this.root.add(ring);

      return {
        id: idx,
        mesh,
        ring,
        position: new THREE.Vector3(bx, 1.15, bz),
        cleared: alreadyCleared,
        flyVel: new THREE.Vector3(),
        flyTimer: 0,
      };
    });
  }

  private buildWaypointMarker(): void {
    const geo = new THREE.RingGeometry(0.75, 1.15, 24);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffd22e,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    this.waypointMarker = new THREE.Mesh(geo, mat);
    this.waypointMarker.rotation.x = -Math.PI / 2;
    this.waypointMarker.position.y = 0.08;
    this.waypointMarker.visible = false;
    this.root.add(this.waypointMarker);
    this.disposables.push(geo, mat);
  }

  private buildVehicles(): void {
    const exc = createExcavatorRig();
    const grader = createRoadGraderRig();
    const paver = createAsphaltPaverRig();
    const roller = createSteelRollerRig();

    for (const rig of [exc, grader, paver, roller]) {
      rig.group.visible = false;
      this.root.add(rig.group);
      this.vehicles.set(rig.id, rig);
    }
  }

  private switchVehicle(vehicleId: VehicleId, playSfx: boolean): void {
    const prev = this.vehicles.get(this.activeVehicleId);
    if (prev) prev.group.visible = false;

    this.activeVehicleId = vehicleId;
    const next = this.vehicles.get(vehicleId);
    if (next) {
      next.group.visible = true;
      next.group.position.copy(this.vehiclePos);
      next.group.rotation.y = this.vehicleYaw;
    }

    if (playSfx) {
      this.ctx?.onPlaySfx("DRIVEON1");
    }
    this.publishHud();
  }

  private updateVehicleDriving(
    dt: number,
    input: InputState,
    rig: VehicleRig
  ): void {
    let forwardInput = input.forward;
    let turnInput = input.turn;

    // Click/tap-to-drive waypoint steering
    if (Math.abs(forwardInput) > 0.05 || Math.abs(turnInput) > 0.05) {
      this.activeWaypoint = null;
    } else if (this.activeWaypoint) {
      const dx = this.activeWaypoint.x - this.vehiclePos.x;
      const dz = this.activeWaypoint.z - this.vehiclePos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.2) {
        this.activeWaypoint = null;
      } else {
        const desiredYaw = Math.atan2(dx, dz);
        let diff = desiredYaw - this.vehicleYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        turnInput = THREE.MathUtils.clamp(diff * 2.2, -1, 1);
        forwardInput = Math.abs(diff) < 1.1 ? 0.9 : 0.35;
      }
    }

    if (this.waypointMarker) {
      this.waypointMarker.visible = this.activeWaypoint !== null;
      if (this.activeWaypoint) {
        this.waypointMarker.position.set(
          this.activeWaypoint.x,
          0.08,
          this.activeWaypoint.z
        );
        const pulse = 1 + Math.sin(this.elapsed * 5) * 0.14;
        this.waypointMarker.scale.set(pulse, pulse, 1);
      }
    }

    // Non-inverted steering (+turn = left / +yaw)
    const targetSpeed = forwardInput * rig.maxSpeed;
    const accel = 1 - Math.exp(-6.5 * dt);
    this.vehicleSpeed += (targetSpeed - this.vehicleSpeed) * accel;

    const steerSign = this.vehicleSpeed < -0.2 ? -1 : 1;
    this.vehicleYaw += turnInput * steerSign * rig.turnSpeed * dt;

    const fwdX = Math.sin(this.vehicleYaw);
    const fwdZ = Math.cos(this.vehicleYaw);

    this.vehiclePos.x = THREE.MathUtils.clamp(
      this.vehiclePos.x + fwdX * this.vehicleSpeed * dt,
      -26,
      26
    );
    this.vehiclePos.z = THREE.MathUtils.clamp(
      this.vehiclePos.z + fwdZ * this.vehicleSpeed * dt,
      -27,
      27
    );

    rig.group.position.copy(this.vehiclePos);
    rig.group.rotation.y = this.vehicleYaw;
  }

  private handleWorkAction(rig: VehicleRig): void {
    if (!this.ctx || this.workCooldown > 0) return;

    const articulated = rig as ArticulatedRoadRig;
    if (typeof articulated.triggerWork === "function") {
      articulated.triggerWork();
    }
    this.workCooldown = 0.55;

    if (this.stage === 0 && this.activeVehicleId === "excavator") {
      // Clear nearest rockfall boulder within 6.2m
      const target = this.boulders.find(
        (b) => !b.cleared && b.position.distanceTo(this.vehiclePos) < 6.5
      );
      if (target) {
        target.cleared = true;
        target.ring.visible = false;
        target.flyVel.set((Math.random() - 0.5) * 8, 9, 6);
        target.flyTimer = 0.9;
        this.spawnParticles(target.position, 0xa85634, 14);
        this.ctx.onPlaySfx("THUDSTON");
        this.checkStageCompletion();
      } else {
        this.ctx.onPlaySfx("THUDMTL");
      }
      return;
    }

    if (this.stage === 1 && this.activeVehicleId === "road_grader") {
      const seg = this.roadSegments.find(
        (s) =>
          !s.graded &&
          Math.abs(this.vehiclePos.x) < 5.5 &&
          Math.abs(this.vehiclePos.z - s.z) < 5.2
      );
      if (seg) {
        seg.graded = true;
        seg.roughMesh.visible = false;
        seg.gradedMesh.visible = true;
        seg.ring.visible = false;
        this.spawnParticles(
          new THREE.Vector3(0, 0.35, seg.z),
          0xd29c5a,
          12
        );
        this.ctx.onPlaySfx("BLADE");
        this.checkStageCompletion();
      } else {
        this.ctx.onPlaySfx("BLADE");
      }
      return;
    }

    if (this.stage === 2 && this.activeVehicleId === "paver") {
      const seg = this.roadSegments.find(
        (s) =>
          !s.paved &&
          Math.abs(this.vehiclePos.x) < 5.5 &&
          Math.abs(this.vehiclePos.z - s.z) < 5.2
      );
      if (seg) {
        seg.paved = true;
        seg.gradedMesh.visible = false;
        seg.asphaltMesh.visible = true;
        seg.ring.visible = false;
        this.spawnParticles(
          new THREE.Vector3(0, 0.4, seg.z),
          0x4c525c,
          12
        );
        this.ctx.onPlaySfx("CEMENT");
        this.checkStageCompletion();
      } else {
        this.ctx.onPlaySfx("CEMENT");
      }
      return;
    }

    if (this.stage === 3 && this.activeVehicleId === "roller") {
      const seg = this.roadSegments.find(
        (s) =>
          !s.rolled &&
          Math.abs(this.vehiclePos.x) < 5.5 &&
          Math.abs(this.vehiclePos.z - s.z) < 5.2
      );
      if (seg) {
        seg.rolled = true;
        seg.stripeGroup.visible = true;
        seg.ring.visible = false;
        this.spawnParticles(
          new THREE.Vector3(0, 0.3, seg.z),
          0xf6c416,
          10
        );
        this.ctx.onPlaySfx("THUDMTL");
        this.checkStageCompletion();
      } else {
        this.ctx.onPlaySfx("THUDMTL");
      }
    }
  }

  private checkStageCompletion(): void {
    if (!this.ctx) return;

    if (this.stage === 0 && this.boulders.every((b) => b.cleared)) {
      this.stage = 1;
      this.saveProgress(1, false);
      this.switchVehicle("road_grader", true);
      return;
    }
    if (this.stage === 1 && this.roadSegments.every((s) => s.graded)) {
      this.stage = 2;
      this.saveProgress(2, false);
      this.switchVehicle("paver", true);
      return;
    }
    if (this.stage === 2 && this.roadSegments.every((s) => s.paved)) {
      this.stage = 3;
      this.saveProgress(3, false);
      this.switchVehicle("roller", true);
      return;
    }
    if (
      this.stage === 3 &&
      this.roadSegments.every((s) => s.rolled) &&
      !this.siteCompleted
    ) {
      this.siteCompleted = true;
      this.saveProgress(4, true);
      this.ctx.onPlaySfx("HORN");
      this.ctx.onPlaySfx("TIMECLOK");
      this.ctx.onUnlockCertificate("master_road_builder");
      this.publishHud();
    } else {
      this.publishHud();
    }
  }

  private saveProgress(stageIdx: number, completed: boolean): void {
    this.ctx?.onSiteProgress("desert", (prev) => ({
      ...prev,
      completed: prev.completed || completed,
      stageIndex: Math.max(prev.stageIndex, stageIdx),
      totalStages: 4,
      score: Math.max(prev.score, stageIdx * 250),
      completedAt:
        completed && !prev.completedAt
          ? new Date().toISOString()
          : prev.completedAt,
    }));
  }

  private updateBouldersAndTargets(dt: number): void {
    for (const b of this.boulders) {
      if (b.flyTimer > 0) {
        b.flyTimer = Math.max(0, b.flyTimer - dt);
        b.flyVel.y -= 18 * dt;
        b.mesh.position.addScaledVector(b.flyVel, dt);
        b.mesh.rotation.x += dt * 5;
        b.mesh.rotation.z += dt * 4;
        if (b.flyTimer === 0) {
          b.mesh.visible = false;
        }
      } else if (!b.cleared) {
        const pulse = 1 + Math.sin(this.elapsed * 4 + b.id) * 0.12;
        b.ring.scale.set(pulse, pulse, 1);
        b.ring.visible = this.stage === 0;
      }
    }

    for (const seg of this.roadSegments) {
      const needsWork =
        (this.stage === 1 && !seg.graded) ||
        (this.stage === 2 && !seg.paved) ||
        (this.stage === 3 && !seg.rolled);
      seg.ring.visible = needsWork;
      if (needsWork) {
        const pulse = 1 + Math.sin(this.elapsed * 3.8 + seg.id) * 0.1;
        seg.ring.scale.set(pulse, pulse, 1);
      }
    }
  }

  private spawnParticles(
    origin: THREE.Vector3,
    colorHex: number,
    count: number
  ): void {
    const geo = new THREE.DodecahedronGeometry(0.18, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.85,
    });
    this.disposables.push(geo, mat);

    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      this.root.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 6,
          2.5 + Math.random() * 4.5,
          (Math.random() - 0.5) * 6
        ),
        life: 0.75,
        maxLife: 0.75,
      });
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      if (!p) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.removeFromParent();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= 12 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const s = p.life / p.maxLife;
      p.mesh.scale.setScalar(s);
    }
  }

  private updateCamera(dt: number): void {
    if (!this.ctx) return;
    const damp = 1 - Math.exp(-7.5 * dt);
    const rig = this.vehicles.get(this.activeVehicleId);

    if (this.cameraMode === "cab" && rig) {
      const worldPos = new THREE.Vector3();
      rig.cabCameraAnchor.getWorldPosition(worldPos);
      const fwd = new THREE.Vector3(
        Math.sin(this.vehicleYaw),
        0,
        Math.cos(this.vehicleYaw)
      );
      const lookTarget = worldPos.clone().addScaledVector(fwd, 10);
      this.camPos.lerp(worldPos, damp * 1.4);
      this.camLook.lerp(lookTarget, damp * 1.4);
    } else if (this.cameraMode === "overview") {
      const goalPos = new THREE.Vector3(
        Math.sin(this.orbitYawOffset + 0.6) * 38,
        24,
        Math.cos(this.orbitYawOffset + 0.6) * 38
      );
      const goalLook = new THREE.Vector3(0, 1, -4);
      this.camPos.lerp(goalPos, damp);
      this.camLook.lerp(goalLook, damp);
    } else {
      const totalYaw = this.vehicleYaw + this.orbitYawOffset;
      const dist = this.zoomDistance;
      const horiz = Math.cos(this.orbitPitchOffset) * dist;
      const vert = Math.sin(this.orbitPitchOffset) * dist + 2.4;
      const goalPos = new THREE.Vector3(
        this.vehiclePos.x - Math.sin(totalYaw) * horiz,
        this.vehiclePos.y + vert,
        this.vehiclePos.z - Math.cos(totalYaw) * horiz
      );
      const goalLook = new THREE.Vector3(
        this.vehiclePos.x + Math.sin(this.vehicleYaw) * 3.5,
        this.vehiclePos.y + 1.5,
        this.vehiclePos.z + Math.cos(this.vehicleYaw) * 3.5
      );
      this.camPos.lerp(goalPos, damp);
      this.camLook.lerp(goalLook, damp);
    }

    this.ctx.camera.position.copy(this.camPos);
    this.ctx.camera.lookAt(this.camLook);
  }

  private syncCameraImmediate(): void {
    if (!this.ctx) return;
    this.camPos.set(0, 8, 30);
    this.camLook.set(0, 1.5, 8);
    this.ctx.camera.position.copy(this.camPos);
    this.ctx.camera.lookAt(this.camLook);
  }

  private bindInputListeners(dom: HTMLElement): void {
    this.boundPointerDown = (e: PointerEvent) => {
      this.isDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    };
    this.boundPointerMove = (e: PointerEvent) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.orbitYawOffset -= dx * 0.006;
      this.orbitPitchOffset = THREE.MathUtils.clamp(
        this.orbitPitchOffset + dy * 0.004,
        0.08,
        0.95
      );
    };
    this.boundPointerUp = () => {
      this.isDragging = false;
    };
    this.boundWheel = (e: WheelEvent) => {
      this.zoomDistance = THREE.MathUtils.clamp(
        this.zoomDistance + e.deltaY * 0.01,
        7.5,
        24
      );
    };

    dom.addEventListener("pointerdown", this.boundPointerDown);
    dom.addEventListener("pointermove", this.boundPointerMove);
    dom.addEventListener("pointerup", this.boundPointerUp);
    dom.addEventListener("wheel", this.boundWheel, { passive: true });
  }

  private publishHud(): void {
    if (!this.ctx) return;
    const clearedCount = this.boulders.filter((b) => b.cleared).length;
    const gradedCount = this.roadSegments.filter((s) => s.graded).length;
    const pavedCount = this.roadSegments.filter((s) => s.paved).length;
    const rolledCount = this.roadSegments.filter((s) => s.rolled).length;

    const totalSteps = 20;
    const doneSteps = clearedCount + gradedCount + pavedCount + rolledCount;
    const progressPercent = Math.round((doneSteps / totalSteps) * 100);

    const stageDescriptions: Record<DesertStage, { obj: string; work: string }> =
      {
        0: {
          obj: `Stage 1/4 (Excavator): Clear rockfall boulders at the Canyon Tunnel (${clearedCount}/5)`,
          work: "DIG ROCKS",
        },
        1: {
          obj: `Stage 2/4 (Road Grader): Smooth the dusty roadbed (${gradedCount}/5)`,
          work: "GRADE ROAD",
        },
        2: {
          obj: `Stage 3/4 (Asphalt Paver): Lay dark asphalt highway (${pavedCount}/5)`,
          work: "PAVE ASPHALT",
        },
        3: {
          obj: `Stage 4/4 (Steel Roller): Compact & stripe the finished highway (${rolledCount}/5)`,
          work: "ROLL & STRIPE",
        },
      };

    const info = stageDescriptions[this.stage];

    this.ctx.onHudUpdate({
      sceneId: this.id,
      moduleNumber: this.moduleNumber,
      sceneTitle: "Desert Highway",
      objectiveText: this.siteCompleted
        ? "Desert Highway Complete! Master Road Builder Awarded!"
        : info.obj,
      helperTip:
        "WASD/Arrows or Tap ground to drive • Space = Work • H = Horn • C = Camera",
      stageIndex: this.stage,
      totalStages: 4,
      progressPercent: this.siteCompleted ? 100 : progressPercent,
      activeVehicle: this.activeVehicleId,
      availableVehicles: STAGE_VEHICLES,
      cameraMode: this.cameraMode,
      canWork: true,
      workLabel: info.work,
      carryingLoad: false,
      siteCompleted: this.siteCompleted,
      pendingCertificate: this.siteCompleted ? "master_road_builder" : null,
    });
  }
}
