import * as THREE from "three";
import type { CameraMode, InputState, PlacedDecoration, SceneController, SceneId, SceneInitContext, VehicleId } from "../types/game";
import { SITE_CATALOG } from "../data/siteCatalog";
import { createEarthmoverRig } from "../vehicles/earthmovers";

type CitySite = "city_park" | "city_castle" | "city_skyscraper";
const YELLOW = 0xf5b800;
const BLACK = 0x202328;
const STAGE_NAMES = ["Excavate the foundation", "Pour the concrete", "Crane-lift the landmarks", "Place site decorations"];
const PIECES: Record<CitySite, string[]> = {
  city_park: ["Fountain", "Gazebo", "Garden trees"],
  city_castle: ["Keep", "Corner towers", "Drawbridge"],
  city_skyscraper: ["Steel frame", "Glass floors", "Roof spire"],
};

/** Shared four-stage construction scene for the three Tonka City plots. */
export class TonkaCityScene implements SceneController {
  public readonly id: SceneId;
  public readonly moduleNumber: number;
  private ctx: SceneInitContext | null = null;
  private root = new THREE.Group();
  private vehicle: THREE.Group | null = null;
  private rig: ReturnType<typeof createEarthmoverRig> | null = null;
  private rings: THREE.Mesh[] = [];
  private pieces: THREE.Group[] = [];
  private decorationMeshes: THREE.Object3D[] = [];
  private stage = 0;
  private pieceIndex = 0;
  private dig = 0;
  private pour = 0;
  private elapsed = 0;
  private actionCooldown = 0;
  private activeVehicle: VehicleId;
  private cameraMode: CameraMode = "overview";
  private target = new THREE.Vector3(0, 0, 0);
  private goal = new THREE.Vector3(0, 0, 0);
  private yaw = 0.72;
  private distance = 25;
  private drag = false;
  private lastX = 0;

  constructor(private readonly siteId: CitySite) {
    this.id = siteId;
    this.moduleNumber = siteId === "city_park" ? 4 : siteId === "city_castle" ? 5 : 6;
    this.activeVehicle = SITE_CATALOG[siteId].defaultVehicle;
  }

  mount(ctx: SceneInitContext): void {
    this.ctx = ctx;
    const saved = ctx.profile.sites[this.siteId];
    this.stage = Math.min(3, saved?.stageIndex ?? 0);
    this.root = new THREE.Group(); this.root.name = `${this.siteId}_construction`; ctx.scene.add(this.root);
    ctx.scene.background = new THREE.Color(0x9bd5f7); ctx.scene.fog = new THREE.Fog(0x9bd5f7, 42, 100);
    const hemi = new THREE.HemisphereLight(0xdff4ff, 0x70624c, 2.0); ctx.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff0ce, 3.2); sun.position.set(-12, 24, 10); sun.castShadow = true; ctx.scene.add(sun);
    this.buildPlot(); this.buildVehicle();
    if (this.stage >= 3) { this.pieceIndex = this.pieces.length; for (const piece of this.pieces) { piece.visible = true; piece.position.y = .25; } }
    this.restoreDecorations(saved?.placedDecorations ?? []);
    this.bindPointer(ctx.renderer.domElement);
    ctx.onPlayAmbient(this.siteId === "city_park" ? "AMBNT4" : this.siteId === "city_castle" ? "AMBNT5" : "AMBNT6");
    this.pushHud(); this.syncCamera();
  }

  update(dt: number, input: InputState): void {
    const step = Math.min(dt, .05); this.elapsed += step;
    this.actionCooldown = Math.max(0, this.actionCooldown - step);
    if (input.cameraToggleJustPressed) this.cameraMode = this.cameraMode === "overview" ? "chase" : "overview";
    if (Math.abs(input.turn) > .05) this.yaw += input.turn * step;
    if (input.forward) this.distance = THREE.MathUtils.clamp(this.distance - input.forward * step * 12, 12, 38);
    this.target.lerp(this.goal, 1 - Math.exp(-5 * step)); this.syncCamera();
    if (this.vehicle) this.vehicle.rotation.y += input.turn * step * .8;
    for (const ring of this.rings) {
      const s = 1 + .1 * Math.sin(this.elapsed * 3); ring.scale.set(s, s, 1);
      const material = ring.material as THREE.MeshBasicMaterial; material.opacity = .62 + .25 * Math.sin(this.elapsed * 4);
    }
    if ((input.workJustPressed || input.work) && this.actionCooldown <= 0) { this.actionCooldown = .52; this.work(); }
  }

  onVehicleSelect(vehicleId: VehicleId): void {
    if (!SITE_CATALOG[this.siteId].availableVehicles.includes(vehicleId as never)) return;
    this.activeVehicle = vehicleId; this.buildVehicle(); this.pushHud(); this.ctx?.onPlaySfx("BTNCLIK1");
  }
  onCameraModeChange(mode: CameraMode): void { this.cameraMode = mode; this.syncCamera(); }
  onPointerDown(_x: number, _y: number, raycaster: THREE.Raycaster): void {
    const hit = raycaster.intersectObjects(this.rings, false)[0];
    if (hit && this.stage === 2) this.goal.set(hit.point.x, 0, hit.point.z);
  }
  dispose(): void {
    const dom = this.ctx?.renderer.domElement;
    if (dom) { dom.removeEventListener("pointerdown", this.pointerDown); dom.removeEventListener("pointermove", this.pointerMove); dom.removeEventListener("pointerup", this.pointerUp); }
    this.rig?.dispose(); this.root.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : []; mats.forEach((v) => v.dispose()); });
    this.root.parent?.remove(this.root); this.ctx = null;
  }

  private buildPlot(): void {
    const groundMat = new THREE.MeshStandardMaterial({ color: this.siteId === "city_park" ? 0x72a94f : 0x9b9b99, roughness: .88 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(42, 34), groundMat); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; this.root.add(ground);
    const road = new THREE.Mesh(new THREE.BoxGeometry(42, .12, 4), new THREE.MeshStandardMaterial({ color: 0x33363a, roughness: .9 })); road.position.set(0, .05, 13); this.root.add(road);
    for (let i = 0; i < 10; i++) { const d = new THREE.Mesh(new THREE.BoxGeometry(1.7, .025, .18), new THREE.MeshBasicMaterial({ color: 0xf6d76b })); d.position.set(-18 + i * 4, .12, 13); this.root.add(d); }
    const pit = new THREE.Mesh(new THREE.BoxGeometry(11, .38, 9), new THREE.MeshStandardMaterial({ color: 0x654a32, roughness: 1 })); pit.position.set(0, -.16, -1); this.root.add(pit);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(10.7, .4, 8.7), new THREE.MeshStandardMaterial({ color: 0x979b9d, roughness: .7, metalness: .12 })); slab.position.set(0, .24, -1); slab.name = "foundation"; this.root.add(slab);
    const title = this.makeSign(); title.position.set(-14, 0, -11); this.root.add(title);
    for (let i = 0; i < PIECES[this.siteId].length; i++) {
      const x = (i - 1) * 5.2;
      const geo = new THREE.RingGeometry(1.5, 1.8, 36); geo.rotateX(-Math.PI / 2);
      const ring = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffd735, transparent: true, opacity: .8, side: THREE.DoubleSide })); ring.position.set(x, .18, -1); this.root.add(ring); this.rings.push(ring);
      this.pieces.push(this.buildLandmark(i));
    }
  }

  private buildLandmark(index: number): THREE.Group {
    const g = new THREE.Group(); const stone = new THREE.MeshStandardMaterial({ color: this.siteId === "city_castle" ? 0xb9a98c : 0x87969a, roughness: .58, metalness: .18 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x54b8d5, roughness: .22, metalness: .42, transparent: true, opacity: .84 });
    const block = (x: number, y: number, z: number, w: number, h: number, d: number, mat = stone) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat); m.position.set(x,y,z); m.castShadow = true; g.add(m); };
    if (this.siteId === "city_park") {
      if (index === 0) { const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.35,1.5,.4,12), stone); basin.position.y=.35;g.add(basin);const water=new THREE.Mesh(new THREE.CylinderGeometry(.95,.95,.08,16),new THREE.MeshStandardMaterial({color:0x42c8ee,metalness:.4,roughness:.2}));water.position.y=.59;g.add(water); }
      else if (index === 1) { block(0,1.4,0,3.8,.25,3.8); for (const [x,z] of [[-1.6,-1.6],[1.6,-1.6],[-1.6,1.6],[1.6,1.6]] as const) block(x,.9,z,.22,1.8,.22); const roof=new THREE.Mesh(new THREE.ConeGeometry(2.9,1.15,4),new THREE.MeshStandardMaterial({color:YELLOW,metalness:.3}));roof.position.y=2.1;roof.rotation.y=Math.PI/4;g.add(roof); }
      else { for (const [x,z] of [[-1,0],[1,0],[0,-1],[0,1]] as const) {const t=new THREE.Mesh(new THREE.ConeGeometry(.8,2.7,7),new THREE.MeshStandardMaterial({color:0x28783f,roughness:.9}));t.position.set(x,1.35,z);g.add(t);} }
    } else if (this.siteId === "city_castle") {
      if (index === 0) { block(0,1.6,0,4.2,3.2,4.2);block(0,3.45,0,4.5,.45,4.5); }
      else { for (const [x,z] of [[-1.8,-1.8],[1.8,-1.8],[-1.8,1.8],[1.8,1.8]] as const) { const tower=new THREE.Mesh(new THREE.CylinderGeometry(.72,.85,3.2,8),stone);tower.position.set(x,1.6,z);g.add(tower);const roof=new THREE.Mesh(new THREE.ConeGeometry(.85,1.25,8),new THREE.MeshStandardMaterial({color:0xb33330,roughness:.6}));roof.position.set(x,3.8,z);g.add(roof); } if (index===2) block(0,.35,1.9,3.6,.24,.8,new THREE.MeshStandardMaterial({color:0x80552b})); }
    } else {
      const height = index === 0 ? 6 : index === 1 ? 8 : 10;
      const steel = new THREE.MeshStandardMaterial({color:0x525b62,metalness:.8,roughness:.3});
      for (let y=0;y<height;y+=2) { block(-1.9,y+1,-1.9,.18,2,.18,steel);block(1.9,y+1,-1.9,.18,2,.18,steel);block(-1.9,y+1,1.9,.18,2,.18,steel);block(1.9,y+1,1.9,.18,2,.18,steel);block(0,y+1,-1.9,3.8,.12,.12,steel);block(0,y+1,1.9,3.8,.12,.12,steel); }
      for (let y=0;y<height;y+=2) block(0,y+1,0,3.6,1.55,3.6,glass);
      if(index===2){block(0,11,0,1.1,2.5,1.1,new THREE.MeshStandardMaterial({color:YELLOW,metalness:.6}));}
    }
    g.visible = false; return g;
  }

  private work(): void {
    const ctx = this.ctx; if (!ctx) return;
    if (this.stage === 0) {
      this.dig += .34; ctx.onPlaySfx("BLADE");
      const pit = this.root.getObjectByName("foundation") as THREE.Mesh | undefined; if (pit) { pit.scale.y = Math.max(.22, 1 - this.dig * .25); pit.position.y = .24 - this.dig * .08; }
      if (this.dig >= 1) { this.stage = 1; this.persist(); }
    } else if (this.stage === 1) {
      this.pour += .34; ctx.onPlaySfx("CEMENT");
      const slab = this.root.getObjectByName("foundation") as THREE.Mesh | undefined; if (slab) { slab.material = new THREE.MeshStandardMaterial({color:0xb8c1c4,roughness:.4}); slab.scale.y = 1 + .12 * Math.sin(this.elapsed * 8); }
      this.spawnPourParticles(); if (this.pour >= 1) { this.stage = 2; this.persist(); }
    } else if (this.stage === 2) {
      const piece = this.pieces[this.pieceIndex]; if (!piece) return;
      const ring = this.rings[this.pieceIndex]; if (!ring) return; const pos = ring.position.clone(); piece.position.set(pos.x, 5, pos.z); piece.visible = true;
      const start = piece.position.y; const begin = performance.now();
      const drop = () => { const p = Math.min(1, (performance.now()-begin)/520); piece.position.y = start * (1-p) + .25*p; if (p < 1) requestAnimationFrame(drop); else { piece.position.y=.25; this.ctx?.onPlaySfx(this.siteId === "city_castle" ? "THUDSTON" : "THUDMTL"); } };
      drop(); ctx.onPlaySfx("CRANE1"); this.pieceIndex++;
      if (this.pieceIndex >= this.pieces.length) {
        this.stage = 3; this.persist(true); ctx.onUnlockCertificate(this.siteId === "city_park" ? "city_park_dedication" : this.siteId === "city_castle" ? "master_stonemason" : "construction_engineer");
      } else this.persist();
    } else this.placeDecoration();
    this.pushHud();
  }

  private placeDecoration(): void {
    const p = this.ctx?.profile.sites[this.siteId]; if (!this.ctx || !p) return;
    const choices = p.unlockedDecorations.length ? p.unlockedDecorations : SITE_CATALOG[this.siteId].unlockableDecorations;
    const type = choices[p.placedDecorations.length % choices.length] ?? "park_bench";
    const x = -8 + (p.placedDecorations.length % 5) * 4, z = 6 + Math.floor(p.placedDecorations.length / 5) * 3;
    const item: PlacedDecoration = {id:`${type}-${Date.now()}`,x,y:0,z,rotationY:0};
    this.addDecoration(type,item); this.ctx.onSiteProgress(this.siteId,(prev)=>({...prev,placedDecorations:[...prev.placedDecorations,item],unlockedDecorations:[...new Set([...prev.unlockedDecorations,...choices])],score:prev.score+100})); this.ctx.onPlaySfx("THUDMTL");
  }
  private persist(completed = false): void { this.ctx?.onSiteProgress(this.siteId,(prev)=>({...prev,stageIndex:this.stage,totalStages:4,completed:completed||prev.completed,completedAt:completed?new Date().toISOString():prev.completedAt,unlockedDecorations:[...new Set([...prev.unlockedDecorations,...SITE_CATALOG[this.siteId].unlockableDecorations])],score:prev.score+250})); }
  private restoreDecorations(items: PlacedDecoration[]): void { for (const item of items) this.addDecoration(SITE_CATALOG[this.siteId].unlockableDecorations.find((id) => item.id.startsWith(`${id}-`)) ?? SITE_CATALOG[this.siteId].unlockableDecorations[0] ?? "park_bench",item); }
  private addDecoration(type: string, item: PlacedDecoration): void {
    const g = new THREE.Group(); const material = new THREE.MeshStandardMaterial({color:type.includes("tree")||type.includes("oak")?0x318346:type.includes("banner")?0xc73832:type.includes("lamp")?YELLOW:0x8c6339,metalness:.25,roughness:.6});
    if (type.includes("tree")||type.includes("oak")) {const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.16,.25,1.2,7),material);trunk.position.y=.6;g.add(trunk);const top=new THREE.Mesh(new THREE.ConeGeometry(.9,2,8),new THREE.MeshStandardMaterial({color:0x278245}));top.position.y=2;g.add(top);} else if(type.includes("fountain")){const b=new THREE.Mesh(new THREE.CylinderGeometry(.9,1,.4,12),material);b.position.y=.2;g.add(b);const w=new THREE.Mesh(new THREE.CylinderGeometry(.6,.6,.08,12),new THREE.MeshStandardMaterial({color:0x45c8ec}));w.position.y=.46;g.add(w);} else {const seat=new THREE.Mesh(new THREE.BoxGeometry(1.5,.18,.45),material);seat.position.y=.62;g.add(seat);const back=new THREE.Mesh(new THREE.BoxGeometry(1.5,.55,.13),material);back.position.set(0,.95,-.2);g.add(back);}
    g.position.set(item.x,item.y,item.z);g.rotation.y=item.rotationY;this.root.add(g);this.decorationMeshes.push(g);
  }

  private buildVehicle(): void {
    if (this.vehicle) this.root.remove(this.vehicle); this.rig?.dispose(); this.rig = null;
    const group = new THREE.Group(); group.position.set(0,0,8); this.vehicle = group; this.root.add(group);
    if (this.activeVehicle === "excavator" || this.activeVehicle === "front_loader" || this.activeVehicle === "bulldozer") { this.rig=createEarthmoverRig(this.activeVehicle); group.add(this.rig.group); }
    else {
      const black=new THREE.MeshStandardMaterial({color:BLACK,metalness:.65,roughness:.35}), yellow=new THREE.MeshStandardMaterial({color:YELLOW,metalness:.38,roughness:.35});
      const chassis=new THREE.Mesh(new THREE.BoxGeometry(2,1,3.7),black);chassis.position.y=.8;group.add(chassis);
      for (const x of [-.85,.85]) for (const z of [-1.25,1.25]) {const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.48,.48,.36,12),black);wheel.rotation.z=Math.PI/2;wheel.position.set(x,.5,z);group.add(wheel);}
      const cab=new THREE.Mesh(new THREE.BoxGeometry(1.4,1.15,1.35),yellow);cab.position.set(0,1.8,.65);group.add(cab);
      if(this.activeVehicle==="cement_truck"){const drum=new THREE.Mesh(new THREE.CylinderGeometry(.72,.72,1.5,12),yellow);drum.rotation.z=Math.PI/2;drum.position.set(0,1.8,-.7);group.add(drum);}
      if(this.activeVehicle==="mobile_crane"){const mast=new THREE.Mesh(new THREE.BoxGeometry(.25,4,.25),yellow);mast.position.set(0,3,-.6);group.add(mast);const jib=new THREE.Mesh(new THREE.BoxGeometry(.25,.25,5.2),yellow);jib.position.set(0,4.9,.2);group.add(jib);}
    }
  }
  private spawnPourParticles(): void { for(let i=0;i<5;i++){const m=new THREE.Mesh(new THREE.SphereGeometry(.12,6,6),new THREE.MeshBasicMaterial({color:0xc2d0d3}));m.position.set((Math.random()-.5)*6,2+Math.random()*1.5,-1+(Math.random()-.5)*4);this.root.add(m);const end=performance.now()+350;const tick=()=>{m.position.y-=.04;if(performance.now()<end)requestAnimationFrame(tick);else{this.root.remove(m);m.geometry.dispose();(m.material as THREE.Material).dispose();}};tick();} }
  private makeSign(): THREE.Group { const g=new THREE.Group(), m=new THREE.MeshStandardMaterial({color:YELLOW,metalness:.3});const post=new THREE.Mesh(new THREE.BoxGeometry(.2,2.4,.2),m);post.position.y=1.2;g.add(post);const board=new THREE.Mesh(new THREE.BoxGeometry(4,.9,.18),new THREE.MeshStandardMaterial({color:BLACK,metalness:.3}));board.position.y=2.4;g.add(board);return g; }
  private pushHud(): void { const def=SITE_CATALOG[this.siteId], names=STAGE_NAMES;this.ctx?.onHudUpdate({sceneId:this.siteId,moduleNumber:this.moduleNumber,sceneTitle:def.title,objectiveText:this.stage===2?`Lift ${PIECES[this.siteId][this.pieceIndex] ?? "the final landmark"} into the glowing snap ring`:`${names[this.stage]}${this.stage===3?" — press WORK to place a decoration":" — press WORK"}`,helperTip:"WORK advances construction • Select trucks from the bottom dock • C changes camera",stageIndex:this.stage,totalStages:4,progressPercent:Math.round((this.stage+(this.stage===0?this.dig:this.stage===1?this.pour:this.stage===2?this.pieceIndex/PIECES[this.siteId].length:0))/4*100),activeVehicle:this.activeVehicle,availableVehicles:def.availableVehicles,canWork:true,workLabel:this.stage===3?"PLACE":"WORK",carryingLoad:this.stage===2,siteCompleted:Boolean(this.ctx?.profile.sites[this.siteId]?.completed)}); }
  private syncCamera(): void { if(!this.ctx)return; const c=this.ctx.camera;const radius=this.cameraMode==="chase"?15:this.distance;c.position.set(this.target.x+Math.sin(this.yaw)*radius,this.cameraMode==="chase"?9:radius*.72,this.target.z+Math.cos(this.yaw)*radius);c.lookAt(this.target.x,this.target.y+1,this.target.z); }
  private bindPointer(el: HTMLElement): void {el.addEventListener("pointerdown",this.pointerDown);el.addEventListener("pointermove",this.pointerMove);el.addEventListener("pointerup",this.pointerUp);}
  private pointerDown=(e:PointerEvent)=>{this.drag=true;this.lastX=e.clientX;}; private pointerMove=(e:PointerEvent)=>{if(this.drag){this.yaw-=(e.clientX-this.lastX)*.008;this.lastX=e.clientX;}};private pointerUp=()=>{this.drag=false;};
}
