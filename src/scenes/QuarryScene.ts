import * as THREE from "three";
import type { HudSnapshot, SceneController, SceneInitContext, VehicleId } from "../types/game";
import { createEarthmoverRig, type ArticulatedVehicleRig } from "../vehicles/earthmovers";

const YELLOW = 0xf6b900;
const stageNames = ["Scoop the red ore", "Scoop the black ore", "Feed the hopper", "Excavate the marked wall", "Explore the Bat Cave"];

function box(parent: THREE.Object3D, size: [number, number, number], color: number, x: number, y: number, z: number, roughness = 0.9): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color, roughness, metalness: color === YELLOW ? 0.34 : 0.08 }));
  mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
function mound(parent: THREE.Object3D, color: number, x: number, z: number, seed: number): THREE.Group {
  const g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g);
  for (let i = 0; i < 13; i++) {
    const r = 0.42 + ((i * 17 + seed) % 9) / 20;
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.82 + ((i * 7) % 5) * 0.08), roughness: 0.94 }));
    const a = i * 2.399, ring = i === 0 ? 0 : 0.55 + (i % 3) * 0.28;
    m.position.set(Math.cos(a) * ring, r * 0.48, Math.sin(a) * ring); m.scale.y = 0.55 + (i % 4) * 0.12; m.castShadow = true; g.add(m);
  }
  return g;
}

export function createQuarryScene(): SceneController {
  const id = "quarry" as const;
  let ctx: SceneInitContext | null = null;
  const root = new THREE.Group(); root.name = "module01_quarry";
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(46, 38), new THREE.MeshStandardMaterial({ color: 0x9b5638, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; root.add(ground);
  const props: THREE.Object3D[] = [];
  // Broad terraced cut faces enclose the pit.
  for (let tier = 0; tier < 4; tier++) {
    const y = 0.55 + tier * 0.92, h = 1.65;
    for (const side of [-1, 1]) {
      const ledge = box(root, [44 - tier * 3, h, 2.2], tier % 2 ? 0x985237 : 0xb36845, 0, y, side * (17 - tier * 0.9));
      ledge.rotation.z = side * (0.035 + tier * 0.012); props.push(ledge);
      const flank = box(root, [2.4, h, 32 - tier * 2], tier % 2 ? 0x8c4a31 : 0xa65c3b, side * (21 - tier * 0.9), y, 0); props.push(flank);
    }
  }
  // Broken rock wall with a marked fracture grid.
  const wall = new THREE.Group(); wall.position.set(13.5, 0, 0); root.add(wall);
  for (let row = 0; row < 4; row++) for (let col = 0; col < 5; col++) {
    const rock = box(wall, [0.8, 1.45, 2.0], (row + col) % 2 ? 0x765044 : 0x89604e, (col - 2) * 1.8, 2.2 + row * 1.5, (row % 2) * 0.35 - 2.5 + (col % 2) * 0.45);
    rock.rotation.y = ((row * 5 + col) % 3 - 1) * 0.05;
  }
  const markerMat = new THREE.MeshStandardMaterial({ color: 0xffd21c, emissive: 0x7d4a00, emissiveIntensity: 0.3 });
  for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) {
    const mark = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.045, 0.055), markerMat); mark.position.set(11.9, 2.2 + r * 1.5, -2.5 + c * 1.16); wall.add(mark);
  }
  const gold = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.2, 10, 32), new THREE.MeshStandardMaterial({ color: 0xffd52a, emissive: 0xb87800, emissiveIntensity: 1.8, metalness: 0.82 }));
  gold.position.set(13.0, 3.2, -0.5); gold.scale.set(0.42, 1, 1); gold.visible = false; root.add(gold);
  // Hopper, supports, animated conveyor and receiving bay.
  const hopper = new THREE.Group(); hopper.position.set(2, 0, -8); root.add(hopper);
  box(hopper, [4.1, 0.38, 3.8], 0x202328, 0, 2.9, 0);
  for (const sx of [-1.4, 1.4]) for (const sz of [-1.1, 1.1]) box(hopper, [0.28, 2.8, 0.28], YELLOW, sx, 1.4, sz);
  const lip = box(hopper, [4.4, 0.3, 0.25], 0x202328, 0, 4.1, 0); lip.rotation.x = -0.18;
  box(hopper, [2.6, 1.4, 2.6], 0x30343a, 0, 0.8, 0);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(9, 0.18, 1.4), new THREE.MeshStandardMaterial({ color: 0x1d2126, roughness: 0.6 })); belt.position.set(6.7, 1.0, 1.8); belt.rotation.z = -0.19; hopper.add(belt);
  const rollers: THREE.Mesh[] = [];
  for (let i = 0; i < 9; i++) { const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.55, 12), new THREE.MeshStandardMaterial({ color: 0x858b91, metalness: 0.75, roughness: 0.3 })); roller.rotation.z = Math.PI / 2; roller.position.set(3.1 + i * 0.9, 1.0 - i * 0.02, 1.8); hopper.add(roller); rollers.push(roller); }
  const redPile = mound(root, 0xa94426, -11, 5, 3), blackPile = mound(root, 0x292a2d, -8, -4, 8);
  // Entrance lane and safety barriers.
  for (let i = -4; i <= 4; i++) { const post = box(root, [0.15, 0.9, 0.15], YELLOW, i * 2.1, 0.45, 13); post.rotation.z = 0.04; }
  root.add(new THREE.HemisphereLight(0xffe6ce, 0x4a2d25, 2.0));
  const sun = new THREE.DirectionalLight(0xffd7a2, 3.1); sun.position.set(-12, 22, 8); sun.castShadow = true; root.add(sun);

  let rig: ArticulatedVehicleRig | null = null, speed = 0, yaw = 0, elapsed = 0;
  let stage = 0, redDone = false, blackDone = false, deliveries = 0, wallHits = 0, batRevealed = false, completed = false;
  let carrying = false, loadLabel = "", waypoint: THREE.Vector3 | null = null;
  let targetMarker: THREE.Mesh | null = null;
  const bats: THREE.Group[] = [];
  const setStage = (next: number) => {
    stage = Math.min(next, stageNames.length);
    if (!ctx) return;
    ctx.onSiteProgress("quarry", prev => ({ ...prev, stageIndex: stage, totalStages: stageNames.length, score: Math.max(prev.score, stage * 100), completed: stage >= stageNames.length, discoveredSecrets: batRevealed ? [...new Set([...prev.discoveredSecrets, "bat_cave"])] : prev.discoveredSecrets, ...(stage >= stageNames.length ? { completedAt: new Date().toISOString() } : {}) }));
    const patch: Partial<HudSnapshot> = { stageIndex: stage, totalStages: stageNames.length, progressPercent: Math.round(stage / stageNames.length * 100), objectiveText: stageNames[Math.min(stage, stageNames.length - 1)] ?? "Quarry complete!", siteCompleted: stage >= stageNames.length };
    ctx.onHudUpdate(patch);
    if (stage >= stageNames.length && !completed) { completed = true; ctx.onUnlockCertificate("quarry_master"); ctx.onHudUpdate({ pendingCertificate: "quarry_master", objectiveText: "Quarry Master earned!" }); ctx.onNavigate("certificate", { certificateId: "quarry_master" }); }
  };
  const clearPile = (pile: THREE.Group) => { if (!pile.visible) return; pile.visible = false; carrying = true; loadLabel = "ore"; rig?.triggerWork(); ctx?.onPlaySfx("THUDSTON"); };
  const work = () => {
    if (!ctx || !rig) return;
    const p = rig.group.position;
    const near = (x: number, z: number, d = 3.5) => Math.hypot(p.x - x, p.z - z) < d;
    if (!redDone && near(-11, 5)) { clearPile(redPile); if (carrying) { redDone = true; setStage(1); } }
    else if (redDone && !blackDone && near(-8, -4)) { clearPile(blackPile); if (carrying) { blackDone = true; setStage(2); } }
    else if (redDone && blackDone && deliveries < 2 && near(2, -8, 5)) { if (!carrying) carrying = true; carrying = false; deliveries++; rig.triggerWork(); ctx.onPlaySfx("THUDMTL"); if (deliveries === 2) setStage(3); }
    else if (deliveries >= 2 && wallHits < 3 && near(13, 0, 5.5)) { wallHits++; rig.triggerWork(); ctx.onPlaySfx("THUDSTON"); if (wallHits === 2) gold.visible = true; if (wallHits === 3) { batRevealed = true; gold.visible = true; for (const bat of bats) bat.visible = true; setStage(4); } }
    else if (batRevealed && near(13, 4, 6)) { ctx.onPlaySfx("SFX4"); setStage(5); }
  };
  return {
    id, moduleNumber: 1,
    mount: (nextCtx) => {
      ctx = nextCtx; ctx.scene.background = new THREE.Color(0xd99b69); ctx.scene.fog = new THREE.Fog(0xd99b69, 45, 95); ctx.scene.add(root);
      const saved = ctx.profile.sites.quarry; if (saved?.completed) { stage = 5; completed = true; redDone = blackDone = true; deliveries = 2; wallHits = 3; batRevealed = true; gold.visible = true; }
      rig = createEarthmoverRig("front_loader"); rig.group.position.set(-17, 0, 10); root.add(rig.group);
      for (let i = 0; i < 5; i++) { const bat = new THREE.Group(); bat.position.set(12.8 + (i % 3) * 0.7, 4 + Math.floor(i / 3) * 0.6, -1 + i * 0.28); const wingMat = new THREE.MeshStandardMaterial({ color: 0x16131e, emissive: 0x1d102c }); for (const s of [-1, 1]) { const wing = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), wingMat); wing.scale.set(1.7, 0.22, 0.65); wing.position.x = s * 0.3; bat.add(wing); } const eyes = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3434 })); eyes.position.set(0, 0.02, 0.2); bat.add(eyes); bat.visible = batRevealed; root.add(bat); bats.push(bat); }
      const beaconMat = new THREE.MeshStandardMaterial({ color: YELLOW, emissive: 0x6c4800, emissiveIntensity: 0.8 }); targetMarker = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.2, 3), beaconMat); targetMarker.position.y = 0.8; targetMarker.visible = false; root.add(targetMarker);
      ctx.onPlayAmbient("AMBNT1"); ctx.onHudUpdate({ sceneId: "quarry", moduleNumber: 1, sceneTitle: "Quarry", objectiveText: stageNames[Math.min(stage, 4)]!, helperTip: "Click a site to drive • WASD / arrows steer • SPACE works", stageIndex: stage, totalStages: 5, progressPercent: stage * 20, activeVehicle: "front_loader", availableVehicles: ["front_loader", "dump_truck"], cameraMode: "chase", canWork: true, workLabel: "SCOOP / DIG", carryingLoad: false, siteCompleted: completed, pendingCertificate: completed ? "quarry_master" : null });
      setStage(stage);
      ctx.camera.position.set(-23, 18, 27); ctx.camera.lookAt(0, 0, 0);
    },
    update: (dt, input) => {
      if (!ctx || !rig) return; elapsed += dt;
      if (input.waypoint) { waypoint = new THREE.Vector3(input.waypoint.x, 0, input.waypoint.z); }
      let forward = input.forward, turn = input.turn;
      if (waypoint) { const dx = waypoint.x - rig.group.position.x, dz = waypoint.z - rig.group.position.z; const desired = Math.atan2(dx, dz); let diff = desired - yaw; diff = Math.atan2(Math.sin(diff), Math.cos(diff)); turn = THREE.MathUtils.clamp(diff * 1.8, -1, 1); forward = Math.abs(diff) > 2.3 ? -0.35 : 0.85; if (Math.hypot(dx, dz) < 1.4) { waypoint = null; forward = 0; } }
      yaw += turn * rig.turnSpeed * dt * (speed < -0.1 ? -1 : 1); speed = THREE.MathUtils.damp(speed, forward * rig.maxSpeed, 3.2, dt);
      rig.group.rotation.y = yaw; rig.group.position.x += Math.sin(yaw) * speed * dt; rig.group.position.z += Math.cos(yaw) * speed * dt;
      rig.group.position.x = THREE.MathUtils.clamp(rig.group.position.x, -19, 19); rig.group.position.z = THREE.MathUtils.clamp(rig.group.position.z, -15, 15);
      if (input.work || input.workJustPressed) work();
      rig.updateAnimation(dt, speed, { working: input.work, workProgress: (elapsed % 1.4) / 1.4, carryingLoad: carrying, loadLabel });
      if (targetMarker) { targetMarker.visible = Boolean(waypoint); if (waypoint) { targetMarker.position.set(waypoint.x, 1.2 + Math.sin(elapsed * 4) * 0.2, waypoint.z); targetMarker.rotation.y += dt; } }
      rollers.forEach((r, i) => { r.rotation.x += dt * (deliveries ? 4 : 0.8) * (i % 2 ? 1 : -1); });
      bats.forEach((bat, i) => { if (bat.visible) { bat.position.y += Math.sin(elapsed * 5 + i) * dt * 0.35; bat.rotation.z = Math.sin(elapsed * 8 + i) * 0.35; } });
      const target = new THREE.Vector3(rig.group.position.x - Math.sin(yaw) * 13, 9.5, rig.group.position.z - Math.cos(yaw) * 13 + 4);
      ctx.camera.position.lerp(target, 1 - Math.exp(-dt * 3)); ctx.camera.lookAt(rig.group.position.x, 1, rig.group.position.z);
      ctx.onHudUpdate({ carryingLoad: carrying });
    },
    onPointerDown: (_x, _y, raycaster) => { const hit = raycaster.intersectObject(ground, false)[0]; if (hit && hit.point.distanceTo(new THREE.Vector3(0, 0, 0)) < 22) waypoint = hit.point.clone(); },
    onVehicleSelect: (vehicleId: VehicleId) => {
      if ((vehicleId !== "front_loader" && vehicleId !== "dump_truck") || !ctx || rig?.id === vehicleId) return;
      const position = rig?.group.position.clone() ?? new THREE.Vector3(-17, 0, 10);
      rig?.dispose(); rig = createEarthmoverRig(vehicleId); rig.group.position.copy(position); rig.group.rotation.y = yaw; root.add(rig.group);
      ctx.onHudUpdate({ activeVehicle: vehicleId, workLabel: vehicleId === "dump_truck" ? "DUMP LOAD" : "SCOOP / DIG" });
    },
    onCameraModeChange: () => { if (ctx) { ctx.camera.position.set(0, 30, 26); ctx.camera.lookAt(0, 0, 0); } },
    dispose: () => { rig?.dispose(); root.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const materials = Array.isArray(o.material) ? o.material : [o.material]; materials.forEach(m => m.dispose()); } }); ctx?.scene.remove(root); ctx = null; },
  };
}

export const QuarryScene = createQuarryScene;
