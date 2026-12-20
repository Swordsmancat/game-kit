import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Rng, createMemoryStorage } from '@game-kit/core';
import { loadBuiltinGameAdapters } from '@game-kit/game-cli';
import { buildDefaultValues } from '@game-kit/plugin-tuning/pure';
import { measureRecovery } from '../experiments/generation/recovery';

const registry = loadBuiltinGameAdapters();
const protocol = JSON.parse(readFileSync(new URL('../experiments/generation/protocol.json', import.meta.url), 'utf8')) as {
  briefs: { id: string }[];
  maxStepsPerRun: number;
};

describe('one changed decision', () => {
  // One glyph in each column. Either print order succeeds, a wasted beat loses.
  const press = registry.find(a => a.id === 'press-v1')!;
  const finish = (beatsLeft: number) => ({
    ...press,
    scenarios: [{ ...press.scenarios[0]!, createInitialState: () => ({
      columns: { left: { remaining: '水', red: '' }, right: { remaining: '火', red: '' } },
      rack: { 山: '山水', 水: '水', 火: '火' }, lastRun: 0, beatsLeft, beatLimit: 18,
    }) }],
  });
  const trial = { seeds: [8], maxStepsPerRun: 2 };

  it('distinguishes a recoverable swap from a lost beat or an immediate loss', () => {
    const result = measureRecovery(finish(2), trial);
    expect(result).toMatchObject({ evaluated: 1, decisions: 2, recovered: 1, branches: 4, immediateLosses: 2, rate: 0.25 });
    expect(result.example?.checkpoint).toMatchObject({ status: 'expired', beatsLeft: 0 });
  });

  it('does not count a lost control as a failed recovery or a truncated one as a loss', () => {
    expect(measureRecovery(finish(1), trial)).toMatchObject({ wins: 0, evaluated: 0, rate: null });
    expect(() => measureRecovery(finish(2), { ...trial, maxStepsPerRun: 1 })).toThrow(/timed_out/);
  });
});

describe.each(protocol.briefs)('$id public information and replays', ({ id }) => {
  const adapter = registry.find(a => a.id === `${id}-v1`)!;
  const params = buildDefaultValues(adapter.parameters);
  const start = (seed: number) => adapter.scenarios[0]!.createInitialState(seed, params, createMemoryStorage());
  const list = (state: unknown) => adapter.listAvailableActions!(state, params).availableActions;

  it('redraws only hidden information and never reveals future draws through previews', () => {
    const rng = new Rng(934);
    let state = start(1729);
    for (let i = 0; i < protocol.maxStepsPerRun && !adapter.isTerminal!(state); i++) {
      const before = structuredClone(state);
      const sample = adapter.resampleHidden!(state, 123 + i);
      const redrawn = adapter.resampleHidden!(adapter.resampleHidden!(state, 735), 123 + i);
      expect(redrawn).toEqual(sample);
      expect(adapter.summarizeState(sample)).toEqual(adapter.summarizeState(state));
      const choices = list(state);
      expect(list(sample)).toEqual(choices);
      const action = rng.pick(choices).action as { kind: string };
      const preview = adapter.previewAction!(state, action, params);
      expect(preview?.legal).toBe(true);
      expect(adapter.previewAction!(sample, action, params)).toEqual(preview);
      const next = adapter.applyAction(state, action, params).state;
      expect(state).toEqual(before);
      state = next;
    }
    expect(adapter.isTerminal!(state)).toBe(true);
    expect(list(state)).toEqual([]);
  });

  it('can replay public actions chosen on a resampled world to exactly the same terminal state', () => {
    for (const seed of [0, 0xffff_ffff]) {
      const rng = new Rng(27);
      let state = start(seed);
      const actions: { readonly kind: string }[] = [];
      const policy = adapter.policies.find(p => p.id === 'heuristic')!;
      while (!adapter.isTerminal!(state) && actions.length < protocol.maxStepsPerRun) {
        const move = policy.decideAction(adapter.resampleHidden!(state, rng.nextU32()), actions.length, rng)!;
        expect(list(state).map(entry => entry.action)).toContainEqual(move);
        actions.push(move);
        state = adapter.applyAction(state, move, params).state;
      }
      expect(adapter.isTerminal!(state)).toBe(true);
      expect(adapter.detectAnomaly!(state, actions.length)).toBeNull();
      const replayed = actions.reduce<unknown>((s, a) => adapter.applyAction(s, a, params).state, start(seed));
      expect(replayed).toEqual(state);
    }
  });
});
