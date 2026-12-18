export interface AudioBusSettings {
  readonly masterVolume: number;
  readonly musicVolume: number;
  readonly sfxVolume: number;
  readonly muted: boolean;
}

export interface AudioGainLevels {
  readonly master: number;
  readonly music: number;
  readonly sfx: number;
}

export type ComboScaleName = 'pentatonic' | 'major' | 'chromatic';

const COMBO_SCALE_SEMITONES: Readonly<Record<ComboScaleName, readonly number[]>> = {
  pentatonic: [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24],
  major: [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19],
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
};

/** Computes a deterministic musical pitch multiplier for chained/combo SFX events. */
export function computeComboPitchRate(
  stepIndex: number,
  scale: ComboScaleName = 'pentatonic',
  maxStep?: number,
): number {
  const notes = COMBO_SCALE_SEMITONES[scale];
  const cap = maxStep !== undefined ? Math.min(notes.length - 1, Math.max(0, Math.floor(maxStep))) : notes.length - 1;
  const idx = Math.max(0, Math.min(cap, Math.floor(stepIndex)));
  return Math.pow(2, notes[idx]! / 12);
}

export const DEFAULT_AUDIO_SETTINGS: AudioBusSettings = {
  masterVolume: 80,
  musicVolume: 65,
  sfxVolume: 85,
  muted: false,
};

const clamp01 = (pct: number): number => Math.max(0, Math.min(1, pct / 100));

export function gainLevelsFromSettings(settings: AudioBusSettings): AudioGainLevels {
  if (settings.muted) {
    return { master: 0, music: clamp01(settings.musicVolume), sfx: clamp01(settings.sfxVolume) };
  }
  return {
    master: clamp01(settings.masterVolume),
    music: clamp01(settings.musicVolume),
    sfx: clamp01(settings.sfxVolume),
  };
}

export interface SoundBurstRule {
  readonly windowMs: number;
  readonly maxPerWindow: number;
}

export interface SoundLimiterTrigger<TKind extends string> {
  readonly kind: TKind;
  readonly count: number;
  readonly gainScale: number;
}

export interface SoundBurstLimiter<TKind extends string> {
  submit(kinds: readonly TKind[], nowMs: number): SoundLimiterTrigger<TKind>[];
  reset(): void;
}

export interface SoundBurstLimiterOptions<TKind extends string> {
  readonly windowMs?: number;
  readonly maxPerWindow?: number;
  readonly perKind?: Partial<Record<TKind, SoundBurstRule>>;
  readonly ignoredKinds?: readonly TKind[];
}

/** Logarithmic gain boost when multiple simultaneous events merge into one playback trigger. */
export function mergedGainScale(count: number): number {
  if (count <= 1) return 1;
  return Math.min(2.2, Number((1 + 0.35 * Math.log2(count)).toFixed(4)));
}

/**
 * Limits each sound kind to at most `maxPerWindow` plays per `windowMs`.
 * Simultaneous bursts merge into one call with logarithmically scaled gain, preventing audio overload
 * during dense chain reactions or large-scale combat.
 */
export function createSoundBurstLimiter<TKind extends string>(
  options: SoundBurstLimiterOptions<TKind> = {},
): SoundBurstLimiter<TKind> {
  const defaultWindow = options.windowMs ?? 100;
  const defaultMax = options.maxPerWindow ?? 3;
  const perKind: Partial<Record<TKind, SoundBurstRule>> = options.perKind ?? {};
  const ignored = new Set<TKind>(options.ignoredKinds ?? []);
  const timestamps = new Map<TKind, number[]>();

  return {
    submit(kinds, nowMs) {
      if (kinds.length === 0) return [];
      const counts = new Map<TKind, number>();
      for (const kind of kinds) {
        if (ignored.has(kind)) continue;
        counts.set(kind, (counts.get(kind) ?? 0) + 1);
      }

      const triggers: SoundLimiterTrigger<TKind>[] = [];
      for (const [kind, count] of counts) {
        const list = timestamps.get(kind) ?? [];
        const rule = perKind[kind] ?? { windowMs: defaultWindow, maxPerWindow: defaultMax };
        const active = list.filter((ts) => nowMs - ts < rule.windowMs);
        timestamps.set(kind, active);
        if (active.length >= rule.maxPerWindow) continue;
        active.push(nowMs);
        triggers.push({ kind, count, gainScale: mergedGainScale(count) });
      }
      return triggers;
    },
    reset() {
      timestamps.clear();
    },
  };
}
