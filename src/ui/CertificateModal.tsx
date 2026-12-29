import { useEffect, useRef } from "react";
import { CERTIFICATES, formatCertificateDedication } from "../data/siteCatalog";
import type { CertificateId } from "../types/game";
import { downloadCanvasPng, printPage } from "../platform/tauriBridge";

export interface CertificateModalProps {
  certificateId: CertificateId | null;
  builderName: string;
  onClose: () => void;
  onReturnToSite?: () => void;
}

export function CertificateModal({ certificateId, builderName, onClose, onReturnToSite }: CertificateModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const def = certificateId ? CERTIFICATES[certificateId] : null;
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !def) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = 1280, h = 960;
    canvas.width = w; canvas.height = h;
    ctx.fillStyle = "#f4e8c9"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#fffaf0"; ctx.fillRect(38, 38, w - 76, h - 76);
    ctx.strokeStyle = "#24272a"; ctx.lineWidth = 18; ctx.strokeRect(26, 26, w - 52, h - 52);
    ctx.strokeStyle = def.accentHex; ctx.lineWidth = 7; ctx.strokeRect(53, 53, w - 106, h - 106);
    ctx.strokeStyle = "#b1841b"; ctx.lineWidth = 2; ctx.strokeRect(72, 72, w - 144, h - 144);
    for (let x = 68; x <= w - 68; x += 38) { for (const y of [42, h - 42]) { ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fillStyle = "#85827a"; ctx.fill(); ctx.strokeStyle = "#ded8c9"; ctx.lineWidth = 1; ctx.stroke(); } }
    ctx.textAlign = "center"; ctx.fillStyle = "#191b1d";
    ctx.font = "900 39px Arial"; ctx.fillText("TONKA CONSTRUCTION", w / 2, 145);
    ctx.font = "bold 20px Arial"; ctx.fillStyle = "#685b3c"; ctx.fillText("MASTER BUILDER AWARDS • EST. 1996", w / 2, 185);
    ctx.strokeStyle = def.accentHex; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(180, 214); ctx.lineTo(1100, 214); ctx.stroke();
    ctx.fillStyle = def.accentHex; ctx.font = "bold 46px Georgia,serif"; ctx.fillText(def.rankTitle.toUpperCase(), w / 2, 300, 1030);
    ctx.fillStyle = "#373127"; ctx.font = "26px Georgia,serif";
    const dedication = formatCertificateDedication(def.id, builderName);
    const words = dedication.split(/\s+/); const lines: string[] = []; let line = "";
    for (const word of words) { const next = line ? `${line} ${word}` : word; if (ctx.measureText(next).width > 880 && line) { lines.push(line); line = word; } else line = next; }
    if (line) lines.push(line);
    lines.forEach((text, i) => ctx.fillText(text, w / 2, 408 + i * 39));
    ctx.fillStyle = "#211c14"; ctx.font = "italic 62px Georgia,serif"; ctx.fillText(builderName.trim() || "BUILDER", w / 2, 610, 950);
    ctx.strokeStyle = "#74674e"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(355, 635); ctx.lineTo(925, 635); ctx.stroke();
    ctx.fillStyle = "#524a3b"; ctx.font = "22px Georgia,serif"; ctx.fillText(def.subtitle, w / 2, 694, 970);
    ctx.fillStyle = def.accentHex; ctx.font = "bold 21px Arial"; ctx.fillText("CERTIFIED TONKA CONSTRUCTION BUILDER", w / 2, 790);
    const date = new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
    ctx.fillStyle = "#4c4438"; ctx.font = "19px Georgia,serif"; ctx.fillText(`AWARDED ${date}`, w / 2, 834);
    ctx.strokeStyle = def.accentHex; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(w / 2, 885, 33, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = def.accentHex; ctx.font = "bold 21px Arial"; ctx.fillText(def.moduleNumber.toString(), w / 2, 893);
  }, [def, builderName]);
  if (!def) return null;
  return <div role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} style={overlay}>
    <section className="tonka-print-certificate" role="dialog" aria-modal="true" aria-label={`${def.rankTitle} certificate`} style={panel}>
      <header style={top}><strong>CERTIFICATE {String(def.moduleNumber).padStart(2, "0")}</strong><button style={button} onClick={onClose}>CLOSE ✕</button></header>
      <canvas ref={canvasRef} aria-label={`${def.rankTitle} certificate for ${builderName}`} style={{ display: "block", width: "100%", height: "auto", background: "#f4e8c9", border: "1px solid #9a8b68" }} />
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 10, paddingTop: 13 }}>
        <button style={button} onClick={() => { if (canvasRef.current) downloadCanvasPng(canvasRef.current, `tonka-${def.id}.png`); }}>DOWNLOAD PNG</button>
        <button style={button} onClick={printPage}>PRINT CERTIFICATE</button>
        {onReturnToSite && <button style={button} onClick={onReturnToSite}>BACK TO SITE</button>}
      </div>
    </section>
    <style>{`@media print { body * { visibility: hidden !important; } .tonka-print-certificate, .tonka-print-certificate * { visibility: visible !important; } .tonka-print-certificate { position: fixed !important; inset: 0 !important; width: 100vw !important; max-width: none !important; background: white !important; padding: 0 !important; border: 0 !important; box-shadow: none !important; } .tonka-print-certificate header, .tonka-print-certificate button { display: none !important; } }`}</style>
  </div>;
}

const overlay: React.CSSProperties = { position: "fixed", inset: 0, zIndex: 30, display: "grid", placeItems: "center", padding: 12, background: "#080a0dcc" };
const panel: React.CSSProperties = { boxSizing: "border-box", width: "min(1000px,100%)", maxHeight: "96dvh", overflow: "auto", padding: "clamp(10px,2vw,22px)", background: "#25282b", border: "4px solid #d5a41d", boxShadow: "0 12px 50px #000b" };
const top: React.CSSProperties = { display: "flex", justifyContent: "space-between", color: "#fff3c1", alignItems: "center", marginBottom: 10 };
const button: React.CSSProperties = { border: "2px solid #73520b", borderRadius: 4, padding: "10px 14px", background: "linear-gradient(#ffe37b,#e5a817)", color: "#18130b", fontWeight: 800, cursor: "pointer" };
