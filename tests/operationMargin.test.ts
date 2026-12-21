import { describe, expect, it } from 'vitest';
import { runOperationMargin, type OperationMarginOptions, type OperationPoint } from '@game-kit/sim-tools';

interface View {
  tick: number;
  cursor: OperationPoint;
}
interface State extends View {
  hidden: number;
}
type Action = OperationPoint | 'wait';
type Options = OperationMarginOptions<State, View, Action>;
const gate = { x: 18, y: 24 };
const origin = { x: 0, y: 0 };
const arrived = ({ cursor }: View) => cursor.x === gate.x && cursor.y === gate.y;

// The gate closes after a fixed number of ticks. Entering on the final tick still succeeds.
function crossing(ticks: number): Options {
  return {
    seed: 7, policySeed: 319, stepMs: 100, deadlineMs: ticks * 100, maxStepsPerRun: ticks,
    createInitialState: seed => ({ cursor: origin, tick: 0, hidden: seed }),
    applyAction: (state, action) => ({ ...state, cursor: action === 'wait' ? state.cursor : action, tick: state.tick + 1 }),
    isTerminal: state => arrived(state) || state.tick >= ticks,
    won: arrived,
    failureReason: state => `gate shut at ${state.cursor.x},${state.cursor.y}`,
    observe: ({ tick, cursor }) => ({ tick, cursor }),
    policy: { id: 'cross', cues: ['visible gate'], decideAction: () => gate },
    idleAction: () => 'wait',
    mistake: () => ({ x: -gate.x, y: -gate.y }),
    canAdjust: (_, action) => action !== 'wait',
    humanized: { delaySteps: 1, minActionIntervalSteps: 2 },
    pointer: {
      start: origin, maxSpeedPerSecond: 100, aimErrorRadius: 0,
      target: action => action === 'wait' ? null : action,
      at: (_, position) => position,
      speedScale: view => view.tick === 3 ? 0.5 : 1,
    },
    assumptions: '100 units/s, half speed on the brake strip, one tick reaction time',
    calibrationSource: null,
  };
}

describe('operation margin from paired rule episodes', () => {
  it('charges delay, throttling, diagonal travel and braking against the actual gate timer', () => {
    const report = runOperationMargin(crossing(6));
    expect(report.ideal).toMatchObject({ won: true, elapsedMs: 100, marginMs: 500 });
    expect(report.constraints).toMatchObject({ delayMs: 100, minActionIntervalMs: 200 });
    expect(report.constrained).toMatchObject({
      won: false, elapsedMs: 600, marginMs: 0,
      failure: { afterSteps: 6, reason: 'gate shut at 15,20' },
      firstAdjustment: { stepIndex: 1, startMs: 100, decidedAtStep: 0, action: { x: 6, y: 8 } },
    });
    expect(report.constrained.trajectory.map(step => [step.kind, step.action])).toEqual([
      ['delay', 'wait'], ['input', { x: 6, y: 8 }], ['throttle', 'wait'],
      ['input', { x: 9, y: 12 }], ['throttle', 'wait'], ['input', { x: 15, y: 20 }],
    ]);
    expect(report.changes.constrainedVsIdeal).toEqual({ firstDifferentStep: 0, winChanged: true, marginDeltaMs: -500 });
    expect(report.calibrationSource).toBeNull();
    expect(runOperationMargin(crossing(8)).constrained).toMatchObject({ won: true, elapsedMs: 800, marginMs: 0 });
  });

  it('exposes a win without touching the controls and preserves alternative solutions', () => {
    const options = crossing(5);
    const idleWin = runOperationMargin({ ...options, won: state => arrived(state) || state.cursor.x === 0 });
    expect(idleWin.bypass).toMatchObject({ won: true, elapsedMs: 500, firstAdjustment: null });
    expect(idleWin.bypass.trajectory.map(step => step.action)).toEqual(Array(5).fill('wait'));
    expect(idleWin.constrained.won).toBe(false);
    expect(idleWin.changes.bypassVsConstrained.winChanged).toBe(true);
    const alternate = runOperationMargin({
      ...options,
      bypassPolicy: { id: 'side-exit', cues: ['side door'], decideAction: () => ({ x: -5, y: 0 }) },
      won: state => arrived(state) || state.cursor.x === -5,
    });
    expect(alternate.policies.bypass.cues).toEqual(['side door']);
    expect(alternate.bypass.won).toBe(true);
    expect(alternate.changes.bypassVsConstrained.firstDifferentStep).toBe(1);
  });

  it('injects exactly one delivered mistake and charges recovery, including already queued actions', () => {
    const options = crossing(12);
    const report = runOperationMargin({
      ...options,
      recoveryPolicy: { id: 'realign', cues: ['cursor', 'gate'], decideAction: () => gate },
    });
    expect(report.recovery.trajectory.filter(step => step.kind === 'mistake').map(step => step.action))
      .toEqual([{ x: -6, y: -8 }]);
    expect(report.recovery.trajectory[3]).toMatchObject({ kind: 'input', decidedAtStep: 1 });
    expect(report.recovery.firstAdjustment).toMatchObject({ kind: 'recovery', decidedAtStep: 3, startMs: 500 });
    expect(report.recovery).toMatchObject({ won: true, mistakeStep: 1, elapsedMs: 1200, marginMs: 0 });
    expect(report.changes.recoveryVsConstrained).toEqual({ winChanged: false, firstDifferentStep: 1, marginDeltaMs: -400 });
    expect(runOperationMargin(crossing(8)).changes.recoveryVsConstrained?.winChanged).toBe(true);
    // Changing a far target along the same ray makes no change after limiting speed.
    const noError = runOperationMargin({ ...crossing(2), mistake: () => ({ x: 36, y: 48 }) });
    expect(noError.recovery.mistakeStep).toBeNull();
    expect(noError.changes.recoveryVsConstrained).toBeNull();
  });

  it('replays bounded aiming errors with independent policy and hidden resampling streams', () => {
    const options = crossing(9);
    const trial: OperationMarginOptions<State, View & { sample: number }, Action> = {
      ...options,
      observe: ({ tick, cursor }, sample) => ({ tick, cursor, sample }),
      policy: {
        id: 'aim', cues: ['sampled future'],
        decideAction: (view, _, rng) => {
          expect(view).not.toHaveProperty('hidden');
          return { x: view.sample % 30, y: rng.int(30) };
        },
      },
      pointer: { ...options.pointer!, aimErrorRadius: 2 },
      humanized: {
        mistakeRate: 1, listAlternatives: view => {
          expect(view).not.toHaveProperty('hidden');
          return [gate];
        },
        perturbAction: (action, view) => {
          expect(view).not.toHaveProperty('hidden');
          return action === 'wait' ? action : { ...action, x: action.x + 1 };
        },
      },
      mistake: view => { expect(view).not.toHaveProperty('hidden'); return 'wait'; },
      canAdjust: view => { expect(view).not.toHaveProperty('hidden'); return true; },
      idleAction: view => { expect(view).not.toHaveProperty('hidden'); return 'wait'; },
    };
    const report = runOperationMargin(trial);
    expect(runOperationMargin(trial)).toEqual(report);
    expect(runOperationMargin({ ...trial, seed: 99 }).constrained).toEqual(report.constrained);
    expect(report.constrained.trajectory[0]!.intended).toEqual(report.ideal.trajectory[0]!.intended);
    for (const step of report.constrained.trajectory) {
      const { target, from, aim, to, maxDistance } = step.pointer!;
      expect(target).toEqual({ x: 19, y: 24 });
      const error = Math.hypot(aim.x - target.x, aim.y - target.y);
      expect(error).toBeGreaterThan(0);
      expect(error).toBeLessThanOrEqual(2);
      expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeLessThanOrEqual(maxDistance! + 1e-10);
      expect(step.action).toEqual(to);
    }
  });

  it('keeps a scored policy on the visible view without overriding a deliberate bypass or correction', () => {
    const options = crossing(4);
    const report = runOperationMargin({
      ...options, pointer: undefined,
      humanized: {
        softmaxTemperature: 0.5, evalNoiseStdDev: 1,
        scoreActions: view => {
          expect(view).not.toHaveProperty('hidden');
          return [{ action: { x: 8, y: 0 }, score: 1 }];
        },
      },
      recoveryPolicy: { id: 'retry', cues: ['gate'], decideAction: () => gate },
    });
    expect(report.constrained.won).toBe(false);
    expect(report.recovery.trajectory.map(step => step.action)).toEqual([{ x: -18, y: -24 }, gate]);
    expect(report.recovery.won).toBe(true);
    expect(report.bypass.trajectory.map(step => step.action)).toEqual(Array(4).fill('wait'));
  });

  it('rejects timing and noise claims that cannot be simulated', () => {
    const options = crossing(4);
    expect(() => runOperationMargin({ ...options, stepMs: 0 })).toThrow(/stepMs/);
    expect(() => runOperationMargin({ ...options, humanized: { mistakeRate: 0.1 } })).toThrow(/listAlternatives/);
    expect(() => runOperationMargin({ ...options, pointer: { ...options.pointer!, maxSpeedPerSecond: -1 } })).toThrow(RangeError);
    expect(() => runOperationMargin({ ...options, calibrationSource: ' ' })).toThrow(/calibration/);
  });
  it('does not turn a stale input into an instant reaction, or an unfinished episode into a loss', () => {
    const report = runOperationMargin({
      ...crossing(8), maxStepsPerRun: 3,
      humanized: { delaySteps: 1, isActionValid: view => view.tick !== 1 },
    });
    expect(report.constrained.trajectory.map(step => step.kind)).toEqual(['delay', 'stale', 'input']);
    expect(report.constrained).toMatchObject({ outcome: 'timed_out', won: null, marginMs: null, failure: null });
    expect(report.changes.constrainedVsIdeal.winChanged).toBeNull();
    const invalid = runOperationMargin({ ...crossing(3), detectAnomaly: state => state.tick === 1 ? 'bad tick' : null });
    expect(invalid.ideal).toMatchObject({ outcome: 'invalid', anomaly: 'bad tick', won: null });
    expect(invalid.changes.constrainedVsIdeal.winChanged).toBeNull();
  });
});
