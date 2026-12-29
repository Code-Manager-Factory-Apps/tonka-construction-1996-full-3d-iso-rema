import { useEffect, useState, type FormEvent } from "react";
import { ALL_SITE_IDS } from "../data/siteCatalog";
import type { PlayerProfile } from "../types/game";

export interface TitleOverlayProps {
  profiles: PlayerProfile[];
  activeSlotIndex: 0 | 1 | 2 | 3;
  muted: boolean;
  onSelectSlot: (slotIndex: 0 | 1 | 2 | 3, playerName: string) => void;
  onToggleMute: () => void;
  onOpenHelp: () => void;
}

function countCompletedSites(profile: PlayerProfile): number {
  let count = 0;
  for (const siteId of ALL_SITE_IDS) {
    if (profile.sites[siteId]?.completed) {
      count += 1;
    }
  }
  return count;
}

export function TitleOverlay({
  profiles,
  activeSlotIndex,
  muted,
  onSelectSlot,
  onToggleMute,
  onOpenHelp,
}: TitleOverlayProps) {
  const [selectedSlot, setSelectedSlot] = useState<0 | 1 | 2 | 3>(
    activeSlotIndex
  );
  const [draftName, setDraftName] = useState<string>(
    profiles[activeSlotIndex]?.name ?? "BUILDER 1"
  );

  useEffect(() => {
    const profile = profiles[selectedSlot];
    if (profile) {
      setDraftName(profile.name);
    }
  }, [selectedSlot, profiles]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = draftName.trim().toUpperCase() || `BUILDER ${selectedSlot + 1}`;
    onSelectSlot(selectedSlot, cleaned);
  };

  return (
    <section
      className="tonka-title-overlay"
      aria-label="Tonka Construction Title Screen"
    >
      <div className="tonka-title-top">
        <button
          type="button"
          className="tonka-btn tonka-btn-dark"
          onClick={onToggleMute}
          aria-pressed={muted}
          aria-label={muted ? "Unmute sound" : "Mute sound"}
        >
          {muted ? "SOUND: OFF" : "SOUND: ON"}
        </button>

        <div className="tonka-title-brand">
          <div className="tonka-logo-stack">
            <span className="tonka-red-plate">TONKA</span>
            <span className="tonka-construction-slab">CONSTRUCTION</span>
          </div>
          <span className="tonka-title-badge">1996 FULL 3D ISO REMASTER</span>
        </div>

        <button
          type="button"
          className="tonka-btn tonka-btn-yellow"
          onClick={onOpenHelp}
          aria-label="Open Help Boards"
        >
          ? HELP
        </button>
      </div>

      <form
        className="tonka-plate tonka-rivets tonka-signin-card"
        onSubmit={handleSubmit}
      >
        <div className="tonka-hazard tonka-hazard-slim" aria-hidden="true" />
        <div className="tonka-signin-header" style={{ marginTop: 8 }}>
          <h2 className="tonka-signin-title">
            4-Player Time Clock Sign-In
          </h2>
          <span className="tonka-slot-meta">
            Select Builder Slot &amp; Punch In
          </span>
        </div>

        <div className="tonka-slot-grid" role="radiogroup" aria-label="Builder slots">
          {([0, 1, 2, 3] as const).map((slotIdx) => {
            const profile = profiles[slotIdx];
            const isSelected = selectedSlot === slotIdx;
            const sitesDone = profile ? countCompletedSites(profile) : 0;
            const certCount = profile ? profile.certificates.length : 0;

            return (
              <button
                key={slotIdx}
                type="button"
                role="radio"
                aria-checked={isSelected}
                className={`tonka-slot-btn ${isSelected ? "is-selected" : ""}`}
                onClick={() => setSelectedSlot(slotIdx)}
              >
                <span className="tonka-slot-num">SLOT {slotIdx + 1}</span>
                <span className="tonka-slot-name">
                  {profile?.name || `BUILDER ${slotIdx + 1}`}
                </span>
                <span className="tonka-slot-meta">
                  {sitesDone}/7 Sites · {certCount} Certs
                </span>
              </button>
            );
          })}
        </div>

        <div className="tonka-signin-actions">
          <label
            htmlFor="tonka-builder-name"
            className="tonka-slot-num"
            style={{ position: "absolute", left: "-9999px" }}
          >
            Builder Name
          </label>
          <input
            id="tonka-builder-name"
            type="text"
            className="tonka-name-input"
            maxLength={14}
            value={draftName}
            onChange={(e) => setDraftName(e.target.value.toUpperCase())}
            placeholder={`BUILDER ${selectedSlot + 1}`}
            autoComplete="off"
          />
          <button type="submit" className="tonka-btn tonka-btn-green">
            PUNCH IN &amp; BUILD
          </button>
        </div>
      </form>
    </section>
  );
}
