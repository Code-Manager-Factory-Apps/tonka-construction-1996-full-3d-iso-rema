import * as THREE from "three";
import type { CameraMode, InputState, SceneController, SceneInitContext, VehicleId, VehicleRig } from "../types/game";
import { InputController } from "./inputController";

export interface SceneHostOptions {
  antialias?: boolean;
  shadows?: boolean;
  onInput?: (input: InputState, dt: number) => void;
  onObjectPick?: (object: THREE.Object3D, event: PointerEvent) => void;
  onVehicleSelect?: (vehicleId: VehicleId) => void;
  onEscape?: () => void;
}
export type SceneHostContext = Omit<SceneInitContext, "scene" | "camera" | "renderer">;

/** Owns renderer, environment, frame loop, camera rig, and active scene lifetime. */
export class SceneHost {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 1, .1, 1200);
  readonly renderer: THREE.WebGLRenderer;
  readonly raycaster = new THREE.Raycaster();
  readonly input: InputController;
  private readonly resizeObserver: ResizeObserver;
  private readonly clock = new THREE.Clock();
  private readonly pointer = new THREE.Vector2();
  private activeScene: SceneController | null = null;
  private ground: THREE.Object3D | null = null;
  private vehicle: VehicleRig | null = null;
  private mode: CameraMode = "overview";
  private running = false;
  private raf = 0;
  private drag: { id: number; x: number; y: number; moved: boolean } | null = null;
  private readonly touchPoints = new Map<number, THREE.Vector2>();
  private pinchDistance: number | null = null;
  private orbitYaw = 0;
  private orbitPitch = .62;
  private zoom = 1;
  private readonly lookTarget = new THREE.Vector3();
  private readonly desiredPosition = new THREE.Vector3();
  private readonly ownedEnvironment: THREE.Object3D[] = [];
  private readonly onWheelBound = (event: WheelEvent) => this.onWheel(event);
  private readonly onPointerDownBound = (event: PointerEvent) => this.onPointerDown(event);
  private readonly onPointerMoveBound = (event: PointerEvent) => this.onPointerMove(event);
  private readonly onPointerUpBound = (event: PointerEvent) => this.onPointerUp(event);

  constructor(readonly container: HTMLElement, private readonly options: SceneHostOptions = {}) {
    this.renderer = new THREE.WebGLRenderer({ antialias: options.antialias ?? true, alpha: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(Math.max(container.clientWidth, 1), Math.max(container.clientHeight, 1), false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = options.shadows ?? true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.renderer.domElement.style.touchAction = "none";
    this.container.style.position ||= "relative";
    this.container.append(this.renderer.domElement);
    this.buildEnvironment();
    this.input = new InputController(container, { onEscape: options.onEscape });
    this.renderer.domElement.addEventListener("wheel", this.onWheelBound, { passive: false });
    this.renderer.domElement.addEventListener("pointerdown", this.onPointerDownBound);
    window.addEventListener("pointermove", this.onPointerMoveBound);
    window.addEventListener("pointerup", this.onPointerUpBound);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
  }

  get cameraMode(): CameraMode { return this.mode; }
  get currentScene(): SceneController | null { return this.activeScene; }

  async setScene(controller: SceneController, context: SceneHostContext): Promise<void> {
    this.clearActiveScene();
    this.activeScene = controller;
    try { await controller.mount({ ...context, scene: this.scene, camera: this.camera, renderer: this.renderer }); }
    catch (error) { this.clearActiveScene(); throw error; }
    controller.onCameraModeChange?.(this.mode);
    this.start();
  }

  setGround(object: THREE.Object3D | null): void { this.ground = object; }
  setVehicle(vehicle: VehicleRig | null): void { this.vehicle = vehicle; }
  setCameraMode(mode: CameraMode): void { this.mode = mode; this.activeScene?.onCameraModeChange?.(mode); }
  cycleCameraMode(): CameraMode { this.setCameraMode(this.mode === "chase" ? "overview" : this.mode === "overview" ? "cab" : "chase"); return this.mode; }
  setVehicleById(id: VehicleId): void { this.activeScene?.onVehicleSelect?.(id); this.options.onVehicleSelect?.(id); }

  start(): void { if (this.running) return; this.running = true; this.clock.start(); this.raf = requestAnimationFrame(this.frame); }
  stop(): void { this.running = false; cancelAnimationFrame(this.raf); }

  dispose(): void {
    this.stop(); this.clearActiveScene(); this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener("wheel", this.onWheelBound);
    this.renderer.domElement.removeEventListener("pointerdown", this.onPointerDownBound);
    window.removeEventListener("pointermove", this.onPointerMoveBound); window.removeEventListener("pointerup", this.onPointerUpBound);
    this.input.dispose();
    for (const object of this.ownedEnvironment) this.scene.remove(object);
    for (const object of this.ownedEnvironment) this.disposeObjectTree(object);
    this.ownedEnvironment.length = 0;
    this.renderer.dispose(); this.renderer.forceContextLoss(); this.renderer.domElement.remove();
  }

  private buildEnvironment(): void {
    const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { top: { value: new THREE.Color(0x398ac4) }, bottom: { value: new THREE.Color(0xd6eff7) } }, vertexShader: "varying vec3 vWorld; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vWorld=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }", fragmentShader: "varying vec3 vWorld; uniform vec3 top; uniform vec3 bottom; void main(){ float h=normalize(vWorld).y; gl_FragColor=vec4(mix(bottom,top,smoothstep(-0.15,0.8,h)),1.0); }" }));
    sky.name = "procedural-sky-dome"; this.scene.add(sky); this.ownedEnvironment.push(sky);
    this.scene.background = new THREE.Color(0xb9dcec);
    const hemi = new THREE.HemisphereLight(0xd9f2ff, 0x806344, 1.45); hemi.name = "sky-fill"; this.scene.add(hemi); this.ownedEnvironment.push(hemi);
    const sun = new THREE.DirectionalLight(0xfff0cf, 3.2); sun.name = "sun-key"; sun.position.set(-35, 55, 22); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.left = -80; sun.shadow.camera.right = 80; sun.shadow.camera.top = 80; sun.shadow.camera.bottom = -80; sun.shadow.bias = -.0002;
    this.scene.add(sun, sun.target); this.ownedEnvironment.push(sun, sun.target);
    this.camera.position.set(18, 19, 25); this.camera.lookAt(0, 0, 0);
  }

  private frame = (): void => {
    if (!this.running) return;
    const dt = Math.min(this.clock.getDelta(), 1 / 20);
    const input = this.input.sample();
    if (input.cameraToggleJustPressed) this.cycleCameraMode();
    if (this.vehicle) this.updateCamera(dt);
    this.activeScene?.update(dt, input);
    this.options.onInput?.(input, dt);
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.frame);
  };

  private updateCamera(dt: number): void {
    const vehicle = this.vehicle;
    if (!vehicle) return;
    if (this.mode === "cab") {
      vehicle.cabCameraAnchor.getWorldPosition(this.camera.position);
      vehicle.cabCameraAnchor.getWorldQuaternion(this.camera.quaternion);
      return;
    }
    const position = vehicle.group.position;
    const yaw = vehicle.group.rotation.y + this.orbitYaw;
    this.lookTarget.set(position.x, position.y + 1.1, position.z);
    const distance = (this.mode === "chase" ? 8 : 24) * this.zoom;
    const pitch = this.mode === "chase" ? Math.max(.18, Math.min(1.15, this.orbitPitch)) : Math.max(.35, Math.min(1.25, this.orbitPitch));
    this.desiredPosition.set(position.x - Math.sin(yaw) * distance * Math.cos(pitch), position.y + distance * Math.sin(pitch) + (this.mode === "chase" ? 1.6 : 1), position.z - Math.cos(yaw) * distance * Math.cos(pitch));
    this.camera.position.lerp(this.desiredPosition, 1 - Math.exp(-dt * 5));
    this.camera.lookAt(this.lookTarget);
  }

  private resize(): void {
    const width = Math.max(1, this.container.clientWidth), height = Math.max(1, this.container.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height; this.camera.updateProjectionMatrix(); this.activeScene?.onResize?.(width, height);
  }
  private onWheel(event: WheelEvent): void { event.preventDefault(); this.zoom = Math.max(.55, Math.min(2.6, this.zoom * Math.exp(event.deltaY * .001))); }
  private onPointerDown(event: PointerEvent): void {
    if (event.pointerType === "touch") {
      this.touchPoints.set(event.pointerId, new THREE.Vector2(event.clientX, event.clientY));
      if (this.touchPoints.size === 2) { const points = [...this.touchPoints.values()]; this.pinchDistance = points[0]!.distanceTo(points[1]!); this.drag = null; return; }
    }
    if (event.button !== 0 || (event.target as HTMLElement).dataset.tonkaControl) return;
    this.drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
  }
  private onPointerMove(event: PointerEvent): void {
    if (this.touchPoints.has(event.pointerId)) {
      this.touchPoints.set(event.pointerId, new THREE.Vector2(event.clientX, event.clientY));
      if (this.touchPoints.size === 2) {
        const points = [...this.touchPoints.values()], distance = points[0]!.distanceTo(points[1]!);
        if (this.pinchDistance !== null) this.zoom = Math.max(.55, Math.min(2.6, this.zoom * this.pinchDistance / Math.max(distance, 1)));
        this.pinchDistance = distance; return;
      }
    }
    if (!this.drag || event.pointerId !== this.drag.id) return;
    const dx = event.clientX - this.drag.x, dy = event.clientY - this.drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) this.drag.moved = true;
    if (this.drag.moved) { this.orbitYaw -= dx * .006; this.orbitPitch = Math.max(.15, Math.min(1.4, this.orbitPitch + dy * .004)); }
    this.drag.x = event.clientX; this.drag.y = event.clientY;
  }
  private onPointerUp(event: PointerEvent): void {
    if (this.touchPoints.delete(event.pointerId)) { if (this.touchPoints.size < 2) this.pinchDistance = null; if (!this.drag || event.pointerId !== this.drag.id) return; }
    if (!this.drag || event.pointerId !== this.drag.id) return;
    const clicked = !this.drag.moved; this.drag = null;
    if (!clicked) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const roots = this.scene.children.filter((child) => !this.ownedEnvironment.includes(child));
    const hits = this.raycaster.intersectObjects(roots, true);
    const hit = hits[0];
    if (hit && this.ground && (hit.object === this.ground || this.isDescendantOf(hit.object, this.ground))) this.input.setWaypoint({ x: hit.point.x, y: hit.point.y, z: hit.point.z });
    if (hit) this.options.onObjectPick?.(hit.object, event);
    this.activeScene?.onPointerDown?.(this.pointer.x, this.pointer.y, this.raycaster);
  }
  private isDescendantOf(object: THREE.Object3D, root: THREE.Object3D): boolean { let current: THREE.Object3D | null = object; while (current) { if (current === root) return true; current = current.parent; } return false; }
  private clearActiveScene(): void {
    if (this.activeScene) { this.activeScene.dispose(); this.activeScene = null; }
    this.ground = null; this.vehicle = null;
    const keep = new Set(this.ownedEnvironment);
    for (const child of [...this.scene.children]) if (!keep.has(child)) { this.scene.remove(child); this.disposeObjectTree(child); }
  }
  private disposeObjectTree(root: THREE.Object3D): void {
    const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>();
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry) geometries.add(mesh.geometry);
      const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      for (const material of mats) { materials.add(material); for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value); }
      const light = object as THREE.Light & { shadow?: { map?: THREE.RenderTarget | null } };
      light.shadow?.map?.dispose();
    });
    for (const texture of textures) texture.dispose(); for (const material of materials) material.dispose(); for (const geometry of geometries) geometry.dispose();
  }
}
