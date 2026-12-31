export interface TransitionDurations {
  readonly departMs: number;
  readonly loopMs: number;
  readonly arriveMs: number;
}

export interface TransitionClock {
  readonly phase: 'depart' | 'wait' | 'arrive' | 'done';
  /** Local linear progress, wrapping in wait. Apply easing in the presentation layer. */
  readonly progress: number;
  readonly paused: boolean;
  pause(): void;
  resume(): void;
  advance(deltaMs: number): void;
  /** May be signalled before departure finishes or while paused. */
  ready(): void;
  /** Bypass motion, keeping the destination covered until ready. */
  skip(): void;
}

/** A single presentation. The owner loads resources and commits the scene change once. */
export function createTransitionClock({ departMs, loopMs, arriveMs }: TransitionDurations): TransitionClock {
  for (const duration of [departMs, loopMs, arriveMs]) {
    if (!Number.isFinite(duration) || duration <= 0) throw new RangeError('Expected positive finite transition durations');
  }
  let phase: TransitionClock['phase'] = 'depart';
  let elapsed = 0;
  let paused = false;
  let ready = false;
  let skipped = false;

  function leaveWait() {
    if (phase === 'wait' && ready && !paused) {
      phase = skipped ? 'done' : 'arrive';
      elapsed = 0;
    }
  }

  return {
    get phase() { return phase; },
    get progress() {
      if (phase === 'done') return 1;
      return elapsed / (phase === 'depart' ? departMs : phase === 'wait' ? loopMs : arriveMs);
    },
    get paused() { return paused; },
    pause() { if (phase !== 'done' && !skipped) paused = true; },
    resume() { paused = false; leaveWait(); },
    ready() { ready = true; leaveWait(); },
    skip() {
      skipped = true;
      paused = false;
      phase = ready ? 'done' : 'wait';
      elapsed = 0;
    },
    advance(deltaMs) {
      if (!Number.isFinite(deltaMs) || deltaMs < 0) throw new RangeError('Expected a nonnegative finite frame delta');
      if (paused || skipped || phase === 'done') return;
      if (phase === 'depart' && deltaMs >= departMs - elapsed) {
        deltaMs -= departMs - elapsed;
        elapsed = 0;
        phase = ready ? 'arrive' : 'wait';
      }
      if (phase === 'wait') elapsed = (elapsed + deltaMs) % loopMs;
      else if (phase === 'arrive' && deltaMs >= arriveMs - elapsed) phase = 'done';
      else elapsed += deltaMs;
    },
  };
}
