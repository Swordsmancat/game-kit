import { mixSeed, Rng } from '@game-kit/core';
import { runEpisode } from './episode';
import { createHumanizedPolicy, type HumanizedPolicyOptions } from './humanizedPolicy';
import type { BalancePolicy, EpisodeOptions, RunOutcome } from './types';

export interface OperationPoint {
  readonly x: number;
  readonly y: number;
}

export interface OperationPolicy<TView, TAction> extends BalancePolicy<TView, TAction> {
  /** Visible clues used to decide. Changing noise alone does not change knowledge. */
  readonly cues: readonly string[];
}

interface PointerLimits {
  readonly start: OperationPoint;
  /** All distances use the coordinate system of the game's input. */
  readonly maxSpeedPerSecond: number;
  /** Uniform disk about the requested target, sampled independently per tick. */
  readonly aimErrorRadius: number;
}

interface PointerControl<TView, TAction> extends PointerLimits {
  /** Return null for an action that leaves the pointer alone. */
  readonly target: (action: TAction) => OperationPoint | null;
  readonly at: (action: TAction, position: OperationPoint) => TAction;
  /** Visible slowdown, from stopped (0) to full speed (1). */
  readonly speedScale?: (view: TView) => number;
}

export interface OperationMarginOptions<TState, TView, TAction>
  extends Omit<EpisodeOptions<TState, TAction>, 'episodeCache' | 'policySeed'> {
  readonly seed: number;
  /** Independent of the scenario seed. Paired across all four runs. */
  readonly policySeed: number;
  /** applyAction must advance exactly this much rule time, even for idle and braking. */
  readonly stepMs: number;
  /** For measuring time remaining. The game's terminal rules decide victory and defeat. */
  readonly deadlineMs?: number;
  readonly isTerminal: (state: TState) => boolean;
  readonly won: (state: TState) => boolean;
  readonly failureReason?: (state: TState) => string;
  /** Project a player view or supply the adapter's resampleHidden. Never pass true hidden data. */
  readonly observe: (state: TState, resampleSeed: number) => TView;
  readonly policy: OperationPolicy<TView, TAction>;
  /** Defaults to adapting the original policy to the new position. */
  readonly recoveryPolicy?: OperationPolicy<TView, TAction>;
  /** Defaults to holding still for every tick. */
  readonly bypassPolicy?: OperationPolicy<TView, TAction>;
  readonly idleAction: (view: TView, stepIndex: number) => TAction;
  /** Return a common error on an eligible input, null to defer. Only one changed input is injected. */
  readonly mistake: (view: TView, action: TAction, stepIndex: number) => TAction | null;
  /** Is this delivered action a real opportunity to change course? Exclude forced waits. */
  readonly canAdjust: (view: TView, action: TAction, stepIndex: number) => boolean;
  /** Timing applies to all active controls. Decision noise applies to the normal policy only.
   * In recovery the scripted error replaces random mistakes. Invalid inputs consume a wait tick. */
  readonly humanized?: Omit<HumanizedPolicyOptions<TView, TAction>, 'idleAction' | 'id'>;
  readonly pointer?: PointerControl<TView, TAction>;
  readonly assumptions: string;
  /** Null means uncalibrated. A simulated result is never a measured player win rate. */
  readonly calibrationSource: string | null;
}

export interface OperationStep<TAction> {
  readonly stepIndex: number;
  readonly startMs: number;
  /** Current policy intent before noise. The delivered action may be from an earlier decision. */
  readonly intended: TAction;
  readonly decidedAtStep: number | null;
  readonly kind: 'input' | 'delay' | 'throttle' | 'stale' | 'mistake' | 'recovery' | 'idle';
  readonly action: TAction;
  readonly pointer: {
    readonly from: OperationPoint;
    readonly target: OperationPoint;
    readonly aim: OperationPoint;
    readonly to: OperationPoint;
    readonly maxDistance: number | null;
  } | null;
}

export interface OperationRun<TAction> {
  readonly outcome: RunOutcome;
  readonly anomaly: string | null;
  /** Unsettled and invalid runs are not losses. */
  readonly won: boolean | null;
  readonly elapsedMs: number;
  readonly marginMs: number | null;
  readonly failure: { readonly afterSteps: number; readonly reason: string | null } | null;
  readonly mistakeStep: number | null;
  /** In recovery, excludes pre-error decisions still in the input buffer. */
  readonly firstAdjustment: OperationStep<TAction> | null;
  readonly trajectory: readonly OperationStep<TAction>[];
}

interface OperationChange {
  readonly firstDifferentStep: number | null;
  readonly winChanged: boolean | null;
  readonly marginDeltaMs: number | null;
}

export interface OperationMarginReport<TAction> {
  readonly evidence: 'simulation';
  readonly seed: number;
  readonly policySeed: number;
  readonly stepMs: number;
  readonly deadlineMs: number | null;
  readonly assumptions: string;
  readonly calibrationSource: string | null;
  readonly constraints: {
    readonly delayMs: number;
    readonly minActionIntervalMs: number;
    readonly mistakeRate: number;
    readonly softmaxTemperature: number;
    readonly evalNoiseStdDev: number;
    readonly pointer: PointerLimits | null;
  };
  readonly policies: Readonly<Record<'normal' | 'recovery' | 'bypass', { id: string; cues: readonly string[] }>>;
  readonly ideal: OperationRun<TAction>;
  readonly constrained: OperationRun<TAction>;
  readonly recovery: OperationRun<TAction>;
  readonly bypass: OperationRun<TAction>;
  readonly changes: {
    readonly constrainedVsIdeal: OperationChange;
    readonly recoveryVsConstrained: OperationChange | null;
    readonly bypassVsConstrained: OperationChange;
  };
}

function checkPoint(point: OperationPoint): void {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) throw new RangeError('Invalid pointer coordinates');
}

function movePointer<TView, TAction>(
  control: PointerControl<TView, TAction>, view: TView, from: OperationPoint, target: OperationPoint,
  stepMs: number, policySeed: number, stepIndex: number, ideal: boolean, idle: boolean,
): NonNullable<OperationStep<TAction>['pointer']> {
  checkPoint(target);
  if (ideal) return { from, target, aim: target, to: target, maxDistance: null };
  if (idle) return { from, target, aim: from, to: from, maxDistance: 0 };
  const scale = control.speedScale?.(view) ?? 1;
  if (!(scale >= 0 && scale <= 1)) throw new RangeError('speedScale must be in [0, 1]');
  const maxDistance = control.maxSpeedPerSecond * scale * stepMs / 1000;
  let aim = target;
  if (control.aimErrorRadius > 0) {
    const rng = new Rng(mixSeed(policySeed, 3, stepIndex));
    const radius = control.aimErrorRadius * Math.sqrt(rng.nextU32() / 0x1_0000_0000);
    const angle = rng.nextU32() * 2 * Math.PI / 0x1_0000_0000;
    aim = { x: target.x + radius * Math.cos(angle), y: target.y + radius * Math.sin(angle) };
  }
  const dx = aim.x - from.x;
  const dy = aim.y - from.y;
  const distance = Math.hypot(dx, dy);
  const to = distance <= maxDistance ? aim : {
    x: from.x + dx * maxDistance / distance, y: from.y + dy * maxDistance / distance,
  };
  return { from, target, aim, to, maxDistance };
}

/** Four fresh rule episodes. No player policy, noise hook or intervention receives the live state. */
export function runOperationMargin<TState, TView, TAction>(
  options: OperationMarginOptions<TState, TView, TAction>,
): OperationMarginReport<TAction> {
  const { seed, policySeed, stepMs, deadlineMs, policy, pointer, humanized = {}, idleAction } = options;
  const { delaySteps = 0, minActionIntervalSteps = 1, mistakeRate = 0, isActionValid, ...noise } = humanized;
  const { softmaxTemperature = 0, evalNoiseStdDev = 0 } = noise;
  if (!Number.isFinite(stepMs) || stepMs <= 0 || !Number.isInteger(options.maxStepsPerRun) || options.maxStepsPerRun < 0) {
    throw new RangeError('Expected positive stepMs and non-negative integer maxStepsPerRun');
  }
  if (!Number.isInteger(delaySteps) || !Number.isInteger(minActionIntervalSteps) || minActionIntervalSteps < 1 ||
      mistakeRate > 1 || [delaySteps, mistakeRate, softmaxTemperature, evalNoiseStdDev, deadlineMs ?? 0,
        pointer?.aimErrorRadius ?? 0, pointer?.maxSpeedPerSecond ?? 0].some(n => !Number.isFinite(n) || n < 0)) {
    throw new RangeError('Invalid operation constraints');
  }
  if (!options.assumptions.trim() || options.calibrationSource?.trim() === '') {
    throw new RangeError('Describe the assumptions and give a calibration source or null');
  }
  if (mistakeRate > 0 && !noise.listAlternatives) throw new RangeError('mistakeRate requires listAlternatives');
  if ((softmaxTemperature > 0 || evalNoiseStdDev > 0) && !noise.scoreActions) {
    throw new RangeError('Decision noise requires scoreActions');
  }
  if (pointer) checkPoint(pointer.start);
  const key = noise.actionKey ?? JSON.stringify;
  const recoveryPolicy = options.recoveryPolicy ?? policy;
  const bypassPolicy = options.bypassPolicy ?? { id: 'idle', cues: [], decideAction: idleAction };

  function run(mode: 'ideal' | 'constrained' | 'recovery' | 'bypass'): OperationRun<TAction> {
    const ideal = mode === 'ideal';
    const idle = mode === 'bypass' && !options.bypassPolicy;
    const trajectory: OperationStep<TAction>[] = [];
    const decisions = new Rng(policySeed);
    let position = pointer?.start;
    let mistakeStep: number | null = null;
    let firstAdjustment: OperationStep<TAction> | null = null;
    let intended: TAction;
    const base: BalancePolicy<TView, TAction> = {
      id: mode,
      decideAction(view, step) {
        const active = mode === 'bypass' ? bypassPolicy : mistakeStep === null ? policy : recoveryPolicy;
        const action = active.decideAction(view, step, decisions);
        if (action !== null) intended = action;
        return action;
      },
    };
    // Keep the decision timestamp attached through the existing FIFO and throttle. One scripted
    // mistake replaces random mistakes in recovery. Alternate strategies supply their own choices.
    const normal = ideal || mode === 'bypass' ? base : createHumanizedPolicy(base, {
      ...noise, mistakeRate: mode === 'constrained' ? mistakeRate : 0,
    });
    type Buffered = { action: TAction; decidedAtStep: number | null };
    const timed = createHumanizedPolicy<TView, Buffered>({
      id: mode,
      decideAction(view, step, rng) {
        const strategy = mistakeStep !== null && options.recoveryPolicy ? base : normal;
        const action = strategy.decideAction(view, step, rng);
        return action === null ? null : { action, decidedAtStep: idle ? null : step };
      },
    }, {
      delaySteps: ideal || idle ? 0 : delaySteps,
      minActionIntervalSteps: ideal || idle ? 1 : minActionIntervalSteps,
      idleAction: (view, step) => ({ action: idleAction(view, step), decidedAtStep: null }),
    });
    const episode = runEpisode({ ...options, episodeCache: undefined, policySeed: () => mixSeed(policySeed, 1) }, {
      id: mode,
      decideAction(state, stepIndex, rng) {
        const view = options.observe(state, mixSeed(policySeed, 2, stepIndex));
        const input = timed.decideAction(view, stepIndex, rng);
        if (input === null) return null;
        let { decidedAtStep } = input;
        const recovering = mistakeStep !== null && decidedAtStep !== null && decidedAtStep > mistakeStep;
        let kind: OperationStep<TAction>['kind'] = idle ? 'idle' : decidedAtStep === null
          ? (stepIndex < delaySteps ? 'delay' : 'throttle') : recovering ? 'recovery' : 'input';

        function deliver(action: TAction): Pick<OperationStep<TAction>, 'action' | 'pointer'> {
          const target = pointer?.target(action);
          if (!pointer || !position || !target) return { action, pointer: null };
          const motion = movePointer(pointer, view, position, target, stepMs, policySeed, stepIndex, ideal, decidedAtStep === null);
          return { action: pointer.at(action, motion.to), pointer: motion };
        }
        let delivered = deliver(input.action);
        if (decidedAtStep !== null && isActionValid && !isActionValid(view, delivered.action)) {
          // A stale delayed choice cannot be replaced by a fresh decision without paying its delay.
          decidedAtStep = null;
          kind = 'stale';
          delivered = deliver(idleAction(view, stepIndex));
        }
        if (mode === 'recovery' && kind === 'input' && mistakeStep === null) {
          const alternative = options.mistake(view, input.action, stepIndex);
          if (alternative !== null) {
            const error = deliver(alternative);
            if (key(error.action) !== key(delivered.action) && (!isActionValid || isActionValid(view, error.action))) {
              mistakeStep = stepIndex;
              kind = 'mistake';
              delivered = error;
            }
          }
        }
        if (delivered.pointer) position = delivered.pointer.to;
        const frame = { stepIndex, startMs: stepIndex * stepMs, intended, decidedAtStep, kind, ...delivered };
        trajectory.push(frame);
        if (!firstAdjustment && decidedAtStep !== null && (mode !== 'recovery' || recovering) &&
            options.canAdjust(view, delivered.action, stepIndex)) firstAdjustment = frame;
        return delivered.action;
      },
    }, seed);
    const { outcome, state, stepsExecuted, anomaly } = episode;
    const won = outcome === 'completed' ? options.won(state) : null;
    const elapsedMs = stepsExecuted * stepMs;
    const marginMs = deadlineMs === undefined || won === null ? null : deadlineMs - elapsedMs;
    const failure = won === false ? { afterSteps: stepsExecuted, reason: options.failureReason?.(state) ?? null } : null;
    return { outcome, won, anomaly, elapsedMs, marginMs, failure, mistakeStep, firstAdjustment, trajectory };
  }

  function compare(a: OperationRun<TAction>, b: OperationRun<TAction>): OperationChange {
    const length = Math.min(a.trajectory.length, b.trajectory.length);
    let i = 0;
    while (i < length && key(a.trajectory[i]!.action) === key(b.trajectory[i]!.action)) i++;
    return {
      firstDifferentStep: i < length || a.trajectory.length !== b.trajectory.length ? i : null,
      winChanged: a.won === null || b.won === null ? null : a.won !== b.won,
      marginDeltaMs: a.marginMs === null || b.marginMs === null ? null : b.marginMs - a.marginMs,
    };
  }
  const ideal = run('ideal');
  const constrained = run('constrained');
  const recovery = run('recovery');
  const bypass = run('bypass');
  const describe = ({ id, cues }: OperationPolicy<TView, TAction>) => ({ id, cues });
  return {
    evidence: 'simulation', seed, policySeed, stepMs, deadlineMs: deadlineMs ?? null,
    assumptions: options.assumptions, calibrationSource: options.calibrationSource,
    constraints: {
      delayMs: delaySteps * stepMs, minActionIntervalMs: minActionIntervalSteps * stepMs,
      mistakeRate, softmaxTemperature, evalNoiseStdDev,
      pointer: pointer ? { start: pointer.start, maxSpeedPerSecond: pointer.maxSpeedPerSecond, aimErrorRadius: pointer.aimErrorRadius } : null,
    },
    policies: { normal: describe(policy), recovery: describe(recoveryPolicy), bypass: describe(bypassPolicy) },
    ideal, constrained, recovery, bypass,
    changes: {
      constrainedVsIdeal: compare(ideal, constrained),
      recoveryVsConstrained: recovery.mistakeStep === null ? null : compare(constrained, recovery),
      bypassVsConstrained: compare(constrained, bypass),
    },
  };
}
