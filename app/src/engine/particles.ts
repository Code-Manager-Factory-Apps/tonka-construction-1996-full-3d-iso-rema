import * as THREE from "three";

export type ParticleKind = "ore" | "dirt" | "snow" | "cement" | "sparks" | "paintMist" | "washFoam" | "exhaust" | "confetti";
export interface ParticleOptions { count?: number; position?: THREE.Vector3; velocity?: THREE.Vector3; spread?: number; lifetime?: number; }
interface Particle { mesh: THREE.Mesh; velocity: THREE.Vector3; age: number; lifetime: number; }

const colors: Record<ParticleKind, number[]> = {
  ore: [0x9b4428, 0x4c3430, 0xd17c44], dirt: [0x765033, 0x9a6a3d, 0x493323], snow: [0xe8f5ff, 0xb9d8ee],
  cement: [0xbfc3c2, 0x92999b], sparks: [0xffc342, 0xff7629, 0xfff0a3], paintMist: [0xf5b800, 0xffdf55],
  washFoam: [0xe8fbff, 0x9bddeb], exhaust: [0x737b80, 0xabb0b1], confetti: [0xf5b800, 0xe94e3d, 0x2d9cdb, 0x78b84a],
};

/** Reuses meshes and geometries; call dispose when the owning scene is removed. */
export class ParticleEmitter {
  readonly group = new THREE.Group();
  private readonly pool: Particle[] = [];
  private readonly geometries = new Map<string, THREE.BufferGeometry>();
  private readonly materials = new Map<number, THREE.MeshBasicMaterial>();
  private disposed = false;

  constructor(readonly capacity = 180) {
    this.group.name = "tonka-particle-pool";
    for (let i = 0; i < capacity; i++) {
      const mesh = new THREE.Mesh(this.geometry("box"), this.material(0xffffff));
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.pool.push({ mesh, velocity: new THREE.Vector3(), age: 1, lifetime: 1 });
    }
  }

  emit(kind: ParticleKind, options: ParticleOptions = {}): number {
    if (this.disposed) return 0;
    const count = Math.max(0, Math.min(options.count ?? 12, this.capacity));
    const origin = options.position ?? new THREE.Vector3();
    const baseVelocity = options.velocity ?? new THREE.Vector3(0, 2.5, 0);
    const spread = options.spread ?? 1;
    let emitted = 0;
    for (const particle of this.pool) {
      if (particle.mesh.visible) continue;
      const color = colors[kind][Math.floor(Math.random() * colors[kind].length)] ?? 0xffffff;
      particle.mesh.material = this.material(color);
      particle.mesh.geometry = kind === "sparks" || kind === "ore" ? this.geometry("box") : this.geometry("sphere");
      particle.mesh.position.copy(origin).add(new THREE.Vector3((Math.random() - .5) * spread, (Math.random() - .5) * spread * .4, (Math.random() - .5) * spread));
      const scale = kind === "sparks" ? 0.045 : 0.06 + Math.random() * 0.09;
      particle.mesh.scale.setScalar(scale);
      particle.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      particle.velocity.copy(baseVelocity).add(new THREE.Vector3((Math.random() - .5) * spread * 2, Math.random() * spread, (Math.random() - .5) * spread * 2));
      particle.age = 0;
      particle.lifetime = options.lifetime ?? (kind === "sparks" ? .45 : 1.1 + Math.random() * .8);
      particle.mesh.visible = true;
      emitted++;
      if (emitted >= count) break;
    }
    return emitted;
  }

  update(dt: number): void {
    const step = Math.min(Math.max(dt, 0), .05);
    for (const p of this.pool) {
      if (!p.mesh.visible) continue;
      p.age += step;
      if (p.age >= p.lifetime) { p.mesh.visible = false; continue; }
      p.velocity.y -= 4.2 * step;
      p.mesh.position.addScaledVector(p.velocity, step);
      p.mesh.rotation.x += step * 2; p.mesh.rotation.y += step * 1.4;
      const material = p.mesh.material;
      if (material instanceof THREE.MeshBasicMaterial) material.opacity = Math.max(0, 1 - p.age / p.lifetime);
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.group.clear();
    for (const geometry of this.geometries.values()) geometry.dispose();
    for (const material of this.materials.values()) material.dispose();
    this.geometries.clear(); this.materials.clear(); this.pool.length = 0;
  }

  private geometry(shape: "box" | "sphere"): THREE.BufferGeometry {
    let geometry = this.geometries.get(shape);
    if (!geometry) { geometry = shape === "box" ? new THREE.BoxGeometry(1, 1, 1) : new THREE.SphereGeometry(1, 7, 5); this.geometries.set(shape, geometry); }
    return geometry;
  }
  private material(color: number): THREE.MeshBasicMaterial {
    let material = this.materials.get(color);
    if (!material) { material = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }); this.materials.set(color, material); }
    return material;
  }
}
