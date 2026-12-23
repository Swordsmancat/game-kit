import {
  DEFAULT_AUDIO_SETTINGS,
  computeComboPitchRate,
  createSoundBurstLimiter,
  gainLevelsFromSettings,
  type AudioBusSettings,
  type ComboScaleName,
  type SoundBurstLimiterOptions,
  type SoundLimiterTrigger,
} from './model';
import {
  createNoiseBuffer,
  createPitchJitter,
  rampParamExpOrLinear,
  rampParamLinear,
  scheduleNoiseBurst,
  scheduleTone,
  setGainSmooth,
  setParamAtTime,
  type SoundAudioBuffer,
  type SoundBufferSourceNode,
  type SoundContextLike,
  type SoundFilterNode,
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
  /** Optional combo/chain index (0, 1, 2...) to step pitch up along `comboScale`. */
  readonly comboStep?: number;
  readonly comboScale?: ComboScaleName;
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
  /** Suspends the underlying audio context when the app moves to background. */
  suspend(): void;
  /** Resumes the underlying audio context when returning to foreground (if unlocked). */
  resume(): void;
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
  /** Smoothly ducks BGM bus gain for high-impact feedback and restores it automatically. */
  duckMusic(targetScale?: number, holdMs?: number, releaseMs?: number): void;
  /**
   * Temporarily applies a low-pass filter dip on the BGM bus (crisis / hitstop feel).
   * Capability-detected: degrades cleanly to a gentle BGM duck on runtimes without `createBiquadFilter`.
   */
  setLowpassDip(cutoffHz?: number, durationMs?: number): void;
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

function settleMaybePromise(result: unknown): void {
  if (result && typeof result === 'object' && 'catch' in result) {
    const thenable = result as { catch?: unknown };
    if (typeof thenable.catch === 'function') {
      (thenable.catch as (onRejected: () => void) => void)(() => {});
    }
  }
}

function defaultCreateContext(): SoundContextLike | null {
  const root: Record<string, unknown> = globalThis;
  const tt = root['tt'];
  if (tt && typeof tt === 'object' && 'getAudioContext' in tt) {
    const getAudioContext = (tt as { getAudioContext?: unknown }).getAudioContext;
    if (typeof getAudioContext === 'function') {
      try {
        const miniCtx = (getAudioContext as () => SoundContextLike | null | undefined)();
        if (miniCtx && typeof miniCtx.createGain === 'function') {
          return miniCtx;
        }
      } catch {
        // Fall through to standard browser AudioContext.
      }
    }
  }
  const AudioCtor = (root['AudioContext'] ?? root['webkitAudioContext']) as (new () => SoundContextLike) | undefined;
  return typeof AudioCtor === 'function' ? new AudioCtor() : null;
}

/** Immediate attack for short procedural cues; deliberately not the mixer's soft attack. */
export class TonePlayer {
  private context: SoundContextLike | null = null;
  private muted = false;

  constructor(private readonly createContext: () => SoundContextLike | null = defaultCreateContext) {}

  unlock(): void {
    if (this.muted) return;
    this.context ??= this.createContext();
    if (this.context?.state === 'suspended') settleMaybePromise(this.context.resume?.());
  }

  setMuted(muted: boolean): void { this.muted = muted; }
  isMuted(): boolean { return this.muted; }

  tone(from: number, to: number, duration: number, type: SoundOscType, volume: number, delay = 0): void {
    const ctx = this.context;
    if (this.muted || !ctx || ctx.state !== 'running') return;
    const start = ctx.currentTime + delay;
    const end = start + duration;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    setParamAtTime(osc.frequency, from, start);
    rampParamExpOrLinear(osc.frequency, Math.max(30, to), end);
    setParamAtTime(gain.gain, volume, start);
    rampParamExpOrLinear(gain.gain, 0.001, end);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(end + 0.01);
  }

  dispose(): void {
    settleMaybePromise(this.context?.close?.());
    this.context = null;
  }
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
  let musicFilter: SoundFilterNode | null = null;
  let musicDuckGain: SoundGainNode | null = null;
  let sceneLayerGain: SoundGainNode | null = null;
  let sfxBus: SoundGainNode | null = null;
  let noiseBuffer: SoundAudioBuffer | null = null;
  let duckTimer: ReturnType<typeof setTimeout> | undefined;
  let filterTimer: ReturnType<typeof setTimeout> | undefined;

  let unlocked = false;
  let suspended = false;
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
      musicDuckGain = ctx.createGain();
      if (typeof musicDuckGain.gain.setValueAtTime === 'function') {
        musicDuckGain.gain.setValueAtTime(1, ctx.currentTime);
      } else {
        musicDuckGain.gain.value = 1;
      }
      sfxBus = ctx.createGain();
      if (typeof ctx.createBiquadFilter === 'function') {
        try {
          musicFilter = ctx.createBiquadFilter();
          musicFilter.type = 'lowpass';
          if (typeof musicFilter.frequency.setValueAtTime === 'function') {
            musicFilter.frequency.setValueAtTime(20000, ctx.currentTime);
          } else {
            musicFilter.frequency.value = 20000;
          }
          if (typeof musicFilter.Q.setValueAtTime === 'function') {
            musicFilter.Q.setValueAtTime(0.7, ctx.currentTime);
          } else {
            musicFilter.Q.value = 0.7;
          }
          musicBus.connect(musicFilter);
          musicFilter.connect(musicDuckGain);
        } catch {
          musicFilter = null;
          musicBus.connect(musicDuckGain);
        }
      } else {
        musicFilter = null;
        musicBus.connect(musicDuckGain);
      }
      musicDuckGain.connect(masterBus);
      sfxBus.connect(masterBus);
      masterBus.connect(ctx.destination);
      syncBusGains();
    }
    if (ctx.state === 'suspended' && unlocked && !suspended && typeof ctx.resume === 'function') {
      try {
        settleMaybePromise(ctx.resume());
      } catch {
        // Ignore resume errors on restricted runtimes.
      }
    }
    return ctx;
  };

  const activeMusicTarget = (soundCtx: SoundContextLike): SoundGainNode | null => {
    if (!musicBus) return null;
    if (!sceneLayerGain) {
      sceneLayerGain = soundCtx.createGain();
      setParamAtTime(sceneLayerGain.gain, 1, soundCtx.currentTime);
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
        setParamAtTime(gain.gain, 0.0001, soundCtx.currentTime);
        rampParamLinear(gain.gain, ch.targetGain, soundCtx.currentTime + 0.35);
        src.connect(gain);
        gain.connect(musicBus);
        src.onended = () => {
          if (destroyed || !unlocked || !ch.active || ch.source !== src) return;
          ch.source = null;
          syncAmbienceChannel(soundCtx, key);
        };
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
    setParamAtTime(gain.gain, 0.0001, soundCtx.currentTime);
    rampParamLinear(gain.gain, spec?.bgmGain ?? 0.55, soundCtx.currentTime + 0.45);
    src.connect(gain);
    gain.connect(target);
    src.onended = () => {
      if (destroyed || !unlocked || activeBgmSource !== src || activeBgmKey !== key) return;
      activeBgmSource = null;
      activeBgmGain = null;
      syncLoopingBgm(soundCtx);
    };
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
      setParamAtTime(src.playbackRate, playbackRate, soundCtx.currentTime);
    }
    const gain = soundCtx.createGain();
    setParamAtTime(gain.gain, Math.max(0.01, Math.min(1, volume)), soundCtx.currentTime);
    src.connect(gain);
    gain.connect(bus);
    src.start(soundCtx.currentTime);
    return true;
  };

  const scheduleMusicStep = (): void => {
    if (destroyed || suspended || !unlocked || currentScene === null) return;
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

    suspend() {
      if (destroyed || suspended || !ctx) return;
      suspended = true;
      clearTimeout(musicTimer);
      musicTimer = undefined;
      if (typeof ctx.suspend !== 'function') return;
      if (ctx.state === undefined || ctx.state === 'running') {
        try {
          settleMaybePromise(ctx.suspend());
        } catch {
          // Ignore suspend errors.
        }
      }
    },

    resume() {
      if (destroyed || !ctx) return;
      const restart = suspended;
      suspended = false;
      if (!unlocked) return;
      const willSchedule = restart && currentScene !== null && !activeBgmSource;
      if (
        typeof ctx.resume === 'function' &&
        (ctx.state === undefined || (!willSchedule && (restart || ctx.state === 'suspended')))
      ) {
        try {
          settleMaybePromise(ctx.resume());
        } catch {
          // Some mini-game contexts reject resume outside a gesture.
        }
      }
      if (willSchedule) {
        scheduleMusicStep();
      }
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
        setParamAtTime(nextLayer.gain, 0.0001, now);
        rampParamLinear(nextLayer.gain, 1, now + 0.45);
        nextLayer.connect(musicBus);
        sceneLayerGain = nextLayer;
        stopActiveBgm(ctx);
      }
      syncBusGains();

      const spec = config.scenes?.[scene];
      if (suspended) return;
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
      if (destroyed || suspended || settings.muted) return;
      try {
        const soundCtx = ensureContext(unlocked);
        if (!soundCtx || !sfxBus) return;
        const baseRate = options.playbackRate ?? nextPitch(options.pitchJitter ?? 0.02);
        const comboMult =
          options.comboStep !== undefined ? computeComboPitchRate(options.comboStep, options.comboScale) : 1;
        const rate = baseRate * comboMult;
        if (playDecoded(soundCtx, sfxBus, key, options.volume ?? 0.48, rate)) return;
        const baseSynth = makeSynth(soundCtx, sfxBus);
        const synth =
          comboMult === 1
            ? baseSynth
            : {
                ...baseSynth,
                tone: (offset: number, f0: number, f1: number, dur: number, type: SoundOscType, peak: number) =>
                  baseSynth.tone(offset, f0 * comboMult, f1 * comboMult, dur, type, peak),
              };
        config.synthSfx?.(key, synth);
      } catch {
        // Ignore audio errors in restricted runtimes.
      }
    },

    playFxBatch(kinds, nowMs = nowMsClock()) {
      if (destroyed || suspended || settings.muted || kinds.length === 0) return;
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

    duckMusic(targetScale = 0.45, holdMs = 180, releaseMs = 320) {
      if (destroyed || settings.muted) return;
      const soundCtx = ensureContext(unlocked);
      if (!soundCtx || !musicDuckGain) return;
      const clamped = Math.max(0.05, Math.min(1, targetScale));
      const now = soundCtx.currentTime;
      setGainSmooth(musicDuckGain.gain, clamped, now, 0.025);
      clearTimeout(duckTimer);
      const hold = Math.max(20, holdMs);
      const releaseSec = Math.max(0.04, releaseMs / 1000);
      duckTimer = setTimeout(() => {
        duckTimer = undefined;
        if (destroyed || !ctx || !musicDuckGain) return;
        setGainSmooth(musicDuckGain.gain, 1, ctx.currentTime, releaseSec / 3);
      }, hold);
    },

    setLowpassDip(cutoffHz = 900, durationMs = 260) {
      if (destroyed || settings.muted) return;
      const soundCtx = ensureContext(unlocked);
      if (!soundCtx) return;
      if (!musicFilter) {
        // Graceful fallback for mini-game / degraded runtimes without BiquadFilterNode.
        this.duckMusic(0.7, durationMs, 240);
        return;
      }
      const targetHz = Math.max(180, Math.min(18000, cutoffHz));
      setGainSmooth(musicFilter.frequency, targetHz, soundCtx.currentTime, 0.03);
      clearTimeout(filterTimer);
      filterTimer = setTimeout(() => {
        filterTimer = undefined;
        if (destroyed || !ctx || !musicFilter) return;
        setGainSmooth(musicFilter.frequency, 20000, ctx.currentTime, 0.08);
      }, Math.max(30, durationMs));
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
      if (duckTimer !== undefined) {
        clearTimeout(duckTimer);
        duckTimer = undefined;
      }
      if (filterTimer !== undefined) {
        clearTimeout(filterTimer);
        filterTimer = undefined;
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
        if (typeof ctx.close === 'function') {
          try {
            settleMaybePromise(ctx.close());
          } catch {
            // Ignore close errors.
          }
        }
      }
      ambiences.clear();
      decodedBuffers.clear();
      pendingDecodes.clear();
      ctx = null;
      masterBus = null;
      musicBus = null;
      musicFilter = null;
      musicDuckGain = null;
      sceneLayerGain = null;
      sfxBus = null;
    },
  };
}
