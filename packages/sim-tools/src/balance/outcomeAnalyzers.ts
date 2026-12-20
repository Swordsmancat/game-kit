/**
 * Pure outcome analyzers, calibrated against hit-game mini cores and their deliberately broken
 * variants (`packages/fun-calibration`). Both are convention-free: they rank policies by result
 * instead of trusting policy order or ids.
 * - `analyzeChallenge`: the best policy can win, and typical play does not always win
 *   (outcome uncertainty; catches "can't win" and "can't lose").
 * - `analyzeAgency`: the result depends on how you play rather than on the seed
 *   (attributable failure; catches "luck decides").
 * ZERO DOM / ZERO Node I/O.
 */
import { runEpisode, type EpisodeResult } from './episode';
import type { BalanceRunOptions } from './types';

interface CollectedOutcomes {
  readonly byPolicy: readonly { readonly policyId: string; readonly values: readonly number[] }[];
  /** Runs that hit the step cap or stopped early: their result is unknown, so they are left out. */
  readonly unfinishedRuns: number;
}

/** One value per completed episode, grouped by policy in policy order. */
function collectOutcomes<TState, TAction>(
  options: BalanceRunOptions<TState, TAction>,
  extract: (episode: EpisodeResult<TState, TAction>) => number | null,
): CollectedOutcomes {
  let unfinishedRuns = 0;
  const byPolicy = options.policies.map((policy) => {
    const values: number[] = [];
    for (const seed of options.seeds) {
      const episode = runEpisode(options, policy, seed);
      if (episode.outcome === 'timed_out' || episode.outcome === 'early_stopped') unfinishedRuns += 1;
      if (episode.outcome !== 'completed') continue;
      const value = extract(episode);
      if (value !== null && Number.isFinite(value)) values.push(value);
    }
    return { policyId: policy.id, values };
  }).filter((o) => o.values.length > 0);
  return { byPolicy, unfinishedRuns };
}

const unfinishedNote = (n: number): string => (n > 0 ? ` ${n} unfinished run(s) excluded; raise maxStepsPerRun if runs are cut off.` : '');

const mean = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0) / values.length;

function median(sortedAsc: readonly number[]): number {
  const mid = sortedAsc.length >> 1;
  return sortedAsc.length % 2 === 1 ? sortedAsc[mid]! : (sortedAsc[mid - 1]! + sortedAsc[mid]!) / 2;
}

/** Median over the typical-play policies that finished runs, or over every policy when none did. */
function typicalMedian(values: Readonly<Record<string, number>>, typical: readonly string[] | undefined): number {
  const ids = Object.keys(values);
  const pool = typical ? ids.filter((id) => typical.includes(id)) : ids;
  return median((pool.length > 0 ? pool : ids).map((id) => values[id]!).sort((a, b) => a - b));
}

interface TypicalPlayOption {
  /**
   * Policies whose results define typical play (the median). Default: all. Leave expert players
   * such as audit's search player out, so they can only raise the best result.
   */
  readonly typicalPolicies?: readonly string[];
}

export type ChallengeClassification = 'healthy' | 'hopeless' | 'trivial' | 'uncovered';

export interface ChallengeReport {
  readonly status: 'pass' | 'warn' | 'uncovered';
  readonly classification: ChallengeClassification;
  readonly winRates: Readonly<Record<string, number>>;
  readonly bestPolicy: string | null;
  readonly bestWinRate: number | null;
  readonly medianWinRate: number | null;
  readonly minBestWinRate: number;
  readonly maxMedianWinRate: number;
  readonly unfinishedRuns: number;
  readonly summary: string;
}

/**
 * Win-rate band across policies over completed runs. `hopeless`: even the best policy rarely
 * wins. `trivial`: the median policy (typical play) almost always wins.
 */
export function analyzeChallenge<TState, TAction>(
  options: BalanceRunOptions<TState, TAction> & TypicalPlayOption & {
    readonly isWin: (finalState: TState) => boolean;
    readonly minBestWinRate?: number;
    readonly maxMedianWinRate?: number;
  },
): ChallengeReport {
  const minBestWinRate = options.minBestWinRate ?? 0.15;
  const maxMedianWinRate = options.maxMedianWinRate ?? 0.85;
  const { byPolicy: outcomes, unfinishedRuns } = collectOutcomes(options, (ep) => (options.isWin(ep.state) ? 1 : 0));
  const base = { minBestWinRate, maxMedianWinRate, unfinishedRuns };
  if (outcomes.length === 0) {
    return {
      ...base, status: 'uncovered', classification: 'uncovered', winRates: {}, bestPolicy: null,
      bestWinRate: null, medianWinRate: null, summary: `No completed runs to measure win rates.${unfinishedNote(unfinishedRuns)}`,
    };
  }

  const winRates: Record<string, number> = Object.create(null);
  let bestPolicy = outcomes[0]!.policyId;
  for (const o of outcomes) {
    winRates[o.policyId] = mean(o.values);
    if (winRates[o.policyId]! > winRates[bestPolicy]!) bestPolicy = o.policyId;
  }
  const bestWinRate = winRates[bestPolicy]!;
  const medianWinRate = typicalMedian(winRates, options.typicalPolicies);
  const classification: ChallengeClassification =
    bestWinRate < minBestWinRate ? 'hopeless' : medianWinRate > maxMedianWinRate ? 'trivial' : 'healthy';
  const pct = (v: number): string => `${(v * 100).toFixed(0)}%`;
  const summary =
    classification === 'hopeless'
      ? `Best measured win rate is ${pct(bestWinRate)} ("${bestPolicy}", below ${pct(minBestWinRate)}). Check difficulty and policy coverage.`
      : classification === 'trivial'
        ? `Typical play wins ${pct(medianWinRate)} (median policy, above ${pct(maxMedianWinRate)}). Check for insufficient challenge.`
        : `Win rates span best ${pct(bestWinRate)} ("${bestPolicy}") to median ${pct(medianWinRate)}.`;
  return {
    ...base,
    status: classification === 'healthy' ? 'pass' : 'warn',
    classification,
    winRates,
    bestPolicy,
    bestWinRate,
    medianWinRate,
    summary: summary + unfinishedNote(unfinishedRuns),
  };
}

export interface AgencyReport {
  readonly status: 'pass' | 'warn' | 'uncovered';
  readonly outcome: string;
  readonly policyMeans: Readonly<Record<string, number>>;
  readonly bestPolicy: string | null;
  readonly medianMean: number | null;
  readonly pooledStdDev: number | null;
  /** (best policy mean − median policy mean) / pooled within-policy std dev. */
  readonly effect: number | null;
  readonly minEffect: number;
  readonly unfinishedRuns: number;
  readonly summary: string;
}

/**
 * How far the best policy's results stand out from typical play, measured in units of the
 * seed-to-seed spread inside each policy, over completed runs. Low values mean the seed, not the
 * play, decides.
 */
export function analyzeAgency<TState, TAction>(
  options: BalanceRunOptions<TState, TAction> & TypicalPlayOption & {
    /** Label of the outcome being measured (e.g. `win` or a metric id). */
    readonly outcome: string;
    readonly extractOutcome: (episode: EpisodeResult<TState, TAction>) => number | null;
    readonly higherIsBetter?: boolean;
    /**
     * Default 0.5σ sits between luck-decides variants (≤ 0.22) and faithful originals (≥ 1.08)
     * in calibration.
     */
    readonly minEffect?: number;
  },
): AgencyReport {
  const minEffect = options.minEffect ?? 0.5;
  const direction = options.higherIsBetter === false ? -1 : 1;
  const { byPolicy: outcomes, unfinishedRuns } = collectOutcomes(options, options.extractOutcome);
  const base = { outcome: options.outcome, minEffect, unfinishedRuns };
  if (outcomes.length < 2) {
    return {
      ...base, status: 'uncovered', policyMeans: {}, bestPolicy: null, medianMean: null, pooledStdDev: null,
      effect: null,
      summary: `Need completed-run ${options.outcome} observations for at least two policies.${unfinishedNote(unfinishedRuns)}`,
    };
  }

  const policyMeans: Record<string, number> = Object.create(null);
  let bestPolicy = outcomes[0]!.policyId;
  let varianceSum = 0;
  for (const o of outcomes) {
    const m = mean(o.values);
    policyMeans[o.policyId] = m;
    varianceSum += o.values.reduce((acc, v) => acc + (v - m) * (v - m), 0) / o.values.length;
    if (direction * (m - policyMeans[bestPolicy]!) > 0) bestPolicy = o.policyId;
  }
  const medianMean = typicalMedian(policyMeans, options.typicalPolicies);
  const pooledStdDev = Math.sqrt(varianceSum / outcomes.length);
  const gap = direction * (policyMeans[bestPolicy]! - medianMean);
  const effect = gap <= 1e-12 ? 0 : gap / Math.max(pooledStdDev, 1e-9);
  const warn = effect < minEffect;
  return {
    ...base,
    status: warn ? 'warn' : 'pass',
    policyMeans,
    bestPolicy,
    medianMean,
    pooledStdDev,
    effect,
    summary:
      (warn
        ? `Results barely depend on play: best policy "${bestPolicy}" beats typical play by ${effect.toFixed(2)}σ on ${options.outcome} (< ${minEffect}σ); the seed decides.`
        : `Play decides: best policy "${bestPolicy}" beats typical play by ${effect.toFixed(2)}σ on ${options.outcome}.`) +
      unfinishedNote(unfinishedRuns),
  };
}
