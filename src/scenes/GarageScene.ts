import * as THREE from "three";
import type {
  CameraMode,
  GarageBayId,
  InputState,
  SceneController,
  SceneInitContext,
  VehicleActionState,
  VehicleId,
  VehicleRig,
} from "../types/game";
import {
  createBulldozerRig,
  createFrontLoaderRig,
} from "../vehicles/earthmovers";
import {
  TONKA_COLORS,
  addGroundShadow,
  addHeadlights,
  animateWheelsAndBeacon,
  buildCab,
  buildExhaustStack,
  buildWheel,
  createVehicleMaterials,
  disposeVehicleHierarchy,
  makeMesh,
} from "../vehicles/vehiclePrimitives";

type ExtendedBayId = GarageBayId | "front_loader";
type GarageStation =
  | "attach_parts"
  | "tighten_bolts"
  | "spray_paint"
  | "foam_wash"
  | "cab_view";

interface PartDefinition {
  id: string;
  label: string;
  rackPos: THREE.Vector3;
}

interface GarageParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
}

interface InteractiveTarget {
  mesh: THREE.Object3D;
  kind: "bay" | "station" | "part" | "bolt" | "paint" | "wash" | "cab_horn" | "cab_rev";
  value: string;
}

const PART_DEFS: PartDefinition[] = [
  { id: "exhaust", label: "Twin Chrome Exhaust", rackPos: new THREE.Vector3(-6.2, 2.2, -1.8) },
  { id: "lightbar", label: "Roof Flood Lightbar", rackPos: new THREE.Vector3(-6.2, 2.2, -0.6) },
  { id: "bumper", label: "Steel Bullbar Bumper", rackPos: new THREE.Vector3(-6.2, 2.2, 0.6) },
  { id: "rollbar", label: "Safety Roll Cage", rackPos: new THREE.Vector3(-6.2, 2.2, 1.8) },
];

const PAINT_PALETTE: Array<{ name: string; hex: string; num: number }> = [
  { name: "Tonka Yellow", hex: "#f6b900", num: 0xf6b900 },
  { name: "Flame Red", hex: "#d92b2b", num: 0xd92b2b },
  { name: "Cobalt Blue", hex: "#1e6bd6", num: 0x1e6bd6 },
  { name: "Emerald Green", hex: "#1fa35b", num: 0x1fa35b },
  { name: "Sunset Orange", hex: "#f06818", num: 0xf06818 },
  { name: "Midnight Black", hex: "#22262e", num: 0x22262e },
];

/**
 * Creates a custom lifted 3D Tonka Monster Truck rig (+Z forward) for the Garage.
 */
function createMonsterTruckRig(paintHex: number): VehicleRig {
  const baseHex = { value: paintHex };
  const dirtLevel = { value: 0.65 };
  const mats = createVehicleMaterials(paintHex);
  const group = new THREE.Group();
  group.name = "monster_truck";
  addGroundShadow(group, 3.2, 4.4, mats);

  // Heavy lifted steel frame
  const chassis = makeMesh(
    new THREE.BoxGeometry(1.5, 0.45, 3.2),
    mats.blackMetal,
    mats
  );
  chassis.position.set(0, 1.08, 0);
  group.add(chassis);

  // Pickup body & hood
  const body = makeMesh(
    new THREE.BoxGeometry(1.88, 0.72, 3.45),
    mats.paint,
    mats
  );
  body.position.set(0, 1.56, 0);
  group.add(body);

  // Front grille
  const grille = makeMesh(
    new THREE.BoxGeometry(1.5, 0.45, 0.1),
    mats.chrome,
    mats
  );
  grille.position.set(0, 1.52, 1.75);
  group.add(grille);

  const { cab, cabCameraAnchor, beacon } = buildCab(1.56, 1.02, 1.35, mats);
  cab.position.set(0, 1.92, 0.15);
  group.add(cab);

  const headlights = addHeadlights(group, mats, 1.24, 1.55, 1.74);

  // 4 giant oversized Monster Truck tires
  const wheels: THREE.Object3D[] = [];
  const wheelCoords: Array<[number, number, "left" | "right"]> = [
    [1.24, 1.15, "left"],
    [-1.24, 1.15, "right"],
    [1.24, -1.15, "left"],
    [-1.24, -1.15, "right"],
  ];
  for (const [wx, wz, side] of wheelCoords) {
    const w = buildWheel(0.86, 0.64, mats, side);
    w.position.set(wx, 0.86, wz);
    group.add(w);
    wheels.push(w);
  }

  const syncPaintAndDirt = () => {
    const base = new THREE.Color(baseHex.value);
    const mud = new THREE.Color(TONKA_COLORS.dirt);
    mats.paint.color.copy(base).lerp(mud, dirtLevel.value * 0.55);
    mats.paint.roughness = THREE.MathUtils.lerp(0.3, 0.88, dirtLevel.value);
    mats.paint.metalness = THREE.MathUtils.lerp(0.4, 0.1, dirtLevel.value);
  };
  syncPaintAndDirt();

  let elapsed = 0;
  return {
    id: "dump_truck",
    label: "Tonka Monster Truck",
    group,
    cabCameraAnchor,
    wheels,
    beacons: [beacon],
    headlights,
    parts: { body, chassis },
    boundsRadius: 2.6,
    maxSpeed: 12,
    turnSpeed: 2.4,
    setPaintColor: (hex: number) => {
      baseHex.value = hex;
      syncPaintAndDirt();
    },
    setDirtLevel: (level: number) => {
      dirtLevel.value = THREE.MathUtils.clamp(level, 0, 1);
      syncPaintAndDirt();
    },
    updateAnimation: (dt: number, speed: number, _state: VehicleActionState) => {
      elapsed += dt;
      animateWheelsAndBeacon(dt, speed, wheels, mats, elapsed);
    },
    dispose: () => disposeVehicleHierarchy(group, mats),
  };
}

/**
 * Creates a custom 3D Road Grader rig (+Z forward) for the Garage Grader bay.
 */
function createGarageGraderRig(paintHex: number): VehicleRig {
  const baseHex = { value: paintHex };
  const dirtLevel = { value: 0.65 };
  const mats = createVehicleMaterials(paintHex);
  const group = new THREE.Group();
  group.name = "garage_grader";
  addGroundShadow(group, 2.5, 5.0, mats);

  const rearFrame = makeMesh(
    new THREE.BoxGeometry(1.42, 0.72, 1.85),
    mats.paint,
    mats
  );
  rearFrame.position.set(0, 1.05, -1.15);
  group.add(rearFrame);

  const gooseneck = makeMesh(
    new THREE.BoxGeometry(0.42, 0.32, 2.5),
    mats.blackMetal,
    mats
  );
  gooseneck.position.set(0, 1.25, 0.85);
  group.add(gooseneck);

  const blade = makeMesh(
    new THREE.BoxGeometry(2.45, 0.45, 0.16),
    mats.steel,
    mats
  );
  blade.position.set(0, 0.48, 0.65);
  blade.rotation.y = 0.25;
  group.add(blade);

  const wheels: THREE.Object3D[] = [];
  for (const [wx, wz, side] of [
    [0.98, 1.95, "left"],
    [-0.98, 1.95, "right"],
    [0.96, -0.75, "left"],
    [-0.96, -0.75, "right"],
    [0.96, -1.75, "left"],
    [-0.96, -1.75, "right"],
  ] as const) {
    const w = buildWheel(0.55, 0.35, mats, side);
    w.position.set(wx, 0.55, wz);
    group.add(w);
    wheels.push(w);
  }

  const { cab, cabCameraAnchor, beacon } = buildCab(1.28, 1.18, 1.12, mats);
  cab.position.set(0, 1.42, -0.35);
  group.add(cab);

  const headlights = addHeadlights(group, mats, 0.85, 1.22, 2.05);

  const syncPaintAndDirt = () => {
    const base = new THREE.Color(baseHex.value);
    const mud = new THREE.Color(TONKA_COLORS.dirt);
    mats.paint.color.copy(base).lerp(mud, dirtLevel.value * 0.55);
    mats.paint.roughness = THREE.MathUtils.lerp(0.3, 0.88, dirtLevel.value);
  };
  syncPaintAndDirt();

  let elapsed = 0;
  return {
    id: "road_grader",
    label: "Road Grader",
    group,
    cabCameraAnchor,
    wheels,
    beacons: [beacon],
    headlights,
    parts: { rearFrame, blade },
    boundsRadius: 2.6,
    maxSpeed: 10,
    turnSpeed: 2.0,
    setPaintColor: (hex: number) => {
      baseHex.value = hex;
      syncPaintAndDirt();
    },
    setDirtLevel: (level: number) => {
      dirtLevel.value = THREE.MathUtils.clamp(level, 0, 1);
      syncPaintAndDirt();
    },
    updateAnimation: (dt: number, speed: number, _state: VehicleActionState) => {
      elapsed += dt;
      animateWheelsAndBeacon(dt, speed, wheels, mats, elapsed);
    },
    dispose: () => disposeVehicleHierarchy(group, mats),
  };
}

/**
 * 3D Tonka Garage (module12):
 * Sunlit mechanic bay supporting Monster Truck, Bulldozer, Road Grader, and Front Loader bays.
 * Features a hydraulic lift and 5 interactive stations:
 * 1. Attach 4 vehicle parts (TRKPART / LATCH)
 * 2. Tighten glowing bolts with wrench sparks (WRENCH)
 * 3. Custom spray-paint in 6 colors with mist particles (SPRAY)
 * 4. Foam wash clearing mud grime (SPLASH)
 * 5. First-Person Cab View with steering wheel, gauges, Horn (HORN) & Engine Rev (DRIVEON1)
 * Awards Master Tonka Mechanic (module67).
 */
export class GarageScene implements SceneController {
  public readonly id = "garage" as const;
  public readonly moduleNumber = 12;

  private ctx: SceneInitContext | null = null;
  private root = new THREE.Group();
  private disposables: Array<{ dispose: () => void }> = [];

  private activeBay: ExtendedBayId = "monster_truck";
  private activeStation: GarageStation = "attach_parts";
  private cameraMode: CameraMode = "overview";

  private activeRig: VehicleRig | null = null;
  private vehicleMountGroup = new THREE.Group();
  private liftPlatformGroup = new THREE.Group();
  private liftHeight = 0.15;
  private targetLiftHeight = 0.15;

  private attachedPartMeshes = new Map<string, THREE.Object3D>();
  private rackPartMeshes = new Map<string, THREE.Mesh>();
  private boltMeshes = new Map<string, THREE.Mesh>();
  private boltMatUnbolted: THREE.MeshStandardMaterial | null = null;
  private boltMatBolted: THREE.MeshStandardMaterial | null = null;

  // Local fallback state for front_loader bay (GarageBayId in game.ts has 3 bays)
  private frontLoaderAttached: string[] = [];
  private frontLoaderBolted: string[] = [];
  private frontLoaderPaint = "#f6b900";
  private frontLoaderDirt = 0.65;

  // First-person Cab View dashboard rig
  private cabDashGroup = new THREE.Group();
  private steeringWheel: THREE.Group | null = null;
  private tachNeedle: THREE.Mesh | null = null;
  private revBoost = 0;
  private hornPulse = 0;
  private testedCabHonk = false;
  private testedCabRev = false;
  private siteCompleted = false;

  private interactiveTargets: InteractiveTarget[] = [];
  private particles: GarageParticle[] = [];

  private orbitYaw = 0.62;
  private orbitPitch = 0.38;
  private orbitDist = 11.5;
  private camPos = new THREE.Vector3(7, 5, 10);
  private camLook = new THREE.Vector3(0, 1.8, 0);

  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private elapsed = 0;
  private paintIndex = 0;

  private boundPointerDown: ((e: PointerEvent) => void) | null = null;
  private boundPointerMove: ((e: PointerEvent) => void) | null = null;
  private boundPointerUp: (() => void) | null = null;
  private boundWheel: ((e: WheelEvent) => void) | null = null;

  public mount(ctx: SceneInitContext): void {
    this.ctx = ctx;
    this.root = new THREE.Group();
    this.root.name = "tonka_garage_root";
    ctx.scene.add(this.root);

    ctx.scene.background = new THREE.Color(0x98d4f8);
    ctx.scene.fog = new THREE.FogExp2(0xc7e3f5, 0.008);

    this.activeBay = ctx.profile.garage.activeBay ?? "monster_truck";
    this.siteCompleted = Boolean(ctx.profile.sites.garage?.completed);
    this.cameraMode = ctx.profile.garage.cabViewActive ? "cab" : "overview";

    this.buildLighting();
    this.buildMechanicBay();
    this.buildHydraulicLift();
    this.buildStations();
    this.buildCabDashboard();
    this.loadBayVehicle(this.activeBay);

    this.bindInputListeners(ctx.renderer.domElement);
    this.syncCameraImmediate();

    ctx.onPlayAmbient("AMBNT12");
    this.publishHud();
  }

  public update(dt: number, input: InputState): void {
    const clampedDt = Math.min(dt, 0.05);
    this.elapsed += clampedDt;

    if (input.cameraToggleJustPressed) {
      this.onCameraModeChange(this.cameraMode === "cab" ? "overview" : "cab");
    }

    if (input.hornJustPressed) {
      this.triggerHorn();
    }

    if (input.workJustPressed) {
      if (this.cameraMode === "cab") {
        this.triggerEngineRev();
      } else {
        this.triggerActiveStationWork();
      }
    }

    if (this.cameraMode === "cab" && Math.abs(input.forward) > 0.2) {
      this.revBoost = Math.min(1, this.revBoost + clampedDt * 2.4);
    }

    // Smooth hydraulic lift height
    this.liftHeight +=
      (this.targetLiftHeight - this.liftHeight) * (1 - Math.exp(-6 * clampedDt));
    this.liftPlatformGroup.position.y = this.liftHeight;

    // Spin active vehicle wheels gently when revving or in cab view
    if (this.activeRig) {
      const revSpeed = this.revBoost * 8;
      this.activeRig.updateAnimation(clampedDt, revSpeed, {
        working: false,
        workProgress: 0,
        carryingLoad: false,
      });
    }

    // Animate glowing unbolted bolts
    const pulse = 0.8 + Math.sin(this.elapsed * 5) * 0.4;
    if (this.boltMatUnbolted) {
      this.boltMatUnbolted.emissiveIntensity = pulse;
    }

    // Animate Cab View dashboard (tach needle, steering wheel, engine rumble)
    this.revBoost = Math.max(0, this.revBoost - clampedDt * 1.15);
    this.hornPulse = Math.max(0, this.hornPulse - clampedDt * 3.0);
    if (this.tachNeedle) {
      this.tachNeedle.rotation.z = THREE.MathUtils.lerp(
        1.1,
        -1.35,
        this.revBoost
      );
    }
    if (this.steeringWheel) {
      this.steeringWheel.rotation.z =
        input.turn * 0.45 + Math.sin(this.elapsed * 28) * this.hornPulse * 0.06;
    }

    // Keyboard orbit in overview
    if (this.cameraMode !== "cab" && Math.abs(input.turn) > 0.05) {
      this.orbitYaw += input.turn * clampedDt * 1.2;
    }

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

    const meshes = this.interactiveTargets.map((t) => t.mesh);
    const hits = raycaster.intersectObjects(meshes, true);
    if (hits.length === 0 || !hits[0]) return;

    let hitObj: THREE.Object3D | null = hits[0].object;
    let matched: InteractiveTarget | undefined;
    while (hitObj && !matched) {
      matched = this.interactiveTargets.find((t) => t.mesh === hitObj);
      hitObj = hitObj.parent;
    }
    if (!matched) return;

    switch (matched.kind) {
      case "bay":
        this.switchBay(matched.value as ExtendedBayId);
        break;
      case "station":
        this.selectStation(matched.value as GarageStation);
        break;
      case "part":
        this.attachPart(matched.value);
        break;
      case "bolt":
        this.tightenBolt(matched.value);
        break;
      case "paint":
        this.applyPaintColor(matched.value);
        break;
      case "wash":
        this.applyFoamWash();
        break;
      case "cab_horn":
        this.triggerHorn();
        break;
      case "cab_rev":
        this.triggerEngineRev();
        break;
    }
  }

  public onVehicleSelect(vehicleId: VehicleId): void {
    const map: Partial<Record<VehicleId, ExtendedBayId>> = {
      bulldozer: "dozer",
      road_grader: "grader",
      front_loader: "front_loader",
      dump_truck: "monster_truck",
    };
    this.switchBay(map[vehicleId] ?? "monster_truck");
  }

  public handleHudAction(action: { type: string; bay?: GarageBayId; colorHex?: string }): void {
    switch (action.type) {
      case "select_bay":
        if (action.bay) this.switchBay(action.bay);
        break;
      case "attach_part": {
        this.selectStation("attach_parts");
        const nextPart = this.interactiveTargets.find((t) => t.kind === "part");
        if (nextPart) this.attachPart(nextPart.value);
        else this.attachPart("bumper");
        break;
      }
      case "tighten_bolt": {
        this.selectStation("tighten_bolts");
        const nextBolt = this.interactiveTargets.find((t) => t.kind === "bolt");
        if (nextBolt) this.tightenBolt(nextBolt.value);
        else this.tightenBolt("bumper");
        break;
      }
      case "spray_paint":
        this.selectStation("spray_paint");
        if (action.colorHex) this.applyPaintColor(action.colorHex);
        break;
      case "foam_wash":
        this.selectStation("foam_wash");
        this.applyFoamWash();
        break;
      case "toggle_cab":
        this.onCameraModeChange(this.cameraMode === "cab" ? "overview" : "cab");
        break;
      case "honk":
        this.triggerHorn();
        break;
      case "rev":
        this.triggerEngineRev();
        break;
    }
  }

  public onCameraModeChange(mode: CameraMode): void {
    this.cameraMode = mode;
    if (mode === "cab") {
      this.activeStation = "cab_view";
      this.targetLiftHeight = 0.15;
    }
    this.ctx?.onGarageUpdate((prev) => ({
      ...prev,
      cabViewActive: mode === "cab",
    }));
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

    if (this.activeRig) {
      this.activeRig.dispose();
      this.activeRig = null;
    }
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables = [];
    this.root.removeFromParent();
    this.ctx = null;
  }

  private buildLighting(): void {
    const hemi = new THREE.HemisphereLight(0xfff8ea, 0x6c7480, 1.05);
    this.root.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff3da, 1.7);
    sun.position.set(14, 22, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    this.root.add(sun);

    const bayLamp = new THREE.PointLight(0xffe8b0, 1.2, 24);
    bayLamp.position.set(0, 6.8, 0);
    this.root.add(bayLamp);
  }

  private buildMechanicBay(): void {
    // Checkered concrete floor
    const floorTex = this.createCheckeredFloorTexture();
    const floorGeo = new THREE.PlaneGeometry(26, 22);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.72,
      metalness: 0.08,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.root.add(floor);
    this.disposables.push(floorTex, floorGeo, floorMat);

    // Sunlit garage walls (back & sides, open front bay door toward +Z)
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xd9dde2,
      roughness: 0.8,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: TONKA_COLORS.yellow,
      roughness: 0.45,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x3b424c,
      metalness: 0.6,
      roughness: 0.4,
    });
    this.disposables.push(wallMat, stripeMat, steelMat);

    const backWallGeo = new THREE.BoxGeometry(24, 8, 0.5);
    const backWall = new THREE.Mesh(backWallGeo, wallMat);
    backWall.position.set(0, 4, -9.5);
    backWall.receiveShadow = true;
    this.root.add(backWall);

    const sideWallGeo = new THREE.BoxGeometry(0.5, 8, 20);
    const leftWall = new THREE.Mesh(sideWallGeo, wallMat);
    leftWall.position.set(-11.5, 4, 0);
    const rightWall = new THREE.Mesh(sideWallGeo, wallMat);
    rightWall.position.set(11.5, 4, 0);
    this.root.add(leftWall, rightWall);

    // Yellow safety stripe along back wall
    const wallStripeGeo = new THREE.BoxGeometry(23.4, 0.55, 0.56);
    const wallStripe = new THREE.Mesh(wallStripeGeo, stripeMat);
    wallStripe.position.set(0, 1.3, -9.45);
    this.root.add(wallStripe);

    // 4 clickable Bay Selector Signs on back wall
    const bayLabels: Array<{ id: ExtendedBayId; x: number; color: number }> = [
      { id: "monster_truck", x: -5.4, color: 0xf6b900 },
      { id: "dozer", x: -1.8, color: 0xe68a00 },
      { id: "grader", x: 1.8, color: 0x2684ff },
      { id: "front_loader", x: 5.4, color: 0x26a65b },
    ];
    const signGeo = new THREE.BoxGeometry(2.8, 1.15, 0.25);
    this.disposables.push(backWallGeo, sideWallGeo, wallStripeGeo, signGeo);

    for (const bay of bayLabels) {
      const mat = new THREE.MeshStandardMaterial({
        color: bay.color,
        roughness: 0.4,
        metalness: 0.25,
      });
      const sign = new THREE.Mesh(signGeo, mat);
      sign.position.set(bay.x, 4.8, -9.15);
      this.root.add(sign);
      this.disposables.push(mat);
      this.interactiveTargets.push({
        mesh: sign,
        kind: "bay",
        value: bay.id,
      });
    }
  }

  private buildHydraulicLift(): void {
    const liftMat = new THREE.MeshStandardMaterial({
      color: 0x2d323a,
      metalness: 0.55,
      roughness: 0.45,
    });
    const hazardMat = new THREE.MeshStandardMaterial({
      color: TONKA_COLORS.yellow,
      roughness: 0.4,
    });
    const ramMat = new THREE.MeshStandardMaterial({
      color: TONKA_COLORS.chrome,
      metalness: 0.85,
      roughness: 0.2,
    });
    this.disposables.push(liftMat, hazardMat, ramMat);

    // Base pit frame
    const baseGeo = new THREE.BoxGeometry(6.4, 0.14, 7.6);
    const base = new THREE.Mesh(baseGeo, hazardMat);
    base.position.set(0, 0.07, 0);
    this.root.add(base);

    // Twin hydraulic rams
    const ramGeo = new THREE.CylinderGeometry(0.28, 0.28, 2.2, 16);
    const ramL = new THREE.Mesh(ramGeo, ramMat);
    ramL.position.set(-1.3, 0.2, 0);
    const ramR = new THREE.Mesh(ramGeo, ramMat);
    ramR.position.set(1.3, 0.2, 0);
    this.root.add(ramL, ramR);

    // Raising lift deck
    this.liftPlatformGroup.position.set(0, this.liftHeight, 0);
    this.root.add(this.liftPlatformGroup);

    const deckGeo = new THREE.BoxGeometry(5.6, 0.24, 6.8);
    const deck = new THREE.Mesh(deckGeo, liftMat);
    deck.receiveShadow = true;
    this.liftPlatformGroup.add(deck);

    this.vehicleMountGroup.position.set(0, 0.12, 0);
    this.liftPlatformGroup.add(this.vehicleMountGroup);

    this.disposables.push(baseGeo, ramGeo, deckGeo);
  }

  private buildStations(): void {
    // 1. Left-side Parts Rack
    const rackMat = new THREE.MeshStandardMaterial({
      color: 0x3b424c,
      metalness: 0.5,
      roughness: 0.45,
    });
    const partMat = new THREE.MeshStandardMaterial({
      color: TONKA_COLORS.chrome,
      metalness: 0.78,
      roughness: 0.25,
    });
    const rackGeo = new THREE.BoxGeometry(1.1, 2.8, 5.2);
    const rack = new THREE.Mesh(rackGeo, rackMat);
    rack.position.set(-6.4, 1.4, 0);
    this.root.add(rack);
    this.disposables.push(rackMat, partMat, rackGeo);

    const rackPartGeo = new THREE.BoxGeometry(0.55, 0.55, 0.85);
    this.disposables.push(rackPartGeo);
    for (const def of PART_DEFS) {
      const mesh = new THREE.Mesh(rackPartGeo, partMat);
      mesh.position.copy(def.rackPos);
      mesh.castShadow = true;
      this.root.add(mesh);
      this.rackPartMeshes.set(def.id, mesh);
      this.interactiveTargets.push({
        mesh,
        kind: "part",
        value: def.id,
      });
    }

    // 2. Glowing Bolts (mounted around the lift perimeter / vehicle chassis)
    this.boltMatUnbolted = new THREE.MeshStandardMaterial({
      color: 0xffc81a,
      emissive: 0xff9d00,
      emissiveIntensity: 0.9,
      metalness: 0.4,
      roughness: 0.3,
    });
    this.boltMatBolted = new THREE.MeshStandardMaterial({
      color: 0x9aa4b2,
      metalness: 0.85,
      roughness: 0.22,
    });
    const boltGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.22, 6);
    this.disposables.push(this.boltMatUnbolted, this.boltMatBolted, boltGeo);

    const boltCoords: Array<[string, number, number, number]> = [
      ["exhaust", -1.45, 1.35, -1.2],
      ["lightbar", 1.45, 1.35, 1.2],
      ["bumper", 0, 1.05, 2.35],
      ["rollbar", 0, 1.35, -2.1],
    ];
    for (const [id, bx, by, bz] of boltCoords) {
      const bolt = new THREE.Mesh(boltGeo, this.boltMatUnbolted);
      bolt.position.set(bx, by, bz);
      bolt.rotation.x = Math.PI / 2;
      this.liftPlatformGroup.add(bolt);
      this.boltMeshes.set(id, bolt);
      this.interactiveTargets.push({
        mesh: bolt,
        kind: "bolt",
        value: id,
      });
    }

    // 3. Right-side 6-Color Spray Paint Rack
    const paintStandGeo = new THREE.BoxGeometry(1.1, 1.6, 5.4);
    const paintStand = new THREE.Mesh(paintStandGeo, rackMat);
    paintStand.position.set(6.4, 0.8, 0);
    this.root.add(paintStand);
    this.disposables.push(paintStandGeo);

    const canGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.72, 14);
    this.disposables.push(canGeo);
    PAINT_PALETTE.forEach((p, idx) => {
      const canMat = new THREE.MeshStandardMaterial({
        color: p.num,
        roughness: 0.3,
        metalness: 0.35,
      });
      const can = new THREE.Mesh(canGeo, canMat);
      can.position.set(6.4, 1.95, -2.0 + idx * 0.8);
      can.castShadow = true;
      this.root.add(can);
      this.disposables.push(canMat);
      this.interactiveTargets.push({
        mesh: can,
        kind: "paint",
        value: p.hex,
      });
    });

    // 4. Foam Wash Station (Front-Right blue wash nozzle & suds tank)
    const washMat = new THREE.MeshStandardMaterial({
      color: 0x26a9e0,
      roughness: 0.35,
      metalness: 0.25,
    });
    const washGeo = new THREE.CylinderGeometry(0.55, 0.62, 1.7, 16);
    const washStation = new THREE.Mesh(washGeo, washMat);
    washStation.position.set(5.4, 0.85, 4.4);
    washStation.castShadow = true;
    this.root.add(washStation);
    this.disposables.push(washMat, washGeo);
    this.interactiveTargets.push({
      mesh: washStation,
      kind: "wash",
      value: "wash",
    });

    // 5. Cab View Pedestal (Front-Left yellow-black console)
    const cabPedMat = new THREE.MeshStandardMaterial({
      color: TONKA_COLORS.yellow,
      roughness: 0.35,
    });
    const cabPedGeo = new THREE.BoxGeometry(1.1, 1.45, 1.1);
    const cabPed = new THREE.Mesh(cabPedGeo, cabPedMat);
    cabPed.position.set(-5.4, 0.72, 4.4);
    cabPed.castShadow = true;
    this.root.add(cabPed);
    this.disposables.push(cabPedMat, cabPedGeo);
    this.interactiveTargets.push({
      mesh: cabPed,
      kind: "station",
      value: "cab_view",
    });
  }

  private buildCabDashboard(): void {
    const dashMat = new THREE.MeshStandardMaterial({
      color: 0x22262c,
      roughness: 0.6,
      metalness: 0.3,
    });
    const wheelMat = new THREE.MeshStandardMaterial({
      color: 0x15171b,
      roughness: 0.5,
    });
    const hornMat = new THREE.MeshStandardMaterial({
      color: TONKA_COLORS.yellow,
      roughness: 0.35,
    });
    const gaugeFaceMat = new THREE.MeshStandardMaterial({
      color: 0xeff3f8,
      emissive: 0x2b3e50,
      emissiveIntensity: 0.45,
    });
    const needleMat = new THREE.MeshStandardMaterial({
      color: 0xe62e25,
      emissive: 0xaa1100,
      emissiveIntensity: 0.5,
    });
    this.disposables.push(
      dashMat,
      wheelMat,
      hornMat,
      gaugeFaceMat,
      needleMat
    );

    this.cabDashGroup.visible = false;
    this.root.add(this.cabDashGroup);

    const dashGeo = new THREE.BoxGeometry(1.5, 0.38, 0.45);
    const dash = new THREE.Mesh(dashGeo, dashMat);
    dash.position.set(0, -0.35, 0.55);
    this.cabDashGroup.add(dash);

    // Steering wheel & clickable Horn Pad
    this.steeringWheel = new THREE.Group();
    this.steeringWheel.position.set(-0.26, -0.18, 0.42);
    this.steeringWheel.rotation.x = -0.35;
    this.cabDashGroup.add(this.steeringWheel);

    const rimGeo = new THREE.TorusGeometry(0.18, 0.025, 10, 24);
    const rim = new THREE.Mesh(rimGeo, wheelMat);
    this.steeringWheel.add(rim);

    const hornGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.03, 16);
    const hornPad = new THREE.Mesh(hornGeo, hornMat);
    hornPad.rotation.x = Math.PI / 2;
    this.steeringWheel.add(hornPad);
    this.interactiveTargets.push({
      mesh: hornPad,
      kind: "cab_horn",
      value: "horn",
    });

    // Tachometer Gauge & clickable Rev Trigger
    const gaugeGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.02, 16);
    const gauge = new THREE.Mesh(gaugeGeo, gaugeFaceMat);
    gauge.position.set(0.22, -0.16, 0.46);
    gauge.rotation.x = Math.PI / 2;
    this.cabDashGroup.add(gauge);
    this.interactiveTargets.push({
      mesh: gauge,
      kind: "cab_rev",
      value: "rev",
    });

    const needleGeo = new THREE.BoxGeometry(0.014, 0.075, 0.01);
    this.tachNeedle = new THREE.Mesh(needleGeo, needleMat);
    this.tachNeedle.position.set(0.22, -0.16, 0.445);
    this.cabDashGroup.add(this.tachNeedle);

    this.disposables.push(dashGeo, rimGeo, hornGeo, gaugeGeo, needleGeo);
  }

  private loadBayVehicle(bay: ExtendedBayId): void {
    this.activeBay = bay;

    if (this.activeRig) {
      this.activeRig.dispose();
      this.activeRig = null;
    }
    this.attachedPartMeshes.clear();

    const paintHexStr = this.getBayPaintHex(bay);
    const paintNum = Number.parseInt(paintHexStr.replace("#", ""), 16) || TONKA_COLORS.yellow;
    const dirt = this.getBayDirtLevel(bay);

    let rig: VehicleRig;
    if (bay === "dozer") {
      rig = createBulldozerRig({ paintHex: paintNum });
    } else if (bay === "grader") {
      rig = createGarageGraderRig(paintNum);
    } else if (bay === "front_loader") {
      rig = createFrontLoaderRig({ paintHex: paintNum });
    } else {
      rig = createMonsterTruckRig(paintNum);
    }

    rig.setPaintColor?.(paintNum);
    rig.setDirtLevel?.(dirt);
    this.vehicleMountGroup.add(rig.group);
    this.activeRig = rig;

    this.buildAttachedPartsOnRig(rig);
    this.syncBayVisuals();

    if (bay !== "front_loader") {
      this.ctx?.onGarageUpdate((prev) => ({
        ...prev,
        activeBay: bay,
      }));
    }
    this.publishHud();
  }

  private buildAttachedPartsOnRig(rig: VehicleRig): void {
    const mats = createVehicleMaterials(TONKA_COLORS.yellow);
    this.disposables.push(mats);

    // 1. Twin Exhaust
    const exhaustGroup = new THREE.Group();
    const exL = buildExhaustStack(0.95, mats);
    exL.position.set(0.68, 1.9, -0.95);
    const exR = buildExhaustStack(0.95, mats);
    exR.position.set(-0.68, 1.9, -0.95);
    exhaustGroup.add(exL, exR);
    rig.group.add(exhaustGroup);
    this.attachedPartMeshes.set("exhaust", exhaustGroup);

    // 2. Roof Lightbar
    const lightbar = new THREE.Group();
    const bar = makeMesh(new THREE.BoxGeometry(1.45, 0.14, 0.22), mats.blackMetal, mats);
    bar.position.set(0, 3.05, 0.25);
    lightbar.add(bar);
    for (const lx of [-0.45, 0, 0.45]) {
      const lamp = makeMesh(new THREE.SphereGeometry(0.11, 10, 10), mats.headlightLens, mats);
      lamp.position.set(lx, 3.15, 0.34);
      lightbar.add(lamp);
    }
    rig.group.add(lightbar);
    this.attachedPartMeshes.set("lightbar", lightbar);

    // 3. Heavy Bullbar Bumper
    const bumper = makeMesh(
      new THREE.BoxGeometry(1.95, 0.36, 0.28),
      mats.chrome,
      mats
    );
    bumper.position.set(0, 1.15, 1.95);
    rig.group.add(bumper);
    this.attachedPartMeshes.set("bumper", bumper);

    // 4. Safety Rollbar
    const rollbar = new THREE.Group();
    const hoop = makeMesh(new THREE.BoxGeometry(1.65, 0.16, 0.16), mats.chrome, mats);
    hoop.position.set(0, 2.75, -0.85);
    const postL = makeMesh(new THREE.BoxGeometry(0.14, 0.95, 0.14), mats.chrome, mats);
    postL.position.set(0.75, 2.25, -0.85);
    const postR = makeMesh(new THREE.BoxGeometry(0.14, 0.95, 0.14), mats.chrome, mats);
    postR.position.set(-0.75, 2.25, -0.85);
    rollbar.add(hoop, postL, postR);
    rig.group.add(rollbar);
    this.attachedPartMeshes.set("rollbar", rollbar);
  }

  private syncBayVisuals(): void {
    const attached = this.getAttachedParts(this.activeBay);
    const bolted = this.getBoltedParts(this.activeBay);

    for (const def of PART_DEFS) {
      const isAttached = attached.includes(def.id);
      const isBolted = bolted.includes(def.id);

      const rigMesh = this.attachedPartMeshes.get(def.id);
      if (rigMesh) rigMesh.visible = isAttached;

      const rackMesh = this.rackPartMeshes.get(def.id);
      if (rackMesh) rackMesh.visible = !isAttached;

      const boltMesh = this.boltMeshes.get(def.id);
      if (boltMesh) {
        boltMesh.visible = isAttached;
        if (this.boltMatBolted && this.boltMatUnbolted) {
          boltMesh.material = isBolted ? this.boltMatBolted : this.boltMatUnbolted;
        }
      }
    }
  }

  private switchBay(bay: ExtendedBayId): void {
    if (bay === this.activeBay) return;
    this.ctx?.onPlaySfx("DRIVEON1");
    this.loadBayVehicle(bay);
  }

  private selectStation(station: GarageStation): void {
    this.activeStation = station;
    this.ctx?.onPlaySfx("BTNCLIK1");
    if (station === "tighten_bolts") {
      this.targetLiftHeight = 0.85;
    } else if (station === "cab_view") {
      this.onCameraModeChange("cab");
      return;
    } else {
      this.targetLiftHeight = 0.15;
    }
    this.publishHud();
  }

  private triggerActiveStationWork(): void {
    switch (this.activeStation) {
      case "attach_parts": {
        const attached = this.getAttachedParts(this.activeBay);
        const next = PART_DEFS.find((p) => !attached.includes(p.id));
        if (next) {
          this.attachPart(next.id);
        } else {
          this.selectStation("tighten_bolts");
        }
        break;
      }
      case "tighten_bolts": {
        const attached = this.getAttachedParts(this.activeBay);
        const bolted = this.getBoltedParts(this.activeBay);
        const next = attached.find((id) => !bolted.includes(id));
        if (next) {
          this.tightenBolt(next);
        } else {
          this.selectStation("spray_paint");
        }
        break;
      }
      case "spray_paint": {
        this.paintIndex = (this.paintIndex + 1) % PAINT_PALETTE.length;
        const color = PAINT_PALETTE[this.paintIndex];
        if (color) this.applyPaintColor(color.hex);
        break;
      }
      case "foam_wash":
        this.applyFoamWash();
        break;
      case "cab_view":
        this.triggerEngineRev();
        break;
    }
  }

  private attachPart(partId: string): void {
    const attached = this.getAttachedParts(this.activeBay);
    if (attached.includes(partId)) return;

    const updated = [...attached, partId];
    this.setAttachedParts(this.activeBay, updated);
    this.ctx?.onPlaySfx("TRKPART");
    this.ctx?.onPlaySfx("LATCH");
    this.syncBayVisuals();

    if (updated.length >= PART_DEFS.length) {
      this.activeStation = "tighten_bolts";
      this.targetLiftHeight = 0.85;
    }
    this.checkGarageCompletion();
    this.publishHud();
  }

  private tightenBolt(partId: string): void {
    const attached = this.getAttachedParts(this.activeBay);
    if (!attached.includes(partId)) {
      this.ctx?.onPlaySfx("WRNGPART");
      return;
    }
    const bolted = this.getBoltedParts(this.activeBay);
    if (bolted.includes(partId)) return;

    const updated = [...bolted, partId];
    this.setBoltedParts(this.activeBay, updated);
    this.ctx?.onPlaySfx("WRENCH");

    const bolt = this.boltMeshes.get(partId);
    if (bolt) {
      const worldPos = new THREE.Vector3();
      bolt.getWorldPosition(worldPos);
      this.spawnParticles(worldPos, 0xffb82e, 14, 14);
    }

    this.syncBayVisuals();
    if (updated.length >= PART_DEFS.length) {
      this.targetLiftHeight = 0.15;
    }
    this.checkGarageCompletion();
    this.publishHud();
  }

  private applyPaintColor(hexStr: string): void {
    const num = Number.parseInt(hexStr.replace("#", ""), 16) || TONKA_COLORS.yellow;
    this.activeRig?.setPaintColor?.(num);
    this.setBayPaintHex(this.activeBay, hexStr);
    this.ctx?.onPlaySfx("SPRAY");

    this.spawnParticles(new THREE.Vector3(0, 1.8, 0), num, 20, 1.5);
    this.checkGarageCompletion();
    this.publishHud();
  }

  private applyFoamWash(): void {
    const current = this.getBayDirtLevel(this.activeBay);
    const next = Math.max(0, current - 0.35);
    this.setBayDirtLevel(this.activeBay, next);
    this.activeRig?.setDirtLevel?.(next);
    this.ctx?.onPlaySfx("SPLASH");

    this.spawnParticles(new THREE.Vector3(0, 2.0, 0), 0xd8f5ff, 22, 6);
    this.checkGarageCompletion();
    this.publishHud();
  }

  private triggerHorn(): void {
    this.hornPulse = 1.0;
    this.testedCabHonk = true;
    this.ctx?.onPlaySfx("HORN");
    this.checkGarageCompletion();
  }

  private triggerEngineRev(): void {
    this.revBoost = 1.0;
    this.testedCabRev = true;
    this.ctx?.onPlaySfx("DRIVEON1");
    this.checkGarageCompletion();
  }

  private checkGarageCompletion(): void {
    if (!this.ctx || this.siteCompleted) return;
    const attached = this.getAttachedParts(this.activeBay);
    const bolted = this.getBoltedParts(this.activeBay);
    const washed = this.getBayDirtLevel(this.activeBay) <= 0.1;

    const score =
      attached.length * 100 +
      bolted.length * 100 +
      (washed ? 100 : 0) +
      (this.testedCabHonk || this.testedCabRev ? 100 : 0);

    const done =
      attached.length >= 4 &&
      bolted.length >= 4 &&
      (this.testedCabHonk || this.testedCabRev || washed);

    this.ctx.onSiteProgress("garage", (prev) => ({
      ...prev,
      completed: prev.completed || done,
      stageIndex: Math.min(5, Math.floor(score / 200)),
      totalStages: 5,
      score: Math.max(prev.score, score),
      completedAt:
        done && !prev.completedAt ? new Date().toISOString() : prev.completedAt,
    }));

    if (done) {
      this.siteCompleted = true;
      this.ctx.onPlaySfx("TIMECLOK");
      this.ctx.onUnlockCertificate("master_tonka_mechanic");
    }
  }

  private getAttachedParts(bay: ExtendedBayId): string[] {
    if (bay === "front_loader") return this.frontLoaderAttached;
    return this.ctx?.profile.garage.attachedParts[bay] ?? [];
  }

  private setAttachedParts(bay: ExtendedBayId, parts: string[]): void {
    if (bay === "front_loader") {
      this.frontLoaderAttached = parts;
      return;
    }
    this.ctx?.onGarageUpdate((prev) => ({
      ...prev,
      attachedParts: { ...prev.attachedParts, [bay]: parts },
    }));
  }

  private getBoltedParts(bay: ExtendedBayId): string[] {
    if (bay === "front_loader") return this.frontLoaderBolted;
    return this.ctx?.profile.garage.boltedParts[bay] ?? [];
  }

  private setBoltedParts(bay: ExtendedBayId, parts: string[]): void {
    if (bay === "front_loader") {
      this.frontLoaderBolted = parts;
      return;
    }
    this.ctx?.onGarageUpdate((prev) => ({
      ...prev,
      boltedParts: { ...prev.boltedParts, [bay]: parts },
    }));
  }

  private getBayPaintHex(bay: ExtendedBayId): string {
    if (bay === "front_loader") return this.frontLoaderPaint;
    return this.ctx?.profile.garage.paintHex[bay] ?? "#f6b900";
  }

  private setBayPaintHex(bay: ExtendedBayId, hex: string): void {
    if (bay === "front_loader") {
      this.frontLoaderPaint = hex;
      return;
    }
    this.ctx?.onGarageUpdate((prev) => ({
      ...prev,
      paintHex: { ...prev.paintHex, [bay]: hex },
    }));
  }

  private getBayDirtLevel(bay: ExtendedBayId): number {
    if (bay === "front_loader") return this.frontLoaderDirt;
    return this.ctx?.profile.garage.dirtLevel[bay] ?? 0.65;
  }

  private setBayDirtLevel(bay: ExtendedBayId, level: number): void {
    if (bay === "front_loader") {
      this.frontLoaderDirt = level;
      return;
    }
    this.ctx?.onGarageUpdate((prev) => ({
      ...prev,
      dirtLevel: { ...prev.dirtLevel, [bay]: level },
    }));
  }

  private spawnParticles(
    origin: THREE.Vector3,
    colorHex: number,
    count: number,
    gravity: number
  ): void {
    const geo = new THREE.SphereGeometry(0.11, 6, 6);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    this.disposables.push(geo, mat);

    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin).add(
        new THREE.Vector3(
          (Math.random() - 0.5) * 1.4,
          (Math.random() - 0.5) * 0.6,
          (Math.random() - 0.5) * 1.4
        )
      );
      this.root.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 4.5,
          1.2 + Math.random() * 3.5,
          (Math.random() - 0.5) * 4.5
        ),
        life: 0.7,
        maxLife: 0.7,
        gravity,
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
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.setScalar(p.life / p.maxLife);
    }
  }

  private updateCamera(dt: number): void {
    if (!this.ctx) return;
    const damp = 1 - Math.exp(-8 * dt);

    if (this.cameraMode === "cab" && this.activeRig) {
      const anchorPos = new THREE.Vector3();
      this.activeRig.cabCameraAnchor.getWorldPosition(anchorPos);
      // Add subtle engine rev vibration
      anchorPos.y += Math.sin(this.elapsed * 45) * this.revBoost * 0.015;
      const lookGoal = anchorPos.clone().add(new THREE.Vector3(0, -0.15, 6));

      this.camPos.lerp(anchorPos, damp * 1.5);
      this.camLook.lerp(lookGoal, damp * 1.5);

      this.cabDashGroup.visible = true;
      this.cabDashGroup.position.copy(anchorPos);
    } else {
      this.cabDashGroup.visible = false;
      const horiz = Math.cos(this.orbitPitch) * this.orbitDist;
      const vert = Math.sin(this.orbitPitch) * this.orbitDist + 1.5;
      const goalPos = new THREE.Vector3(
        Math.sin(this.orbitYaw) * horiz,
        vert,
        Math.cos(this.orbitYaw) * horiz
      );
      const goalLook = new THREE.Vector3(0, 1.8 + this.liftHeight * 0.5, 0);
      this.camPos.lerp(goalPos, damp);
      this.camLook.lerp(goalLook, damp);
    }

    this.ctx.camera.position.copy(this.camPos);
    this.ctx.camera.lookAt(this.camLook);
  }

  private syncCameraImmediate(): void {
    if (!this.ctx) return;
    this.camPos.set(7, 5, 10);
    this.camLook.set(0, 1.8, 0);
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
      if (!this.isDragging || this.cameraMode === "cab") return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.orbitYaw -= dx * 0.007;
      this.orbitPitch = THREE.MathUtils.clamp(
        this.orbitPitch + dy * 0.005,
        0.12,
        0.88
      );
    };
    this.boundPointerUp = () => {
      this.isDragging = false;
    };
    this.boundWheel = (e: WheelEvent) => {
      if (this.cameraMode === "cab") return;
      this.orbitDist = THREE.MathUtils.clamp(
        this.orbitDist + e.deltaY * 0.008,
        6.5,
        16
      );
    };

    dom.addEventListener("pointerdown", this.boundPointerDown);
    dom.addEventListener("pointermove", this.boundPointerMove);
    dom.addEventListener("pointerup", this.boundPointerUp);
    dom.addEventListener("wheel", this.boundWheel, { passive: true });
  }

  private createCheckeredFloorTexture(): THREE.CanvasTexture {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          ctx.fillStyle = (x + y) % 2 === 0 ? "#8a929c" : "#6b737d";
          ctx.fillRect(x * 64, y * 64, 64, 64);
        }
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 8);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private publishHud(): void {
    if (!this.ctx) return;
    const attached = this.getAttachedParts(this.activeBay).length;
    const bolted = this.getBoltedParts(this.activeBay).length;
    const dirt = this.getBayDirtLevel(this.activeBay);
    const cleanPct = Math.round((1 - dirt) * 100);

    const progress = Math.min(
      100,
      Math.round(
        ((attached + bolted + (dirt <= 0.1 ? 1 : 0) + (this.testedCabHonk || this.testedCabRev ? 1 : 0)) /
          10) *
          100
      )
    );

    const workLabelMap: Record<GarageStation, string> = {
      attach_parts: "ATTACH PART",
      tighten_bolts: "WRENCH BOLT",
      spray_paint: "SPRAY PAINT",
      foam_wash: "FOAM WASH",
      cab_view: "REV ENGINE",
    };

    this.ctx.onHudUpdate({
      sceneId: this.id,
      moduleNumber: this.moduleNumber,
      sceneTitle: "3D Tonka Garage",
      objectiveText: this.siteCompleted
        ? "Master Tonka Mechanic Awarded! Keep customizing any bay!"
        : `Parts ${attached}/4 • Bolts ${bolted}/4 • Wash ${cleanPct}% • Try Cab View (C)`,
      helperTip:
        "Click 3D Parts, Glowing Bolts, Paint Cans, Wash Tank, or Bay Signs • Space = Action • H = Horn • C = Cab View",
      stageIndex: Math.min(4, attached),
      totalStages: 5,
      progressPercent: this.siteCompleted ? 100 : progress,
      activeVehicle: this.activeRig?.id ?? "dump_truck",
      availableVehicles: [
        "dump_truck",
        "bulldozer",
        "road_grader",
        "front_loader",
      ],
      cameraMode: this.cameraMode,
      canWork: true,
      workLabel:
        this.cameraMode === "cab" ? "REV ENGINE" : workLabelMap[this.activeStation],
      carryingLoad: false,
      siteCompleted: this.siteCompleted,
      pendingCertificate: this.siteCompleted ? "master_tonka_mechanic" : null,
    });
  }
}
