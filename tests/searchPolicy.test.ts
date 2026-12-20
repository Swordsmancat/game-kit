import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { mixSeed, Rng } from '@game-kit/core';
import { createGameCliDispatcher } from '@game-kit/game-cli';
import type { GameAdapter } from '@game-kit/plugin-dev-console/pure';
import { blindToHidden, createRolloutSearchPolicy, runEpisode, type BalancePolicy } from '@game-kit/sim-tools';

// Coin guessing: the coin under the cup is hidden, so no fair player beats chance.
interface CoinState {
  readonly seed: number;
  readonly round: number;
  readonly coin: number;
  readonly correct: number;
}
interface Guess {
  readonly kind: 'guess';
  readonly value: number;
}
const ROUNDS = 8;
const coinAt = (seed: number, round: number): number => new Rng(mixSeed(seed, round)).int(2);
const coinStart = (seed: number): CoinState => ({ seed, round: 0, coin: coinAt(seed, 0), correct: 0 });
const coinApply = (s: CoinState, a: Guess): CoinState => ({
  seed: s.seed,
  round: s.round + 1,
  coin: coinAt(s.seed, s.round + 1),
  correct: s.correct + (a.value === s.coin ? 1 : 0),
});
const coinDone = (s: CoinState): boolean => s.round >= ROUNDS;
const coinWon = (s: CoinState): boolean => s.correct >= 6;
const coinResample = (s: CoinState, seed: number): CoinState => {
  const hiddenSeed = mixSeed(seed, 0x9e37);
  return { ...s, seed: hiddenSeed, coin: coinAt(hiddenSeed, s.round) };
};
const guesses: readonly Guess[] = [{ kind: 'guess', value: 0 }, { kind: 'guess', value: 1 }];
const peek: BalancePolicy<CoinState, Guess> = {
  id: 'peek',
  decideAction: (s) => (coinDone(s) ? null : { kind: 'guess', value: s.coin }),
};
const coinEpisodes = { maxStepsPerRun: ROUNDS, createInitialState: coinStart, applyAction: coinApply, isTerminal: coinDone };
const SEEDS = Array.from({ length: 60 }, (_, i) => 7 + i * 131);
const correctRate = (policy: BalancePolicy<CoinState, Guess>): number =>
  SEEDS.reduce((sum, seed) => sum + runEpisode(coinEpisodes, policy, seed).state.correct, 0) / (SEEDS.length * ROUNDS);

// Cliff walk: always jumping lands in the pit at 4; stepping once first reaches the goal.
interface CliffState {
  readonly pos: number;
  readonly dead: boolean;
}
interface Move {
  readonly kind: 'step' | 'jump';
}
const PIT = 4;
const GOAL = 7;
const cliffApply = (s: CliffState, a: Move): CliffState => {
  const pos = s.pos + (a.kind === 'jump' ? 2 : 1);
  return { pos, dead: pos === PIT };
};
const cliffDone = (s: CliffState): boolean => s.dead || s.pos >= GOAL;
const alwaysJump: BalancePolicy<CliffState, Move> = { id: 'jump', decideAction: (s) => (cliffDone(s) ? null : { kind: 'jump' }) };
const cliffSearch = (budget?: number) =>
  createRolloutSearchPolicy<CliffState, Move>({
    listActions: () => [{ kind: 'step' }, { kind: 'jump' }],
    applyAction: cliffApply,
    isTerminal: cliffDone,
    resampleHidden: (s) => s,
    basePolicy: alwaysJump,
    evaluate: (s) => (s.pos >= GOAL && !s.dead ? 1 : 0),
    stepLimit: 10,
    maxRolloutStepsPerRun: budget,
  });
const cliffEpisodes = {
  maxStepsPerRun: 10,
  createInitialState: (): CliffState => ({ pos: 0, dead: false }),
  applyAction: cliffApply,
  isTerminal: cliffDone,
};

describe('players that only see what a player can see', () => {
  it('a bot that reads the hidden coin guesses at chance once blinded, and so does search built on it', () => {
    expect(correctRate(peek)).toBe(1);
    const blinded = correctRate(blindToHidden(peek, coinResample));
    const search = correctRate(
      createRolloutSearchPolicy<CoinState, Guess>({
        listActions: () => guesses,
        applyAction: coinApply,
        isTerminal: coinDone,
        resampleHidden: coinResample,
        basePolicy: peek,
        evaluate: (s) => (coinWon(s) ? 1 : 0),
        stepLimit: ROUNDS,
      }),
    );
    for (const rate of [blinded, search]) {
      expect(rate).toBeGreaterThan(0.35);
      expect(rate).toBeLessThan(0.65);
    }
  });

  it('search fixes a base policy blunder its rollouts reveal, and falls back to the base once its budget is spent', () => {
    expect(runEpisode(cliffEpisodes, alwaysJump, 1).state.dead).toBe(true);
    const searched = runEpisode(cliffEpisodes, cliffSearch(), 1).state;
    expect(searched).toEqual({ pos: GOAL, dead: false });
    expect(runEpisode(cliffEpisodes, cliffSearch(0), 1).state.dead).toBe(true);
  });

  it('counts the first transition and discards interrupted comparisons without spending the next run’s budget', () => {
    let simulated = 0;
    const policy = createRolloutSearchPolicy<CliffState, Move>({
      listActions: () => [{ kind: 'step' }, { kind: 'jump' }],
      applyAction: (state, action) => { simulated++; return cliffApply(state, action); },
      isTerminal: cliffDone, resampleHidden: (state) => state, basePolicy: alwaysJump,
      evaluate: (state) => Number(!state.dead), stepLimit: 10, maxRolloutStepsPerRun: 9,
    });
    for (const seed of [1, 2]) {
      simulated = 0;
      expect(runEpisode(cliffEpisodes, policy, seed).state.dead).toBe(true);
      expect(simulated).toBe(9);
    }
  });
});

function coinAdapter(withResample: boolean): GameAdapter<CoinState, Guess> {
  return {
    id: withResample ? 'coin' : 'coin-open',
    title: 'Coin guess',
    gameVersion: '1',
    contentVersion: '1',
    modes: ['headless'],
    defaultScenario: 'standard',
    scenarios: [{ id: 'standard', description: 'Guess the hidden coin 8 times', origin: 'gameplay', defaultSeed: 1, createInitialState: coinStart }],
    actions: [{ kind: 'guess', description: 'Guess 0 or 1', example: { kind: 'guess', value: 0 } }],
    parameters: { version: '1', parameters: [] },
    policies: [
      { ...peek, description: 'Reads the hidden coin' },
      { id: 'zero', description: 'Always guesses 0', decideAction: (s) => (coinDone(s) ? null : { kind: 'guess', value: 0 }) },
    ],
    metrics: [{ id: 'correct', description: 'Correct guesses', higherIsBetter: true, extract: (s) => s.correct }],
    applyAction: (s, a) => ({ state: coinApply(s, a), events: [] }),
    summarizeState: (s) => ({ round: s.round, correct: s.correct }),
    extractCheckpoint: (s) => s.correct,
    isTerminal: coinDone,
    isWin: coinWon,
    listAvailableActions: () => ({ availableActions: guesses.map((g) => ({ kind: g.kind, action: { ...g } })), blockedActions: [] }),
    ...(withResample ? { resampleHidden: coinResample } : {}),
  };
}

interface AuditData {
  readonly gateStatuses: Readonly<Record<string, string>>;
  readonly strict?: { readonly failingGates: readonly string[] };
  readonly gates: { readonly challenge: { readonly winRates: Readonly<Record<string, number>> } };
}

describe('audit with hidden information', () => {
  const dispatcher = createGameCliDispatcher({ adapters: [] });
  dispatcher.manager.registerAdapter(coinAdapter(true));
  dispatcher.manager.registerAdapter(coinAdapter(false));
  const audit = (game: string, strict?: boolean) =>
    dispatcher.dispatch({
      command: 'audit',
      strict,
      experiment: { game, policies: ['peek', 'zero'], metrics: ['correct'], seeds: SEEDS, maxStepsPerRun: ROUNDS },
    });

  it('blinds authored bots, so peeking cannot make a coin-flip game look skill-based', () => {
    const data = audit('coin').data as AuditData;
    expect(data.gates.challenge.winRates.peek).toBeLessThan(0.5);
    expect(data.gateStatuses.agency).toBe('warn');
    expect(data.gateStatuses.expertPlay).toBe('pass');
  });

  it('marks games without resampleHidden uncovered, and strict mode fails on it', () => {
    const lenient = audit('coin-open');
    expect((lenient.data as AuditData).gates.challenge.winRates.peek).toBe(1);
    expect((lenient.data as AuditData).gateStatuses.expertPlay).toBe('uncovered');

    const strict = audit('coin-open', true);
    expect(strict.ok).toBe(false);
    expect((strict.data as AuditData).strict?.failingGates).toContain('expertPlay');
    expect(strict.error?.message).toContain('expertPlay');
  });

  it('rejects disabled or unmeasured search in strict mode without claiming an improvement', () => {
    const off = dispatcher.dispatch({ command: 'audit', game: 'coin', strict: true, searchBudget: 0 });
    expect(off.ok).toBe(false);
    expect(off.data).toMatchObject({ gateStatuses: { expertPlay: 'uncovered' } });
    const short = dispatcher.dispatch({ command: 'audit', strict: true, experiment: {
      game: 'coin', policies: ['peek', 'zero'], metrics: ['correct'], seeds: [7, 9], maxStepsPerRun: 1,
    } });
    expect(short.ok).toBe(false);
    expect(short.data).toMatchObject({ gates: { expertPlay: {
      status: 'uncovered', pairedRuns: 0, searchMean: null, baseMean: null, improvedSeeds: [],
    } } });
  });

  it('searches a game with only legal moves and no authored bots, and fails closed without simulation', () => {
    const cli = createGameCliDispatcher({ adapters: [] });
    cli.manager.registerAdapter({ ...coinAdapter(true), policies: [] });
    const searched = cli.dispatch({ command: 'audit', game: 'coin' });
    expect(searched.data).toMatchObject({ gates: { expertPlay: { status: 'pass', pairedRuns: 5 } } });
    cli.manager.registerAdapter({ ...coinAdapter(false), policies: [], metrics: [] });
    const unmeasured = cli.dispatch({ command: 'audit', game: 'coin-open', strict: true });
    expect(unmeasured.ok).toBe(false);
    expect((unmeasured.data as AuditData).strict?.failingGates).toContain('expertPlay');
  });

  it('writes the audit report to the artifact directory', () => {
    const dir = mkdtempSync(join(tmpdir(), 'audit-report-'));
    try {
      const res = dispatcher.dispatch({ command: 'audit', game: 'coin', artifactDir: dir, strict: true });
      expect(res.ok).toBe(false);
      const reportPath = res.artifacts?.auditReport;
      expect(reportPath && existsSync(reportPath)).toBe(true);
      const report = JSON.parse(readFileSync(reportPath!, 'utf8')) as AuditData & { readonly ok: boolean };
      expect(report).toMatchObject({ source: 'sim', ok: false, requestId: res.requestId });
      expect(report.gateStatuses).toEqual((res.data as AuditData).gateStatuses);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
