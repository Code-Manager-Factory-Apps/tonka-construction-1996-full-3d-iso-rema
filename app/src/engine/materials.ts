import * as THREE from "three";

export type ProceduralMaterialName =
  | "tonkaYellow"
  | "rivetedSteel"
  | "hazardStripes"
  | "rubberTread"
  | "redRock"
  | "snow"
  | "desertSandstone"
  | "asphalt"
  | "concrete"
  | "grass";

const palette: Record<ProceduralMaterialName, { base: string; accent: string; roughness: number; metalness: number }> = {
  tonkaYellow: { base: "#F5B800", accent: "#ffd94a", roughness: 0.3, metalness: 0.35 },
  rivetedSteel: { base: "#69737b", accent: "#b0bac1", roughness: 0.42, metalness: 0.82 },
  hazardStripes: { base: "#f4bd00", accent: "#17191b", roughness: 0.4, metalness: 0.18 },
  rubberTread: { base: "#222426", accent: "#55585a", roughness: 0.92, metalness: 0.02 },
  redRock: { base: "#873b26", accent: "#c06a43", roughness: 0.96, metalness: 0 },
  snow: { base: "#e8f4fa", accent: "#b9d5e7", roughness: 0.88, metalness: 0.02 },
  desertSandstone: { base: "#bc8249", accent: "#e0ad6b", roughness: 0.95, metalness: 0 },
  asphalt: { base: "#34383b", accent: "#52575a", roughness: 0.9, metalness: 0.03 },
  concrete: { base: "#96999a", accent: "#c4c5c2", roughness: 0.88, metalness: 0.04 },
  grass: { base: "#548338", accent: "#83a94c", roughness: 0.96, metalness: 0 },
};

/** Makes small, repeatable CanvasTextures without external image assets. */
export function createProceduralTexture(name: ProceduralMaterialName, size = 256): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context is unavailable");
  const spec = palette[name];
  ctx.fillStyle = spec.base;
  ctx.fillRect(0, 0, size, size);

  if (name === "hazardStripes") {
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.rotate(-Math.PI / 4);
    ctx.fillStyle = spec.accent;
    for (let x = -size; x < size * 2; x += size / 3) ctx.fillRect(x, -size, size / 8, size * 3);
    ctx.restore();
  } else if (name === "rivetedSteel") {
    ctx.strokeStyle = "rgba(255,255,255,.22)";
    ctx.lineWidth = Math.max(2, size / 90);
    for (let y = size * 0.2; y < size; y += size * 0.3) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(size, y); ctx.stroke();
    }
    ctx.fillStyle = "#d2d7d9";
    const r = Math.max(3, size / 34);
    for (let y = size * 0.15; y < size; y += size * 0.3) for (let x = size * 0.12; x < size; x += size * 0.24) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(15,20,23,.4)"; ctx.fillRect(x - 1, y - 1, 2, 2); ctx.fillStyle = "#d2d7d9";
    }
  } else {
    let seed = name.length * 971 + size;
    const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x100000000; };
    const count = name === "rubberTread" ? 90 : 320;
    for (let i = 0; i < count; i++) {
      const x = random() * size, y = random() * size;
      if (name === "rubberTread") {
        ctx.fillStyle = i % 2 ? "rgba(255,255,255,.11)" : "rgba(0,0,0,.2)";
        ctx.fillRect(x, y, size / 10, size / 22);
      } else {
        ctx.fillStyle = random() > 0.5 ? spec.accent : "rgba(20,25,20,.18)";
        ctx.globalAlpha = 0.08 + random() * 0.18;
        const r = size * (0.004 + random() * 0.018);
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

export function createPbrMaterial(name: ProceduralMaterialName, options: { repeat?: number; color?: THREE.ColorRepresentation } = {}): THREE.MeshStandardMaterial {
  const spec = palette[name];
  const map = createProceduralTexture(name);
  const repeat = options.repeat ?? 1;
  map.repeat.set(repeat, repeat);
  return new THREE.MeshStandardMaterial({ color: options.color ?? 0xffffff, map, roughness: spec.roughness, metalness: spec.metalness });
}

export function createTonkaMaterials(): Record<ProceduralMaterialName, THREE.MeshStandardMaterial> {
  return Object.fromEntries((Object.keys(palette) as ProceduralMaterialName[]).map((name) => [name, createPbrMaterial(name)])) as Record<ProceduralMaterialName, THREE.MeshStandardMaterial>;
}
