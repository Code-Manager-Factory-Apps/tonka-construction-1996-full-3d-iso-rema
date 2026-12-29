import { Component, useEffect, useRef, useState, type ErrorInfo, type ReactNode } from "react";
import * as THREE from "three";
import { AudioEngine } from "./audio/AudioEngine";
import { ALL_SITE_IDS, CERTIFICATES, SITE_CATALOG } from "./data/siteCatalog";
import { loadIso96WorldData } from "./data/iso96Loader";
import { ProfileRepository } from "./platform/storage";
import { TitleAndHubScene } from "./scenes/TitleAndHubScene";
import type { BuilderSlot, BuilderSlotIndex } from "./platform/storage";
import type { CertificateId, InputState, PlayerProfile, SceneController, SceneId, SiteId, SiteProgress } from "./types/game";
import { CertificateModal } from "./ui/CertificateModal";
import { TimeCardModal } from "./ui/TimeCardModal";

const EMPTY_INPUT: InputState = { forward: 0, turn: 0, work: false, workJustPressed: false, hornJustPressed: false, cameraToggleJustPressed: false, waypoint: null };

class SceneHost {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(42, 1, 0.1, 250);
  private renderer: THREE.WebGLRenderer | null = null;
  private current: SceneController | null = null;
  private frame = 0;
  private last = 0;
  private raycaster = new THREE.Raycaster();
  constructor(private canvas: HTMLCanvasElement, private controllers: Map<SceneId, SceneController>, private context: Omit<Parameters<SceneController["mount"]>[0], "scene" | "camera" | "renderer">) {}
  start(initial: SceneId): void {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
    this.renderer.setSize(this.canvas.clientWidth || innerWidth, this.canvas.clientHeight || innerHeight, false);
    this.camera.position.set(0, 26, 34); this.camera.lookAt(0, 0, 0);
    const resize = () => { if (!this.renderer) return; const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.current?.onResize?.(w, h); };
    window.addEventListener("resize", resize); this.resize = resize;
    this.navigate(initial);
    const tick = (time: number) => { if (!this.renderer) return; const dt = Math.min(.05, Math.max(0, (time - (this.last || time)) / 1000)); this.last = time; this.current?.update(dt, EMPTY_INPUT); this.renderer.render(this.scene, this.camera); this.frame = requestAnimationFrame(tick); };
    this.frame = requestAnimationFrame(tick);
    this.canvas.addEventListener("pointerdown", this.onPointer);
  }
  private resize: (() => void) | null = null;
  private onPointer = (event: PointerEvent) => { if (!this.renderer || !this.current?.onPointerDown) return; const rect = this.canvas.getBoundingClientRect(); this.raycaster.setFromCamera(new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -((event.clientY - rect.top) / rect.height * 2 - 1)), this.camera); this.current.onPointerDown((event.clientX - rect.left) / rect.width * 2 - 1, -((event.clientY - rect.top) / rect.height * 2 - 1), this.raycaster); };
  navigate(id: SceneId): void { const next = this.controllers.get(id) ?? this.controllers.get("hub"); if (!next || !this.renderer) return; this.current?.dispose(); this.current = next; void next.mount({ ...this.context, scene: this.scene, camera: this.camera, renderer: this.renderer }); }
  dispose(): void { cancelAnimationFrame(this.frame); window.removeEventListener("resize", this.resize!); this.canvas.removeEventListener("pointerdown", this.onPointer); this.current?.dispose(); this.renderer?.dispose(); this.renderer = null; }
}

function makeProfile(slot: BuilderSlot): PlayerProfile {
  const sites = {} as PlayerProfile["sites"];
  for (const id of ALL_SITE_IDS) sites[id] = { completed: slot.completedSites.includes(id), stageIndex: slot.completedSites.includes(id) ? SITE_CATALOG[id].totalStages : 0, totalStages: SITE_CATALOG[id].totalStages, score: 0, discoveredSecrets: [], unlockedDecorations: slot.decorations[id] ?? [], placedDecorations: [] };
  return { slotIndex: slot.slotIndex, name: slot.name, createdAt: slot.createdAt, updatedAt: slot.updatedAt, sites, certificates: [...slot.completedSites.map((id) => SITE_CATALOG[id].certificateId), ...(ALL_SITE_IDS.every((id) => slot.completedSites.includes(id)) ? ["master_builder" as const] : [])], garage: { activeBay: "monster_truck", attachedParts: { monster_truck: [], dozer: [], grader: [] }, boltedParts: { monster_truck: [], dozer: [], grader: [] }, paintHex: { monster_truck: "#facc15", dozer: "#eab308", grader: "#f59e0b" }, dirtLevel: { monster_truck: 0, dozer: 0, grader: 0 }, cabViewActive: false }, muted: slot.muted };
}

function simpleSiteController(id: SiteId): SceneController {
  const def = SITE_CATALOG[id]; let progress = 0; let root = new THREE.Group();
  return { id, moduleNumber: def.moduleNumber, mount(ctx) { progress = ctx.profile.sites[id].stageIndex; root = new THREE.Group(); const ground = new THREE.Mesh(new THREE.PlaneGeometry(34, 24), new THREE.MeshStandardMaterial({ color: id === "avalanche" ? 0xb9d8e8 : id === "desert" ? 0xc98d3c : 0x87934c, roughness: 1 })); ground.rotation.x = -Math.PI / 2; root.add(ground); const vehicle = new THREE.Group(); const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 5), new THREE.MeshStandardMaterial({ color: 0xf5b800, metalness: .35, roughness: .48 })); body.position.y = 1.2; vehicle.add(body); const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.5, 1.8), new THREE.MeshStandardMaterial({ color: 0x27343c, metalness: .4, roughness: .25 })); cab.position.set(0, 2.45, .8); vehicle.add(cab); for (const x of [-1.25, 1.25]) for (const z of [-1.5, 1.5]) { const tire = new THREE.Mesh(new THREE.CylinderGeometry(.72,.72,.48,18),new THREE.MeshStandardMaterial({color:0x151515,roughness:.9})); tire.rotation.z=Math.PI/2;tire.position.set(x,.78,z);vehicle.add(tire); } root.add(vehicle); ctx.scene.add(root); ctx.scene.background = new THREE.Color(id === "avalanche" ? 0xaad7f3 : 0x94c9e2); ctx.scene.add(new THREE.HemisphereLight(0xffffff,0x6b5b39,2)); const sun=new THREE.DirectionalLight(0xfff0cc,3);sun.position.set(-5,12,8);ctx.scene.add(sun); ctx.camera.position.set(17,17,25);ctx.camera.lookAt(0,0,0);ctx.onPlayAmbient(def.ambient);ctx.onHudUpdate({ sceneId:id,moduleNumber:def.moduleNumber,sceneTitle:def.title,objectiveText:`${def.subtitle}. Press SPACE / WORK to advance the job.`,helperTip:"SPACE works • ESC returns to Tonka Land",stageIndex:progress,totalStages:def.totalStages,progressPercent:Math.round(progress/def.totalStages*100),activeVehicle:def.defaultVehicle,availableVehicles:def.availableVehicles,cameraMode:"overview",canWork:true,workLabel:"WORK",carryingLoad:false,siteCompleted:progress>=def.totalStages }); }, update() {}, onPointerDown() {}, dispose() { root.clear(); }, };
}

interface AppState { slots: BuilderSlot[]; active: BuilderSlotIndex; scene: SceneId; hud: { title: string; objective: string; stage: number; total: number }; }

export class AppErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(_error: Error, _info: ErrorInfo) { /* React surfaces a useful recovery view below. */ }
  render() { return this.state.error ? <main style={{ padding: 28, color: "#fff0bd", background: "#202326", minHeight: "100dvh", fontFamily: "Arial,sans-serif" }}><h1>Tonka Construction needs a restart</h1><p>{this.state.error.message}</p><button onClick={() => location.reload()}>RESTART</button></main> : this.props.children; }
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null); const hostRef = useRef<SceneHost | null>(null);
  const repositoryRef = useRef(new ProfileRepository()); const audioRef = useRef(new AudioEngine());
  const [state, setState] = useState<AppState>({ slots: [0,1,2,3].map((i) => ({ slotIndex: i as BuilderSlotIndex, name: `Builder ${i+1}`, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), completedSites: [], decorations: {}, muted: false })), active: 0, scene: "hub", hud: { title: "Tonka Land — Main Map", objective: "Click any 3D yellow construction sign to start working!", stage: 0, total: 1 } });
  const [timeCardOpen, setTimeCardOpen] = useState(false); const [certificateId, setCertificateId] = useState<CertificateId | null>(null); const [audioMuted, setAudioMuted] = useState(audioRef.current.isMuted());
  const modalStateRef = useRef({ timeCardOpen: false, certificateId: null as CertificateId | null });
  modalStateRef.current = { timeCardOpen, certificateId };
  useEffect(() => { let alive = true; const repo = repositoryRef.current; void repo.load().then((slots) => { if (alive) setState((s) => ({ ...s, slots })); }); const audio = new AudioEngine(); audioRef.current = audio; setAudioMuted(audio.isMuted()); audio.attachUnlockListeners(); const unsubscribe = audio.onMuteChange(setAudioMuted); return () => { alive = false; unsubscribe(); audio.dispose(); }; }, []);
  useEffect(() => { const canvas = canvasRef.current; if (!canvas) return; let active = true; const repo = repositoryRef.current; const audio = audioRef.current;
    const navigate = (id: SceneId, options?: { certificateId?: CertificateId }) => { if (options?.certificateId) setCertificateId(options.certificateId); if (id === "time_card") { setTimeCardOpen(true); return; } if (id === "certificate") { setCertificateId(options?.certificateId ?? "master_builder"); return; } setState((s) => ({ ...s, scene: id })); hostRef.current?.navigate(id); };
    const controllers = new Map<SceneId, SceneController>(); controllers.set("title", new TitleAndHubScene("title")); controllers.set("hub", new TitleAndHubScene("hub")); controllers.set("city_map", new TitleAndHubScene("city_map")); for (const id of ALL_SITE_IDS) controllers.set(id, simpleSiteController(id));
    void loadIso96WorldData().then((worldData) => { if (!active) return; const host = new SceneHost(canvas, controllers, { worldData, profile: makeProfile(repo.getSlot(state.active)), onNavigate: navigate, onHudUpdate: (patch) => setState((s) => ({ ...s, hud: { title: patch.sceneTitle ?? s.hud.title, objective: patch.objectiveText ?? s.hud.objective, stage: patch.stageIndex ?? s.hud.stage, total: patch.totalStages ?? s.hud.total } })), onSiteProgress: (id, updater) => { const prev: SiteProgress = makeProfile(repo.getSlot(state.active)).sites[id]; const next = updater(prev); if (next.completed) void repo.completeSite(state.active,id).then(() => setState((s) => ({ ...s, slots: repo.getSlots() }))); }, onGarageUpdate: () => {}, onUnlockCertificate: (certId) => { const site = CERTIFICATES[certId].siteId; if (site) void repo.completeSite(state.active, site).then(() => setState((s) => ({ ...s, slots: repo.getSlots() }))); }, onPlaySfx: (key) => audio.playSfx(key), onPlayAmbient: (key) => audio.playAmbient(key) }); hostRef.current = host; host.start(state.scene); });
    const keydown = (event: KeyboardEvent) => { if (event.key === "Escape") { if (modalStateRef.current.certificateId) setCertificateId(null); else if (modalStateRef.current.timeCardOpen) setTimeCardOpen(false); else navigate("hub"); } };
    window.addEventListener("keydown", keydown); return () => { active = false; window.removeEventListener("keydown", keydown); hostRef.current?.dispose(); hostRef.current = null; };
  // Scene host is recreated when player changes; modal visibility is read by the Escape listener via state updates.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.active]);
  const activeSlot = state.slots.find((slot) => slot.slotIndex === state.active) ?? state.slots[0]!;
  const updateSlots = (slots: BuilderSlot[]) => setState((s) => ({ ...s, slots }));
  const selectSlot = (active: BuilderSlotIndex) => setState((s) => ({ ...s, active }));
  const completeCurrentSite = () => { if (!ALL_SITE_IDS.includes(state.scene as SiteId)) return; const id = state.scene as SiteId; void repositoryRef.current.completeSite(state.active, id).then(() => { const slots = repositoryRef.current.getSlots(); updateSlots(slots); if (ALL_SITE_IDS.every((site) => slots[state.active]!.completedSites.includes(site))) setCertificateId("master_builder"); else setCertificateId(SITE_CATALOG[id].certificateId); }); };
  return <main style={{ position: "fixed", inset: 0, overflow: "hidden", background: "#7cc8f8", color: "#fff3c1", fontFamily: "Arial,sans-serif" }}>
    <canvas ref={canvasRef} aria-label="Interactive 3D Tonka Land" style={{ width: "100%", height: "100%", display: "block", touchAction: "none" }} />
    <div style={{ position: "absolute", inset: "max(12px,env(safe-area-inset-top)) 12px auto", display: "flex", justifyContent: "space-between", gap: 8, alignItems: "flex-start", pointerEvents: "none" }}><div style={brand}><strong>TONKA CONSTRUCTION</strong><small>1996 • {state.hud.title}</small><small>{state.hud.objective}</small></div><div style={{ display: "flex", gap: 6, pointerEvents: "auto" }}><button style={hudButton} onClick={() => { audioRef.current.toggleMuted(); setAudioMuted(audioRef.current.isMuted()); }}>SOUND {audioMuted ? "OFF" : "ON"}</button><button style={hudButton} onClick={() => { audioRef.current.playSfx("TIMECLOK"); setTimeCardOpen(true); }}>TIME CARD</button><button style={hudButton} onClick={() => hostRef.current?.navigate("city_map")}>CITY MAP</button></div></div>
    {state.scene !== "hub" && state.scene !== "title" && state.scene !== "city_map" && <div style={{ position: "absolute", bottom: "max(16px,env(safe-area-inset-bottom))", left: "50%", transform: "translateX(-50%)", display: "flex", gap: 8 }}><button style={hudButton} onClick={completeCurrentSite}>WORK • COMPLETE SITE</button><button style={hudButton} onClick={() => { hostRef.current?.navigate("hub"); setState((s) => ({ ...s, scene: "hub" })); }}>MAP</button></div>}
    <TimeCardModal open={timeCardOpen} slots={state.slots} activeSlot={state.active} repository={repositoryRef.current} onSelectSlot={selectSlot} onSlotsChanged={updateSlots} onClose={() => setTimeCardOpen(false)} onPunch={() => audioRef.current.playSfx("TIMECLOK")} onViewCertificate={setCertificateId} />
    <CertificateModal certificateId={certificateId} builderName={activeSlot.name} onClose={() => setCertificateId(null)} />
    <style>{`*{box-sizing:border-box} @media(max-width:600px){.tonka-brand{max-width:48vw}} @media print { canvas, main > div:not(.tonka-print-certificate){display:none!important} }`}</style>
  </main>;
}

const brand: React.CSSProperties = { pointerEvents: "none", display: "grid", gap: 4, padding: "10px 13px", maxWidth: "min(500px,54vw)", color: "#1b1b1b", background: "linear-gradient(135deg,#ffd944,#eaa609)", border: "3px solid #252525", boxShadow: "4px 5px #0005", textShadow: "0 1px #fff5", fontSize: "clamp(12px,2vw,18px)" };
const hudButton: React.CSSProperties = { border: "2px solid #4f3d16", borderRadius: 4, padding: "clamp(8px,2vw,12px)", color: "#1b1b1b", background: "linear-gradient(#ffe476,#e0a40a)", fontWeight: 900, fontSize: "clamp(10px,2vw,14px)", cursor: "pointer", boxShadow: "0 3px #0005" };
