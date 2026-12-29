import { useEffect, useState } from "react";
import { HELP_BOARDS, getHelpBoardForScene } from "../data/siteCatalog";
import type { GarageBayId, SceneId } from "../types/game";

export interface HelpModalProps {
  sceneId: SceneId;
  garageBay?: GarageBayId;
  onClose: () => void;
  onPageTurn?: () => void;
}

const HELP_BOARD_NUMBERS = [51, 52, 53, 54, 55, 56, 57, 58, 59] as const;

const HELP_TAB_LABELS: Record<number, string> = {
  51: "51 Quarry",
  52: "52 Avalanche",
  53: "53 Desert",
  54: "54 Park",
  55: "55 Castle",
  56: "56 Skyscraper",
  57: "57 Monster Bay",
  58: "58 Dozer Bay",
  59: "59 Grader Bay",
};

export function HelpModal({
  sceneId,
  garageBay = "monster_truck",
  onClose,
  onPageTurn,
}: HelpModalProps) {
  const initialBoard = getHelpBoardForScene(sceneId, garageBay);
  const [boardNumber, setBoardNumber] = useState<number>(
    initialBoard.moduleNumber
  );

  useEffect(() => {
    setBoardNumber(getHelpBoardForScene(sceneId, garageBay).moduleNumber);
  }, [sceneId, garageBay]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const activeBoard = HELP_BOARDS[boardNumber] ?? HELP_BOARDS[51]!;

  const handleSelectBoard = (num: number) => {
    if (num !== boardNumber) {
      setBoardNumber(num);
      onPageTurn?.();
    }
  };

  return (
    <div
      className="tonka-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tonka-help-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="tonka-plate tonka-rivets tonka-help-board">
        <div className="tonka-hazard tonka-hazard-slim" aria-hidden="true" />

        <div className="tonka-help-header">
          <h2 id="tonka-help-heading" className="tonka-help-title">
            Board {activeBoard.moduleNumber} — {activeBoard.siteTitle}
          </h2>
          <button
            type="button"
            className="tonka-btn tonka-btn-red"
            onClick={onClose}
            aria-label="Close Help Board"
          >
            CLOSE
          </button>
        </div>

        <div className="tonka-help-tabs" role="tablist" aria-label="Help Boards 51 to 59">
          {HELP_BOARD_NUMBERS.map((num) => {
            const isSelected = num === activeBoard.moduleNumber;
            return (
              <button
                key={num}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`tonka-btn tonka-dock-chip ${
                  isSelected
                    ? "tonka-btn-yellow tonka-btn-active"
                    : "tonka-btn-dark"
                }`}
                onClick={() => handleSelectBoard(num)}
              >
                {HELP_TAB_LABELS[num]}
              </button>
            );
          })}
        </div>

        <div className="tonka-help-grid">
          {activeBoard.cards.map((card, idx) => (
            <article key={card.heading} className="tonka-help-card">
              <h3>
                {idx + 1}. {card.heading}
              </h3>
              <p>{card.body}</p>
            </article>
          ))}
        </div>

        <footer className="tonka-help-footer">
          <span>
            <strong>Desktop:</strong> WASD / Arrows Drive · Space Work · H Horn · C Camera · Esc Back
          </span>
          <span>
            <strong>Mobile:</strong> Thumbstick Steer · Tap Ground to Drive · WORK / HORN / CAM / MAP
          </span>
        </footer>

        <div className="tonka-hazard tonka-hazard-slim" aria-hidden="true" />
      </div>
    </div>
  );
}
