import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { GARAGE_BAYS } from "../data/siteCatalog";
import type {
  CameraMode,
  CertificateId,
  GarageBayId,
  GarageState,
  HudSnapshot,
  SceneId,
  VehicleId,
} from "../types/game";

export type GarageAction =
  | { type: "select_bay"; bay: GarageBayId }
  | { type: "attach_part" }
  | { type: "tighten_bolt" }
  | { type: "spray_paint"; colorHex: string }
  | { type: "foam_wash" }
  | { type: "toggle_cab" }
  | { type: "honk" }
  | { type: "rev" };

export interface GameHudProps {
  hud: HudSnapshot;
  playerName: string;
  garageState?: GarageState;
  onNavigateBack: () => void;
  onSelectVehicle: (vehicleId: VehicleId) => void;
  onToggleCamera: () => void;
  onToggleMute: () => void;
  onOpenTimeCard: () => void;
  onOpenHelp: () => void;
  onViewCertificate?: (certId: CertificateId) => void;
  onMobileMove: (forward: number, turn: number) => void;
  onMobileWorkStart: () => void;
  onMobileWorkEnd: () => void;
  onMobileHorn: () => void;
  onGarageAction?: (action: GarageAction) => void;
}

const VEHICLE_LABELS: Record<VehicleId, string> = {
  front_loader: "Front Loader",
  dump_truck: "Dump Truck",
  bulldozer: "Bulldozer",
  tow_truck: "Tow Truck",
  excavator: "Excavator",
  mobile_crane: "Mobile Crane",
  road_grader: "Road Grader",
  cement_truck: "Cement Truck",
  roller: "Roller",
  paver: "Paver",
};

const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: "CAM: CHASE",
  overview: "CAM: OVER",
  cab: "CAM: CAB",
};

const GARAGE_PAINT_SWATCHES = [
  { label: "Tonka Yellow", hex: "#facc15" },
  { label: "Fire Red", hex: "#d91e18" },
  { label: "Cobalt Blue", hex: "#2563eb" },
  { label: "Forest Green", hex: "#16a34a" },
  { label: "Safety Orange", hex: "#f97316" },
];

function getBackButtonLabel(sceneId: SceneId): string {
  if (sceneId === "hub") return "TITLE";
  if (
    sceneId === "city_park" ||
    sceneId === "city_castle" ||
    sceneId === "city_skyscraper"
  ) {
    return "← CITY";
  }
  return "← MAP";
}

export function GameHud({
  hud,
  playerName,
  garageState,
  onNavigateBack,
  onSelectVehicle,
  onToggleCamera,
  onToggleMute,
  onOpenTimeCard,
  onOpenHelp,
  onViewCertificate,
  onMobileMove,
  onMobileWorkStart,
  onMobileWorkEnd,
  onMobileHorn,
  onGarageAction,
}: GameHudProps) {
  const stickRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });

  const updateStickFromPointer = (clientX: number, clientY: number) => {
    const zone = stickRef.current;
    if (!zone) return;
    const rect = zone.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const maxRadius = rect.width * 0.34;

    let dx = clientX - centerX;
    let dy = clientY - centerY;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius && dist > 0) {
      const scale = maxRadius / dist;
      dx *= scale;
      dy *= scale;
    }

    setKnobOffset({ x: dx, y: dy });

    const forward = maxRadius > 0 ? -dy / maxRadius : 0;
    // Non-inverted steering: pushing left (dx < 0) => positive turn (CCW yaw)
    const turn = maxRadius > 0 ? -dx / maxRadius : 0;
    onMobileMove(forward, turn);
  };

  const resetStick = () => {
    activePointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onMobileMove(0, 0);
  };

  const handleStickPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    activePointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateStickFromPointer(e.clientX, e.clientY);
  };

  const handleStickPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    updateStickFromPointer(e.clientX, e.clientY);
  };

  const handleStickPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    resetStick();
  };

  const backLabel = getBackButtonLabel(hud.sceneId);
  const showProgress = hud.totalStages > 0;

  return (
    <div className="tonka-hud-root" aria-label="Game HUD">
      {/* Top Industrial Navigation Bar */}
      <header className="tonka-hud-top tonka-plate tonka-rivets">
        <div className="tonka-hud-nav-group">
          <button
            type="button"
            className="tonka-btn tonka-btn-yellow"
            onClick={onNavigateBack}
          >
            {backLabel}
          </button>
          {hud.pendingCertificate && onViewCertificate && (
            <button
              type="button"
              className="tonka-btn tonka-btn-green"
              onClick={() => onViewCertificate(hud.pendingCertificate!)}
            >
              CERT!
            </button>
          )}
        </div>

        <div className="tonka-hud-center">
          <div className="tonka-hud-scene-row">
            <span className="tonka-hud-scene-title">{hud.sceneTitle}</span>
            {showProgress && (
              <div
                className="tonka-progress-pips"
                aria-label={`Progress ${hud.stageIndex} of ${hud.totalStages}`}
              >
                {Array.from({ length: hud.totalStages }, (_, idx) => {
                  const isDone = idx < hud.stageIndex || hud.siteCompleted;
                  const isCurrent =
                    !hud.siteCompleted && idx === hud.stageIndex;
                  return (
                    <span
                      key={idx}
                      className={`tonka-pip ${isDone ? "is-done" : ""} ${isCurrent ? "is-current" : ""}`}
                    />
                  );
                })}
              </div>
            )}
          </div>
          <div className="tonka-hud-objective">{hud.objectiveText}</div>
        </div>

        <div className="tonka-hud-utility-group">
          <button
            type="button"
            className="tonka-btn tonka-btn-dark"
            onClick={onToggleCamera}
            aria-label="Toggle camera mode"
          >
            {CAMERA_LABELS[hud.cameraMode]}
          </button>
          <button
            type="button"
            className="tonka-btn tonka-btn-dark"
            onClick={onOpenTimeCard}
            aria-label="Open Time Card"
          >
            {playerName || "TIME CARD"}
          </button>
          <button
            type="button"
            className="tonka-btn tonka-btn-dark"
            onClick={onToggleMute}
            aria-pressed={hud.muted}
            aria-label={hud.muted ? "Unmute audio" : "Mute audio"}
          >
            {hud.muted ? "MUTE" : "SFX"}
          </button>
          <button
            type="button"
            className="tonka-btn tonka-btn-yellow"
            onClick={onOpenHelp}
            aria-label="Open Help"
          >
            ?
          </button>
        </div>
      </header>

      {/* Bottom Stack: Mobile Controls -> Helper Banner -> Dock / Garage Bar */}
      <div className="tonka-hud-bottom-stack">
        {/* Responsive Mobile Thumbstick & Tactile Buttons */}
        {hud.sceneId !== "hub" &&
          hud.sceneId !== "city_map" && (
            <div className="tonka-mobile-controls">
              <div
                ref={stickRef}
                className="tonka-thumbstick-zone"
                role="application"
                aria-label="Virtual steering thumbstick"
                onPointerDown={handleStickPointerDown}
                onPointerMove={handleStickPointerMove}
                onPointerUp={handleStickPointerUp}
                onPointerCancel={handleStickPointerUp}
              >
                <div
                  className="tonka-thumbstick-knob"
                  style={{
                    transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
                  }}
                />
              </div>

              <div className="tonka-action-cluster">
                <button
                  type="button"
                  className="tonka-btn tonka-btn-green tonka-tactile-work"
                  disabled={!hud.canWork && hud.sceneId !== "garage"}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onMobileWorkStart();
                  }}
                  onPointerUp={onMobileWorkEnd}
                  onPointerCancel={onMobileWorkEnd}
                  onPointerLeave={onMobileWorkEnd}
                >
                  {hud.workLabel || "WORK"}
                </button>
                <button
                  type="button"
                  className="tonka-btn tonka-btn-red tonka-tactile-btn"
                  onClick={onMobileHorn}
                >
                  HORN
                </button>
                <button
                  type="button"
                  className="tonka-btn tonka-btn-dark tonka-tactile-btn"
                  onClick={onToggleCamera}
                >
                  CAM
                </button>
                <button
                  type="button"
                  className="tonka-btn tonka-btn-yellow tonka-tactile-btn"
                  onClick={onNavigateBack}
                >
                  MAP
                </button>
              </div>
            </div>
          )}

        {hud.helperTip && (
          <div className="tonka-helper-banner">{hud.helperTip}</div>
        )}

        {/* Garage Tool Bar */}
        {hud.sceneId === "garage" && garageState && onGarageAction && (
          <nav
            className="tonka-garage-bar tonka-plate-yellow tonka-rivets"
            aria-label="Garage Tools"
          >
            {(["monster_truck", "dozer", "grader"] as GarageBayId[]).map(
              (bayId) => (
                <button
                  key={bayId}
                  type="button"
                  className={`tonka-btn tonka-btn-dark tonka-dock-chip ${
                    garageState.activeBay === bayId ? "tonka-btn-active" : ""
                  }`}
                  onClick={() =>
                    onGarageAction({ type: "select_bay", bay: bayId })
                  }
                >
                  {GARAGE_BAYS[bayId].title.replace(" Bay", "")}
                </button>
              )
            )}
            <button
              type="button"
              className="tonka-btn tonka-btn-green tonka-dock-chip"
              onClick={() => onGarageAction({ type: "attach_part" })}
            >
              ATTACH PART
            </button>
            <button
              type="button"
              className="tonka-btn tonka-btn-dark tonka-dock-chip"
              onClick={() => onGarageAction({ type: "tighten_bolt" })}
            >
              WRENCH
            </button>
            <button
              type="button"
              className="tonka-btn tonka-btn-dark tonka-dock-chip"
              onClick={() => onGarageAction({ type: "foam_wash" })}
            >
              WASH
            </button>
            <button
              type="button"
              className={`tonka-btn tonka-btn-dark tonka-dock-chip ${
                garageState.cabViewActive ? "tonka-btn-active" : ""
              }`}
              onClick={() => onGarageAction({ type: "toggle_cab" })}
            >
              CAB VIEW
            </button>
            {garageState.cabViewActive && (
              <>
                <button
                  type="button"
                  className="tonka-btn tonka-btn-red tonka-dock-chip"
                  onClick={() => onGarageAction({ type: "honk" })}
                >
                  HONK
                </button>
                <button
                  type="button"
                  className="tonka-btn tonka-btn-green tonka-dock-chip"
                  onClick={() => onGarageAction({ type: "rev" })}
                >
                  REV
                </button>
              </>
            )}
            {GARAGE_PAINT_SWATCHES.map((swatch) => (
              <button
                key={swatch.hex}
                type="button"
                className="tonka-paint-swatch"
                style={{ backgroundColor: swatch.hex }}
                title={`Spray ${swatch.label}`}
                aria-label={`Spray ${swatch.label}`}
                onClick={() =>
                  onGarageAction({ type: "spray_paint", colorHex: swatch.hex })
                }
              />
            ))}
          </nav>
        )}

        {/* Yellow-Steel Truck Dock */}
        {hud.sceneId !== "garage" && hud.availableVehicles.length > 0 && (
          <nav
            className="tonka-truck-dock tonka-plate-yellow tonka-rivets"
            aria-label="Vehicle Dock"
          >
            {hud.availableVehicles.map((vehicleId) => {
              const isActive = hud.activeVehicle === vehicleId;
              return (
                <button
                  key={vehicleId}
                  type="button"
                  className={`tonka-btn tonka-dock-chip ${
                    isActive
                      ? "tonka-btn-green tonka-btn-active"
                      : "tonka-btn-dark"
                  }`}
                  aria-pressed={isActive}
                  onClick={() => onSelectVehicle(vehicleId)}
                >
                  {VEHICLE_LABELS[vehicleId]}
                </button>
              );
            })}
          </nav>
        )}
      </div>
    </div>
  );
}
