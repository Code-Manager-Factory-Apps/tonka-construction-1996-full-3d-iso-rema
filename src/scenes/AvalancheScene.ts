import * as THREE from "three";
import type { SceneController, SceneInitContext, VehicleId } from "../types/game";
import { createEarthmoverRig, type ArticulatedVehicleRig } from "../vehicles/earthmovers";

const YELLOW = 0xf6b900;
const objectives = ["Clear the first snowdrift", "Clear the second snowdrift", "Clear the pass-side drift", "Winch the stranded blue car", "Winch the stranded red car"];
const sites: Array<[number, number]> = [[-7, 2], [1, -1], [8, 3], [8, -8], [-7, -9]];
function mesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, color: number, x: number, y: number, z: number, opts: { roughness?: number; metalness?: number; emissive?: number } = {}): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: opts.roughness ?? 0.84, metalness: opts.metalness ?? 0.08, ...(opts.emissive ? { emissive: opts.emissive } : {}) });
  const m = new THREE.Mesh(geometry, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
function snowdrift(parent: THREE.Object3D, x: number, z: number, seed: number): THREE.Group {
  const g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g);
  const snow = new THREE.MeshStandardMaterial({ color: 0xf3f8ff, roughness: 0.97 });
  for (let i = 0; i < 12; i++) { const r = 0.58 + (i % 4) * 0.15; const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 2), snow); const a = i * 2.4 + seed; b.position.set(Math.cos(a) * (i % 3) * 0.55, r * 0.4, Math.sin(a) * (i % 3) * 0.48); b.scale.y = 0.7 + (i % 3) * 0.12; b.castShadow = true; g.add(b); }
  return g;
}

function createTowRig(): ArticulatedVehicleRig {
  const group = new THREE.Group(); group.name = "tow_truck";
  const black = new THREE.MeshStandardMaterial({ color: 0x202329, metalness: 0.48, roughness: 0.47 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x426078, metalness: 0.2, roughness: 0.15, transparent: true, opacity: 0.75 });
  mesh(group, new THREE.BoxGeometry(1.7, 0.6, 3.7), 0x26292f, 0, 0.85, 0, { metalness: 0.4 });
  mesh(group, new THREE.BoxGeometry(1.8, 0.82, 1.65), YELLOW, 0, 1.55, -0.75, { metalness: 0.4, roughness: 0.3 });
  mesh(group, new THREE.BoxGeometry(1.65, 1.3, 1.25), YELLOW, 0, 1.55, 1.08, { metalness: 0.4, roughness: 0.3 });
  const windshield = mesh(group, new THREE.BoxGeometry(1.34, 0.72, 0.09), 0x426078, 0, 1.69, 1.73); windshield.material = glass;
  const wheels: THREE.Object3D[] = [];
  for (const x of [-0.95, 0.95]) for (const z of [-1.25, 1.25]) { const w = mesh(group, new THREE.CylinderGeometry(0.52, 0.52, 0.32, 16), 0x15171b, x, 0.54, z); w.rotation.z = Math.PI / 2; wheels.push(w); }
  const boom = new THREE.Group(); boom.position.set(0, 1.5, -1.15); group.add(boom);
  const arm = mesh(boom, new THREE.BoxGeometry(0.24, 0.24, 2.65), YELLOW, 0, 0.2, -1.2, { metalness: 0.45 }); arm.rotation.x = -0.3;
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 8), black); cable.position.set(0, -0.55, -2.35); boom.add(cable);
  const hook = mesh(boom, new THREE.TorusGeometry(0.16, 0.055, 8, 14, Math.PI * 1.6), 0x9ca5ae, 0, -1.1, -2.35, { metalness: 0.8 }); hook.rotation.z = Math.PI;
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0xff9d00, emissive: 0xff7200, emissiveIntensity: 0.8 });
  const beacon = mesh(group, new THREE.SphereGeometry(0.17, 12, 8), 0xff9d00, 0, 2.43, 1.05, { emissive: 0xff7200 }); beacon.material = beaconMat;
  const anchor = new THREE.Object3D(); anchor.position.set(0, 2.05, 1.65); group.add(anchor);
  let t = 0, trigger = 0;
  return { id: "tow_truck", label: "Tonka Tow Truck", group, cabCameraAnchor: anchor, wheels, beacons: [beacon], headlights: [], parts: { boom, cable, hook }, boundsRadius: 2.5, maxSpeed: 9.5, turnSpeed: 2.4, triggerWork: () => { trigger = 0.9; }, setWorkPhase: () => undefined, updateAnimation: (dt, speed, state) => { t += dt; trigger = Math.max(0, trigger - dt); wheels.forEach(w => { w.rotation.x += speed * dt * 0.75; }); beaconMat.emissiveIntensity = 0.45 + Math.sin(t * 7) * 0.4; const working = state.working || trigger > 0; boom.rotation.x = working ? -0.15 + Math.sin(t * 6) * 0.09 : -0.2; cable.scale.y = working ? 1.6 : 1; }, dispose: () => { group.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => m.dispose()); } }); } };
}

export function createAvalancheScene(): SceneController {
  let ctx: SceneInitContext | null = null;
  const id = "avalanche" as const;
  const root = new THREE.Group(); root.name = "module02_snowy_mountain_pass";
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(45, 37), new THREE.MeshStandardMaterial({ color: 0xe7f1fc, roughness: 0.98 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; root.add(floor);
  // Alpine peaks, fir trees, and a winding road cut through the pass.
  for (let i = 0; i < 8; i++) { const x = -22 + i * 6.2; const peak = mesh(root, new THREE.ConeGeometry(5.2 + (i % 3), 12 + (i % 4) * 1.7, 5), i % 2 ? 0x7895ac : 0x8ca9bd, x, 6, i % 2 ? -14 : 14, { roughness: 1 }); peak.rotation.y = i * 0.8; const cap = mesh(root, new THREE.ConeGeometry(2.7 + (i % 2), 5.6, 5), 0xf6faff, x, 10.1 + (i % 4) * 0.42, i % 2 ? -14 : 14, { roughness: 1 }); cap.rotation.y = peak.rotation.y; }
  const road = new THREE.Mesh(new THREE.PlaneGeometry(42, 8), new THREE.MeshStandardMaterial({ color: 0x525b65, roughness: 0.91 })); road.rotation.x = -Math.PI / 2; road.position.y = 0.08; road.position.z = 0; road.receiveShadow = true; root.add(road);
  const laneMat = new THREE.MeshStandardMaterial({ color: 0xe9e3b2, emissive: 0x342f16, emissiveIntensity: 0.18 });
  for (let x = -18; x <= 18; x += 5) { const dash = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.035, 0.14), laneMat); dash.position.set(x, 0.13, 0); root.add(dash); }
  for (let i = 0; i < 20; i++) { const x = (i * 13 % 40) - 20, z = (i % 2 ? -1 : 1) * (7.5 + (i % 4)); const trunk = mesh(root, new THREE.CylinderGeometry(0.12, 0.2, 1.4, 7), 0x51412e, x, 0.7, z); trunk.castShadow = true; for (let j = 0; j < 3; j++) mesh(root, new THREE.ConeGeometry(1.0 - j * 0.16, 2.3, 7), 0x244f48 + (i % 3) * 0x060300, x, 1.8 + j * 0.95, z, { roughness: 1 }); }
  root.add(new THREE.HemisphereLight(0xdcecff, 0x556b83, 2.1)); const sun = new THREE.DirectionalLight(0xe4f0ff, 2.7); sun.position.set(-12, 24, 11); sun.castShadow = true; root.add(sun);
  // Snow banks alongside the lane.
  for (const z of [-6.4, 6.4]) { const bank = new THREE.Mesh(new THREE.BoxGeometry(42, 1.5, 1.5), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 })); bank.position.set(0, 0.4, z); root.add(bank); }
  const drifts = sites.slice(0, 3).map(([x, z], i) => snowdrift(root, x, z, i * 1.7));
  const cars: THREE.Group[] = [];
  for (let i = 0; i < 2; i++) { const car = new THREE.Group(); car.position.set(sites[i + 3]![0], 0, sites[i + 3]![1]); root.add(car); const color = i ? 0xb9312e : 0x277cb7; mesh(car, new THREE.BoxGeometry(1.75, 0.62, 3.2), color, 0, 0.75, 0, { metalness: 0.25, roughness: 0.36 }); mesh(car, new THREE.BoxGeometry(1.42, 0.66, 1.45), 0x25445a, 0, 1.35, 0.1, { metalness: 0.15, roughness: 0.17 }); for (const x of [-0.92, 0.92]) for (const z of [-1.0, 1.0]) { const w = mesh(car, new THREE.CylinderGeometry(0.34, 0.34, 0.2, 12), 0x181a1d, x, 0.36, z); w.rotation.z = Math.PI / 2; } cars.push(car); }
  const flakesN = 330, positions = new Float32Array(flakesN * 3); for (let i = 0; i < flakesN; i++) { positions[i * 3] = (Math.random() - 0.5) * 58; positions[i * 3 + 1] = Math.random() * 22 + 2; positions[i * 3 + 2] = (Math.random() - 0.5) * 48; }
  const flakeGeo = new THREE.BufferGeometry(); flakeGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3)); const flakes = new THREE.Points(flakeGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, transparent: true, opacity: 0.92 })); root.add(flakes);
  const plowPuffs: THREE.Mesh[] = [];
  for (let i = 0; i < 18; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.2 + Math.random() * 0.18, 7, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 })); root.add(p); plowPuffs.push(p); }
  let rig: ArticulatedVehicleRig | null = null, speed = 0, yaw = 0, elapsed = 0, stage = 0, cleared = [false, false, false], freed = [false, false], completed = false, bladeCooldown = 0, waypoint: THREE.Vector3 | null = null;
  const stageComplete = (next: number) => {
    stage = Math.min(next, 5); if (!ctx) return;
    ctx.onSiteProgress("avalanche", prev => ({ ...prev, stageIndex: stage, totalStages: 5, score: Math.max(prev.score, stage * 100), completed: stage >= 5, ...(stage >= 5 ? { completedAt: new Date().toISOString() } : {}) }));
    ctx.onHudUpdate({ stageIndex: stage, totalStages: 5, progressPercent: stage * 20, objectiveText: objectives[stage] ?? "Mountain pass reopened!", siteCompleted: stage >= 5 });
    if (stage >= 5 && !completed) { completed = true; ctx.onUnlockCertificate("mount_tonka_rescue"); ctx.onHudUpdate({ pendingCertificate: "mount_tonka_rescue", objectiveText: "Mount Tonka Rescue Team earned!" }); ctx.onNavigate("certificate", { certificateId: "mount_tonka_rescue" }); }
  };
  const work = () => {
    if (!ctx || !rig) return; const p = rig.group.position;
    if (rig.id === "bulldozer") {
      const index = sites.slice(0, 3).findIndex(([x, z], i) => !cleared[i] && Math.hypot(p.x - x, p.z - z) < 4.5);
      if (index >= 0) { cleared[index] = true; drifts[index]!.visible = false; stageComplete(cleared.filter(Boolean).length); ctx.onPlaySfx("BLADE"); bladeCooldown = 1.2; }
    } else if (rig.id === "tow_truck") {
      const index = sites.slice(3).findIndex(([x, z], i) => !freed[i] && Math.hypot(p.x - x, p.z - z) < 5);
      if (index >= 0) { freed[index] = true; cars[index]!.position.x += index ? -2.4 : 2.4; cars[index]!.rotation.y = index ? 1.1 : -1.0; rig.triggerWork(); ctx.onPlaySfx("CRANE1"); stageComplete(3 + freed.filter(Boolean).length); }
    }
  };
  return {
    id, moduleNumber: 2,
    mount: nextCtx => {
      ctx = nextCtx; ctx.scene.background = new THREE.Color(0xb9d2e8); ctx.scene.fog = new THREE.Fog(0xc5d9ec, 50, 105); ctx.scene.add(root);
      if (ctx.profile.sites.avalanche?.completed) { stage = 5; completed = true; cleared = [true, true, true]; freed = [true, true]; drifts.forEach(d => d.visible = false); cars.forEach(c => c.position.y = -10); }
      rig = createEarthmoverRig("bulldozer"); rig.group.position.set(-18, 0, 9); root.add(rig.group);
      ctx.onPlayAmbient("AMBNT2"); ctx.onHudUpdate({ sceneId: "avalanche", moduleNumber: 2, sceneTitle: "Avalanche Rescue", objectiveText: objectives[Math.min(stage, 4)]!, helperTip: "Click a drift to drive • SPACE clears / winches • choose vehicle below", stageIndex: stage, totalStages: 5, progressPercent: stage * 20, activeVehicle: "bulldozer", availableVehicles: ["bulldozer", "tow_truck"], cameraMode: "chase", canWork: true, workLabel: "BLADE / WINCH", carryingLoad: false, siteCompleted: completed, pendingCertificate: completed ? "mount_tonka_rescue" : null });
      ctx.camera.position.set(-25, 17, 28); ctx.camera.lookAt(0, 0, 0);
    },
    update: (dt, input) => {
      if (!ctx || !rig) return; elapsed += dt; bladeCooldown = Math.max(0, bladeCooldown - dt);
      const attr = flakeGeo.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < flakesN; i++) { attr.array[i * 3] = (attr.array[i * 3]! + Math.sin(elapsed + i) * dt * 0.18); attr.array[i * 3 + 1] = attr.array[i * 3 + 1]! - dt * (2.1 + (i % 5) * 0.3); attr.array[i * 3 + 2] = attr.array[i * 3 + 2]! + dt * 0.28; if (attr.array[i * 3 + 1]! < 0) { attr.array[i * 3 + 1] = 22; attr.array[i * 3] = (Math.random() - 0.5) * 58; attr.array[i * 3 + 2] = (Math.random() - 0.5) * 48; } }
      attr.needsUpdate = true;
      if (input.waypoint) waypoint = new THREE.Vector3(input.waypoint.x, 0, input.waypoint.z);
      let forward = input.forward, turn = input.turn;
      if (waypoint) { const dx = waypoint.x - rig.group.position.x, dz = waypoint.z - rig.group.position.z; const desired = Math.atan2(dx, dz); let diff = Math.atan2(Math.sin(desired - yaw), Math.cos(desired - yaw)); turn = THREE.MathUtils.clamp(diff * 1.8, -1, 1); forward = Math.abs(diff) > 2.4 ? -0.3 : 0.9; if (Math.hypot(dx, dz) < 1.4) { waypoint = null; forward = 0; } }
      yaw += turn * rig.turnSpeed * dt * (speed < -0.1 ? -1 : 1); speed = THREE.MathUtils.damp(speed, forward * rig.maxSpeed, 3, dt); rig.group.rotation.y = yaw; rig.group.position.x = THREE.MathUtils.clamp(rig.group.position.x + Math.sin(yaw) * speed * dt, -20, 20); rig.group.position.z = THREE.MathUtils.clamp(rig.group.position.z + Math.cos(yaw) * speed * dt, -16, 16);
      if ((input.work || input.workJustPressed) && bladeCooldown <= 0) work();
      rig.updateAnimation(dt, speed, { working: input.work, workProgress: (elapsed % 1.2) / 1.2, carryingLoad: false });
      if (input.work && rig.id === "bulldozer") { for (let i = 0; i < plowPuffs.length; i++) { const puff = plowPuffs[i]!; puff.material instanceof THREE.MeshBasicMaterial && (puff.material.opacity = 0.22 + ((i + elapsed * 8) % 4) * 0.08); const a = elapsed * 4 + i * 1.9; puff.position.set(rig.group.position.x + Math.sin(a) * (1 + (i % 3) * 0.4), 0.3 + (i % 5) * 0.16, rig.group.position.z + Math.cos(a) * 1.2); puff.scale.setScalar(0.7 + ((i + elapsed * 3) % 5) * 0.12); } } else plowPuffs.forEach(p => { if (p.material instanceof THREE.MeshBasicMaterial) p.material.opacity = 0; });
      const target = new THREE.Vector3(rig.group.position.x - Math.sin(yaw) * 13, 9.8, rig.group.position.z - Math.cos(yaw) * 13 + 4); ctx.camera.position.lerp(target, 1 - Math.exp(-dt * 3)); ctx.camera.lookAt(rig.group.position.x, 0.8, rig.group.position.z);
    },
    onPointerDown: (_x, _y, raycaster) => { const hit = raycaster.intersectObject(floor, false)[0]; if (hit && hit.point.distanceTo(new THREE.Vector3()) < 23) waypoint = hit.point.clone(); },
    onVehicleSelect: (vehicleId: VehicleId) => { if (vehicleId !== "bulldozer" && vehicleId !== "tow_truck" || !ctx) return; const pos = rig?.group.position.clone() ?? new THREE.Vector3(-12, 0, 8); rig?.dispose(); if (vehicleId === "bulldozer") rig = createEarthmoverRig("bulldozer"); else rig = createTowRig(); rig.group.position.copy(pos); rig.group.rotation.y = yaw; root.add(rig.group); ctx.onHudUpdate({ activeVehicle: vehicleId, workLabel: vehicleId === "tow_truck" ? "WINCH" : "BLADE" }); },
    onCameraModeChange: () => { if (ctx) { ctx.camera.position.set(0, 29, 27); ctx.camera.lookAt(0, 0, 0); } },
    dispose: () => { rig?.dispose(); root.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => m.dispose()); } }); ctx?.scene.remove(root); ctx = null; },
  };
}

export const AvalancheScene = createAvalancheScene;
