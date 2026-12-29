import type { SceneId } from "../types/game";
import type {
  Iso96AmbientKey,
  Iso96SoundKey,
  Iso96SoundsMap,
  NamedSfxKey,
} from "../types/iso96";
import {
  NAMED_SFX_MAP,
  SCENE_AMBIENT_MAP,
  isNamedSfxKey,
  type FoleyPreset,
} from "./soundMap";

const MUTE_STORAGE_KEY = "tonka96_muted_v1";
const SOUNDS_JSON_URL = "/audio/iso96_sounds_mp3.json";
const AMBIENT_TARGET_VOLUME = 0.34;
const CROSSFADE_STEP_MS = 40;

interface ActiveAmbient {
  key: Iso96AmbientKey;
  audio: HTMLAudioElement;
  volume: number;
}

/**
 * Authentic 1996 Tonka Construction Audio Engine.
 *
 * - Unlocks Web Audio + HTML5 Audio cleanly on the first user pointer/key gesture.
 * - Lazily fetches `/audio/iso96_sounds_mp3.json` once upon unlock.
 * - Crossfades authentic 1996 ambient loops (`AMBNT1..AMBNT14`).
 * - Plays exact-key ISO96 MP3 clips (`LOAD`, `SFX1..SFX7`) and maps all 23 named
 *   Tonka SFX via exact-key lookup + curated ISO96 clips + Web Audio procedural foley.
 * - Persists mute state in `localStorage`.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private sounds: Partial<Iso96SoundsMap> | null = null;
  private loadPromise: Promise<Partial<Iso96SoundsMap> | null> | null = null;

  private unlocked = false;
  private muted = false;
  private disposed = false;

  private currentAmbient: ActiveAmbient | null = null;
  private pendingAmbientKey: Iso96AmbientKey | null = null;
  private fadeTimers = new Set<number>();
  private lastSfxTimestamp = new Map<string, number>();
  private listenersAttached = false;
  private muteListeners = new Set<(muted: boolean) => void>();

  constructor() {
    this.muted = this.readPersistedMute();
  }

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    this.persistMute(this.muted);

    if (this.currentAmbient) {
      this.currentAmbient.audio.volume = this.muted
        ? 0
        : this.currentAmbient.volume;
    }

    for (const listener of this.muteListeners) {
      try {
        listener(this.muted);
      } catch {
        // Ignore subscriber errors
      }
    }
  }

  public toggleMuted(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public onMuteChange(listener: (muted: boolean) => void): () => void {
    this.muteListeners.add(listener);
    return () => {
      this.muteListeners.delete(listener);
    };
  }

  /**
   * Attaches one-shot window gesture listeners (`pointerdown`, `keydown`, `touchstart`)
   * so audio unlocks automatically on the user's first interaction.
   */
  public attachUnlockListeners(): void {
    if (this.listenersAttached || typeof window === "undefined") {
      return;
    }
    this.listenersAttached = true;

    const handleGesture = () => {
      void this.unlock();
      window.removeEventListener("pointerdown", handleGesture, true);
      window.removeEventListener("keydown", handleGesture, true);
      window.removeEventListener("touchstart", handleGesture, true);
    };

    window.addEventListener("pointerdown", handleGesture, {
      capture: true,
      passive: true,
    });
    window.addEventListener("keydown", handleGesture, {
      capture: true,
      passive: true,
    });
    window.addEventListener("touchstart", handleGesture, {
      capture: true,
      passive: true,
    });
  }

  /**
   * Unlocks Web Audio and lazily fetches `/audio/iso96_sounds_mp3.json` once.
   * Safe to call repeatedly; never throws.
   */
  public async unlock(): Promise<void> {
    if (this.disposed) return;

    this.ensureAudioContext();
    if (this.ctx && this.ctx.state === "suspended") {
      try {
        await this.ctx.resume();
      } catch {
        // Ignore autoplay suspension errors
      }
    }

    this.unlocked = true;

    const loaded = await this.ensureSoundsLoaded();
    if (loaded && this.pendingAmbientKey && !this.disposed) {
      const target = this.pendingAmbientKey;
      this.pendingAmbientKey = null;
      this.playAmbient(target);
    }
  }

  /**
   * Plays the authentic 1996 ambient loop mapped to a `SceneId`.
   */
  public playSceneAmbient(sceneId: SceneId, fadeMs = 650): void {
    const ambient = SCENE_AMBIENT_MAP[sceneId] ?? null;
    this.playAmbient(ambient, fadeMs);
  }

  /**
   * Crossfades to an authentic 1996 ambient loop (`AMBNT1..AMBNT14`), or fades out if `null`.
   */
  public playAmbient(ambient: Iso96AmbientKey | null, fadeMs = 650): void {
    if (this.disposed) return;

    if (ambient === null) {
      this.pendingAmbientKey = null;
      if (this.currentAmbient) {
        this.fadeOutAndStop(this.currentAmbient, fadeMs);
        this.currentAmbient = null;
      }
      return;
    }

    if (this.currentAmbient?.key === ambient) {
      return;
    }

    if (!this.unlocked || !this.sounds) {
      this.pendingAmbientKey = ambient;
      return;
    }

    const dataUri = this.sounds[ambient];
    if (!dataUri || typeof Audio === "undefined") {
      return;
    }

    if (this.currentAmbient) {
      this.fadeOutAndStop(this.currentAmbient, fadeMs);
      this.currentAmbient = null;
    }

    try {
      const audio = new Audio(dataUri);
      audio.loop = true;
      audio.volume = 0;

      const next: ActiveAmbient = {
        key: ambient,
        audio,
        volume: 0,
      };
      this.currentAmbient = next;

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          // Autoplay blocked until next gesture; remember pending ambient
          if (this.currentAmbient === next) {
            this.currentAmbient = null;
            this.pendingAmbientKey = ambient;
          }
        });
      }

      this.fadeInAmbient(next, AMBIENT_TARGET_VOLUME, fadeMs);
    } catch {
      // Never throw on audio playback failures
    }
  }

  /**
   * Plays a named Tonka action SFX (`HORN`, `WRENCH`, etc.) or direct ISO96 clip (`LOAD`, `SFX1..7`).
   * Never throws, even if called before unlock or when muted.
   */
  public playSfx(key: NamedSfxKey | Iso96SoundKey): void {
    if (this.disposed || this.muted) return;

    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    const spec = isNamedSfxKey(key) ? NAMED_SFX_MAP[key] : undefined;
    const minInterval = spec?.minIntervalMs ?? 60;
    const prev = this.lastSfxTimestamp.get(key) ?? -Infinity;
    if (now - prev < minInterval) {
      return;
    }
    this.lastSfxTimestamp.set(key, now);

    // 1. Exact key match in iso96_sounds_mp3.json (handles LOAD, SFX1..7, and any expanded keys)
    const exactUri = this.sounds?.[key];
    if (exactUri && this.unlocked) {
      this.playDataUriClip(exactUri, spec?.volume ?? 0.65);
      if (!spec) {
        return;
      }
    }

    // 2. Curated ISO96 MP3 layer + Web Audio procedural foley for named keys
    if (spec) {
      if (spec.isoClip && this.unlocked) {
        const layerUri = this.sounds?.[spec.isoClip];
        if (layerUri) {
          this.playDataUriClip(layerUri, spec.volume * 0.42);
        }
      }
      this.playFoley(spec.synthPreset, spec.volume);
    }
  }

  public dispose(): void {
    this.disposed = true;
    for (const timer of this.fadeTimers) {
      window.clearInterval(timer);
    }
    this.fadeTimers.clear();

    if (this.currentAmbient) {
      try {
        this.currentAmbient.audio.pause();
        this.currentAmbient.audio.src = "";
      } catch {
        // Ignore cleanup errors
      }
      this.currentAmbient = null;
    }

    if (this.ctx) {
      try {
        void this.ctx.close();
      } catch {
        // Ignore close errors
      }
      this.ctx = null;
    }
    this.muteListeners.clear();
  }

  private async ensureSoundsLoaded(): Promise<Partial<Iso96SoundsMap> | null> {
    if (this.sounds) return this.sounds;
    if (this.loadPromise) return this.loadPromise;
    if (typeof fetch !== "function") return null;

    this.loadPromise = (async () => {
      try {
        const res = await fetch(SOUNDS_JSON_URL, { cache: "force-cache" });
        if (!res.ok) {
          return null;
        }
        const parsed = (await res.json()) as Partial<Iso96SoundsMap>;
        if (parsed && typeof parsed === "object") {
          this.sounds = parsed;
          return this.sounds;
        }
        return null;
      } catch {
        return null;
      } finally {
        if (!this.sounds) {
          // Allow retry if fetch failed
          this.loadPromise = null;
        }
      }
    })();

    return this.loadPromise;
  }

  private playDataUriClip(dataUri: string, volume: number): void {
    if (typeof Audio === "undefined") return;
    try {
      const clip = new Audio(dataUri);
      clip.volume = this.muted ? 0 : Math.max(0, Math.min(1, volume));
      const p = clip.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {
          // Ignore autoplay/decode rejections
        });
      }
    } catch {
      // Ignore audio element errors
    }
  }

  private fadeInAmbient(
    target: ActiveAmbient,
    goalVolume: number,
    fadeMs: number
  ): void {
    if (typeof window === "undefined" || fadeMs <= 0) {
      target.volume = goalVolume;
      target.audio.volume = this.muted ? 0 : goalVolume;
      return;
    }

    const steps = Math.max(1, Math.round(fadeMs / CROSSFADE_STEP_MS));
    let step = 0;
    const timer = window.setInterval(() => {
      step += 1;
      const ratio = Math.min(1, step / steps);
      target.volume = goalVolume * ratio;
      if (this.currentAmbient === target) {
        target.audio.volume = this.muted ? 0 : target.volume;
      }
      if (ratio >= 1 || this.currentAmbient !== target) {
        window.clearInterval(timer);
        this.fadeTimers.delete(timer);
      }
    }, CROSSFADE_STEP_MS);
    this.fadeTimers.add(timer);
  }

  private fadeOutAndStop(outgoing: ActiveAmbient, fadeMs: number): void {
    const stopAudio = () => {
      try {
        outgoing.audio.pause();
        outgoing.audio.src = "";
      } catch {
        // Ignore cleanup errors
      }
    };

    if (typeof window === "undefined" || fadeMs <= 0) {
      stopAudio();
      return;
    }

    const startVol = outgoing.volume;
    const steps = Math.max(1, Math.round(fadeMs / CROSSFADE_STEP_MS));
    let step = 0;
    const timer = window.setInterval(() => {
      step += 1;
      const ratio = Math.max(0, 1 - step / steps);
      outgoing.volume = startVol * ratio;
      outgoing.audio.volume = this.muted ? 0 : outgoing.volume;
      if (ratio <= 0) {
        window.clearInterval(timer);
        this.fadeTimers.delete(timer);
        stopAudio();
      }
    }, CROSSFADE_STEP_MS);
    this.fadeTimers.add(timer);
  }

  private ensureAudioContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === "undefined") return null;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      this.ctx = new AudioCtx();
      return this.ctx;
    } catch {
      return null;
    }
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = ctx.sampleRate * 1.0;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private playFoley(preset: FoleyPreset, volume: number): void {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;

    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }

    try {
      const t = ctx.currentTime;
      const master = ctx.createGain();
      master.gain.setValueAtTime(Math.max(0.01, Math.min(1, volume)), t);
      master.connect(ctx.destination);

      switch (preset) {
        case "air_horn": {
          this.tone(ctx, master, "sawtooth", 277, 272, t, 0.34, 0.45);
          this.tone(ctx, master, "sawtooth", 349, 344, t, 0.34, 0.4);
          break;
        }
        case "blade_scrape": {
          this.filteredNoise(ctx, master, "bandpass", 520, 2.2, t, 0.18, 0.5);
          this.tone(ctx, master, "sawtooth", 110, 75, t, 0.16, 0.35);
          break;
        }
        case "cement_pour": {
          this.filteredNoise(ctx, master, "lowpass", 650, 1.0, t, 0.35, 0.55);
          this.tone(ctx, master, "triangle", 140, 95, t, 0.28, 0.25);
          break;
        }
        case "crane_hoist_up": {
          this.tone(ctx, master, "sawtooth", 190, 380, t, 0.28, 0.3);
          this.tone(ctx, master, "square", 380, 760, t, 0.24, 0.15);
          break;
        }
        case "crane_hoist_down": {
          this.tone(ctx, master, "sawtooth", 360, 165, t, 0.28, 0.3);
          break;
        }
        case "engine_rev": {
          this.tone(ctx, master, "sawtooth", 68, 138, t, 0.32, 0.42);
          this.tone(ctx, master, "triangle", 136, 210, t + 0.05, 0.26, 0.22);
          break;
        }
        case "engine_off": {
          this.tone(ctx, master, "sawtooth", 120, 42, t, 0.3, 0.38);
          break;
        }
        case "helicopter_rotor": {
          this.filteredNoise(ctx, master, "bandpass", 240, 3.0, t, 0.32, 0.5);
          this.tone(ctx, master, "triangle", 95, 88, t, 0.3, 0.25);
          break;
        }
        case "latch_snap": {
          this.tone(ctx, master, "square", 680, 320, t, 0.06, 0.35);
          this.tone(ctx, master, "triangle", 980, 520, t + 0.03, 0.05, 0.3);
          break;
        }
        case "lever_clunk": {
          this.tone(ctx, master, "square", 240, 110, t, 0.09, 0.4);
          break;
        }
        case "water_splash": {
          this.filteredNoise(ctx, master, "bandpass", 1400, 0.9, t, 0.3, 0.6);
          this.tone(ctx, master, "sine", 420, 180, t, 0.14, 0.25);
          break;
        }
        case "spray_paint": {
          this.filteredNoise(ctx, master, "highpass", 2400, 0.7, t, 0.24, 0.45);
          break;
        }
        case "thud_metal": {
          this.tone(ctx, master, "triangle", 190, 62, t, 0.18, 0.6);
          this.tone(ctx, master, "square", 410, 185, t, 0.08, 0.25);
          break;
        }
        case "thud_stone": {
          this.tone(ctx, master, "sine", 130, 44, t, 0.22, 0.7);
          this.filteredNoise(ctx, master, "lowpass", 420, 1.2, t, 0.14, 0.4);
          break;
        }
        case "time_clock": {
          this.tone(ctx, master, "square", 880, 880, t, 0.05, 0.35);
          this.tone(ctx, master, "square", 1320, 1320, t + 0.06, 0.08, 0.35);
          break;
        }
        case "part_attach": {
          this.tone(ctx, master, "triangle", 320, 540, t, 0.12, 0.42);
          this.tone(ctx, master, "sine", 640, 860, t + 0.06, 0.12, 0.3);
          break;
        }
        case "wrench_ratchet": {
          for (let i = 0; i < 3; i += 1) {
            const offset = i * 0.045;
            this.tone(ctx, master, "square", 900 + i * 120, 540, t + offset, 0.035, 0.3);
          }
          break;
        }
        case "wrong_part": {
          this.tone(ctx, master, "sawtooth", 210, 160, t, 0.14, 0.4);
          this.tone(ctx, master, "sawtooth", 170, 120, t + 0.12, 0.16, 0.4);
          break;
        }
        case "btn_click_1": {
          this.tone(ctx, master, "triangle", 760, 420, t, 0.045, 0.35);
          break;
        }
        case "btn_click_2": {
          this.tone(ctx, master, "triangle", 920, 560, t, 0.045, 0.35);
          break;
        }
        case "btn_click_3": {
          this.tone(ctx, master, "triangle", 620, 340, t, 0.05, 0.35);
          break;
        }
        case "page_open": {
          this.filteredNoise(ctx, master, "bandpass", 1800, 1.4, t, 0.16, 0.35);
          this.tone(ctx, master, "sine", 480, 680, t, 0.1, 0.2);
          break;
        }
        case "page_turn": {
          this.filteredNoise(ctx, master, "bandpass", 2200, 1.6, t, 0.12, 0.32);
          break;
        }
      }
    } catch {
      // Never throw on Web Audio synthesis errors
    }
  }

  private tone(
    ctx: AudioContext,
    dest: AudioNode,
    type: OscillatorType,
    startHz: number,
    endHz: number,
    startTime: number,
    duration: number,
    gainLevel: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startHz), startTime);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, endHz),
      startTime + duration
    );

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(gainLevel, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private filteredNoise(
    ctx: AudioContext,
    dest: AudioNode,
    filterType: BiquadFilterType,
    freqHz: number,
    q: number,
    startTime: number,
    duration: number,
    gainLevel: number
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqHz, startTime);
    filter.Q.setValueAtTime(q, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainLevel, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }

  private readPersistedMute(): boolean {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem(MUTE_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  }

  private persistMute(muted: boolean): void {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? "1" : "0");
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }
}

export const audioEngine = new AudioEngine();
