/**
 * Renderer-agnostic semantic feedback bus, cascade stagger scheduler, and count-up interpolator.
 * ZERO DOM / ZERO PixiJS / ZERO Node I/O.
 *
 * Invariant: one-way presentation only — consumes semantic events emitted by `src/core/`
 * and NEVER mutates or feeds back into deterministic simulation state.
 */

export type FeelComboScale = 'pentatonic' | 'major' | 'chromatic';

export interface FeedbackEvent {
  readonly kind: string;
  /** Normalized intensity in [0, 1] (default 1). */
  readonly intensity?: number;
  /** Optional chain/combo step index (0, 1, 2...) for staggered cascades and rising pitch. */
  readonly stepIndex?: number;
  readonly sourceId?: string;
  /** Palette token bound to `visual-bible.json` so VFX stays on-palette. */
  readonly paletteToken?: string;
  readonly payload?: Readonly<Record<string, unknown>>;
}

export interface FeedbackAudioCue {
  readonly sfxKey: string;
  readonly volume?: number;
  readonly pitchJitter?: number;
  readonly comboScale?: FeelComboScale;
  readonly duckMusicScale?: number;
  readonly lowpassCutoffHz?: number;
  readonly lowpassDurationMs?: number;
}

export interface FeedbackRecipe {
  readonly kind: string;
  /** Default delay between consecutive events in a cascade (e.g. 60-120ms for strategy/card chains). */
  readonly cascadeStaggerMs?: number;
  /** Presentation-only hitstop request in ms (suppressed under `reducedMotion`). */
  readonly hitstopMs?: number;
  /** Presentation-only camera pulse offset in px (suppressed under `reducedMotion`). */
  readonly cameraPulsePx?: number;
  /** Presentation-only light/atmosphere pulse intensity in [0, 1] (suppressed under `reducedMotion`). */
  readonly lightPulseIntensity?: number;
  readonly audio?: FeedbackAudioCue;
}

export interface DispatchedFeedback {
  readonly event: FeedbackEvent;
  readonly recipe: FeedbackRecipe | null;
  readonly stepIndex: number;
  readonly intensity: number;
  readonly reducedMotion: boolean;
}

export interface FeedbackPort {
  onFeedback?(dispatched: DispatchedFeedback): void;
  onHitstop?(durationMs: number): void;
  onCameraPulse?(impulsePx: number, intensity: number): void;
  onLightPulse?(intensity: number, paletteToken?: string): void;
  onAudio?(cue: FeedbackAudioCue, stepIndex: number, intensity: number): void;
}

export interface CountUpState {
  readonly current: number;
  readonly target: number;
  readonly active: boolean;
  readonly pulsing: boolean;
}

export interface CountUpInterpolator {
  setTarget(nextTarget: number, durationMs?: number, pulseThreshold?: number): void;
  tick(dtMs: number): CountUpState;
  skip(): CountUpState;
  getState(): CountUpState;
}

export function createCountUp(initialValue = 0): CountUpInterpolator {
  let start = initialValue;
  let current = initialValue;
  let target = initialValue;
  let durationMs = 0;
  let elapsedMs = 0;
  let pulsing = false;

  const getState = (): CountUpState => ({
    current,
    target,
    active: elapsedMs < durationMs && current !== target,
    pulsing,
  });

  return {
    setTarget(nextTarget, nextDurationMs = 280, pulseThreshold = 0) {
      if (!Number.isFinite(nextTarget)) return;
      const delta = Math.abs(nextTarget - target);
      pulsing = pulseThreshold > 0 && delta >= pulseThreshold;
      if (nextDurationMs <= 0 || nextTarget === current) {
        start = nextTarget;
        current = nextTarget;
        target = nextTarget;
        durationMs = 0;
        elapsedMs = 0;
        return;
      }
      start = current;
      target = nextTarget;
      durationMs = nextDurationMs;
      elapsedMs = 0;
    },
    tick(dtMs) {
      if (durationMs <= 0 || dtMs <= 0) return getState();
      elapsedMs = Math.min(durationMs, elapsedMs + dtMs);
      const t = elapsedMs / durationMs;
      // Cubic ease-out for crisp resource/score roll-up.
      const eased = 1 - Math.pow(1 - t, 3);
      current = start + (target - start) * eased;
      if (elapsedMs >= durationMs) {
        current = target;
        durationMs = 0;
        elapsedMs = 0;
        pulsing = false;
      }
      return getState();
    },
    skip() {
      start = target;
      current = target;
      durationMs = 0;
      elapsedMs = 0;
      pulsing = false;
      return getState();
    },
    getState,
  };
}

export interface FeelOptions {
  readonly enabled?: boolean;
  readonly reducedMotion?: boolean;
  readonly recipes?: readonly FeedbackRecipe[];
  readonly port?: FeedbackPort;
}

export interface FeelBus {
  readonly enabled: boolean;
  registerRecipe(recipe: FeedbackRecipe): void;
  registerRecipes(recipes: readonly FeedbackRecipe[]): void;
  getRecipe(kind: string): FeedbackRecipe | undefined;
  setPort(port: FeedbackPort | null): void;
  setReducedMotion(reduced: boolean): void;
  isReducedMotion(): boolean;
  /** Emits a single semantic feedback event immediately. */
  emit(event: FeedbackEvent): void;
  /**
   * Schedules a chain of semantic events with staggered timing (e.g. 60-120ms per step).
   * Automatically assigns monotonically increasing `stepIndex` when omitted.
   */
  emitCascade(events: readonly FeedbackEvent[], staggerMs?: number): void;
  /** Advances cascade timers and active hitstop countdown. */
  tick(dtMs: number): void;
  /** Immediately flushes all queued cascade events (for player fast-forward / skip). */
  skipCascade(): number;
  clear(): void;
  readonly pendingCascadeCount: number;
  readonly hitstopRemainingMs: number;
}

interface ScheduledFeedback {
  remainingMs: number;
  readonly event: FeedbackEvent;
  readonly stepIndex: number;
}

export function createFeelBus(options: FeelOptions = {}): FeelBus {
  const enabled = options.enabled !== false;
  let reducedMotion = options.reducedMotion === true;
  let port: FeedbackPort | null = options.port ?? null;
  let hitstopRemainingMs = 0;
  const recipes = new Map<string, FeedbackRecipe>();
  const queue: ScheduledFeedback[] = [];

  if (options.recipes) {
    for (const r of options.recipes) recipes.set(r.kind, r);
  }

  const dispatchNow = (event: FeedbackEvent, stepIndex: number): void => {
    if (!enabled) return;
    const recipe = recipes.get(event.kind) ?? null;
    const intensity = Math.max(0, Math.min(1, event.intensity ?? 1));
    if (recipe) {
      if (!reducedMotion && recipe.hitstopMs && recipe.hitstopMs > 0) {
        hitstopRemainingMs = Math.max(hitstopRemainingMs, recipe.hitstopMs);
        port?.onHitstop?.(recipe.hitstopMs);
      }
      if (!reducedMotion && recipe.cameraPulsePx && recipe.cameraPulsePx > 0) {
        port?.onCameraPulse?.(recipe.cameraPulsePx, intensity);
      }
      if (!reducedMotion && recipe.lightPulseIntensity && recipe.lightPulseIntensity > 0) {
        port?.onLightPulse?.(recipe.lightPulseIntensity * intensity, event.paletteToken);
      }
      if (recipe.audio) {
        port?.onAudio?.(recipe.audio, stepIndex, intensity);
      }
    }
    port?.onFeedback?.({ event, recipe, stepIndex, intensity, reducedMotion });
  };

  return {
    enabled,
    registerRecipe(recipe) {
      recipes.set(recipe.kind, recipe);
    },
    registerRecipes(list) {
      for (const r of list) recipes.set(r.kind, r);
    },
    getRecipe(kind) {
      return recipes.get(kind);
    },
    setPort(nextPort) {
      port = nextPort;
    },
    setReducedMotion(reduced) {
      reducedMotion = reduced;
      if (reduced) hitstopRemainingMs = 0;
    },
    isReducedMotion() {
      return reducedMotion;
    },
    emit(event) {
      dispatchNow(event, event.stepIndex ?? 0);
    },
    emitCascade(events, staggerMs) {
      if (!enabled || events.length === 0) return;
      let offsetMs = 0;
      for (let i = 0; i < events.length; i += 1) {
        const ev = events[i]!;
        const stepIndex = ev.stepIndex ?? i;
        const recipe = recipes.get(ev.kind);
        const stepDelay = staggerMs ?? recipe?.cascadeStaggerMs ?? 80;
        if (offsetMs <= 0) {
          dispatchNow(ev, stepIndex);
        } else {
          queue.push({ remainingMs: offsetMs, event: ev, stepIndex });
        }
        offsetMs += Math.max(0, stepDelay);
      }
    },
    tick(dtMs) {
      if (!enabled || dtMs <= 0) return;
      if (hitstopRemainingMs > 0) {
        hitstopRemainingMs = Math.max(0, hitstopRemainingMs - dtMs);
      }
      if (queue.length === 0) return;
      const due: ScheduledFeedback[] = [];
      let writeIdx = 0;
      for (let i = 0; i < queue.length; i += 1) {
        const item = queue[i]!;
        item.remainingMs -= dtMs;
        if (item.remainingMs <= 0) due.push(item);
        else queue[writeIdx++] = item;
      }
      queue.length = writeIdx;
      for (const item of due) {
        dispatchNow(item.event, item.stepIndex);
      }
    },
    skipCascade() {
      const count = queue.length;
      if (count === 0) return 0;
      const flushed = queue.splice(0, count);
      for (const item of flushed) {
        dispatchNow(item.event, item.stepIndex);
      }
      return count;
    },
    clear() {
      queue.length = 0;
      hitstopRemainingMs = 0;
    },
    get pendingCascadeCount() {
      return queue.length;
    },
    get hitstopRemainingMs() {
      return hitstopRemainingMs;
    },
  };
}
