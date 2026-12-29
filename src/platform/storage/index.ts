import { isNativeTauri, readProfileStore, writeProfileStore } from "../tauriBridge";
import { LocalShareAdapter } from "./tier1Local";
import { BUILDER_SLOT_COUNT, PROFILE_BUNDLE_VERSION, PROFILE_STORE_KEY } from "./types";
import type { BuilderSlot, BuilderSlotIndex, ProfileBundle, SiteId, StorageAdapter } from "./types";
export * from "./types";
export { LocalShareAdapter } from "./tier1Local";

const now = (): string => new Date().toISOString();
const slotNames = ["Builder 1", "Builder 2", "Builder 3", "Builder 4"] as const;

export function createEmptySlot(slotIndex: BuilderSlotIndex, name = slotNames[slotIndex]): BuilderSlot {
  const timestamp = now();
  return { slotIndex, name, createdAt: timestamp, updatedAt: timestamp, completedSites: [], decorations: {}, muted: false };
}

function normalizeSlots(value: unknown): BuilderSlot[] {
  const source = Array.isArray(value) ? value : [];
  return Array.from({ length: BUILDER_SLOT_COUNT }, (_, index) => {
    const candidate = source.find((item): item is Partial<BuilderSlot> =>
      !!item && typeof item === "object" && (item as { slotIndex?: unknown }).slotIndex === index);
    const base = createEmptySlot(index as BuilderSlotIndex);
    if (!candidate) return base;
    const validSites: SiteId[] = ["quarry", "avalanche", "desert", "city_park", "city_castle", "city_skyscraper", "garage"];
    const decorations = candidate.decorations && typeof candidate.decorations === "object" ? candidate.decorations : {};
    return {
      ...base,
      name: typeof candidate.name === "string" && candidate.name.trim() ? candidate.name.trim().slice(0, 48) : base.name,
      createdAt: typeof candidate.createdAt === "string" ? candidate.createdAt : base.createdAt,
      updatedAt: typeof candidate.updatedAt === "string" ? candidate.updatedAt : base.updatedAt,
      completedSites: Array.isArray(candidate.completedSites) ? [...new Set(candidate.completedSites.filter((site): site is SiteId => validSites.includes(site as SiteId)))] : [],
      decorations: Object.fromEntries(Object.entries(decorations).filter((entry): entry is [string, string[]] =>
        Array.isArray(entry[1]) && entry[1].every((id) => typeof id === "string"))),
      muted: candidate.muted === true,
    };
  });
}

const decodeSlots = (raw: string | null): BuilderSlot[] => {
  if (!raw) return Array.from({ length: BUILDER_SLOT_COUNT }, (_, i) => createEmptySlot(i as BuilderSlotIndex));
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return normalizeSlots(parsed);
    if (parsed && typeof parsed === "object" && "slots" in parsed) return normalizeSlots((parsed as { slots: unknown }).slots);
  } catch { /* malformed stores recover to four empty slots */ }
  return Array.from({ length: BUILDER_SLOT_COUNT }, (_, i) => createEmptySlot(i as BuilderSlotIndex));
};

/** Tier 2: fixed app-data JSON file through the guarded Tauri command. */
class NativeFileAdapter implements StorageAdapter<BuilderSlot[]> {
  readonly tier = 2 as const;
  async read(): Promise<BuilderSlot[] | null> {
    if (!isNativeTauri()) return null;
    return decodeSlots(await readProfileStore());
  }
  async write(_key: string, slots: BuilderSlot[]): Promise<void> {
    if (isNativeTauri()) await writeProfileStore(JSON.stringify(slots));
  }
}

/** Tier 3: tab-scoped recovery when persistent browser storage is blocked. */
class SessionAdapter implements StorageAdapter<BuilderSlot[]> {
  readonly tier = 3 as const;
  async read(key: string): Promise<BuilderSlot[] | null> {
    try { const raw = globalThis.sessionStorage?.getItem(key); return raw ? decodeSlots(raw) : null; } catch { return null; }
  }
  async write(key: string, value: BuilderSlot[]): Promise<void> {
    try { globalThis.sessionStorage?.setItem(key, JSON.stringify(value)); } catch { /* next tier remains available */ }
  }
}

/** Tier 4: in-memory fallback for restricted browser contexts. */
class MemoryAdapter<T> implements StorageAdapter<T> {
  readonly tier = 4 as const;
  private readonly data = new Map<string, T>();
  async read(key: string): Promise<T | null> { return this.data.get(key) ?? null; }
  async write(key: string, value: T): Promise<void> { this.data.set(key, value); }
}

export class ProfileRepository {
  private slots: BuilderSlot[] = Array.from({ length: BUILDER_SLOT_COUNT }, (_, i) => createEmptySlot(i as BuilderSlotIndex));
  private readonly adapters: StorageAdapter<BuilderSlot[]>[];
  private loaded = false;

  constructor(adapters?: StorageAdapter<BuilderSlot[]>[]) {
    this.adapters = adapters ?? [new LocalShareAdapter<BuilderSlot[]>(), new NativeFileAdapter(), new SessionAdapter(), new MemoryAdapter<BuilderSlot[]>()];
  }

  async load(): Promise<BuilderSlot[]> {
    for (const adapter of this.adapters) {
      try {
        const found = await adapter.read(PROFILE_STORE_KEY);
        if (found) { this.slots = normalizeSlots(found); this.loaded = true; return this.getSlots(); }
      } catch { /* move down the storage chain */ }
    }
    this.loaded = true;
    await this.persist();
    return this.getSlots();
  }

  getSlots(): BuilderSlot[] { return this.slots.map((slot) => ({ ...slot, completedSites: [...slot.completedSites], decorations: structuredClone(slot.decorations) })); }
  getSlot(index: BuilderSlotIndex): BuilderSlot { return this.getSlots().find((slot) => slot.slotIndex === index)!; }

  async updateSlot(index: BuilderSlotIndex, update: (slot: BuilderSlot) => BuilderSlot): Promise<BuilderSlot> {
    if (!this.loaded) await this.load();
    const next = update(this.getSlot(index));
    this.slots[index] = { ...next, slotIndex: index, updatedAt: now() };
    await this.persist();
    return this.getSlot(index);
  }
  async renameBuilder(index: BuilderSlotIndex, name: string): Promise<BuilderSlot> {
    const safeName = name.trim().slice(0, 48) || slotNames[index];
    return this.updateSlot(index, (slot) => ({ ...slot, name: safeName }));
  }
  async completeSite(index: BuilderSlotIndex, site: SiteId): Promise<BuilderSlot> {
    return this.updateSlot(index, (slot) => ({ ...slot, completedSites: [...new Set([...slot.completedSites, site])] }));
  }
  async setDecorations(index: BuilderSlotIndex, site: string, ids: string[]): Promise<BuilderSlot> {
    return this.updateSlot(index, (slot) => ({ ...slot, decorations: { ...slot.decorations, [site]: [...ids] } }));
  }
  async setMuted(index: BuilderSlotIndex, muted: boolean): Promise<BuilderSlot> {
    return this.updateSlot(index, (slot) => ({ ...slot, muted }));
  }
  exportBundle(): string {
    const bundle: ProfileBundle = { version: PROFILE_BUNDLE_VERSION, exportedAt: now(), slots: this.getSlots() };
    return JSON.stringify(bundle, null, 2);
  }
  async importBundle(input: string | ProfileBundle): Promise<BuilderSlot[]> {
    const bundle: unknown = typeof input === "string" ? JSON.parse(input) : input;
    if (!bundle || typeof bundle !== "object" || (bundle as { version?: unknown }).version !== PROFILE_BUNDLE_VERSION || !Array.isArray((bundle as { slots?: unknown }).slots)) {
      throw new Error("Unsupported Tonka profile bundle");
    }
    this.slots = normalizeSlots((bundle as ProfileBundle).slots);
    this.loaded = true;
    await this.persist();
    return this.getSlots();
  }
  private async persist(): Promise<void> {
    for (const adapter of this.adapters) {
      try { await adapter.write(PROFILE_STORE_KEY, this.slots); } catch { /* lower tiers keep the save usable */ }
    }
  }
}

