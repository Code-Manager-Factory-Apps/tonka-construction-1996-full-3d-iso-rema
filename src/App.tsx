import { Component, useCallback, useEffect, useMemo, useRef, useState, type ErrorInfo, type ReactNode } from "react";
import "./ui/styles/tonka.css";
import { AudioEngine } from "./audio/AudioEngine";
import { ALL_SITE_IDS, CERTIFICATES, SITE_CATALOG } from "./data/siteCatalog";
import { loadIso96WorldData } from "./data/iso96Loader";
import { SceneHost } from "./engine/SceneHost";
import { ProfileRepository } from "./platform/storage";
import type { BuilderSlot, BuilderSlotIndex } from "./platform/storage";
import { createAvalancheScene } from "./scenes/AvalancheScene";
import { DesertHighwayScene } from "./scenes/DesertHighwayScene";
import { GarageScene } from "./scenes/GarageScene";
import { createQuarryScene } from "./scenes/QuarryScene";
import { TitleAndHubScene } from "./scenes/TitleAndHubScene";
import { TonkaCityScene } from "./scenes/TonkaCityScene";
import type {
  CertificateId,
  GarageState,
  HudSnapshot,
  PlayerProfile,
  SceneController,
  SceneId,
  SiteId,
  SiteProgress,
  VehicleId,
} from "./types/game";
import type { Iso96WorldData } from "./types/iso96";
import { CertificateModal } from "./ui/CertificateModal";
import { GameHud, type GarageAction } from "./ui/GameHud";
import { HelpModal } from "./ui/HelpModal";
import { TimeCardModal } from "./ui/TimeCardModal";
import { TitleOverlay } from "./ui/TitleOverlay";

function defaultGarageState(): GarageState {
  return {
    activeBay: "monster_truck",
    attachedParts: { monster_truck: [], dozer: [], grader: [] },
    boltedParts: { monster_truck: [], dozer: [], grader: [] },
    paintHex: { monster_truck: "#facc15", dozer: "#eab308", grader: "#f59e0b" },
    dirtLevel: { monster_truck: 0.7, dozer: 0.8, grader: 0.6 },
    cabViewActive: false,
  };
}

function slotToProfile(
  slot: BuilderSlot,
  siteOverrides: Partial<Record<SiteId, SiteProgress>>,
  garage: GarageState
): PlayerProfile {
  const sites = {} as Record<SiteId, SiteProgress>;
  for (const id of ALL_SITE_IDS) {
    const done = slot.completedSites.includes(id);
    const existing = siteOverrides[id];
    sites[id] = existing ?? {
      completed: done,
      stageIndex: done ? SITE_CATALOG[id].totalStages : 0,
      totalStages: SITE_CATALOG[id].totalStages,
      score: done ? 100 : 0,
      discoveredSecrets: [],
      unlockedDecorations: slot.decorations[id] ?? [],
      placedDecorations: [],
    };
  }
  const certs: CertificateId[] = slot.completedSites.map((id) => SITE_CATALOG[id].certificateId);
  if (ALL_SITE_IDS.every((id) => slot.completedSites.includes(id))) {
    certs.push("master_builder");
  }
  return {
    slotIndex: slot.slotIndex,
    name: slot.name,
    createdAt: slot.createdAt,
    updatedAt: slot.updatedAt,
    sites,
    certificates: certs,
    garage,
    muted: slot.muted,
  };
}

function createInitialHud(sceneId: SceneId, muted: boolean): HudSnapshot {
  const def = ALL_SITE_IDS.includes(sceneId as SiteId) ? SITE_CATALOG[sceneId as SiteId] : null;
  return {
    sceneId,
    moduleNumber: def?.moduleNumber ?? (sceneId === "city_map" ? 9 : sceneId === "title" ? 15 : 10),
    sceneTitle: def?.title ?? (sceneId === "city_map" ? "Tonka City" : "Tonka Land"),
    objectiveText:
      def?.subtitle ??
      (sceneId === "city_map"
        ? "Select Park, Castle, or Skyscraper to build!"
        : "Click any glowing yellow sign to start a construction job!"),
    helperTip: "WASD / Arrows or click ground to drive • Space = Work • H = Horn • C = Camera",
    stageIndex: 0,
    totalStages: def?.totalStages ?? 1,
    progressPercent: 0,
    activeVehicle: def?.defaultVehicle ?? null,
    availableVehicles: def ? [...def.availableVehicles] : [],
    cameraMode: "overview",
    canWork: false,
    workLabel: "WORK",
    carryingLoad: false,
    siteCompleted: false,
    pendingCertificate: null,
    showHelp: false,
    muted,
    audioUnlocked: false,
  };
}

function createControllerForScene(sceneId: SceneId): SceneController {
  switch (sceneId) {
    case "title":
      return new TitleAndHubScene("title");
    case "hub":
      return new TitleAndHubScene("hub");
    case "city_map":
      return new TitleAndHubScene("city_map");
    case "quarry":
      return createQuarryScene();
    case "avalanche":
      return createAvalancheScene();
    case "desert":
      return new DesertHighwayScene();
    case "city_park":
      return new TonkaCityScene("city_park");
    case "city_castle":
      return new TonkaCityScene("city_castle");
    case "city_skyscraper":
      return new TonkaCityScene("city_skyscraper");
    case "garage":
      return new GarageScene();
    default:
      return new TitleAndHubScene("hub");
  }
}

export class AppErrorBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state: { error: string | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error: error.message || "Unexpected rendering error" };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Tonka 3D error boundary:", error, info.componentStack);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main
        style={{
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          background: "#1c1f24",
          color: "#ffe15b",
          fontFamily: "system-ui, sans-serif",
          padding: 24,
        }}
      >
        <div
          style={{
            maxWidth: 460,
            padding: 24,
            borderRadius: 12,
            border: "4px solid #facc15",
            background: "#262b33",
            textAlign: "center",
          }}
        >
          <h1 style={{ marginTop: 0 }}>TONKA CONSTRUCTION 1996</h1>
          <p>{this.state.error}</p>
          <button
            type="button"
            className="tonka-btn tonka-btn-yellow"
            onClick={() => window.location.reload()}
          >
            Reload Tonka Land
          </button>
        </div>
      </main>
    );
  }
}

export default function App() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<SceneHost | null>(null);
  const audioRef = useRef<AudioEngine>(new AudioEngine());
  const repoRef = useRef<ProfileRepository>(new ProfileRepository());
  const worldDataRef = useRef<Iso96WorldData | null>(null);
  const activeSceneRef = useRef<SceneId>("title");
  const activeSlotRef = useRef<BuilderSlotIndex>(0);

  const [ready, setReady] = useState(false);
  const [slots, setSlots] = useState<BuilderSlot[]>(() => repoRef.current.getSlots());
  const [activeSlotIndex, setActiveSlotIndex] = useState<BuilderSlotIndex>(0);
  const [sceneId, setSceneId] = useState<SceneId>("title");
  const [hud, setHud] = useState<HudSnapshot>(() => createInitialHud("title", false));
  const [garageState, setGarageState] = useState<GarageState>(() => defaultGarageState());
  const [siteProgressMap, setSiteProgressMap] = useState<Partial<Record<SiteId, SiteProgress>>>({});
  const [timeCardOpen, setTimeCardOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [certificateId, setCertificateId] = useState<CertificateId | null>(null);

  const siteProgressRef = useRef(siteProgressMap);
  siteProgressRef.current = siteProgressMap;
  const garageRef = useRef(garageState);
  garageRef.current = garageState;
  const slotsRef = useRef(slots);
  slotsRef.current = slots;

  const profiles = useMemo(
    () =>
      slots.map((slot) =>
        slotToProfile(
          slot,
          slot.slotIndex === activeSlotIndex ? siteProgressMap : {},
          slot.slotIndex === activeSlotIndex ? garageState : defaultGarageState()
        )
      ),
    [slots, activeSlotIndex, siteProgressMap, garageState]
  );

  const activeSlot = slots.find((s) => s.slotIndex === activeSlotIndex) ?? slots[0]!;

  const unlockAudioOnce = useCallback(() => {
    void audioRef.current.unlock().then(() => {
      setHud((prev) => (prev.audioUnlocked ? prev : { ...prev, audioUnlocked: true }));
    });
  }, []);

  const mountScene = useCallback(async (nextId: SceneId, options?: { certificateId?: CertificateId }) => {
    if (nextId === "time_card") {
      audioRef.current.playSfx("TIMECLOK");
      setTimeCardOpen(true);
      return;
    }
    if (nextId === "certificate") {
      if (options?.certificateId) setCertificateId(options.certificateId);
      return;
    }
    const host = hostRef.current;
    if (!host) return;
    activeSceneRef.current = nextId;
    setSceneId(nextId);
    setHud((prev) => ({
      ...createInitialHud(nextId, audioRef.current.isMuted()),
      audioUnlocked: prev.audioUnlocked,
    }));

    const controller = createControllerForScene(nextId);
    const currentSlot = repoRef.current.getSlot(activeSlotRef.current);
    const profile = slotToProfile(currentSlot, siteProgressRef.current, garageRef.current);

    await host.setScene(controller, {
      worldData: worldDataRef.current,
      profile,
      onNavigate: (target, opts) => {
        void mountScene(target, opts);
      },
      onHudUpdate: (patch) => {
        setHud((prev) => ({ ...prev, ...patch }));
      },
      onSiteProgress: (site, updater) => {
        setSiteProgressMap((prevMap) => {
          const base =
            prevMap[site] ??
            slotToProfile(repoRef.current.getSlot(activeSlotRef.current), prevMap, garageRef.current).sites[site];
          const nextProg = updater(base);
          if (nextProg.completed && !base.completed) {
            void repoRef.current.completeSite(activeSlotRef.current, site).then(() => {
              setSlots([...repoRef.current.getSlots()]);
            });
          }
          return { ...prevMap, [site]: nextProg };
        });
      },
      onGarageUpdate: (updater) => {
        setGarageState((prev) => updater(prev));
      },
      onUnlockCertificate: (certId) => {
        const cert = CERTIFICATES[certId];
        if (cert?.siteId) {
          void repoRef.current.completeSite(activeSlotRef.current, cert.siteId).then(() => {
            const updated = [...repoRef.current.getSlots()];
            setSlots(updated);
          });
        }
        setCertificateId(certId);
      },
      onPlaySfx: (sfx) => {
        audioRef.current.playSfx(sfx);
      },
      onPlayAmbient: (ambient) => {
        audioRef.current.playAmbient(ambient);
      },
    });
  }, []);

  const handleNavigateBack = useCallback(() => {
    const cur = activeSceneRef.current;
    if (cur === "city_park" || cur === "city_castle" || cur === "city_skyscraper") {
      void mountScene("city_map");
    } else if (cur === "hub") {
      void mountScene("title");
    } else {
      void mountScene("hub");
    }
  }, [mountScene]);

  useEffect(() => {
    let cancelled = false;
    const container = stageRef.current;
    if (!container) return;

    const host = new SceneHost(container, {
      antialias: true,
      shadows: true,
      onEscape: () => {
        if (certificateId) {
          setCertificateId(null);
        } else if (helpOpen) {
          setHelpOpen(false);
        } else if (timeCardOpen) {
          setTimeCardOpen(false);
        } else if (activeSceneRef.current !== "title") {
          handleNavigateBack();
        }
      },
    });
    hostRef.current = host;

    void Promise.all([repoRef.current.load(), loadIso96WorldData().catch(() => null)]).then(
      ([, worldData]) => {
        if (cancelled) return;
        worldDataRef.current = worldData;
        setSlots([...repoRef.current.getSlots()]);
        setReady(true);
        void mountScene("title");
      }
    );

    const onFirstGesture = () => unlockAudioOnce();
    window.addEventListener("pointerdown", onFirstGesture, { passive: true });
    window.addEventListener("keydown", onFirstGesture, { passive: true });

    return () => {
      cancelled = true;
      window.removeEventListener("pointerdown", onFirstGesture);
      window.removeEventListener("keydown", onFirstGesture);
      host.dispose();
      hostRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectSlotFromTitle = useCallback(
    (slotIdx: BuilderSlotIndex, playerName: string) => {
      unlockAudioOnce();
      activeSlotRef.current = slotIdx;
      setActiveSlotIndex(slotIdx);
      setSiteProgressMap({});
      void repoRef.current.renameBuilder(slotIdx, playerName).then(() => {
        setSlots([...repoRef.current.getSlots()]);
      });
      audioRef.current.playSfx("TIMECLOK");
      void mountScene("hub");
    },
    [mountScene, unlockAudioOnce]
  );

  const handleToggleMute = useCallback(() => {
    unlockAudioOnce();
    audioRef.current.toggleMuted();
    const muted = audioRef.current.isMuted();
    setHud((prev) => ({ ...prev, muted }));
  }, [unlockAudioOnce]);

  const handleToggleCamera = useCallback(() => {
    const mode = hostRef.current?.cycleCameraMode();
    if (mode) setHud((prev) => ({ ...prev, cameraMode: mode }));
  }, []);

  const handleSelectVehicle = useCallback((vehicleId: VehicleId) => {
    hostRef.current?.setVehicleById(vehicleId);
    setHud((prev) => ({ ...prev, activeVehicle: vehicleId }));
  }, []);

  const handleGarageAction = useCallback((action: GarageAction) => {
    const cur = hostRef.current?.currentScene;
    if (cur && "handleHudAction" in cur && typeof (cur as GarageScene).handleHudAction === "function") {
      (cur as GarageScene).handleHudAction(action);
    }
  }, []);

  return (
    <main className="tonka-app-shell" style={{ position: "fixed", inset: 0, overflow: "hidden", background: "#7cc8f8" }}>
      <div
        ref={stageRef}
        aria-label="Interactive 3D Tonka Construction World"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
      />

      {ready && sceneId === "title" && (
        <TitleOverlay
          profiles={profiles}
          activeSlotIndex={activeSlotIndex}
          muted={hud.muted}
          onSelectSlot={handleSelectSlotFromTitle}
          onToggleMute={handleToggleMute}
          onOpenHelp={() => {
            audioRef.current.playSfx("PAGEOPEN");
            setHelpOpen(true);
          }}
        />
      )}

      {ready && sceneId !== "title" && (
        <GameHud
          hud={hud}
          playerName={activeSlot.name}
          garageState={sceneId === "garage" ? garageState : undefined}
          onNavigateBack={handleNavigateBack}
          onSelectVehicle={handleSelectVehicle}
          onToggleCamera={handleToggleCamera}
          onToggleMute={handleToggleMute}
          onOpenTimeCard={() => {
            audioRef.current.playSfx("TIMECLOK");
            setTimeCardOpen(true);
          }}
          onOpenHelp={() => {
            audioRef.current.playSfx("PAGEOPEN");
            setHelpOpen(true);
          }}
          onViewCertificate={(certId) => setCertificateId(certId)}
          onMobileMove={(forward, turn) => hostRef.current?.input.setExternalMove(forward, turn)}
          onMobileWorkStart={() => hostRef.current?.input.setExternalWork(true)}
          onMobileWorkEnd={() => hostRef.current?.input.setExternalWork(false)}
          onMobileHorn={() => hostRef.current?.input.triggerHorn()}
          onGarageAction={sceneId === "garage" ? handleGarageAction : undefined}
        />
      )}

      {helpOpen && (
        <HelpModal
          sceneId={sceneId}
          garageBay={garageState.activeBay}
          onClose={() => setHelpOpen(false)}
          onPageTurn={() => audioRef.current.playSfx("PAGETURN")}
        />
      )}

      <TimeCardModal
        open={timeCardOpen}
        slots={slots}
        activeSlot={activeSlotIndex}
        repository={repoRef.current}
        onSelectSlot={(idx) => {
          activeSlotRef.current = idx;
          setActiveSlotIndex(idx);
          setSiteProgressMap({});
        }}
        onSlotsChanged={(nextSlots) => setSlots([...nextSlots])}
        onClose={() => setTimeCardOpen(false)}
        onPunch={() => audioRef.current.playSfx("TIMECLOK")}
        onViewCertificate={(certId) => setCertificateId(certId)}
      />

      <CertificateModal
        certificateId={certificateId}
        builderName={activeSlot.name}
        onClose={() => setCertificateId(null)}
      />
    </main>
  );
}
