/** Small native bridge with browser-safe fallbacks for the standalone web build. */
export const isNativeTauri = (): boolean =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

type TauriInternals = {
  invoke: <T>(command: string, args?: Record<string, unknown>) => Promise<T>;
};

function nativeInvoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  if (!isNativeTauri()) return Promise.reject(new Error("Tauri runtime unavailable"));
  const internals = (window as Window & { __TAURI_INTERNALS__?: TauriInternals }).__TAURI_INTERNALS__;
  if (!internals || typeof internals.invoke !== "function") {
    return Promise.reject(new Error("Tauri invoke unavailable"));
  }
  return internals.invoke<T>(command, args);
}

export async function readProfileStore(): Promise<string | null> {
  if (!isNativeTauri()) return null;
  return nativeInvoke<string | null>("read_profile_store");
}

export async function writeProfileStore(contents: string): Promise<void> {
  if (!isNativeTauri()) return;
  await nativeInvoke<void>("write_profile_store", { contents });
}

export function saveBrowserValue(key: string, value: string): void {
  try { globalThis.localStorage?.setItem(key, value); } catch { /* storage may be disabled */ }
}

export function loadBrowserValue(key: string): string | null {
  try { return globalThis.localStorage?.getItem(key) ?? null; } catch { return null; }
}

export function downloadCanvasPng(canvas: HTMLCanvasElement, filename = "tonka-certificate.png"): void {
  if (typeof document === "undefined") return;
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }, "image/png");
}

export function printPage(): void {
  if (typeof window !== "undefined") window.print();
}
