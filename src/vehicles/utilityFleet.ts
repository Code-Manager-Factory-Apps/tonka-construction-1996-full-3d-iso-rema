import * as THREE from "three";
import type { VehicleActionState, VehicleId, VehicleRig } from "../types/game";

export interface FleetRigParts {
  group: THREE.Group;
  bodyPaint: THREE.MeshStandardMaterial[];
  wheels: THREE.Object3D[];
  beacons: THREE.Mesh[];
  headlights: THREE.SpotLight[];
  parts: Record<string, THREE.Object3D>;
  cabCameraAnchor: THREE.Object3D;
  grime: THREE.MeshStandardMaterial[];
  animate: (dt: number, speed: number, state: VehicleActionState) => void;
}

const yellow = 0xffc928;
const black = 0x17191b;
const steel = 0x92999d;

export function makeMaterials(): {
  paint: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  grime: THREE.MeshStandardMaterial;
} {
  return {
    paint: new THREE.MeshStandardMaterial({ color: yellow, metalness: 0.42, roughness: 0.32 }),
    dark: new THREE.MeshStandardMaterial({ color: black, metalness: 0.3, roughness: 0.52 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x161719, roughness: 0.92 }),
    metal: new THREE.MeshStandardMaterial({ color: steel, metalness: 0.82, roughness: 0.28 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x4d899b, metalness: 0.28, roughness: 0.16, transparent: true, opacity: 0.72 }),
    grime: new THREE.MeshStandardMaterial({ color: 0x49351d, transparent: true, opacity: 0, depthWrite: false, roughness: 1 }),
  };
}

export function box(parent: THREE.Object3D, size: [number, number, number], position: [number, number, number], material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function cylinder(parent: THREE.Object3D, radiusTop: number, radiusBottom: number, height: number, position: [number, number, number], material: THREE.Material, segments = 12): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), material);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function addWheel(parent: THREE.Object3D, x: number, y: number, z: number, radius: number, materials: ReturnType<typeof makeMaterials>, wheels: THREE.Object3D[], parts: Record<string, THREE.Object3D>): THREE.Group {
  const wheel = new THREE.Group();
  wheel.position.set(x, y, z);
  parent.add(wheel);
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.24, 16), materials.rubber);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  wheel.add(tire);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.42, radius * 0.42, 0.255, 12), materials.metal);
  cap.rotation.z = Math.PI / 2;
  wheel.add(cap);
  parts[`wheel-cap-${wheels.length}`] = cap;
  // Chunky molded tread blocks.
  for (let i = 0; i < 10; i += 1) {
    const tread = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.12), materials.rubber);
    const a = (i / 10) * Math.PI * 2;
    tread.position.set(0, Math.sin(a) * radius, Math.cos(a) * radius);
    tread.rotation.x = a;
    wheel.add(tread);
  }
  wheels.push(wheel);
  return wheel;
}

function addChassis(group: THREE.Group, id: VehicleId, materials: ReturnType<typeof makeMaterials>, wheels: THREE.Object3D[], parts: Record<string, THREE.Object3D>, paint: THREE.MeshStandardMaterial[]): void {
  const trackVehicle = id === "bulldozer" || id === "excavator";
  box(group, [1.65, 0.48, 3.25], [0, 0.75, 0], materials.dark);
  box(group, [1.55, 0.55, 2.45], [0, 1.05, 0.12], materials.paint);
  paint.push(materials.paint);
  if (trackVehicle) {
    for (const x of [-0.88, 0.88]) {
      const track = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.78, 3.15), materials.rubber);
      track.position.set(x, 0.62, 0);
      track.castShadow = true;
      group.add(track);
      for (let i = 0; i < 7; i += 1) cylinder(group, 0.26, 0.26, 0.12, [x, 0.65, -1.15 + i * 0.38], materials.metal, 10);
      wheels.push(track);
    }
  } else {
    for (const z of [-1.12, 1.02]) for (const x of [-0.86, 0.86]) addWheel(group, x, 0.58, z, 0.48, materials, wheels, parts);
  }
  box(group, [1.12, 0.95, 1.22], [0, 1.6, 0.8], materials.paint);
  paint.push(materials.paint);
  box(group, [0.92, 0.56, 1.24], [0, 1.73, 0.83], materials.glass);
  box(group, [1.2, 0.12, 1.28], [0, 2.15, 0.8], materials.dark);
}

function makeTow(group: THREE.Group, m: ReturnType<typeof makeMaterials>, parts: Record<string, THREE.Object3D>): (state: VehicleActionState) => void {
  const pivot = new THREE.Group(); pivot.position.set(0, 1.22, -1.05); group.add(pivot);
  box(pivot, [0.35, 0.28, 1.7], [0, 0.12, -0.75], m.paint);
  box(pivot, [0.22, 0.18, 1.18], [0, 0.48, -1.48], m.metal);
  const winch = new THREE.Group(); winch.position.set(0, 0.55, -1.95); pivot.add(winch);
  cylinder(winch, 0.16, 0.16, 0.3, [0, 0, 0], m.metal);
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 8), m.dark); cable.position.y = -0.52; winch.add(cable);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.035, 8, 12, Math.PI * 1.6), m.metal); hook.position.y = -1.08; hook.rotation.z = Math.PI; winch.add(hook);
  parts.boom = pivot; parts.winch = winch; parts.hook = hook;
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.17, 12), new THREE.MeshStandardMaterial({ color: 0xff9d00, emissive: 0x994400 }));
  beacon.position.set(0, 2.32, 0.65); group.add(beacon); parts.beacon = beacon;
  box(group, [1.55, 0.15, 0.35], [0, 1.0, -1.45], m.dark);
  return (state) => {
    pivot.rotation.x = -0.2 - Math.sin(performance.now() * 0.001) * 0.04;
    const drop = state.working ? 0.35 + state.workProgress * 1.15 : 0.25;
    cable.scale.y = drop;
    cable.position.y = -drop * 0.5;
    hook.position.y = -drop - 0.56;
  };
}

function makeCrane(group: THREE.Group, m: ReturnType<typeof makeMaterials>, parts: Record<string, THREE.Object3D>): (dt: number) => void {
  const turntable = new THREE.Group(); turntable.position.set(0, 1.3, -0.12); group.add(turntable);
  cylinder(turntable, 0.72, 0.82, 0.2, [0, 0, 0], m.metal);
  box(turntable, [0.8, 0.48, 0.92], [0, 0.32, 0], m.paint);
  const jib = new THREE.Group(); jib.position.set(0, 0.55, 0); turntable.add(jib);
  // Open lattice boom, assembled from rails and diagonal braces.
  for (const x of [-0.2, 0.2]) box(jib, [0.08, 0.08, 3.8], [x, 0.18, -1.78], m.paint);
  for (const y of [0, 0.36]) box(jib, [0.08, 0.08, 3.8], [0, y, -1.78], m.paint);
  for (let i = 0; i < 8; i += 1) {
    const brace = box(jib, [0.055, 0.055, 0.46], [0, 0.18, -0.25 - i * 0.45], m.metal);
    brace.rotation.x = i % 2 ? 0.8 : -0.8;
  }
  const trolley = new THREE.Group(); trolley.position.set(0, -0.06, -2.95); jib.add(trolley);
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 8), m.dark); cable.position.y = -0.65; trolley.add(cable);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 8, 12, Math.PI * 1.65), m.metal); hook.rotation.z = Math.PI; hook.position.y = -1.2; trolley.add(hook);
  const load = new THREE.Group(); load.position.set(0, -1.48, 0); trolley.add(load);
  const beam = box(load, [0.55, 0.24, 1.25], [0, 0, 0], m.metal);
  beam.name = "steel-beam-load";
  const stone = box(load, [0.62, 0.52, 0.72], [0, 0, 0], new THREE.MeshStandardMaterial({ color: 0x77736a, roughness: 0.94 }));
  stone.name = "stone-block-load"; stone.visible = false;
  load.visible = false;
  parts.turntable = turntable; parts.jib = jib; parts.trolley = trolley; parts.hook = hook; parts.load = load;
  return (dt: number) => { turntable.rotation.y += dt * 0.22; trolley.position.z = -2.1 - 0.75 * (0.5 + 0.5 * Math.sin(performance.now() * 0.0007)); };
}

function makeGrader(group: THREE.Group, m: ReturnType<typeof makeMaterials>, parts: Record<string, THREE.Object3D>): () => void {
  const articulated = new THREE.Group(); articulated.position.set(0, 0.8, -0.25); group.add(articulated);
  box(articulated, [0.22, 0.12, 2.4], [0, 0.1, 0], m.metal);
  const blade = new THREE.Group(); blade.position.set(0, -0.2, -0.25); articulated.add(blade);
  const board = box(blade, [1.85, 0.2, 0.35], [0, 0, 0], m.metal); board.rotation.y = -0.16;
  parts.articulation = articulated; parts.blade = blade;
  return () => { articulated.rotation.y = Math.sin(performance.now() * 0.00055) * 0.1; blade.rotation.z = -0.12 + Math.sin(performance.now() * 0.001) * 0.08; blade.position.y = -0.2 + Math.sin(performance.now() * 0.0013) * 0.1; };
}

function makePaver(group: THREE.Group, m: ReturnType<typeof makeMaterials>, parts: Record<string, THREE.Object3D>): () => void {
  box(group, [1.35, 0.65, 0.85], [0, 1.32, -1.15], m.dark);
  const hopper = box(group, [1.48, 0.6, 0.85], [0, 1.57, -1.08], m.paint); hopper.rotation.x = -0.12;
  const screed = new THREE.Group(); screed.position.set(0, 0.66, -1.72); group.add(screed);
  box(screed, [2.05, 0.18, 0.38], [0, 0, 0], m.metal);
  for (const x of [-0.75, -0.4, 0, 0.4, 0.75]) cylinder(screed, 0.06, 0.06, 0.42, [x, 0.11, 0], m.paint, 10);
  parts.hopper = hopper; parts.screed = screed;
  return () => { screed.position.y = 0.66 + Math.sin(performance.now() * 0.002) * 0.012; };
}

function makeRoller(group: THREE.Group, m: ReturnType<typeof makeMaterials>, parts: Record<string, THREE.Object3D>, wheels: THREE.Object3D[]): () => void {
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.69, 0.69, 1.5, 24), m.metal);
  drum.rotation.z = Math.PI / 2; drum.position.set(0, 0.69, 1.08); drum.castShadow = true; group.add(drum); wheels.push(drum);
  const axle = new THREE.Group(); axle.position.copy(drum.position); group.add(axle); parts.drum = drum;
  return () => { drum.rotation.x += 0.001; drum.position.y = 0.69 + Math.sin(performance.now() * 0.045) * 0.012; };
}

function makeMixer(group: THREE.Group, m: ReturnType<typeof makeMaterials>, parts: Record<string, THREE.Object3D>): () => void {
  const mount = new THREE.Group(); mount.position.set(0, 1.5, -0.5); mount.rotation.x = Math.PI / 2; group.add(mount);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.7, 1.55, 20, 1, false), m.paint); drum.rotation.z = Math.PI / 2; drum.castShadow = true; mount.add(drum);
  for (let i = 0; i < 3; i += 1) {
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.54 + i * 0.04, 0.045, 8, 24), m.dark);
    stripe.position.z = -0.5 + i * 0.5; mount.add(stripe);
  }
  const chute = new THREE.Group(); chute.position.set(0, 0.76, -1.6); group.add(chute);
  box(chute, [0.46, 0.12, 0.78], [0, 0, -0.28], m.metal); parts.drum = drum; parts.chute = chute;
  return () => { drum.rotation.y += 0.018; chute.rotation.x = -0.12 + Math.sin(performance.now() * 0.001) * 0.04; };
}

function makeGenericWork(group: THREE.Group, id: VehicleId, m: ReturnType<typeof makeMaterials>, parts: Record<string, THREE.Object3D>): () => void {
  if (id === "bulldozer") {
    const arms = new THREE.Group(); arms.position.set(0, 0.75, 1.25); group.add(arms);
    box(arms, [1.9, 0.28, 0.35], [0, 0.15, 0.7], m.paint); parts.blade = arms;
    return () => { arms.rotation.x = Math.sin(performance.now() * 0.001) * 0.13; };
  }
  if (id === "front_loader" || id === "excavator") {
    const boom = new THREE.Group(); boom.position.set(0, 1.35, id === "excavator" ? 0 : 1.15); group.add(boom);
    box(boom, [0.24, 0.24, 1.6], [0, 0.05, 0.65], m.paint);
    const bucket = box(boom, [0.72, 0.32, 0.55], [0, -0.12, 1.5], m.metal);
    parts.boom = boom; parts.bucket = bucket;
    return () => { boom.rotation.x = (id === "excavator" ? -0.15 : 0.18) + Math.sin(performance.now() * 0.0008) * 0.15; bucket.rotation.x = Math.sin(performance.now() * 0.001) * 0.2; };
  }
  if (id === "dump_truck") {
    const bed = new THREE.Group(); bed.position.set(0, 1.15, -0.15); group.add(bed);
    box(bed, [1.42, 0.18, 1.72], [0, 0, -0.45], m.paint);
    for (const x of [-0.72, 0.72]) box(bed, [0.12, 0.52, 1.75], [x, 0.26, -0.45], m.dark);
    parts.bed = bed;
    return () => { bed.rotation.x = -Math.sin(performance.now() * 0.00065) * 0.18; };
  }
  return () => undefined;
}

export function createUtilityFleetRig(id: VehicleId, rig: FleetRigParts, materials: ReturnType<typeof makeMaterials>): void {
  addChassis(rig.group, id, materials, rig.wheels, rig.parts, rig.bodyPaint);
  const specialty: Record<string, (dt: number, speed: number, state: VehicleActionState) => void> = {};
  let work: (state: VehicleActionState) => void;
  switch (id) {
    case "tow_truck": work = makeTow(rig.group, materials, rig.parts); break;
    case "mobile_crane": { const animate = makeCrane(rig.group, materials, rig.parts); work = () => animate(1 / 60); break; }
    case "road_grader": { const animate = makeGrader(rig.group, materials, rig.parts); work = () => animate(); break; }
    case "paver": { const animate = makePaver(rig.group, materials, rig.parts); work = () => animate(); break; }
    case "roller": { const animate = makeRoller(rig.group, materials, rig.parts, rig.wheels); work = () => animate(); break; }
    case "cement_truck": { const animate = makeMixer(rig.group, materials, rig.parts); work = () => animate(); break; }
    default: {
      const animate = makeGenericWork(rig.group, id, materials, rig.parts);
      work = () => animate();
      break;
    }
  }
  const availableWork = work;
  specialty.animate = (_dt, _speed, state) => {
    availableWork(state);
    if (id === "mobile_crane") {
      const load = rig.parts.load;
      if (load) {
        load.visible = state.carryingLoad;
        const stone = load.getObjectByName("stone-block-load");
        const beam = load.getObjectByName("steel-beam-load");
        const isStone = /stone|block/i.test(state.loadLabel ?? "");
        if (stone) stone.visible = isStone;
        if (beam) beam.visible = !isStone;
      }
      const trolley = rig.parts.trolley;
      if (trolley) trolley.position.y = -0.04 - (state.working ? 0.25 + 0.65 * state.workProgress : 0.1);
    }
  };
  rig.animate = specialty.animate;
}

export function updateGrime(materials: THREE.MeshStandardMaterial[], level: number): void {
  const safe = Number.isFinite(level) ? THREE.MathUtils.clamp(level, 0, 1) : 0;
  for (const material of materials) material.opacity = safe * 0.55;
}

export function setPaint(materials: THREE.MeshStandardMaterial[], color: number): void {
  if (!Number.isFinite(color)) return;
  for (const material of materials) material.color.setHex(color >>> 0);
}

export function rigAsVehicle(id: VehicleId, label: string, rig: FleetRigParts): VehicleRig {
  return {
    id, label, group: rig.group, cabCameraAnchor: rig.cabCameraAnchor,
    wheels: rig.wheels, beacons: rig.beacons, headlights: rig.headlights,
    parts: rig.parts, boundsRadius: 2.5, maxSpeed: id === "mobile_crane" ? 3.5 : 6.5,
    turnSpeed: 1.7, updateAnimation: rig.animate,
    setPaintColor: (hex) => setPaint(rig.bodyPaint, hex),
    setDirtLevel: (level) => updateGrime(rig.grime, level),
    dispose: () => {
      rig.group.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const mats = Array.isArray(object.material) ? object.material : [object.material];
          for (const mat of mats) mat.dispose();
        }
      });
    },
  };
}
