import * as THREE from "three";
import type {
  CameraMode,
  InputState,
  PlayerProfile,
  SceneController,
  SceneId,
  SceneInitContext,
  SiteId,
} from "../types/game";
import type { Iso96PathData, Iso96WorldData } from "../types/iso96";

type HubMode = "title" | "hub" | "city_map";

interface InteractiveSign {
  id: string;
  label: string;
  subtitle: string;
  targetScene: SceneId;
  siteId?: SiteId;
  group: THREE.Group;
  boardMesh: THREE.Mesh;
  boardMaterial: THREE.MeshStandardMaterial;
  hitMesh: THREE.Mesh;
  glowRing: THREE.Mesh;
  starMesh: THREE.Mesh | null;
  baseY: number;
  hovered: boolean;
}

interface AnimatedTruck {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  beacon: THREE.Mesh;
  curve: THREE.CatmullRomCurve3;
  progress: number;
  speed: number;
  bobPhase: number;
}

interface HelicopterRig {
  group: THREE.Group;
  mainRotor: THREE.Object3D;
  tailRotor: THREE.Object3D;
  hitMesh: THREE.Mesh;
  curve: THREE.CatmullRomCurve3;
  progress: number;
  speed: number;
  flybyCooldown: number;
  spinBoost: number;
}

const TONKA_YELLOW = 0xf5b800;
const TONKA_BLACK = 0x1e2024;
const TONKA_STEEL = 0x565e68;
const GOLD_COLOR = 0xffd22e;

/**
 * Sunlit orbitable 3D Tonka Land miniature hub world serving:
 * - Title Diorama (`title`, module 10)
 * - Main Tonka Land Map (`hub`, module 10)
 * - Zoomed Tonka City Sub-Map (`city_map`, module 11)
 */
export class TitleAndHubScene implements SceneController {
  public readonly id: SceneId;
  public readonly moduleNumber: number;

  private readonly mode: HubMode;
  private ctx: SceneInitContext | null = null;
  private root = new THREE.Group();
  private disposables: Array<{ dispose: () => void }> = [];

  private signs: InteractiveSign[] = [];
  private trucks: AnimatedTruck[] = [];
  private helicopter: HelicopterRig | null = null;
  private waterMesh: THREE.Mesh | null = null;
  private cityBeaconRings: THREE.Mesh[] = [];

  // Orbit camera state
  private cameraTarget = new THREE.Vector3(0, 1.2, 0);
  private targetGoal = new THREE.Vector3(0, 1.2, 0);
  private orbitYaw = 0.55;
  private orbitPitch = 0.58;
  private orbitDist = 42;
  private goalYaw = 0.55;
  private goalPitch = 0.58;
  private goalDist = 42;

  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private hoverRaycaster = new THREE.Raycaster();
  private hoverNdc = new THREE.Vector2(-99, -99);
  private elapsed = 0;

  private boundPointerDown: ((e: PointerEvent) => void) | null = null;
  private boundPointerMove: ((e: PointerEvent) => void) | null = null;
  private boundPointerUp: (() => void) | null = null;
  private boundWheel: ((e: WheelEvent) => void) | null = null;

  constructor(mode: HubMode = "hub") {
    this.mode = mode;
    this.id = mode;
    this.moduleNumber = mode === "city_map" ? 11 : 10;

    if (mode === "city_map") {
      this.cameraTarget.set(11, 1.8, -1.5);
      this.targetGoal.set(11, 1.8, -1.5);
      this.orbitYaw = 0.72;
      this.goalYaw = 0.72;
      this.orbitPitch = 0.52;
      this.goalPitch = 0.52;
      this.orbitDist = 20;
      this.goalDist = 20;
    } else if (mode === "title") {
      this.orbitYaw = 0.35;
      this.goalYaw = 0.35;
      this.orbitPitch = 0.48;
      this.goalPitch = 0.48;
      this.orbitDist = 38;
      this.goalDist = 38;
    }
  }

  public mount(ctx: SceneInitContext): void {
    this.ctx = ctx;
    this.root = new THREE.Group();
    this.root.name = `tonka_${this.mode}_root`;
    ctx.scene.add(this.root);

    // Sunlit sky & atmosphere
    ctx.scene.background = new THREE.Color(0x7cc8f8);
    ctx.scene.fog = new THREE.FogExp2(0x9fd8fb, 0.0065);

    this.buildLighting();
    this.buildTerrainAndOcean();
    this.buildRoadNetwork();
    this.buildQuarryZone();
    this.buildMountTonkaZone();
    this.buildDesertHighwayZone();
    this.buildTonkaCityZone();
    this.buildGarageZone();
    this.buildSigns(ctx.profile);
    this.buildPassingTrucks(ctx.worldData);
    this.buildHelicopter();

    this.bindInputListeners(ctx.renderer.domElement);
    this.syncCameraImmediate();

    // Audio & HUD
    ctx.onPlayAmbient(this.mode === "city_map" ? "AMBNT11" : "AMBNT10");
    ctx.onHudUpdate({
      sceneId: this.id,
      moduleNumber: this.moduleNumber,
      sceneTitle:
        this.mode === "city_map"
          ? "Tonka City Sub-Map"
          : this.mode === "title"
            ? "Tonka Construction"
            : "Tonka Land Map",
      objectiveText:
        this.mode === "city_map"
          ? "Pick a Tonka City construction plot to build!"
          : "Click any 3D yellow construction sign to start working!",
      helperTip:
        "Drag to orbit • Scroll to zoom • Click a glowing yellow sign",
      stageIndex: 0,
      totalStages: 1,
      progressPercent: 0,
      activeVehicle: null,
      availableVehicles: [],
      cameraMode: "overview",
      canWork: false,
      workLabel: "WORK",
      carryingLoad: false,
      siteCompleted: false,
    });
  }

  public update(dt: number, input: InputState): void {
    const clampedDt = Math.min(dt, 0.05);
    this.elapsed += clampedDt;

    // Gentle auto-orbit on title diorama when user is not dragging
    if (this.mode === "title" && !this.isDragging) {
      this.goalYaw += clampedDt * 0.14;
    }

    // Keyboard / virtual stick orbit support
    if (Math.abs(input.turn) > 0.05) {
      this.goalYaw += input.turn * clampedDt * 1.4;
    }
    if (Math.abs(input.forward) > 0.05) {
      this.goalDist = THREE.MathUtils.clamp(
        this.goalDist - input.forward * clampedDt * 18,
        12,
        62
      );
    }

    // Smooth camera damping
    const damp = 1 - Math.exp(-7 * clampedDt);
    this.orbitYaw += (this.goalYaw - this.orbitYaw) * damp;
    this.orbitPitch += (this.goalPitch - this.orbitPitch) * damp;
    this.orbitDist += (this.goalDist - this.orbitDist) * damp;
    this.cameraTarget.lerp(this.targetGoal, damp);
    this.syncCameraImmediate();

    // Water shimmer
    if (this.waterMesh) {
      this.waterMesh.position.y = -0.55 + Math.sin(this.elapsed * 1.3) * 0.04;
    }

    // Animate city plot beacons
    for (let i = 0; i < this.cityBeaconRings.length; i++) {
      const ring = this.cityBeaconRings[i];
      if (!ring) continue;
      const pulse = 1 + 0.12 * Math.sin(this.elapsed * 3.2 + i * 1.1);
      ring.scale.set(pulse, pulse, 1);
    }

    // Animate passing trucks along road splines
    for (const truck of this.trucks) {
      truck.progress = (truck.progress + truck.speed * clampedDt) % 1;
      const pos = truck.curve.getPointAt(truck.progress);
      const ahead = truck.curve.getPointAt((truck.progress + 0.01) % 1);
      const dx = ahead.x - pos.x;
      const dz = ahead.z - pos.z;
      const yaw = Math.atan2(dx, dz);

      truck.group.position.set(
        pos.x,
        pos.y + Math.abs(Math.sin(this.elapsed * 14 + truck.bobPhase)) * 0.03,
        pos.z
      );
      truck.group.rotation.y = yaw;

      for (const w of truck.wheels) {
        w.rotation.x += truck.speed * clampedDt * 120;
      }

      const beaconMat = truck.beacon.material as THREE.MeshStandardMaterial;
      beaconMat.emissiveIntensity =
        0.5 + 0.9 * Math.max(0, Math.sin(this.elapsed * 8 + truck.bobPhase));
    }

    // Animate Tonka Helicopter flyby
    if (this.helicopter) {
      const heli = this.helicopter;
      heli.progress = (heli.progress + heli.speed * clampedDt) % 1;
      const pos = heli.curve.getPointAt(heli.progress);
      const ahead = heli.curve.getPointAt((heli.progress + 0.015) % 1);
      const dx = ahead.x - pos.x;
      const dy = ahead.y - pos.y;
      const dz = ahead.z - pos.z;

      heli.group.position.copy(pos);
      heli.group.rotation.y = Math.atan2(dx, dz);
      heli.group.rotation.x = THREE.MathUtils.clamp(-dy * 0.4, -0.25, 0.25);
      heli.group.rotation.z =
        Math.sin(this.elapsed * 1.4) * 0.14 + heli.spinBoost * 0.3;

      heli.spinBoost = Math.max(0, heli.spinBoost - clampedDt * 1.5);
      heli.mainRotor.rotation.y += clampedDt * (24 + heli.spinBoost * 20);
      heli.tailRotor.rotation.x += clampedDt * 32;

      heli.flybyCooldown -= clampedDt;
      const distToTarget = pos.distanceTo(this.cameraTarget);
      if (distToTarget < 18 && heli.flybyCooldown <= 0 && this.ctx) {
        heli.flybyCooldown = 14;
        this.ctx.onPlaySfx("HLICPTR");
      }
    }

    // Update hover state on signs & animate gold stars
    this.updateSignHover();
    for (let i = 0; i < this.signs.length; i++) {
      const sign = this.signs[i];
      if (!sign) continue;
      const targetScale = sign.hovered ? 1.14 : 1.0;
      sign.group.scale.lerp(
        new THREE.Vector3(targetScale, targetScale, targetScale),
        1 - Math.exp(-12 * clampedDt)
      );
      sign.group.position.y =
        sign.baseY + (sign.hovered ? 0.28 : 0) + Math.sin(this.elapsed * 2.2 + i) * 0.04;

      sign.boardMaterial.emissiveIntensity = sign.hovered
        ? 0.45 + 0.2 * Math.sin(this.elapsed * 6)
        : 0.08;

      const ringMat = sign.glowRing.material as THREE.MeshBasicMaterial;
      ringMat.opacity = sign.hovered
        ? 0.78
        : 0.28 + 0.12 * Math.sin(this.elapsed * 3 + i);

      if (sign.starMesh) {
        sign.starMesh.rotation.y += clampedDt * 2.1;
        sign.starMesh.position.y = 3.55 + Math.sin(this.elapsed * 3 + i) * 0.1;
      }
    }
  }

  public onPointerDown(
    ndcX: number,
    ndcY: number,
    raycaster: THREE.Raycaster
  ): void {
    if (!this.ctx) return;
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.ctx.camera);

    // Check clickable signs
    const hitTargets = this.signs.map((s) => s.hitMesh);
    const signHits = raycaster.intersectObjects(hitTargets, false);
    if (signHits.length > 0 && signHits[0]) {
      const hitObj = signHits[0].object;
      const matched = this.signs.find((s) => s.hitMesh === hitObj);
      if (matched) {
        this.ctx.onPlaySfx("BTNCLIK1");
        this.ctx.onNavigate(matched.targetScene);
        return;
      }
    }

    // Check clickable helicopter easter egg
    if (this.helicopter) {
      const heliHits = raycaster.intersectObject(this.helicopter.hitMesh, false);
      if (heliHits.length > 0) {
        this.helicopter.spinBoost = 1.2;
        this.ctx.onPlaySfx("HLICPTR");
      }
    }
  }

  public onCameraModeChange(mode: CameraMode): void {
    if (mode === "overview") {
      if (this.mode === "city_map") {
        this.targetGoal.set(11, 1.8, -1.5);
        this.goalDist = 20;
        this.goalPitch = 0.52;
      } else {
        this.targetGoal.set(0, 1.2, 0);
        this.goalDist = 42;
        this.goalPitch = 0.58;
      }
    }
  }

  public onResize(width: number, height: number): void {
    if (!this.ctx || height === 0) return;
    this.ctx.camera.aspect = width / height;
    this.ctx.camera.updateProjectionMatrix();
  }

  public dispose(): void {
    if (this.ctx) {
      const dom = this.ctx.renderer.domElement;
      if (this.boundPointerDown) {
        dom.removeEventListener("pointerdown", this.boundPointerDown);
      }
      if (this.boundPointerMove) {
        dom.removeEventListener("pointermove", this.boundPointerMove);
      }
      if (this.boundPointerUp) {
        window.removeEventListener("pointerup", this.boundPointerUp);
      }
      if (this.boundWheel) {
        dom.removeEventListener("wheel", this.boundWheel);
      }
      dom.style.cursor = "default";
      this.ctx.scene.remove(this.root);
    }

    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables = [];
    this.signs = [];
    this.trucks = [];
    this.cityBeaconRings = [];
    this.helicopter = null;
    this.waterMesh = null;
    this.ctx = null;
  }

  // ---------------------------------------------------------------------------
  // Input & Camera Helpers
  // ---------------------------------------------------------------------------

  private bindInputListeners(dom: HTMLElement): void {
    this.boundPointerDown = (e: PointerEvent) => {
      this.isDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    };

    this.boundPointerMove = (e: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this.hoverNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.hoverNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      }

      if (this.isDragging) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.goalYaw -= dx * 0.0065;
        this.goalPitch = THREE.MathUtils.clamp(
          this.goalPitch + dy * 0.0055,
          0.22,
          1.22
        );
      }
    };

    this.boundPointerUp = () => {
      this.isDragging = false;
    };

    this.boundWheel = (e: WheelEvent) => {
      e.preventDefault();
      this.goalDist = THREE.MathUtils.clamp(
        this.goalDist + e.deltaY * 0.025,
        11,
        64
      );
    };

    dom.addEventListener("pointerdown", this.boundPointerDown);
    dom.addEventListener("pointermove", this.boundPointerMove);
    window.addEventListener("pointerup", this.boundPointerUp);
    dom.addEventListener("wheel", this.boundWheel, { passive: false });
  }

  private syncCameraImmediate(): void {
    if (!this.ctx) return;
    const horiz = Math.cos(this.orbitPitch) * this.orbitDist;
    const vert = Math.sin(this.orbitPitch) * this.orbitDist;
    this.ctx.camera.position.set(
      this.cameraTarget.x + Math.sin(this.orbitYaw) * horiz,
      this.cameraTarget.y + vert,
      this.cameraTarget.z + Math.cos(this.orbitYaw) * horiz
    );
    this.ctx.camera.lookAt(this.cameraTarget);
  }

  private updateSignHover(): void {
    if (!this.ctx || this.hoverNdc.x < -1 || this.hoverNdc.x > 1) return;
    this.hoverRaycaster.setFromCamera(this.hoverNdc, this.ctx.camera);
    const hitTargets = this.signs.map((s) => s.hitMesh);
    const hits = this.hoverRaycaster.intersectObjects(hitTargets, false);
    const firstHit = hits[0]?.object ?? null;

    let anyHovered = false;
    for (const sign of this.signs) {
      sign.hovered = sign.hitMesh === firstHit;
      if (sign.hovered) anyHovered = true;
    }

    if (!anyHovered && this.helicopter) {
      const heliHits = this.hoverRaycaster.intersectObject(
        this.helicopter.hitMesh,
        false
      );
      if (heliHits.length > 0) anyHovered = true;
    }

    this.ctx.renderer.domElement.style.cursor = anyHovered
      ? "pointer"
      : this.isDragging
        ? "grabbing"
        : "grab";
  }

  // ---------------------------------------------------------------------------
  // Geometry / Material Tracking
  // ---------------------------------------------------------------------------

  private track<T extends { dispose: () => void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private makeMat(params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
    return this.track(new THREE.MeshStandardMaterial(params));
  }

  // ---------------------------------------------------------------------------
  // Sunlit Lighting & Island Terrain
  // ---------------------------------------------------------------------------

  private buildLighting(): void {
    const hemi = new THREE.HemisphereLight(0xe4f4ff, 0x8b6f47, 0.95);
    this.root.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff4d6, 2.0);
    sun.position.set(28, 42, 24);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 110;
    const d = 34;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    this.root.add(sun);

    const fill = new THREE.DirectionalLight(0xaad4ff, 0.45);
    fill.position.set(-24, 18, -20);
    this.root.add(fill);
  }

  private buildTerrainAndOcean(): void {
    // Sunlit ocean plane
    const waterGeo = this.track(new THREE.CircleGeometry(95, 48));
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = this.makeMat({
      color: 0x2c8bc9,
      roughness: 0.25,
      metalness: 0.15,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.y = -0.55;
    water.receiveShadow = true;
    this.waterMesh = water;
    this.root.add(water);

    // Sandy coastal rim
    const beachGeo = this.track(new THREE.CylinderGeometry(28.5, 30.2, 0.8, 36));
    const beachMat = this.makeMat({ color: 0xe6c786, roughness: 0.9 });
    const beach = new THREE.Mesh(beachGeo, beachMat);
    beach.position.y = -0.25;
    beach.receiveShadow = true;
    this.root.add(beach);

    // Main Tonka Land green island plateau
    const islandGeo = this.track(new THREE.CylinderGeometry(26.5, 28, 0.9, 36));
    const islandMat = this.makeMat({ color: 0x62a84b, roughness: 0.88 });
    const island = new THREE.Mesh(islandGeo, islandMat);
    island.position.y = 0.05;
    island.receiveShadow = true;
    this.root.add(island);

    // Decorative rolling green hills
    const hillPositions: Array<[number, number, number, number]> = [
      [-4, 0.5, -14, 4.2],
      [3, 0.5, -13, 3.5],
      [-15, 0.5, 4, 3.4],
      [2, 0.5, 16, 3.8],
    ];
    const hillMat = this.makeMat({ color: 0x569941, roughness: 0.9 });
    for (const [x, y, z, r] of hillPositions) {
      const hillGeo = this.track(new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2));
      const hill = new THREE.Mesh(hillGeo, hillMat);
      hill.position.set(x, y, z);
      hill.scale.set(1.2, 0.45, 1.0);
      hill.receiveShadow = true;
      hill.castShadow = true;
      this.root.add(hill);
    }
  }

  private buildRoadNetwork(): void {
    const roadMat = this.makeMat({ color: 0x383c42, roughness: 0.85 });
    const stripeMat = this.makeMat({ color: 0xf7c928, roughness: 0.6 });

    // Create a clean ring-and-spoke asphalt loop connecting all 5 zones
    const loopPoints = [
      new THREE.Vector3(-13, 0.53, -8),
      new THREE.Vector3(-3, 0.53, -11),
      new THREE.Vector3(8, 0.53, -10),
      new THREE.Vector3(16, 0.53, -3),
      new THREE.Vector3(15, 0.53, 8),
      new THREE.Vector3(3, 0.53, 12),
      new THREE.Vector3(-10, 0.53, 11),
      new THREE.Vector3(-16, 0.53, 2),
    ];
    const loopCurve = new THREE.CatmullRomCurve3(loopPoints, true);
    const segments = 64;
    const roadGeo = this.track(new THREE.BoxGeometry(2.1, 0.08, 1.35));
    const dashGeo = this.track(new THREE.BoxGeometry(0.16, 0.09, 0.55));

    for (let i = 0; i < segments; i++) {
      const t = i / segments;
      const p = loopCurve.getPointAt(t);
      const next = loopCurve.getPointAt((t + 0.01) % 1);
      const yaw = Math.atan2(next.x - p.x, next.z - p.z);

      const seg = new THREE.Mesh(roadGeo, roadMat);
      seg.position.copy(p);
      seg.rotation.y = yaw;
      seg.receiveShadow = true;
      this.root.add(seg);

      if (i % 2 === 0) {
        const dash = new THREE.Mesh(dashGeo, stripeMat);
        dash.position.set(p.x, p.y + 0.01, p.z);
        dash.rotation.y = yaw;
        this.root.add(dash);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 5 Distinct 3D Miniature Zones
  // ---------------------------------------------------------------------------

  private buildQuarryZone(): void {
    const zone = new THREE.Group();
    zone.position.set(-14, 0.5, -10);

    // Quarry dirt floor
    const floorGeo = this.track(new THREE.CylinderGeometry(6.8, 7.2, 0.14, 24));
    const floorMat = this.makeMat({ color: 0xa66343, roughness: 0.95 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.receiveShadow = true;
    zone.add(floor);

    // Red-rock stepped canyon walls
    const rockMat = this.makeMat({ color: 0xb84c2e, roughness: 0.9 });
    const darkRockMat = this.makeMat({ color: 0x87341e, roughness: 0.92 });
    const cliffs: Array<[number, number, number, number, number, number]> = [
      [-3.2, 1.4, -3.2, 3.6, 2.8, 2.6],
      [-0.2, 2.0, -4.4, 3.8, 4.0, 2.4],
      [-4.6, 1.1, -0.4, 2.4, 2.2, 3.2],
      [2.6, 1.2, -3.8, 2.6, 2.4, 2.2],
    ];
    for (let i = 0; i < cliffs.length; i++) {
      const c = cliffs[i];
      if (!c) continue;
      const geo = this.track(new THREE.BoxGeometry(c[3], c[4], c[5]));
      const mesh = new THREE.Mesh(geo, i % 2 === 0 ? rockMat : darkRockMat);
      mesh.position.set(c[0], c[1], c[2]);
      mesh.rotation.y = i * 0.28;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      zone.add(mesh);
    }

    // Gold vein glint on cliff face
    const goldGeo = this.track(new THREE.DodecahedronGeometry(0.42, 0));
    const goldMat = this.makeMat({
      color: GOLD_COLOR,
      emissive: 0x8a6400,
      emissiveIntensity: 0.35,
      metalness: 0.75,
      roughness: 0.25,
    });
    const goldVein = new THREE.Mesh(goldGeo, goldMat);
    goldVein.position.set(-0.2, 1.5, -3.15);
    zone.add(goldVein);

    // Ore piles (red & black)
    const oreRedMat = this.makeMat({ color: 0xc9422c, roughness: 0.85 });
    const oreBlkMat = this.makeMat({ color: 0x2a2c30, roughness: 0.85 });
    const coneGeo = this.track(new THREE.ConeGeometry(1.1, 1.0, 8));
    const pile1 = new THREE.Mesh(coneGeo, oreRedMat);
    pile1.position.set(-2.2, 0.5, 1.3);
    pile1.castShadow = true;
    zone.add(pile1);

    const pile2 = new THREE.Mesh(coneGeo, oreBlkMat);
    pile2.position.set(0.6, 0.5, 1.8);
    pile2.castShadow = true;
    zone.add(pile2);

    // Miniature yellow-steel hopper & conveyor
    const hopperMat = this.makeMat({ color: TONKA_YELLOW, metalness: 0.35, roughness: 0.45 });
    const hopperGeo = this.track(new THREE.CylinderGeometry(1.0, 0.45, 1.4, 4));
    const hopper = new THREE.Mesh(hopperGeo, hopperMat);
    hopper.position.set(2.4, 1.2, -0.5);
    hopper.rotation.y = Math.PI / 4;
    hopper.castShadow = true;
    zone.add(hopper);

    this.root.add(zone);
  }

  private buildMountTonkaZone(): void {
    const zone = new THREE.Group();
    zone.position.set(2, 0.5, -15);

    const rockMat = this.makeMat({ color: 0x6f7f91, roughness: 0.88 });
    const snowMat = this.makeMat({ color: 0xf4f9ff, roughness: 0.65 });
    const pineMat = this.makeMat({ color: 0x2c6e3b, roughness: 0.85 });
    const trunkMat = this.makeMat({ color: 0x5c3e26, roughness: 0.9 });

    // Twin alpine peaks
    const peaks: Array<[number, number, number, number]> = [
      [0, 0, 0, 4.6],
      [-3.8, 0, 1.2, 3.3],
      [3.6, 0, 1.4, 3.1],
    ];
    for (const [px, pz, , r] of peaks) {
      const mGeo = this.track(new THREE.ConeGeometry(r, r * 1.45, 7));
      const mMesh = new THREE.Mesh(mGeo, rockMat);
      mMesh.position.set(px, r * 0.72, pz);
      mMesh.castShadow = true;
      mMesh.receiveShadow = true;
      zone.add(mMesh);

      const capGeo = this.track(new THREE.ConeGeometry(r * 0.52, r * 0.72, 7));
      const capMesh = new THREE.Mesh(capGeo, snowMat);
      capMesh.position.set(px, r * 1.12, pz);
      capMesh.castShadow = true;
      zone.add(capMesh);
    }

    // Snow patch base
    const snowBaseGeo = this.track(new THREE.CylinderGeometry(6.8, 7.5, 0.16, 20));
    const snowBase = new THREE.Mesh(snowBaseGeo, snowMat);
    snowBase.receiveShadow = true;
    zone.add(snowBase);

    // Alpine pine trees
    const treeOffsets: Array<[number, number]> = [
      [-5.2, 2.8],
      [-4.1, 4.2],
      [4.5, 3.6],
      [5.4, 1.8],
      [-1.5, 4.5],
    ];
    const tConeGeo = this.track(new THREE.ConeGeometry(0.6, 1.6, 6));
    const tTrunkGeo = this.track(new THREE.CylinderGeometry(0.14, 0.18, 0.5, 6));
    for (const [tx, tz] of treeOffsets) {
      const trunk = new THREE.Mesh(tTrunkGeo, trunkMat);
      trunk.position.set(tx, 0.25, tz);
      zone.add(trunk);

      const pine = new THREE.Mesh(tConeGeo, pineMat);
      pine.position.set(tx, 1.15, tz);
      pine.castShadow = true;
      zone.add(pine);
    }

    this.root.add(zone);
  }

  private buildDesertHighwayZone(): void {
    const zone = new THREE.Group();
    zone.position.set(-14, 0.5, 9);

    // Warm desert sand patch
    const sandGeo = this.track(new THREE.CylinderGeometry(6.8, 7.4, 0.14, 24));
    const sandMat = this.makeMat({ color: 0xe3b566, roughness: 0.92 });
    const sand = new THREE.Mesh(sandGeo, sandMat);
    sand.receiveShadow = true;
    zone.add(sand);

    // Red-orange desert mesas
    const mesaMat = this.makeMat({ color: 0xcc6b35, roughness: 0.88 });
    const mesa1Geo = this.track(new THREE.CylinderGeometry(1.7, 2.4, 2.6, 7));
    const mesa1 = new THREE.Mesh(mesa1Geo, mesaMat);
    mesa1.position.set(-3.2, 1.3, 1.6);
    mesa1.castShadow = true;
    zone.add(mesa1);

    const mesa2Geo = this.track(new THREE.CylinderGeometry(1.2, 1.8, 2.0, 7));
    const mesa2 = new THREE.Mesh(mesa2Geo, mesaMat);
    mesa2.position.set(2.4, 1.0, 2.6);
    mesa2.castShadow = true;
    zone.add(mesa2);

    // Highway tunnel arch
    const archMat = this.makeMat({ color: 0x9c512c, roughness: 0.9 });
    const archGeo = this.track(new THREE.TorusGeometry(1.4, 0.45, 8, 16, Math.PI));
    const arch = new THREE.Mesh(archGeo, archMat);
    arch.position.set(-0.6, 0.1, -1.2);
    arch.rotation.y = 0.55;
    arch.castShadow = true;
    zone.add(arch);

    // Miniature saguaros
    const cactusMat = this.makeMat({ color: 0x3b8c47, roughness: 0.85 });
    const cGeo = this.track(new THREE.CylinderGeometry(0.18, 0.22, 1.5, 6));
    const c1 = new THREE.Mesh(cGeo, cactusMat);
    c1.position.set(3.8, 0.75, -0.5);
    c1.castShadow = true;
    zone.add(c1);

    const c2 = new THREE.Mesh(cGeo, cactusMat);
    c2.position.set(-4.4, 0.75, -2.0);
    c2.castShadow = true;
    zone.add(c2);

    this.root.add(zone);
  }

  private buildTonkaCityZone(): void {
    const city = new THREE.Group();
    city.position.set(11, 0.5, -1.5);

    // Concrete city plaza
    const plazaGeo = this.track(new THREE.BoxGeometry(15.5, 0.22, 14.5));
    const plazaMat = this.makeMat({ color: 0x9fa7b0, roughness: 0.85 });
    const plaza = new THREE.Mesh(plazaGeo, plazaMat);
    plaza.receiveShadow = true;
    city.add(plaza);

    // 1. City Park plot (north-west of city plaza)
    const parkGrassGeo = this.track(new THREE.BoxGeometry(5.2, 0.26, 4.8));
    const parkGrassMat = this.makeMat({ color: 0x54b54a, roughness: 0.85 });
    const parkGrass = new THREE.Mesh(parkGrassGeo, parkGrassMat);
    parkGrass.position.set(-4.2, 0.04, -4.0);
    parkGrass.receiveShadow = true;
    city.add(parkGrass);

    const fountainGeo = this.track(new THREE.CylinderGeometry(1.1, 1.2, 0.35, 16));
    const fountainMat = this.makeMat({ color: 0xd9dee3, roughness: 0.5 });
    const fountain = new THREE.Mesh(fountainGeo, fountainMat);
    fountain.position.set(-4.2, 0.3, -4.0);
    fountain.castShadow = true;
    city.add(fountain);

    const poolGeo = this.track(new THREE.CylinderGeometry(0.85, 0.85, 0.38, 16));
    const poolMat = this.makeMat({ color: 0x38a3e8, roughness: 0.2 });
    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.position.set(-4.2, 0.31, -4.0);
    city.add(pool);

    // 2. City Castle plot (north-east of city plaza)
    const castleGroup = new THREE.Group();
    castleGroup.position.set(3.8, 0.12, -3.8);
    const stoneMat = this.makeMat({ color: 0xbec5cc, roughness: 0.82 });
    const roofMat = this.makeMat({ color: 0xc93b3b, roughness: 0.6 });

    const keepGeo = this.track(new THREE.BoxGeometry(2.8, 2.4, 2.8));
    const keep = new THREE.Mesh(keepGeo, stoneMat);
    keep.position.y = 1.2;
    keep.castShadow = true;
    castleGroup.add(keep);

    const towerGeo = this.track(new THREE.CylinderGeometry(0.5, 0.55, 3.2, 8));
    const spireGeo = this.track(new THREE.ConeGeometry(0.65, 1.0, 8));
    const towerOffsets: Array<[number, number]> = [
      [-1.3, -1.3],
      [1.3, -1.3],
      [-1.3, 1.3],
      [1.3, 1.3],
    ];
    for (const [tx, tz] of towerOffsets) {
      const tower = new THREE.Mesh(towerGeo, stoneMat);
      tower.position.set(tx, 1.6, tz);
      tower.castShadow = true;
      castleGroup.add(tower);

      const spire = new THREE.Mesh(spireGeo, roofMat);
      spire.position.set(tx, 3.7, tz);
      spire.castShadow = true;
      castleGroup.add(spire);
    }
    city.add(castleGroup);

    // 3. City Skyscraper plot (south-east of city plaza)
    const towerGroup = new THREE.Group();
    towerGroup.position.set(3.6, 0.12, 3.4);
    const glassMat = this.makeMat({
      color: 0x4b89b8,
      metalness: 0.65,
      roughness: 0.25,
    });
    const steelMat = this.makeMat({ color: 0x3b424d, metalness: 0.5, roughness: 0.45 });

    const baseGeo = this.track(new THREE.BoxGeometry(3.2, 3.5, 3.2));
    const base = new THREE.Mesh(baseGeo, steelMat);
    base.position.y = 1.75;
    base.castShadow = true;
    towerGroup.add(base);

    const midGeo = this.track(new THREE.BoxGeometry(2.5, 4.2, 2.5));
    const mid = new THREE.Mesh(midGeo, glassMat);
    mid.position.y = 5.4;
    mid.castShadow = true;
    towerGroup.add(mid);

    const spireMastGeo = this.track(new THREE.CylinderGeometry(0.12, 0.2, 2.0, 8));
    const mast = new THREE.Mesh(spireMastGeo, this.makeMat({ color: TONKA_YELLOW }));
    mast.position.y = 8.4;
    towerGroup.add(mast);
    city.add(towerGroup);

    // Supporting skyline buildings
    const skylineMat = this.makeMat({ color: 0x7c8794, roughness: 0.7 });
    const auxBuildings: Array<[number, number, number, number, number]> = [
      [-4.6, 3.5, 2.2, 3.2, 2.2],
      [-0.5, 4.5, 2.0, 2.4, 2.0],
      [-0.3, -4.6, 1.8, 2.1, 1.8],
    ];
    for (const [bx, bz, w, h, d] of auxBuildings) {
      const bGeo = this.track(new THREE.BoxGeometry(w, h, d));
      const b = new THREE.Mesh(bGeo, skylineMat);
      b.position.set(bx, h / 2 + 0.12, bz);
      b.castShadow = true;
      b.receiveShadow = true;
      city.add(b);
    }

    // Glowing yellow construction plot rings in city_map mode
    if (this.mode === "city_map") {
      const ringGeo = this.track(new THREE.RingGeometry(2.2, 2.55, 28));
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = this.track(
        new THREE.MeshBasicMaterial({
          color: TONKA_YELLOW,
          transparent: true,
          opacity: 0.65,
          side: THREE.DoubleSide,
        })
      );
      const ringCoords: Array<[number, number]> = [
        [-4.2, -4.0],
        [3.8, -3.8],
        [3.6, 3.4],
      ];
      for (const [rx, rz] of ringCoords) {
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.set(rx, 0.24, rz);
        city.add(ring);
        this.cityBeaconRings.push(ring);
      }
    }

    this.root.add(city);
  }

  private buildGarageZone(): void {
    const garage = new THREE.Group();
    garage.position.set(-1.5, 0.5, 11.5);

    // Concrete apron
    const apronGeo = this.track(new THREE.BoxGeometry(8.2, 0.16, 6.2));
    const apronMat = this.makeMat({ color: 0x8d959e, roughness: 0.85 });
    const apron = new THREE.Mesh(apronGeo, apronMat);
    apron.receiveShadow = true;
    garage.add(apron);

    // Yellow-and-black Tonka Garage bay building
    const bodyGeo = this.track(new THREE.BoxGeometry(5.6, 2.8, 3.8));
    const bodyMat = this.makeMat({ color: TONKA_YELLOW, roughness: 0.45, metalness: 0.25 });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.set(0, 1.45, -0.5);
    body.castShadow = true;
    body.receiveShadow = true;
    garage.add(body);

    const roofGeo = this.track(new THREE.BoxGeometry(6.0, 0.35, 4.2));
    const roofMat = this.makeMat({ color: TONKA_BLACK, roughness: 0.6 });
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(0, 2.95, -0.5);
    roof.castShadow = true;
    garage.add(roof);

    // Two dark open garage bays
    const bayMat = this.makeMat({ color: 0x16181c, roughness: 0.9 });
    const bayGeo = this.track(new THREE.BoxGeometry(1.9, 1.8, 0.2));
    const bay1 = new THREE.Mesh(bayGeo, bayMat);
    bay1.position.set(-1.35, 0.95, 1.42);
    garage.add(bay1);

    const bay2 = new THREE.Mesh(bayGeo, bayMat);
    bay2.position.set(1.35, 0.95, 1.42);
    garage.add(bay2);

    this.root.add(garage);
  }

  // ---------------------------------------------------------------------------
  // Clickable 3D Yellow Construction Signs + Gold Stars
  // ---------------------------------------------------------------------------

  private buildSigns(profile: PlayerProfile): void {
    const defs: Array<{
      id: string;
      label: string;
      subtitle: string;
      targetScene: SceneId;
      siteId?: SiteId;
      pos: [number, number, number];
    }> =
      this.mode === "city_map"
        ? [
            {
              id: "sign_park",
              label: "CITY PARK",
              subtitle: "Build Park",
              targetScene: "city_park",
              siteId: "city_park",
              pos: [6.8, 0.65, -5.5],
            },
            {
              id: "sign_castle",
              label: "CASTLE",
              subtitle: "Stonemason",
              targetScene: "city_castle",
              siteId: "city_castle",
              pos: [14.8, 0.65, -5.3],
            },
            {
              id: "sign_skyscraper",
              label: "SKYSCRAPER",
              subtitle: "Engineer",
              targetScene: "city_skyscraper",
              siteId: "city_skyscraper",
              pos: [14.6, 0.65, 2.2],
            },
            {
              id: "sign_hub",
              label: "TONKA LAND",
              subtitle: "Back to Map",
              targetScene: "hub",
              pos: [5.5, 0.65, 3.2],
            },
          ]
        : [
            {
              id: "sign_quarry",
              label: "QUARRY",
              subtitle: "Ore & Gold",
              targetScene: "quarry",
              siteId: "quarry",
              pos: [-13.5, 0.6, -5.2],
            },
            {
              id: "sign_avalanche",
              label: "MT. TONKA",
              subtitle: "Snow Rescue",
              targetScene: "avalanche",
              siteId: "avalanche",
              pos: [2.0, 0.6, -9.2],
            },
            {
              id: "sign_desert",
              label: "DESERT HWY",
              subtitle: "Road Builder",
              targetScene: "desert",
              siteId: "desert",
              pos: [-12.8, 0.6, 5.2],
            },
            {
              id: "sign_city",
              label: "TONKA CITY",
              subtitle: "3 City Sites",
              targetScene: "city_map",
              pos: [5.8, 0.6, -1.2],
            },
            {
              id: "sign_garage",
              label: "GARAGE",
              subtitle: "Tune & Wash",
              targetScene: "garage",
              siteId: "garage",
              pos: [-1.5, 0.6, 7.6],
            },
            {
              id: "sign_timecard",
              label: "TIME CARD",
              subtitle: "Awards",
              targetScene: "time_card",
              pos: [0.5, 0.6, 0.5],
            },
          ];

    for (const def of defs) {
      const completed = def.siteId
        ? Boolean(profile.sites[def.siteId]?.completed)
        : def.targetScene === "city_map"
          ? Boolean(
              profile.sites.city_park?.completed &&
                profile.sites.city_castle?.completed &&
                profile.sites.city_skyscraper?.completed
            )
          : false;

      const sign = this.createSignMesh(
        def.id,
        def.label,
        def.subtitle,
        def.targetScene,
        def.siteId,
        def.pos,
        completed
      );
      this.signs.push(sign);
      this.root.add(sign.group);
    }
  }

  private createSignMesh(
    id: string,
    label: string,
    subtitle: string,
    targetScene: SceneId,
    siteId: SiteId | undefined,
    pos: [number, number, number],
    completed: boolean
  ): InteractiveSign {
    const group = new THREE.Group();
    group.position.set(pos[0], pos[1], pos[2]);

    // Steel post
    const postGeo = this.track(new THREE.CylinderGeometry(0.12, 0.14, 2.2, 8));
    const postMat = this.makeMat({ color: TONKA_STEEL, metalness: 0.6, roughness: 0.4 });
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.y = 1.1;
    post.castShadow = true;
    group.add(post);

    // Procedural yellow-and-black construction sign texture
    const tex = this.createSignTexture(label, subtitle, completed);
    const boardGeo = this.track(new THREE.BoxGeometry(3.1, 1.5, 0.22));
    const boardMaterial = this.makeMat({
      map: tex,
      emissive: new THREE.Color(TONKA_YELLOW),
      emissiveIntensity: 0.08,
      roughness: 0.35,
      metalness: 0.15,
    });
    const boardMesh = new THREE.Mesh(boardGeo, boardMaterial);
    boardMesh.position.y = 2.35;
    boardMesh.castShadow = true;
    group.add(boardMesh);

    // Subtle ground glow ring
    const ringGeo = this.track(new THREE.RingGeometry(1.15, 1.55, 24));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = this.track(
      new THREE.MeshBasicMaterial({
        color: completed ? GOLD_COLOR : TONKA_YELLOW,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
      })
    );
    const glowRing = new THREE.Mesh(ringGeo, ringMat);
    glowRing.position.y = 0.06;
    group.add(glowRing);

    // Generous invisible raycast hit-box for easy desktop & mobile tapping
    const hitGeo = this.track(new THREE.BoxGeometry(3.6, 3.6, 2.2));
    const hitMat = this.track(new THREE.MeshBasicMaterial({ visible: false }));
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.y = 1.9;
    group.add(hitMesh);

    // Earned Gold-Star completion badge
    let starMesh: THREE.Mesh | null = null;
    if (completed) {
      starMesh = this.createGoldStarMesh();
      starMesh.position.set(0, 3.55, 0);
      group.add(starMesh);
    }

    return {
      id,
      label,
      subtitle,
      targetScene,
      siteId,
      group,
      boardMesh,
      boardMaterial,
      hitMesh,
      glowRing,
      starMesh,
      baseY: pos[1],
      hovered: false,
    };
  }

  private createSignTexture(
    label: string,
    subtitle: string,
    completed: boolean
  ): THREE.CanvasTexture {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 256;
    const c = canvas.getContext("2d");
    if (c) {
      // Bright Tonka yellow background
      c.fillStyle = "#f5b800";
      c.fillRect(0, 0, 512, 256);

      // Black hazard stripe border
      c.fillStyle = "#181a1e";
      c.fillRect(0, 0, 512, 26);
      c.fillRect(0, 230, 512, 26);
      c.fillStyle = "#f5b800";
      for (let x = -30; x < 540; x += 48) {
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x + 22, 0);
        c.lineTo(x + 8, 26);
        c.lineTo(x - 14, 26);
        c.closePath();
        c.fill();

        c.beginPath();
        c.moveTo(x, 230);
        c.lineTo(x + 22, 230);
        c.lineTo(x + 8, 256);
        c.lineTo(x - 14, 256);
        c.closePath();
        c.fill();
      }

      // Inner dark outline
      c.strokeStyle = "#181a1e";
      c.lineWidth = 8;
      c.strokeRect(14, 34, 484, 188);

      // Bold title
      c.fillStyle = "#15171a";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = "900 54px system-ui, -apple-system, sans-serif";
      c.fillText(label, 256, 108);

      // Subtitle
      c.font = "700 30px system-ui, -apple-system, sans-serif";
      c.fillStyle = completed ? "#125c22" : "#3a2b00";
      c.fillText(completed ? `★ ${subtitle.toUpperCase()} ★` : subtitle, 256, 174);
    }

    const texture = this.track(new THREE.CanvasTexture(canvas));
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  private createGoldStarMesh(): THREE.Mesh {
    const shape = new THREE.Shape();
    const outer = 0.56;
    const inner = 0.24;
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const angle = (i * Math.PI) / 5 - Math.PI / 2;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();

    const geo = this.track(
      new THREE.ExtrudeGeometry(shape, {
        depth: 0.16,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.04,
        bevelSegments: 2,
      })
    );
    geo.center();

    const mat = this.makeMat({
      color: GOLD_COLOR,
      emissive: 0x9c6e00,
      emissiveIntensity: 0.45,
      metalness: 0.85,
      roughness: 0.18,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    return mesh;
  }

  // ---------------------------------------------------------------------------
  // Animated Passing Tonka Trucks (using 1996 iso96_world_data.json splines)
  // ---------------------------------------------------------------------------

  private buildPassingTrucks(worldData: Iso96WorldData | null): void {
    const roadLoop: THREE.Vector3[] = [
      new THREE.Vector3(-13, 0.62, -8),
      new THREE.Vector3(-3, 0.62, -11),
      new THREE.Vector3(8, 0.62, -10),
      new THREE.Vector3(16, 0.62, -3),
      new THREE.Vector3(15, 0.62, 8),
      new THREE.Vector3(3, 0.62, 12),
      new THREE.Vector3(-10, 0.62, 11),
      new THREE.Vector3(-16, 0.62, 2),
    ];

    // Blend authentic 1996 path12 / path21 / path41 delta offsets onto world splines
    const isoSpline1 = this.buildCurveFromIsoPath(
      worldData?.paths.path21,
      roadLoop,
      0.012
    );
    const isoSpline2 = this.buildCurveFromIsoPath(
      worldData?.paths.path41,
      [...roadLoop].reverse(),
      0.008
    );

    const configs: Array<{
      curve: THREE.CatmullRomCurve3;
      progress: number;
      speed: number;
      variant: "dump" | "loader" | "mixer";
    }> = [
      { curve: isoSpline1, progress: 0.05, speed: 0.042, variant: "dump" },
      { curve: isoSpline1, progress: 0.55, speed: 0.038, variant: "loader" },
      { curve: isoSpline2, progress: 0.25, speed: 0.035, variant: "mixer" },
      { curve: isoSpline2, progress: 0.78, speed: 0.045, variant: "dump" },
    ];

    for (let i = 0; i < configs.length; i++) {
      const cfg = configs[i];
      if (!cfg) continue;
      const mini = this.createMiniTonkaTruck(cfg.variant);
      this.trucks.push({
        group: mini.group,
        wheels: mini.wheels,
        beacon: mini.beacon,
        curve: cfg.curve,
        progress: cfg.progress,
        speed: cfg.speed,
        bobPhase: i * 1.7,
      });
      this.root.add(mini.group);
    }
  }

  private buildCurveFromIsoPath(
    pathData: Iso96PathData | undefined,
    fallbackLoop: THREE.Vector3[],
    deltaScale: number
  ): THREE.CatmullRomCurve3 {
    if (!pathData || pathData.segments.length === 0) {
      return new THREE.CatmullRomCurve3(fallbackLoop, true);
    }

    // Extract subtle 1996 delta modulation so the trucks follow the Tonka Land road
    // while honoring the authentic iso96_world_data.json path curvature.
    const modulated = fallbackLoop.map((pt, idx) => {
      const seg = pathData.segments[idx % pathData.segments.length];
      if (!seg || seg.length === 0) return pt.clone();
      const sample = seg[Math.min(idx + 1, seg.length - 1)] ?? seg[0];
      if (!sample) return pt.clone();
      return new THREE.Vector3(
        pt.x + sample.x * deltaScale,
        pt.y,
        pt.z + sample.y * deltaScale
      );
    });

    return new THREE.CatmullRomCurve3(modulated, true);
  }

  private createMiniTonkaTruck(variant: "dump" | "loader" | "mixer"): {
    group: THREE.Group;
    wheels: THREE.Object3D[];
    beacon: THREE.Mesh;
  } {
    const group = new THREE.Group();
    const yellowMat = this.makeMat({ color: TONKA_YELLOW, roughness: 0.35, metalness: 0.3 });
    const blackMat = this.makeMat({ color: TONKA_BLACK, roughness: 0.7 });
    const glassMat = this.makeMat({ color: 0x2a455e, roughness: 0.2, metalness: 0.4 });
    const beaconMat = this.makeMat({
      color: 0xff8c00,
      emissive: 0xff7700,
      emissiveIntensity: 0.8,
    });

    // Chassis
    const chassisGeo = this.track(new THREE.BoxGeometry(0.95, 0.28, 1.85));
    const chassis = new THREE.Mesh(chassisGeo, blackMat);
    chassis.position.y = 0.34;
    chassis.castShadow = true;
    group.add(chassis);

    // Cab (+Z forward)
    const cabGeo = this.track(new THREE.BoxGeometry(0.86, 0.62, 0.7));
    const cab = new THREE.Mesh(cabGeo, yellowMat);
    cab.position.set(0, 0.76, 0.46);
    cab.castShadow = true;
    group.add(cab);

    const windGeo = this.track(new THREE.BoxGeometry(0.76, 0.32, 0.74));
    const wind = new THREE.Mesh(windGeo, glassMat);
    wind.position.set(0, 0.84, 0.46);
    group.add(wind);

    // Rear working body by variant
    if (variant === "dump") {
      const bedGeo = this.track(new THREE.BoxGeometry(0.96, 0.5, 1.0));
      const bed = new THREE.Mesh(bedGeo, yellowMat);
      bed.position.set(0, 0.72, -0.42);
      bed.castShadow = true;
      group.add(bed);
    } else if (variant === "mixer") {
      const drumGeo = this.track(new THREE.CylinderGeometry(0.38, 0.44, 1.05, 10));
      const drum = new THREE.Mesh(drumGeo, yellowMat);
      drum.rotation.x = Math.PI / 2 - 0.25;
      drum.position.set(0, 0.8, -0.38);
      drum.castShadow = true;
      group.add(drum);
    } else {
      const scoopGeo = this.track(new THREE.BoxGeometry(1.05, 0.36, 0.42));
      const scoop = new THREE.Mesh(scoopGeo, yellowMat);
      scoop.position.set(0, 0.34, 1.08);
      scoop.castShadow = true;
      group.add(scoop);
    }

    // Amber beacon
    const beaconGeo = this.track(new THREE.CylinderGeometry(0.08, 0.1, 0.16, 8));
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(0, 1.15, 0.46);
    group.add(beacon);

    // 4 treaded wheels
    const wheels: THREE.Object3D[] = [];
    const wheelGeo = this.track(new THREE.CylinderGeometry(0.24, 0.24, 0.18, 12));
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelPos: Array<[number, number]> = [
      [-0.5, 0.56],
      [0.5, 0.56],
      [-0.5, -0.56],
      [0.5, -0.56],
    ];
    for (const [wx, wz] of wheelPos) {
      const w = new THREE.Mesh(wheelGeo, blackMat);
      w.position.set(wx, 0.24, wz);
      w.castShadow = true;
      group.add(w);
      wheels.push(w);
    }

    return { group, wheels, beacon };
  }

  // ---------------------------------------------------------------------------
  // Animated Yellow Tonka Helicopter Flyby
  // ---------------------------------------------------------------------------

  private buildHelicopter(): void {
    const group = new THREE.Group();
    const yellowMat = this.makeMat({ color: TONKA_YELLOW, roughness: 0.3, metalness: 0.35 });
    const blackMat = this.makeMat({ color: TONKA_BLACK, roughness: 0.6 });
    const glassMat = this.makeMat({ color: 0x264866, roughness: 0.15, metalness: 0.5 });

    // Fuselage (+Z nose)
    const bodyGeo = this.track(new THREE.SphereGeometry(0.85, 14, 10));
    const body = new THREE.Mesh(bodyGeo, yellowMat);
    body.scale.set(0.95, 0.88, 1.55);
    body.castShadow = true;
    group.add(body);

    // Tinted canopy
    const canopyGeo = this.track(new THREE.SphereGeometry(0.66, 12, 8));
    const canopy = new THREE.Mesh(canopyGeo, glassMat);
    canopy.position.set(0, 0.16, 0.45);
    canopy.scale.set(0.9, 0.78, 1.15);
    group.add(canopy);

    // Tail boom
    const boomGeo = this.track(new THREE.CylinderGeometry(0.14, 0.24, 2.2, 8));
    boomGeo.rotateX(Math.PI / 2);
    const boom = new THREE.Mesh(boomGeo, yellowMat);
    boom.position.set(0, 0.12, -1.75);
    boom.castShadow = true;
    group.add(boom);

    // Landing skids
    const skidGeo = this.track(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6));
    skidGeo.rotateX(Math.PI / 2);
    const skidL = new THREE.Mesh(skidGeo, blackMat);
    skidL.position.set(-0.62, -0.78, 0.1);
    group.add(skidL);
    const skidR = new THREE.Mesh(skidGeo, blackMat);
    skidR.position.set(0.62, -0.78, 0.1);
    group.add(skidR);

    // Main spinning 4-blade rotor
    const mainRotor = new THREE.Group();
    mainRotor.position.set(0, 0.92, 0);
    const bladeGeo = this.track(new THREE.BoxGeometry(4.2, 0.04, 0.18));
    const blade1 = new THREE.Mesh(bladeGeo, blackMat);
    const blade2 = new THREE.Mesh(bladeGeo, blackMat);
    blade2.rotation.y = Math.PI / 2;
    mainRotor.add(blade1, blade2);
    group.add(mainRotor);

    // Tail rotor
    const tailRotor = new THREE.Group();
    tailRotor.position.set(0.18, 0.2, -2.75);
    const tBladeGeo = this.track(new THREE.BoxGeometry(0.04, 0.85, 0.1));
    tailRotor.add(new THREE.Mesh(tBladeGeo, blackMat));
    group.add(tailRotor);

    // Hit mesh for clicking helicopter
    const hitGeo = this.track(new THREE.SphereGeometry(2.0, 8, 8));
    const hitMat = this.track(new THREE.MeshBasicMaterial({ visible: false }));
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    group.add(hitMesh);

    const curve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-16, 9.5, -10),
        new THREE.Vector3(2, 11.2, -16),
        new THREE.Vector3(16, 10.0, -4),
        new THREE.Vector3(10, 9.2, 12),
        new THREE.Vector3(-6, 10.8, 14),
        new THREE.Vector3(-18, 9.5, 4),
      ],
      true
    );

    this.helicopter = {
      group,
      mainRotor,
      tailRotor,
      hitMesh,
      curve,
      progress: 0.15,
      speed: 0.048,
      flybyCooldown: 4,
      spinBoost: 0,
    };
    this.root.add(group);
  }
}
