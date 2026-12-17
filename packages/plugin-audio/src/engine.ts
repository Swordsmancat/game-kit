import {
  DEFAULT_AUDIO_SETTINGS,
  createSoundBurstLimiter,
  gainLevelsFromSettings,
  type AudioBusSettings,
  type SoundBurstLimiterOptions,
  type SoundLimiterTrigger,
} from './model';
import {
  createNoiseBuffer,
  createPitchJitter,
  scheduleNoiseBurst,
  scheduleTone,
  setGainSmooth,
  type SoundAudioBuffer,
  type SoundBufferSourceNode,
  type SoundContextLike,
  type SoundGainNode,
  type SoundOscType,
} from './synth';

export interface SynthHelpers {
  readonly ctx: SoundContextLike;
  readonly bus: SoundGainNode;
  readonly now: number;
  tone(
    offsetSec: number,
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: SoundOscType,
    peakGain: number,
  ): void;
  noiseBurst(
    durationSec: number,
    filterType: 'lowpass' | 'bandpass' | 'highpass',
    freqHz: number,
    q: number,
    peakGain: number,
  ): void;
}

export interface AudioSceneSpec<TAssetKey extends string> {
  /** Looping sample key for this scene, or `null` for silence / synth-only. */
  readonly bgmKey?: TAssetKey | null;
  /** Optional one-shot stinger played when entering this scene. */
  readonly stingerKey?: TAssetKey | null;
  /** Target BGM loop gain (0..1). Default: `0.55`. */
  readonly bgmGain?: number;
  /** Fallback synth step cadence in ms when BGM sample is missing/undecoded. */
  readonly synthStepMs?: number;
}

export interface PlaySfxOptions {
  readonly volume?: number;
  readonly playbackRate?: number;
  readonly pitchJitter?: number;
}

export interface AudioEngineConfig<
  TAssetKey extends string = string,
  TScene extends string = string,
  TFxKind extends string = string,
> {
  readonly assets: Readonly<Record<TAssetKey, string>>;
  /** Optional prioritized preload sequence; defaults to `Object.keys(assets)`. */
  readonly preloadOrder?: readonly NoInfer<TAssetKey>[];
  /** Maximum simultaneous fetch+decode jobs during preload. Default: `4`. */
  readonly preloadConcurrency?: number;
  readonly initialSettings?: AudioBusSettings;
  readonly initialScene?: NoInfer<TScene>;
  readonly scenes?: Readonly<Record<TScene, AudioSceneSpec<NoInfer<TAssetKey>>>>;
  /** Maps a high-frequency burst FX kind to an asset key (or `null` for synth-only). */
  readonly fxAssetFor?: (kind: TFxKind) => NoInfer<TAssetKey> | null;
  readonly fxLimiter?: SoundBurstLimiterOptions<NoInfer<TFxKind>>;
  /** Synth fallback when an SFX sample is missing or fails to decode. */
  readonly synthSfx?: (key: NoInfer<TAssetKey>, synth: SynthHelpers) => void;
  /** Synth fallback when an FX burst sample is missing or fails to decode. */
  readonly synthFx?: (trigger: SoundLimiterTrigger<NoInfer<TFxKind>>, synth: SynthHelpers) => void;
  /** Synth fallback invoked on each cadence step when a scene's BGM sample is not yet decoded. */
  readonly synthMusicStep?: (scene: NoInfer<TScene>, step: number, synth: SynthHelpers) => void;
  /** Injectable `AudioContext` factory for testing. */
  readonly createContext?: () => SoundContextLike | null;
  /** Injectable `fetch` for testing or custom asset loaders. */
  readonly fetchAsset?: (url: string, signal?: AbortSignal) => Promise<ArrayBuffer | null>;
}

export interface AudioEngine<
  TAssetKey extends string = string,
  TScene extends string = string,
  TFxKind extends string = string,
> {
  unlockFromGesture(): void;
  isUnlocked(): boolean;
  getSettings(): AudioBusSettings;
  applySettings(next: AudioBusSettings): void;
  setMuted(muted: boolean): void;
  isMuted(): boolean;
  setScene(scene: TScene): void;
  getScene(): TScene | null;
  setAmbience(key: TAssetKey, active: boolean, targetGain?: number): void;
  playSfx(key: TAssetKey, options?: PlaySfxOptions): void;
  playFxBatch(kinds: readonly TFxKind[], nowMs?: number): void;
  resetFxLimiter(): void;
  /** True if any SFX was attempted within the last `ms` (useful to prevent double UI click sounds). */
  sfxPlayedWithin(ms: number): boolean;
  isDecoded(key: TAssetKey): boolean;
  preloadAsset(key: TAssetKey): Promise<boolean>;
  destroy(): void;
}

interface AmbienceChannel {
  active: boolean;
  targetGain: number;
  source: SoundBufferSourceNode | null;
  gain: SoundGainNode | null;
}

function defaultCreateContext(): SoundContextLike | null {
  const scope = globalThis as {
    AudioContext?: new () => SoundContextLike;
    webkitAudioContext?: new () => SoundContextLike;
  };
  const Ctor = scope.AudioContext ?? scope.webkitAudioContext;
  return Ctor ? new Ctor() : null;
}

async function defaultFetchAsset(url: string, signal?: AbortSignal): Promise<ArrayBuffer | null> {
  if (typeof fetch !== 'function') return null;
  const res = signal ? await fetch(url, { signal }) : await fetch(url);
  if (!res.ok) return null;
  return res.arrayBuffer();
}

/**
 * Sample-first hybrid Web Audio engine with 3-bus gain routing, graceful procedural synth fallback,
 * scene music crossfades, ambient bed channels, and sliding-window burst limiting.
 */
export function createAudioEngine<
  TAssetKey extends string = string,
  TScene extends string = string,
  TFxKind extends string = string,
>(config: AudioEngineConfig<TAssetKey, TScene, TFxKind>): AudioEngine<TAssetKey, TScene, TFxKind> {
  const createCtx = config.createContext ?? defaultCreateContext;
  const fetchAsset = config.fetchAsset ?? defaultFetchAsset;
  const preloadOrder = config.preloadOrder ?? (Object.keys(config.assets) as TAssetKey[]);
  const preloadConcurrency = Math.max(1, config.preloadConcurrency ?? 4);
  const fxLimiter = createSoundBurstLimiter<TFxKind>(config.fxLimiter);
  const nextPitch = createPitchJitter(1);

  let settings: AudioBusSettings = { ...(config.initialSettings ?? DEFAULT_AUDIO_SETTINGS) };
  let ctx: SoundContextLike | null = null;
  let masterBus: SoundGainNode | null = null;
  let musicBus: SoundGainNode | null = null;
  let sceneLayerGain: SoundGainNode | null = null;
  let sfxBus: SoundGainNode | null = null;
  let noiseBuffer: SoundAudioBuffer | null = null;

  let unlocked = false;
  let destroyed = false;
  let preloadStarted = false;
  let preloadAbort: AbortController | null = null;
  let currentScene: TScene | null = config.initialScene ?? null;
  let musicStep = 0;
  let musicTimer: ReturnType<typeof setTimeout> | undefined;
  let activeBgmKey: TAssetKey | null = null;
  let activeBgmSource: SoundBufferSourceNode | null = null;
  let activeBgmGain: SoundGainNode | null = null;
  let lastSfxMs = 0;

  const decodedBuffers = new Map<TAssetKey, SoundAudioBuffer>();
  const pendingDecodes = new Map<TAssetKey, Promise<SoundAudioBuffer | null>>();
  const ambiences = new Map<TAssetKey, AmbienceChannel>();

  const nowMsClock = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

  const makeSynth = (soundCtx: SoundContextLike, bus: SoundGainNode): SynthHelpers => {
    const now = soundCtx.currentTime;
    return {
      ctx: soundCtx,
      bus,
      now,
      tone: (offset, f0, f1, dur, type, peak) => scheduleTone(soundCtx, bus, now, offset, f0, f1, dur, type, peak),
      noiseBurst: (dur, filterType, freqHz, q, peak) => {
        noiseBuffer ??= createNoiseBuffer(soundCtx);
        scheduleNoiseBurst(soundCtx, bus, noiseBuffer, now, dur, filterType, freqHz, q, peak);
      },
    };
  };

  const syncBusGains = (): void => {
    if (!ctx || !masterBus || !musicBus || !sfxBus) return;
    const levels = gainLevelsFromSettings(settings);
    const now = ctx.currentTime;
    setGainSmooth(masterBus.gain, levels.master, now);
    setGainSmooth(musicBus.gain, levels.music, now);
    setGainSmooth(sfxBus.gain, levels.sfx, now);
    for (const ch of ambiences.values()) {
      if (ch.gain) {
        setGainSmooth(ch.gain.gain, ch.active ? ch.targetGain : 0.0001, now, 0.12);
      }
    }
  };

  const ensureContext = (allowCreate: boolean): SoundContextLike | null => {
    if (destroyed) return null;
    if (!allowCreate && !ctx) return null;
    if (!ctx) {
      ctx = createCtx();
      if (!ctx) return null;
      masterBus = ctx.createGain();
      musicBus = ctx.createGain();
      sfxBus = ctx.createGain();
      musicBus.connect(masterBus);
      sfxBus.connect(masterBus);
      masterBus.connect(ctx.destination);
      syncBusGains();
    }
    if (ctx.state === 'suspended' && unlocked) {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  };

  const activeMusicTarget = (soundCtx: SoundContextLike): SoundGainNode | null => {
    if (!musicBus) return null;
    if (!sceneLayerGain) {
      sceneLayerGain = soundCtx.createGain();
      sceneLayerGain.gain.setValueAtTime(1, soundCtx.currentTime);
      sceneLayerGain.connect(musicBus);
    }
    return sceneLayerGain;
  };

  const stopActiveBgm = (soundCtx: SoundContextLike): void => {
    const prevSrc = activeBgmSource;
    const prevGain = activeBgmGain;
    activeBgmSource = null;
    activeBgmKey = null;
    activeBgmGain = null;
    if (prevGain) setGainSmooth(prevGain.gain, 0.0001, soundCtx.currentTime, 0.14);
    if (prevSrc) {
      try {
        prevSrc.stop(soundCtx.currentTime + 0.45);
      } catch {
        // Ignore already stopped buffer source.
      }
    }
  };

  const syncAmbienceChannel = (soundCtx: SoundContextLike, key: TAssetKey): void => {
    const ch = ambiences.get(key);
    if (!ch || !musicBus || typeof soundCtx.createBufferSource !== 'function') return;
    const buf = decodedBuffers.get(key);
    if (ch.active && !buf && unlocked) {
      void decodeAsset(soundCtx, key);
    }
    if (ch.active && buf) {
      if (!ch.source) {
        const src = soundCtx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const gain = soundCtx.createGain();
        gain.gain.setValueAtTime(0.0001, soundCtx.currentTime);
        gain.gain.linearRampToValueAtTime(ch.targetGain, soundCtx.currentTime + 0.35);
        src.connect(gain);
        gain.connect(musicBus);
        src.start(soundCtx.currentTime);
        ch.source = src;
        ch.gain = gain;
      } else if (ch.gain) {
        setGainSmooth(ch.gain.gain, ch.targetGain, soundCtx.currentTime, 0.12);
      }
      return;
    }
    if (!ch.active && ch.gain) {
      setGainSmooth(ch.gain.gain, 0.0001, soundCtx.currentTime, 0.12);
    }
  };

  const syncLoopingBgm = (soundCtx: SoundContextLike): void => {
    if (currentScene === null) {
      stopActiveBgm(soundCtx);
      return;
    }
    const spec = config.scenes?.[currentScene];
    const key = spec?.bgmKey ?? null;
    if (!key) {
      stopActiveBgm(soundCtx);
      return;
    }
    const buf = decodedBuffers.get(key);
    if (!buf || typeof soundCtx.createBufferSource !== 'function') {
      if (!buf && unlocked) void decodeAsset(soundCtx, key);
      if (activeBgmKey !== null) stopActiveBgm(soundCtx);
      return;
    }
    if (activeBgmKey === key && activeBgmSource) return;

    stopActiveBgm(soundCtx);
    const target = activeMusicTarget(soundCtx);
    if (!target) return;

    const src = soundCtx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = soundCtx.createGain();
    gain.gain.setValueAtTime(0.0001, soundCtx.currentTime);
    gain.gain.linearRampToValueAtTime(spec?.bgmGain ?? 0.55, soundCtx.currentTime + 0.45);
    src.connect(gain);
    gain.connect(target);
    src.start(soundCtx.currentTime);

    activeBgmKey = key;
    activeBgmSource = src;
    activeBgmGain = gain;
    if (musicTimer !== undefined) {
      clearTimeout(musicTimer);
      musicTimer = undefined;
    }
    syncBusGains();
  };

  const decodeAsset = async (soundCtx: SoundContextLike, key: TAssetKey): Promise<SoundAudioBuffer | null> => {
    const cached = decodedBuffers.get(key);
    if (cached) return cached;
    const inflight = pendingDecodes.get(key);
    if (inflight) return inflight;
    if (typeof soundCtx.decodeAudioData !== 'function') return null;

    const url = config.assets[key];
    if (!url) return null;

    const job = (async (): Promise<SoundAudioBuffer | null> => {
      try {
        const arr = await fetchAsset(url, preloadAbort?.signal);
        if (!arr || destroyed) return null;
        const buf = await soundCtx.decodeAudioData!(arr);
        if (destroyed) return null;
        decodedBuffers.set(key, buf);
        if (unlocked) {
          const desired = currentScene !== null ? config.scenes?.[currentScene]?.bgmKey : null;
          if (desired === key) syncLoopingBgm(soundCtx);
          if (ambiences.get(key)?.active) syncAmbienceChannel(soundCtx, key);
        }
        return buf;
      } catch {
        return null;
      } finally {
        pendingDecodes.delete(key);
      }
    })();

    pendingDecodes.set(key, job);
    return job;
  };

  const startPreload = (soundCtx: SoundContextLike): void => {
    if (preloadStarted || preloadOrder.length === 0) return;
    preloadStarted = true;
    if (typeof soundCtx.decodeAudioData !== 'function') return;

    preloadAbort = typeof AbortController === 'function' ? new AbortController() : null;
    let nextIdx = 0;
    const worker = async (): Promise<void> => {
      while (nextIdx < preloadOrder.length) {
        if (destroyed || preloadAbort?.signal.aborted) return;
        const key = preloadOrder[nextIdx++]!;
        await decodeAsset(soundCtx, key);
      }
    };
    const count = Math.min(preloadConcurrency, preloadOrder.length);
    for (let i = 0; i < count; i++) void worker();
  };

  const playDecoded = (
    soundCtx: SoundContextLike,
    bus: SoundGainNode,
    key: TAssetKey,
    volume: number,
    playbackRate = 1,
  ): boolean => {
    const buf = decodedBuffers.get(key);
    if (!buf) {
      if (unlocked) void decodeAsset(soundCtx, key);
      return false;
    }
    if (typeof soundCtx.createBufferSource !== 'function') return false;
    const src = soundCtx.createBufferSource();
    src.buffer = buf;
    src.loop = false;
    if (src.playbackRate && playbackRate !== 1) {
      src.playbackRate.setValueAtTime(playbackRate, soundCtx.currentTime);
    }
    const gain = soundCtx.createGain();
    gain.gain.setValueAtTime(Math.max(0.01, Math.min(1, volume)), soundCtx.currentTime);
    src.connect(gain);
    gain.connect(bus);
    src.start(soundCtx.currentTime);
    return true;
  };

  const scheduleMusicStep = (): void => {
    if (destroyed || !unlocked || currentScene === null) return;
    try {
      const soundCtx = ensureContext(true);
      const layer = soundCtx ? activeMusicTarget(soundCtx) : null;
      if (!soundCtx || !layer) return;

      syncLoopingBgm(soundCtx);
      if (activeBgmSource) return;

      const spec = config.scenes?.[currentScene];
      if (!spec?.synthStepMs || !config.synthMusicStep) return;

      config.synthMusicStep(currentScene, musicStep, makeSynth(soundCtx, layer));
      musicStep += 1;
      musicTimer = setTimeout(scheduleMusicStep, spec.synthStepMs);
    } catch {
      // Ignore Web Audio errors in headless / restricted environments.
    }
  };

  return {
    unlockFromGesture() {
      if (destroyed || unlocked) return;
      unlocked = true;
      const soundCtx = ensureContext(true);
      if (!soundCtx) return;
      startPreload(soundCtx);
      for (const key of ambiences.keys()) syncAmbienceChannel(soundCtx, key);
      syncBusGains();
      if (musicTimer !== undefined) clearTimeout(musicTimer);
      scheduleMusicStep();
    },

    getSettings() {
      return { ...settings };
    },

    applySettings(next) {
      settings = { ...next };
      syncBusGains();
    },

    setMuted(muted) {
      settings = { ...settings, muted };
      syncBusGains();
    },

    isMuted() {
      return settings.muted;
    },

    getScene() {
      return currentScene;
    },

    setScene(scene) {
      if (destroyed || scene === currentScene) return;
      currentScene = scene;
      musicStep = 0;

      if (ctx && musicBus) {
        const now = ctx.currentTime;
        const oldLayer = sceneLayerGain;
        if (oldLayer) {
          setGainSmooth(oldLayer.gain, 0.0001, now, 0.14);
        }
        const nextLayer = ctx.createGain();
        nextLayer.gain.setValueAtTime(0.0001, now);
        nextLayer.gain.linearRampToValueAtTime(1, now + 0.45);
        nextLayer.connect(musicBus);
        sceneLayerGain = nextLayer;
        activeBgmSource = null;
        activeBgmKey = null;
        activeBgmGain = null;
      }
      syncBusGains();

      const spec = config.scenes?.[scene];
      if (spec?.stingerKey && !settings.muted) {
        const soundCtx = ensureContext(unlocked);
        if (soundCtx && musicBus) {
          if (!playDecoded(soundCtx, musicBus, spec.stingerKey, 0.42)) {
            config.synthSfx?.(spec.stingerKey, makeSynth(soundCtx, musicBus));
          }
        }
      }

      if (unlocked) {
        if (musicTimer !== undefined) {
          clearTimeout(musicTimer);
          musicTimer = undefined;
        }
        if (spec?.bgmKey && ctx && decodedBuffers.has(spec.bgmKey)) {
          syncLoopingBgm(ctx);
        } else if (spec?.bgmKey || (spec?.synthStepMs && config.synthMusicStep)) {
          musicTimer = setTimeout(scheduleMusicStep, 40);
        } else if (ctx) {
          stopActiveBgm(ctx);
        }
      }
    },

    setAmbience(key, active, targetGain = 0.32) {
      if (destroyed) return;
      let ch = ambiences.get(key);
      if (!ch) {
        ch = { active, targetGain, source: null, gain: null };
        ambiences.set(key, ch);
      } else {
        ch.active = active;
        ch.targetGain = targetGain;
      }
      if (!unlocked && !ctx) return;
      const soundCtx = ensureContext(unlocked);
      if (soundCtx) syncAmbienceChannel(soundCtx, key);
    },

    playSfx(key, options = {}) {
      lastSfxMs = nowMsClock();
      if (destroyed || settings.muted) return;
      try {
        const soundCtx = ensureContext(unlocked);
        if (!soundCtx || !sfxBus) return;
        const rate = options.playbackRate ?? nextPitch(options.pitchJitter ?? 0.02);
        if (playDecoded(soundCtx, sfxBus, key, options.volume ?? 0.48, rate)) return;
        config.synthSfx?.(key, makeSynth(soundCtx, sfxBus));
      } catch {
        // Ignore audio errors in restricted runtimes.
      }
    },

    playFxBatch(kinds, nowMs = nowMsClock()) {
      if (destroyed || settings.muted || kinds.length === 0) return;
      const triggers = fxLimiter.submit(kinds, nowMs);
      if (triggers.length === 0) return;
      try {
        const soundCtx = ensureContext(unlocked);
        if (!soundCtx || !sfxBus) return;
        for (const trig of triggers) {
          const assetKey = config.fxAssetFor?.(trig.kind) ?? null;
          if (assetKey && playDecoded(soundCtx, sfxBus, assetKey, Math.min(0.5, 0.18 * trig.gainScale), nextPitch(0.04))) {
            continue;
          }
          config.synthFx?.(trig, makeSynth(soundCtx, sfxBus));
        }
      } catch {
        // Ignore audio errors.
      }
    },

    resetFxLimiter() {
      fxLimiter.reset();
    },

    isUnlocked() {
      return unlocked;
    },

    sfxPlayedWithin(ms) {
      return nowMsClock() - lastSfxMs < ms;
    },

    isDecoded(key) {
      return decodedBuffers.has(key);
    },

    async preloadAsset(key) {
      const soundCtx = ensureContext(true);
      if (!soundCtx) return false;
      return (await decodeAsset(soundCtx, key)) !== null;
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      preloadAbort?.abort();
      if (musicTimer !== undefined) {
        clearTimeout(musicTimer);
        musicTimer = undefined;
      }
      if (ctx) {
        stopActiveBgm(ctx);
        for (const ch of ambiences.values()) {
          if (ch.source) {
            try {
              ch.source.stop(ctx.currentTime);
            } catch {
              // Ignore already stopped ambience source.
            }
          }
        }
        void ctx.close?.().catch(() => {});
      }
      ambiences.clear();
      decodedBuffers.clear();
      pendingDecodes.clear();
      ctx = null;
      masterBus = null;
      musicBus = null;
      sceneLayerGain = null;
      sfxBus = null;
    },
  };
}
