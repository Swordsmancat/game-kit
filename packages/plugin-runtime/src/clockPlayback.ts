/**
 * Pure, zero-DOM simulation clock & presentation event playback queue.
 * - Shared by realtime 2D and 3D slices for deterministic fixed-timestep stepping.
 * - Decouples presentation speed/pause/skip from gameplay rules.
 */

export interface FixedStepClockOptions {
  /** Fixed logic step duration in milliseconds (default: 1000 / 60). */
  readonly stepMs?: number;
  /** Maximum logic steps executed in a single frame to avoid spiral of death (default: 5). */
  readonly maxCatchUpSteps?: number;
  /** Maximum raw frame delta accepted before clamping (default: 100ms). */
  readonly maxFrameDeltaMs?: number;
}

export interface FixedStepAdvanceResult {
  readonly stepsExecuted: number;
  /** Interpolation alpha in [0, 1) for smooth rendering between logic ticks. */
  readonly alpha: number;
  readonly totalSteps: number;
}

export interface FixedStepClock {
  readonly stepMs: number;
  readonly paused: boolean;
  readonly timeScale: number;
  readonly totalSteps: number;
  pause(): void;
  resume(): void;
  setTimeScale(scale: number): void;
  /** Drops accumulated fractional time on window blur so returning never bursts background steps. */
  onBlur(): void;
  reset(): void;
  advance(rawFrameDeltaMs: number, onStep: (stepIndex: number, stepSec: number) => void): FixedStepAdvanceResult;
}

export function createFixedStepClock(options: FixedStepClockOptions = {}): FixedStepClock {
  const stepMs = Math.max(1, options.stepMs ?? 1000 / 60);
  const maxCatchUpSteps = Math.max(1, Math.floor(options.maxCatchUpSteps ?? 5));
  const maxFrameDeltaMs = Math.max(stepMs, options.maxFrameDeltaMs ?? 100);

  let accumulatorMs = 0;
  let paused = false;
  let timeScale = 1;
  let totalSteps = 0;

  return {
    stepMs,
    get paused() {
      return paused;
    },
    get timeScale() {
      return timeScale;
    },
    get totalSteps() {
      return totalSteps;
    },
    pause() {
      paused = true;
    },
    resume() {
      paused = false;
    },
    setTimeScale(scale) {
      if (!Number.isFinite(scale) || scale < 0) return;
      timeScale = scale;
    },
    onBlur() {
      accumulatorMs = 0;
    },
    reset() {
      accumulatorMs = 0;
      totalSteps = 0;
    },
    advance(rawFrameDeltaMs, onStep) {
      if (paused || timeScale <= 0) {
        return { stepsExecuted: 0, alpha: accumulatorMs / stepMs, totalSteps };
      }
      const clamped = Math.max(0, Math.min(rawFrameDeltaMs, maxFrameDeltaMs));
      accumulatorMs += clamped * timeScale;

      let stepsExecuted = 0;
      const stepSec = stepMs / 1000;
      while (accumulatorMs >= stepMs && stepsExecuted < maxCatchUpSteps) {
        accumulatorMs -= stepMs;
        totalSteps += 1;
        stepsExecuted += 1;
        onStep(totalSteps, stepSec);
      }
      if (stepsExecuted === maxCatchUpSteps && accumulatorMs >= stepMs) {
        // Drop excess backlog beyond catch-up cap to prevent spiral of death.
        accumulatorMs = 0;
      }
      return {
        stepsExecuted,
        alpha: accumulatorMs / stepMs,
        totalSteps,
      };
    },
  };
}

export interface PlaybackEntry<TEvent> {
  readonly event: TEvent;
  readonly durationMs: number;
}

export interface EventPlaybackQueue<TEvent> {
  readonly paused: boolean;
  readonly speed: number;
  readonly pendingCount: number;
  readonly active: { readonly event: TEvent; readonly elapsedMs: number; readonly durationMs: number } | null;
  enqueue(event: TEvent, durationMs: number): void;
  pause(): void;
  resume(): void;
  setSpeed(speed: number): void;
  /** Advances presentation playback and returns events completed during this tick. */
  tick(dtMs: number): readonly TEvent[];
  /** Immediately finishes all active and queued presentation animations (never alters sim state). */
  skipAll(): readonly TEvent[];
  clear(): void;
}

export function createEventPlaybackQueue<TEvent>(): EventPlaybackQueue<TEvent> {
  const queue: PlaybackEntry<TEvent>[] = [];
  let activeEntry: { event: TEvent; elapsedMs: number; durationMs: number } | null = null;
  let paused = false;
  let speed = 1;

  const promoteNext = (): { event: TEvent; elapsedMs: number; durationMs: number } | null => {
    if (!activeEntry && queue.length > 0) {
      const next = queue.shift()!;
      activeEntry = { event: next.event, elapsedMs: 0, durationMs: Math.max(0, next.durationMs) };
    }
    return activeEntry;
  };

  return {
    get paused() {
      return paused;
    },
    get speed() {
      return speed;
    },
    get pendingCount() {
      return queue.length + (activeEntry ? 1 : 0);
    },
    get active() {
      return activeEntry ? { ...activeEntry } : null;
    },
    enqueue(event, durationMs) {
      queue.push({ event, durationMs: Math.max(0, durationMs) });
      promoteNext();
    },
    pause() {
      paused = true;
    },
    resume() {
      paused = false;
    },
    setSpeed(nextSpeed) {
      if (!Number.isFinite(nextSpeed) || nextSpeed <= 0) return;
      speed = nextSpeed;
    },
    tick(dtMs) {
      if (paused || dtMs <= 0) return [];
      let remaining = dtMs * speed;
      const completed: TEvent[] = [];
      let current = promoteNext();

      while (current) {
        const needed = Math.max(0, current.durationMs - current.elapsedMs);
        if (remaining >= needed) {
          remaining -= needed;
          completed.push(current.event);
          activeEntry = null;
          current = promoteNext();
          if (!current || (remaining === 0 && current.durationMs > 0)) break;
        } else {
          current.elapsedMs += remaining;
          break;
        }
      }
      return completed;
    },
    skipAll() {
      const completed: TEvent[] = [];
      if (activeEntry) {
        completed.push(activeEntry.event);
        activeEntry = null;
      }
      while (queue.length > 0) {
        completed.push(queue.shift()!.event);
      }
      return completed;
    },
    clear() {
      activeEntry = null;
      queue.length = 0;
    },
  };
}
