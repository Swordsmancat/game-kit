import { describe, expect, it } from 'vitest';
import { compareRoutes } from '../scripts/content-verification/paired-routes.mjs';

function route(seed, time = 8, name = 'direct') {
  return { name, seed, decisions: [
    { level: 'start', time: 2, points: 3, choice: 'left', slot: 0, inputs: [{ target: null, blocks: 1 }] },
    { level: 'end', time, points: 9, choice: 'right', slot: 1,
      inputs: [{ target: 0, blocks: 3, before: { tick: 120 } }, { target: 7, blocks: 1 }] },
  ] };
}

function interrupted(old) {
  return { name: old.name, seed: old.seed, decisions: [old.decisions[0]],
    stop: { reason: 'timeout', level: 'end', time: 6, points: 4, inputs: [{ target: null, blocks: 3 }] } };
}

describe('paired route evidence', () => {
  it('pairs by name and seed across reorderings and requires actual evidence for a no-op', () => {
    const baseline = [route(1), route(2, 9), route(1, 10, 'alternate')];
    const report = compareRoutes({ baseline, candidate: structuredClone(baseline).reverse(), replay: structuredClone });
    expect(report.summary).toMatchObject({ status: 'unchanged', noOp: true, total: 3,
      fixed: { completePairs: 3 }, adaptive: { completePairs: 3 } });
    expect(report.routes[1].adaptive).toMatchObject({ firstDifference: null, delta: { time: 0, points: 0 } });
    expect(JSON.stringify(report)).not.toContain('"inputs"');
    expect(compareRoutes({ baseline: [], candidate: [], replay: structuredClone }).summary)
      .toMatchObject({ noOp: false, status: 'missing' });
  });

  it('preserves the first changed measurement, input, actual target and selection separately', () => {
    const old = route(1), current = route(1, 8 + 1 / 60);
    current.decisions[0].points++;
    const last = current.decisions[1];
    last.inputs[0].before.tick++;
    last.inputs[1].target = null;
    last.slot = 0;
    const { adaptive, fixed } = compareRoutes({ baseline: [old], candidate: [current], replay: structuredClone }).routes[0];
    expect(fixed.status).toBe('unchanged');
    expect(adaptive.firstDifference).toMatchObject({ kind: 'stage', level: 'start', previous: { points: 3 }, current: { points: 4 } });
    expect(adaptive.stages[0].delta.points).toBe(1);
    expect(adaptive.delta.time).toBeCloseTo(1 / 60, 10);
    expect(adaptive.firstInput).toMatchObject({ level: 'end', index: 0, current: { before: { tick: 121 } } });
    expect(adaptive.firstTarget).toMatchObject({ level: 'end', index: 1, previous: { target: 7 }, current: { target: null } });
    expect(adaptive.firstSlot).toEqual({ level: 'end', previous: 1, current: 0 });
    expect(adaptive.firstChoice.current).toEqual({ choice: 'right', slot: 0 });
    expect(adaptive.delta).not.toHaveProperty('slot');
  });

  it('reports a changed choice in the same replayed slot, and input-only drift with unchanged final stats', () => {
    const old = route(1), current = route(1);
    current.decisions[1].inputs.pop();
    const report = compareRoutes({ baseline: [old], candidate: [current], replay(previous) {
      const result = structuredClone(previous);
      result.decisions[0].choice = 'right';
      return result;
    } });
    const { fixed, adaptive } = report.routes[0];
    expect(fixed.firstChoice).toEqual({ level: 'start', previous: { slot: 0, choice: 'left' }, current: { slot: 0, choice: 'right' } });
    expect(fixed.firstSlot).toBeNull();
    expect(adaptive.firstInput).toMatchObject({ level: 'end', index: 1, previous: { target: 7 }, current: null });
    expect(adaptive.firstTarget).toBeNull();
    expect(report.summary.noOp).toBe(false);
  });

  it('retains target drift in an unfinished stage and counts opposite directions without dropping interruptions', () => {
    const baseline = [route(1), route(2), route(3), interrupted(route(4))];
    const candidate = [route(1, 7), route(2, 9), interrupted(route(3)), route(4)];
    const { summary, routes } = compareRoutes({ baseline, candidate, replay: interrupted });
    expect(routes[0].fixed).toMatchObject({ completed: false, status: 'stopped', delta: null,
      stop: { reason: 'timeout', time: 6, points: 4 }, firstTarget: { index: 0, previous: { target: 0 }, current: { target: null } } });
    expect(routes[0].fixed.stages[1]).toMatchObject({ current: null, delta: null });
    expect(routes[3].baseline.completed).toBe(false);
    expect(routes[3].adaptive).toMatchObject({ completed: true, status: 'stopped', delta: null });
    expect(summary.fixed.counts.stopped).toBe(4);
    expect(summary.adaptive).toMatchObject({ completePairs: 2, counts: { stopped: 2 },
      directions: { time: { increase: 1, decrease: 1, unavailable: 2, divergent: true } } });
    expect(summary.routes[2].adaptive).toMatchObject({ timeDelta: null, reason: 'timeout' });
    expect(JSON.stringify(summary)).not.toContain('"stages"');
  });

  it('keeps unmatched seeds, rejects incompatible stages and never replays ambiguous or absent inputs', () => {
    const incomplete = route(3);
    delete incomplete.decisions[0].inputs;
    const short = route(4);
    short.decisions.pop();
    const replayed = [];
    const { routes, summary } = compareRoutes({ baseline: [route(1), route(2), route(2), incomplete, route(4)],
      candidate: [route(5), short], replay(old) { replayed.push(old.seed); return route(old.seed + 1); } });
    expect(replayed).toEqual([1, 4]);
    expect(routes.map(r => r.adaptive.reason)).toEqual(['missing-route', 'duplicate-route', 'missing-inputs', 'stage-mismatch', 'missing-route']);
    expect(routes[0].fixed.reason).toBe('route-mismatch');
    expect(routes.at(-1)).toMatchObject({ seed: 5, adaptive: { status: 'missing', completed: true } });
    expect(summary).toMatchObject({ status: 'incompatible', noOp: false, total: 5 });
  });

  it('propagates a broken rule instead of counting it as a stopped route', () => {
    expect(() => compareRoutes({ baseline: [route(1)], candidate: [route(1)],
      replay() { throw new Error('bad settlement'); } })).toThrow('bad settlement');
  });
});
