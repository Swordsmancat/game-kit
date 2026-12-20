import { isDeepStrictEqual } from 'node:util';
import { describe, expect, it } from 'vitest';
import { Rng } from '@game-kit/core';
import type { PolicyDefinition } from '@game-kit/plugin-dev-console/pure';
import { createCalibrationAdapter } from '../packages/fun-calibration/src/games/balatro/adapter';
import { applyAction, createInitialState, listActions, scoringContext } from '../packages/fun-calibration/src/games/balatro/rules';
import { scorePlay, type ScoringContext } from '../packages/fun-calibration/src/games/balatro/scoring';
import { JOKER_IDS, type BalatroAction, type BalatroState } from '../packages/fun-calibration/src/games/balatro/types';
import { CALIBRATION_VARIANTS, type CalibrationVariant } from '../packages/fun-calibration/src/variants';

const adapter = createCalibrationAdapter();
const policy = (id: string): PolicyDefinition<BalatroState, BalatroAction> =>
  adapter.policies.find((entry) => entry.id === id)!;
const SEEDS = Array.from({ length: 20 }, (_, i) => 1000 + i * 37);

function runOnce(variant: CalibrationVariant, policyId: string, seed: number): BalatroState[] {
  const decide = policy(policyId);
  const rng = new Rng(seed ^ 0x5bd1e995);
  const states = [createInitialState(seed, variant)];
  for (let step = 0; step < 200; step += 1) {
    const state = states[states.length - 1]!;
    if (adapter.isTerminal!(state)) break;
    const action = decide.decideAction(state, step, rng);
    if (!action) break;
    states.push(adapter.applyAction(state, action, { variant }).state);
  }
  return states;
}

function winRate(variant: CalibrationVariant, policyId: string): number {
  const wins = SEEDS.filter((seed) => adapter.isWin!(runOnce(variant, policyId, seed).at(-1)!)).length;
  return wins / SEEDS.length;
}

/** Blind-phase states reached by the heuristic, a few per run. */
function sampleBlindStates(variant: CalibrationVariant, runs: number): BalatroState[] {
  return SEEDS.slice(0, runs).flatMap((seed) =>
    runOnce(variant, 'heuristic-bot', seed).filter((state, i) => state.phase === 'blind' && i % 3 === 0),
  );
}

function playGain(state: BalatroState, action: BalatroAction): number {
  const next = applyAction(state, action).state;
  return next.totalChips - state.totalChips;
}

describe('cal-balatro adapter', () => {
  it('is deterministic for a fixed seed and policy', () => {
    for (const id of ['heuristic-bot', 'random-bot', 'softmax-human']) {
      expect(runOnce('original', id, 77).at(-1)).toEqual(runOnce('original', id, 77).at(-1));
    }
  });

  it('keeps every random-bot state valid and every policy within 200 actions', () => {
    for (const variant of CALIBRATION_VARIANTS) {
      for (const seed of SEEDS.slice(0, 5)) {
        const states = runOnce(variant, 'random-bot', seed);
        for (const state of states) expect(adapter.validateState!(state)).not.toBeNull();
        expect(adapter.isTerminal!(states.at(-1)!)).toBe(true);
      }
      for (const { id } of adapter.policies) expect(adapter.isTerminal!(runOnce(variant, id, SEEDS[0]!).at(-1)!)).toBe(true);
    }
  });

  it('original: heuristic wins most seeds and beats random play', () => {
    const heuristic = winRate('original', 'heuristic-bot');
    expect(heuristic).toBeGreaterThanOrEqual(0.5);
    expect(heuristic).toBeLessThanOrEqual(0.95);
    expect(heuristic).toBeGreaterThan(winRate('original', 'random-bot'));
  });

  it('trivial: random play nearly always wins', () => {
    expect(winRate('trivial', 'random-bot')).toBeGreaterThanOrEqual(0.9);
  });

  it('hopeless: the heuristic almost never wins', () => {
    expect(winRate('hopeless', 'heuristic-bot')).toBeLessThanOrEqual(0.1);
  });

  it('luck: the roll moves a play far more than choosing the best play over the worst', () => {
    let samples = 0;
    for (const state of sampleBlindStates('luck', 8)) {
      const plays = listActions(state)
        .filter((action) => action.kind === 'play')
        .map((action) => ({ action, base: scorePlay(scoringContext(state), action.cards).score }))
        .sort((a, b) => b.base - a.base);
      if (plays.length < 2) continue;
      const best = plays[0]!.action;
      const worst = plays[plays.length - 1]!.action;
      const rolls = Array.from({ length: 24 }, (_, k) => ({ ...state, rngCounter: state.rngCounter + k * 101 }));
      const gains = rolls.map((rolled) => playGain(rolled, best));
      const rollSpread = (Math.max(...gains) - Math.min(...gains)) / state.target;
      // Same roll for both plays: the difference is what the choice alone is worth.
      const choiceEffect = Math.max(...rolls.map((rolled) => playGain(rolled, best) - playGain(rolled, worst))) / state.target;
      expect(rollSpread).toBeGreaterThan(0.5);
      expect(choiceEffect).toBeLessThan(rollSpread / 4);
      samples += 1;
    }
    expect(samples).toBeGreaterThan(10);
    // The same check on `original` shows no roll at all.
    const state = sampleBlindStates('original', 1)[0]!;
    const play = listActions(state).find((action) => action.kind === 'play')!;
    expect(playGain({ ...state, rngCounter: state.rngCounter + 5 }, play)).toBe(playGain(state, play));
  });

  it('dominant: playing the pair scores at least as much as every alternative', () => {
    let checked = 0;
    for (const state of sampleBlindStates('dominant', 8)) {
      const actions = listActions(state);
      const pair = actions.find((action) => action.kind === 'play' && action.decision === 'pair');
      if (!pair) continue;
      const pairGain = playGain(state, pair);
      for (const action of actions) expect(pairGain).toBeGreaterThanOrEqual(action.kind === 'play' ? playGain(state, action) : 0);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(20);
    // In `original` other hands regularly beat the pair.
    const pairLoses = sampleBlindStates('original', 8).some((state) => {
      const actions = listActions(state).filter((action) => action.kind === 'play');
      const pair = actions.find((action) => action.decision === 'pair');
      return pair !== undefined && actions.some((action) => playGain(state, action) > playGain(state, pair));
    });
    expect(pairLoses).toBe(true);
  });

  it('flat: a play is worth the sum of its cards plus the sum of its jokers', () => {
    const rng = new Rng(4242);
    const context = (variant: CalibrationVariant, jokers: readonly (typeof JOKER_IDS)[number][], hand: readonly number[]): ScoringContext => ({
      variant,
      jokers: jokers.map((id) => ({ id, counter: rng.int(40) })),
      discardsLeft: rng.int(4),
      debuffedSuit: rng.int(5) - 1,
      hand,
    });
    let originalBroken = 0;
    for (let trial = 0; trial < 200; trial += 1) {
      const deck = Array.from({ length: 32 }, (_, card) => card);
      for (let i = deck.length - 1; i > 0; i -= 1) {
        const j = rng.int(i + 1);
        [deck[i], deck[j]] = [deck[j]!, deck[i]!];
      }
      const hand = deck.slice(0, 8);
      const cards = hand.slice(0, 1 + rng.int(5));
      const jokers = [...new Set(Array.from({ length: rng.int(6) }, () => rng.pick(JOKER_IDS)))];
      const ctx = context('flat', jokers, hand);
      const empty = { ...ctx, jokers: [] };
      const cardParts = cards.reduce((sum, card) => sum + scorePlay(empty, [card]).score, 0);
      const jokerParts = ctx.jokers.reduce(
        (sum, slot) => sum + scorePlay({ ...empty, jokers: [slot] }, [cards[0]!]).score - scorePlay(empty, [cards[0]!]).score,
        0,
      );
      expect(scorePlay(ctx, cards).score).toBe(cardParts + jokerParts);
      const standard = { ...ctx, variant: 'original' as const };
      const standardEmpty = { ...standard, jokers: [] };
      const standardParts =
        cards.reduce((sum, card) => sum + scorePlay(standardEmpty, [card]).score, 0) +
        standard.jokers.reduce(
          (sum, slot) => sum + scorePlay({ ...standardEmpty, jokers: [slot] }, [cards[0]!]).score - scorePlay(standardEmpty, [cards[0]!]).score,
          0,
        );
      if (scorePlay(standard, cards).score !== standardParts) originalBroken += 1;
    }
    expect(originalBroken).toBeGreaterThan(100);
  });
});

describe('resampleHidden', () => {
  const resample = adapter.resampleHidden!;
  const available = adapter.listAvailableActions!;
  const visible = ({ seed: _seed, drawPile: _drawPile, ...rest }: BalatroState) => rest;

  it('redraws only the draw-pile order and future randomness', () => {
    let redrawn = 0;
    for (const variant of CALIBRATION_VARIANTS) {
      const params = { variant };
      for (const seed of SEEDS.slice(0, 3)) {
        const decide = policy('heuristic-bot');
        const rng = new Rng(seed ^ 0x5bd1e995);
        let state = createInitialState(seed, variant);
        for (let step = 0; step < 200 && !adapter.isTerminal!(state); step += 1) {
          const snapshot = structuredClone(state);
          const a = resample(state, 11);
          expect(resample({ ...state, drawPile: [...state.drawPile].reverse() }, 11)).toEqual(a);
          expect(state).toEqual(snapshot);
          expect(visible(a)).toEqual(visible(state));
          expect([...a.drawPile].sort((x, y) => x - y)).toEqual([...state.drawPile].sort((x, y) => x - y));
          expect(available(a, params)).toEqual(available(state, params));
          expect(adapter.validateState!(a)).not.toBeNull();
          const action = decide.decideAction(state, step, rng);
          if (!action) break;
          const b = resample(state, 12);
          if (!isDeepStrictEqual(visible(adapter.applyAction(a, action, params).state), visible(adapter.applyAction(b, action, params).state))) {
            redrawn += 1;
          }
          state = adapter.applyAction(state, action, params).state;
        }
      }
    }
    expect(redrawn).toBeGreaterThan(0);
  });
});
