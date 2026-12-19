/**
 * Minimal opt-in blind-test timeline recorder for first-60-second onboarding diagnostics.
 * ZERO DOM / ZERO Node I/O. Zero-allocation no-op when `enabled: false`.
 */

export interface TelemetryEvent {
  readonly tMs: number;
  readonly scene: string;
  readonly action: string;
  readonly tag?: string;
}

export interface TelemetryIdleGap {
  readonly startMs: number;
  readonly endMs: number;
  readonly durationMs: number;
  readonly scene: string;
}

export interface TelemetrySnapshot {
  readonly formatVersion: 1;
  readonly gameId: string;
  readonly startedAtMs: number;
  readonly durationMs: number;
  readonly firstCoreActionMs: number | null;
  readonly firstFailureMs: number | null;
  readonly exitMs: number | null;
  readonly idleThresholdMs: number;
  readonly idleGaps: readonly TelemetryIdleGap[];
  readonly eventCount: number;
  readonly timeline: readonly TelemetryEvent[];
  readonly exitState: Readonly<Record<string, unknown>> | null;
}

export interface TelemetryOptions {
  readonly enabled?: boolean;
  readonly gameId?: string;
  /** Minimum gap between actions flagged as player stall/confusion (default 10_000 ms). */
  readonly idleThresholdMs?: number;
  /** Action names counted as triggering the core mechanic (in addition to `tag === 'core'`). */
  readonly coreActions?: readonly string[];
  /** Max retained timeline entries to bound memory (default 2000). */
  readonly maxEvents?: number;
  /** Injectable monotonic clock in ms (defaults to `Date.now`). */
  readonly nowMs?: () => number;
}

export interface BlindTestRecorder {
  readonly enabled: boolean;
  record(action: string, scene?: string, tag?: string): void;
  markExit(exitState?: Readonly<Record<string, unknown>>): void;
  snapshot(): TelemetrySnapshot;
  exportJson(): string;
  reset(): void;
}

export function createBlindTestRecorder(options: TelemetryOptions = {}): BlindTestRecorder {
  const enabled = options.enabled !== false;
  const gameId = options.gameId ?? 'unknown-game';
  const idleThresholdMs = Math.max(1000, Math.floor(options.idleThresholdMs ?? 10_000));
  const maxEvents = Math.max(10, Math.floor(options.maxEvents ?? 2000));
  const coreSet = new Set(options.coreActions ?? []);
  const clock = options.nowMs ?? (() => Date.now());

  let startedAtMs = clock();
  let lastEventMs = 0;
  let lastScene = 'boot';
  let firstCoreActionMs: number | null = null;
  let firstFailureMs: number | null = null;
  let exitMs: number | null = null;
  let exitState: Readonly<Record<string, unknown>> | null = null;
  const timeline: TelemetryEvent[] = [];
  const idleGaps: TelemetryIdleGap[] = [];

  const relNow = (): number => Math.max(0, Math.round(clock() - startedAtMs));

  return {
    enabled,
    record(action, scene = lastScene, tag) {
      if (!enabled) return;
      const tMs = relNow();
      const gap = tMs - lastEventMs;
      if (gap >= idleThresholdMs) {
        idleGaps.push({ startMs: lastEventMs, endMs: tMs, durationMs: gap, scene: lastScene });
      }
      lastEventMs = tMs;
      lastScene = scene;
      if (firstCoreActionMs === null && (tag === 'core' || coreSet.has(action))) {
        firstCoreActionMs = tMs;
      }
      if (firstFailureMs === null && tag === 'failure') {
        firstFailureMs = tMs;
      }
      if (timeline.length < maxEvents) {
        timeline.push(tag !== undefined ? { tMs, scene, action, tag } : { tMs, scene, action });
      }
    },
    markExit(state) {
      if (!enabled) return;
      const tMs = relNow();
      const gap = tMs - lastEventMs;
      if (gap >= idleThresholdMs) {
        idleGaps.push({ startMs: lastEventMs, endMs: tMs, durationMs: gap, scene: lastScene });
      }
      exitMs = tMs;
      exitState = state ? { ...state } : null;
    },
    snapshot() {
      const durationMs = exitMs ?? relNow();
      return {
        formatVersion: 1,
        gameId,
        startedAtMs,
        durationMs,
        firstCoreActionMs,
        firstFailureMs,
        exitMs,
        idleThresholdMs,
        idleGaps: [...idleGaps],
        eventCount: timeline.length,
        timeline: [...timeline],
        exitState,
      };
    },
    exportJson() {
      return JSON.stringify(this.snapshot(), null, 2);
    },
    reset() {
      startedAtMs = clock();
      lastEventMs = 0;
      lastScene = 'boot';
      firstCoreActionMs = null;
      firstFailureMs = null;
      exitMs = null;
      exitState = null;
      timeline.length = 0;
      idleGaps.length = 0;
    },
  };
}

/**
 * Pure build/URL switch resolver for blind-test playtest builds.
 * Returns `false` by default so production bundles keep zero telemetry overhead.
 */
export function resolveBlindTestEnabled(search: string, buildFlag?: string | boolean): boolean {
  const normalized = search.startsWith('?') ? search.slice(1) : search;
  if (normalized.length > 0) {
    for (const part of normalized.split('&')) {
      const [rawKey, rawVal = ''] = part.split('=');
      const key = rawKey?.toLowerCase();
      if (key === 'blindtest' || key === 'telemetry') {
        const val = rawVal.toLowerCase();
        if (val === '0' || val === 'false' || val === 'off') return false;
        if (val === '' || val === '1' || val === 'true' || val === 'on') return true;
      }
    }
  }
  if (typeof buildFlag === 'boolean') return buildFlag;
  if (typeof buildFlag === 'string') {
    const v = buildFlag.trim().toLowerCase();
    return v === '1' || v === 'true' || v === 'on';
  }
  return false;
}

/** Builds a deterministic, filesystem-safe JSON filename for a blind-test export. */
export function buildBlindTestExportFilename(gameId: string, startedAtMs: number): string {
  const safeId = gameId.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'game';
  const stamp = Math.max(0, Math.floor(startedAtMs));
  return `blindtest-${safeId}-${stamp}.json`;
}
