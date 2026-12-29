export const BUILDER_SLOT_COUNT = 4 as const;
export const PROFILE_BUNDLE_VERSION = 1 as const;
export const PROFILE_STORE_KEY = "tonka_profiles_v1";

export type BuilderSlotIndex = 0 | 1 | 2 | 3;
export type SiteId = "quarry" | "avalanche" | "desert" | "city_park" | "city_castle" | "city_skyscraper" | "garage";

export interface BuilderSlot {
  slotIndex: BuilderSlotIndex;
  name: string;
  createdAt: string;
  updatedAt: string;
  completedSites: SiteId[];
  /** City decorations keyed by site, each value is the placed decoration ID list. */
  decorations: Record<string, string[]>;
  muted: boolean;
}

export interface ProfileBundle {
  version: typeof PROFILE_BUNDLE_VERSION;
  exportedAt: string;
  slots: BuilderSlot[];
}

export interface StorageAdapter<T> {
  readonly tier: 1 | 2 | 3 | 4;
  read(key: string): Promise<T | null>;
  write(key: string, value: T): Promise<void>;
}
