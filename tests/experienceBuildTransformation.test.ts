import { describe, expect, it } from 'vitest';
import { analyzeBuildTransformation, type BuildTransformationPair } from '@game-kit/sim-tools';

const pair = (before: BuildTransformationPair['before'], after: BuildTransformationPair['after']): BuildTransformationPair => ({
  seed: 7, controlId: 'control', before, after,
});

const action = (actionId: string, value: number, available = true) => ({ actionId, value, available });

it('reports increased value, reversal, availability, unchanged control, and new actions', () => {
  const report = analyzeBuildTransformation({ pairs: [pair(
    [action('harvest', 2), action('risk', 4), action('stable', 3), action('unlock', 0, false)],
    [action('harvest', 5), action('risk', -4), action('stable', 3), action('unlock', 1, true), action('dash', 2)],
  )] });

  expect(report.status).toBe('pass');
  expect(report.newActions.map((entry) => entry.actionId)).toEqual(['dash']);
  expect(report.actions.find((entry) => entry.actionId === 'harvest')?.categories).toContain('old_action_value_increased');
  expect(report.actions.find((entry) => entry.actionId === 'risk')?.categories).toEqual([
    'old_action_value_decreased', 'old_action_value_reversed',
  ]);
  expect(report.actions.find((entry) => entry.actionId === 'unlock')?.categories).toContain('action_became_available');
  expect(report.actions.find((entry) => entry.actionId === 'stable')?.categories).toEqual(['unchanged_action']);
});

describe('coverage boundaries', () => {
  it('keeps missing pairs uncovered and missing values separate from zero', () => {
    const report = analyzeBuildTransformation({ pairs: [
      pair(undefined, [action('new', 0)]),
      pair([action('zero', 0), { actionId: 'missing', available: true }], [action('zero', 0), { actionId: 'missing', available: true }]),
    ] });
    expect(report.status).toBe('warn');
    expect(report.uncoveredPairs).toBe(2);
    expect(report.actions.find((entry) => entry.actionId === 'zero')?.delta).toBe(0);
    expect(report.findings.map(f => f.actionId)).toEqual(['zero']);
    expect(report.actions.find((entry) => entry.actionId === 'missing')?.beforeValue).toBeNull();
  });

  it('separates availability from cost changes, including absent cells and invalid numbers', () => {
    expect(analyzeBuildTransformation({ pairs: [pair([action('hold', 5)], [action('hold', -2, false)])] }).findings
      .map(f => f.category)).toEqual(['action_became_unavailable']);
    for (const after of [[], [action('hold', Infinity)], [action('hold', NaN)]]) {
      expect(analyzeBuildTransformation({ pairs: [pair([action('hold', 5)], after)] }).status).toBe('uncovered');
    }
  });
  it('marks duplicate action observations as uncovered instead of guessing a pair', () => {
    const report = analyzeBuildTransformation({ pairs: [pair(
      [action('dup', 1), action('dup', 2)], [action('dup', 3)],
    )] });
    expect(report.status).toBe('uncovered');
    expect(report.comparablePairs).toBe(0);
    expect(report.uncoveredPairs).toBe(1);
  });
});
