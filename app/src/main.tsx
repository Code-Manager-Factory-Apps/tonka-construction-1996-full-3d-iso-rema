import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

function BootPlaceholder() {
  return (
    <main
      style={{
        display: "flex",
        minHeight: "100dvh",
        alignItems: "center",
        justifyContent: "center",
        background: "#1a1a1a",
        color: "#f5b800",
        fontFamily: "system-ui, sans-serif",
      }}
    >
      <h1>TONKA CONSTRUCTION 1996 — 3D Remaster</h1>
    </main>
  );
}

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <BootPlaceholder />
    </StrictMode>
  );
}
