import { loadBrowserValue, saveBrowserValue } from "../tauriBridge";
import type { StorageAdapter } from "./types";

/** Tier 1: persistent browser storage, available in both web and native webviews. */
export class LocalShareAdapter<T> implements StorageAdapter<T> {
  readonly tier = 1 as const;
  async read(key: string): Promise<T | null> {
    const raw = loadBrowserValue(key);
    if (raw === null) return null;
    try { return JSON.parse(raw) as T; } catch { return null; }
  }
  async write(key: string, value: T): Promise<void> {
    saveBrowserValue(key, JSON.stringify(value));
  }
}
