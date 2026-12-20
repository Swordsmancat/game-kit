/**
 * Pure "do interactions actually happen in play?" analyzer, calibrated by
 * `packages/fun-calibration`: share of the judged policy's runs in which the adapter-declared
 * synergy hook fires at least once. A game whose rules never combine (every option adds its
 * own fixed value) gives a skilled player nothing new to discover.
 * The signal is only as honest as the adapter's `synergyTriggered` hook.
 * ZERO DOM / ZERO Node I/O.
 */
import { runEpisode } from './episode';
import type { BalanceRunOptions } from './types';

export interface SynergyPresenceReport {
  readonly status: 'pass' | 'warn' | 'uncovered';
  readonly policy: string;
  readonly runs: number;
  readonly triggeredRuns: number;
  readonly triggeredRatio: number | null;
  readonly minTriggeredRatio: number;
  readonly summary: string;
}

export function analyzeSynergyPresence<TState, TAction>(
  options: BalanceRunOptions<TState, TAction> & {
    /** Policy whose runs are judged, normally the best-performing one. */
    readonly policy: string;
    readonly isSynergyTriggered: (state: TState, stepIndex: number, history: readonly TState[]) => boolean;
    readonly minTriggeredRatio?: number;
  },
): SynergyPresenceReport {
  const minTriggeredRatio = options.minTriggeredRatio ?? 0.5;
  const policy = options.policies.find((p) => p.id === options.policy);
  let runs = 0;
  let triggeredRuns = 0;
  for (const seed of policy ? options.seeds : []) {
    const episode = runEpisode(options, policy!, seed);
    if (episode.outcome === 'invalid' || episode.history.length === 0) continue;
    runs += 1;
    if (episode.history.some((state, i) => options.isSynergyTriggered(state, i, episode.history))) triggeredRuns += 1;
  }
  const base = { policy: options.policy, runs, triggeredRuns, minTriggeredRatio };
  if (runs === 0) {
    return { ...base, status: 'uncovered', triggeredRatio: null, summary: `No valid runs for "${options.policy}".` };
  }
  const triggeredRatio = triggeredRuns / runs;
  const warn = triggeredRatio < minTriggeredRatio;
  return {
    ...base,
    status: warn ? 'warn' : 'pass',
    triggeredRatio,
    summary: warn
      ? `Interactions fire in only ${triggeredRuns}/${runs} runs of "${options.policy}" (< ${(minTriggeredRatio * 100).toFixed(0)}%): options add up instead of combining.`
      : `Interactions fire in ${triggeredRuns}/${runs} runs of "${options.policy}".`,
  };
}
