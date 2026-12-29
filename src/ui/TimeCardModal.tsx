import { useEffect, useRef, useState } from "react";
import { ALL_SITE_IDS, CERTIFICATES, SITE_CATALOG } from "../data/siteCatalog";
import type { CertificateId } from "../types/game";
import type { BuilderSlot, BuilderSlotIndex, ProfileRepository } from "../platform/storage";

export interface TimeCardModalProps {
  open: boolean;
  slots: BuilderSlot[];
  activeSlot: BuilderSlotIndex;
  repository: ProfileRepository;
  onSelectSlot: (slot: BuilderSlotIndex) => void;
  onSlotsChanged: (slots: BuilderSlot[]) => void;
  onClose: () => void;
  onViewCertificate: (id: CertificateId) => void;
  onPunch?: () => void;
}

const SITE_ORDER = [...ALL_SITE_IDS] as const;
const button: React.CSSProperties = { border: "2px solid #73520b", borderRadius: 5, padding: "9px 12px", background: "linear-gradient(#ffe37b,#e5a817)", color: "#18130b", fontWeight: 800, cursor: "pointer" };

export function TimeCardModal({ open, slots, activeSlot, repository, onSelectSlot, onSlotsChanged, onClose, onViewCertificate, onPunch }: TimeCardModalProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const [nameDraft, setNameDraft] = useState("");
  const slot = slots.find((item) => item.slotIndex === activeSlot);
  useEffect(() => setNameDraft(slot?.name ?? ""), [activeSlot, slot?.name]);
  if (!open || !slot) return null;
  const rename = async (name: string) => { await repository.renameBuilder(activeSlot, name); onSlotsChanged(repository.getSlots()); };
  const exportJson = () => {
    const blob = new Blob([repository.exportBundle()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "tonka-time-card.json"; a.click(); URL.revokeObjectURL(url);
    setMessage("Time Card saved as JSON.");
  };
  const importJson = async (file?: File) => {
    if (!file) return;
    try { onSlotsChanged(await repository.importBundle(await file.text())); setMessage("Time Card imported."); }
    catch { setMessage("That file is not a valid Tonka Time Card."); }
  };
  const allDone = SITE_ORDER.every((id) => slot.completedSites.includes(id));
  const earned = new Set<CertificateId>(slot.completedSites.map((id) => SITE_CATALOG[id].certificateId));
  if (allDone) earned.add("master_builder");
  return <div role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} style={overlay}>
    <section role="dialog" aria-modal="true" aria-label="Tonka Time Card" style={panel}>
      <header style={header}><div><small>TONKA CONSTRUCTION • MODULE 13</small><h1 style={{ margin: "4px 0" }}>BUILDER TIME CARD</h1></div><button style={button} onClick={onClose} aria-label="Close Time Card">✕</button></header>
      <nav style={{ display: "flex", gap: 7, flexWrap: "wrap", margin: "14px 0" }}>{slots.map((item) => <button key={item.slotIndex} onClick={() => { onSelectSlot(item.slotIndex); onPunch?.(); }} style={{ ...button, background: item.slotIndex === activeSlot ? "#20252a" : button.background, color: item.slotIndex === activeSlot ? "#ffe26b" : "#18130b" }}>PLAYER {item.slotIndex + 1}</button>)}</nav>
      <label style={{ display: "grid", gap: 5, fontWeight: 800 }}>BUILDER NAME<input value={nameDraft} maxLength={48} onChange={(e) => setNameDraft(e.target.value)} onBlur={() => { if (nameDraft.trim() !== slot.name) void rename(nameDraft); }} style={nameInput} /></label>
      <div style={stampGrid}>{SITE_ORDER.map((id) => { const def = SITE_CATALOG[id], done = slot.completedSites.includes(id); return <button key={id} onClick={() => done && onViewCertificate(def.certificateId)} disabled={!done} title={done ? `View ${CERTIFICATES[def.certificateId].rankTitle}` : "Complete this site to earn its stamp"} style={{ ...stamp, borderColor: done ? def.accentColor : "#9b8a64", opacity: done ? 1 : .65 }}><span style={{ fontSize: 24 }}>{done ? "★" : "○"}</span><b>{def.shortTitle}</b><small>{done ? "STAMPED • VIEW CERTIFICATE" : "NOT YET EARNED"}</small></button>; })}
        <button onClick={() => allDone && onViewCertificate("master_builder")} disabled={!allDone} style={{ ...stamp, borderColor: "#d4a000", background: allDone ? "#fff0ad" : "#e9e3d3", opacity: allDone ? 1 : .65 }}><span style={{ fontSize: 24 }}>{allDone ? "🏆" : "◇"}</span><b>MASTER BUILDER TROPHY</b><small>{allDone ? "STAMPED • VIEW CERTIFICATE" : `${slot.completedSites.length}/7 SITES COMPLETE`}</small></button>
      </div>
      <footer style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 16 }}><button style={button} onClick={exportJson}>EXPORT TIME CARD</button><button style={button} onClick={() => fileInput.current?.click()}>IMPORT JSON</button><input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={(e) => { void importJson(e.target.files?.[0]); e.currentTarget.value = ""; }} /><span role="status" style={{ color: "#fff2bb", fontSize: 13 }}>{message}</span></footer>
      <p style={{ color: "#d8d1c2", fontSize: 12, marginBottom: 0 }}>Earn a site stamp to open its 1996 builder certificate. {earned.size} of 8 awards earned.</p>
    </section>
  </div>;
}

const overlay: React.CSSProperties = { position: "fixed", inset: 0, zIndex: 20, display: "grid", placeItems: "center", padding: 14, background: "#080a0dcc" };
const panel: React.CSSProperties = { width: "min(760px, 100%)", maxHeight: "94dvh", overflow: "auto", padding: "clamp(16px,4vw,28px)", color: "#fff5ce", background: "linear-gradient(145deg,#31353a,#151719)", border: "5px solid #e8ad16", boxShadow: "0 12px 50px #000b", fontFamily: "Arial,sans-serif" };
const header: React.CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "2px solid #e8ad16", paddingBottom: 10 };
const nameInput: React.CSSProperties = { boxSizing: "border-box", width: "100%", padding: 11, border: "2px solid #8a6413", borderRadius: 4, fontSize: 18, fontFamily: "Georgia,serif" };
const stampGrid: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,190px),1fr))", gap: 9, marginTop: 17 };
const stamp: React.CSSProperties = { minHeight: 95, display: "grid", alignContent: "center", justifyItems: "center", gap: 5, padding: 9, border: "3px double", borderRadius: 3, color: "#282318", cursor: "pointer", background: "#f5edda", textAlign: "center" };
