/**
 * V2 advisory-only ceiling balance diagnostics (ZERO DOM / ZERO Node I/O):
 * - `analyzeStratifiedSynergyLift`: stratum-weighted co-occurrence lift (removes survivor bias)
 * - `analyzeCounterfactualAblation`: fixed-seed single-tag ablation (true causal impact)
 * - `analyzeFirstSynergyTiming`: P25 / P50 / P90 progress timing of first cross-system synergy
 * - `analyzeBurstConcentration`: Top-10% turn share & peak-to-mean ratio (setup->payoff waves)
 * - `analyzeDroughtTail`: P90 / P95 max consecutive bad-luck streak length
 * - `analyzeBreakpointSensitivity`: discrete threshold cliff detector on parameter sweeps
 *
 * Invariant: ALL reports are `advisoryOnly: true` and MUST NEVER become hard auto-rejection gates.
 */
import { runEpisode } from './episode';
import { summarizeBalanceValues } from './statistics';
import type { BalanceParamValue, BalanceRunOptions, ParameterSweepReport } from './types';

function percentileSorted(sorted: readonly number[], p: number): number | null {
  if (sorted.length === 0) return null;
  const clamped = Math.max(0, Math.min(1, p));
  const idx = (sorted.length - 1) * clamped;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo]!;
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (idx - lo);
}

export interface StratifiedSynergyEntry {
  readonly pair: readonly [string, string];
  readonly strataEvaluated: number;
  readonly totalCoOccurrences: number;
  readonly weightedLiftWinRate: number;
  readonly weightedLiftScore: number | null;
}

export interface StratifiedSynergyReport {
  readonly advisoryOnly: true;
  readonly totalRuns: number;
  readonly strataCount: number;
  readonly pairs: readonly StratifiedSynergyEntry[];
  readonly summary: string;
}

export interface AnalyzeStratifiedSynergyOptions<TState, TAction> extends BalanceRunOptions<TState, TAction> {
  readonly extractTags: (finalState: TState, history: readonly TState[]) => readonly string[];
  /** Groups runs by equal survival progress or spend tier to eliminate survivor bias. */
  readonly extractStratum: (finalState: TState, history: readonly TState[]) => string;
  readonly extractScore?: (finalState: TState) => number | null;
  readonly isWin?: (finalState: TState) => boolean;
  readonly minStratumCoOccurrences?: number;
}

/**
 * Computes co-occurrence synergy lift within matched progress/cost strata and averages
 * weighted by stratum co-occurrence count, removing late-game survivor confounding.
 */
export function analyzeStratifiedSynergyLift<TState, TAction>(
  options: AnalyzeStratifiedSynergyOptions<TState, TAction>,
): StratifiedSynergyReport {
  const minCo = Math.max(1, Math.floor(options.minStratumCoOccurrences ?? 2));
  interface Rec {
    readonly stratum: string;
    readonly tags: ReadonlySet<string>;
    readonly win: boolean;
    readonly score: number | null;
  }
  const byStratum = new Map<string, Rec[]>();
  const allTags = new Set<string>();
  let totalRuns = 0;

  for (const policy of options.policies) {
    for (const seed of options.seeds) {
      const ep = runEpisode(options, policy, seed, options.baseOverrides);
      if (ep.outcome === 'invalid') continue;
      totalRuns += 1;
      const stratum = options.extractStratum(ep.state, ep.history) || 'default';
      const tags = new Set<string>();
      for (const t of options.extractTags(ep.state, ep.history)) {
        if (t && t.trim()) {
          tags.add(t);
          allTags.add(t);
        }
      }
      const score = options.extractScore ? options.extractScore(ep.state) : null;
      const win = options.isWin ? options.isWin(ep.state) : ep.outcome === 'completed';
      let bucket = byStratum.get(stratum);
      if (!bucket) {
        bucket = [];
        byStratum.set(stratum, bucket);
      }
      bucket.push({ stratum, tags, win, score: score !== null && Number.isFinite(score) ? score : null });
    }
  }

  const sortedTags = [...allTags].sort();
  const pairs: StratifiedSynergyEntry[] = [];

  for (let i = 0; i < sortedTags.length; i += 1) {
    const a = sortedTags[i]!;
    for (let j = i + 1; j < sortedTags.length; j += 1) {
      const b = sortedTags[j]!;
      let strataEval = 0;
      let totalCo = 0;
      let weightedWinNum = 0;
      let weightedScoreNum = 0;
      let scoreWeightDen = 0;

      for (const recs of byStratum.values()) {
        let aCount = 0;
        let aWins = 0;
        const aScores: number[] = [];
        let bCount = 0;
        let bWins = 0;
        const bScores: number[] = [];
        let abCount = 0;
        let abWins = 0;
        const abScores: number[] = [];

        for (const r of recs) {
          const hasA = r.tags.has(a);
          const hasB = r.tags.has(b);
          if (hasA) {
            aCount += 1;
            if (r.win) aWins += 1;
            if (r.score !== null) aScores.push(r.score);
          }
          if (hasB) {
            bCount += 1;
            if (r.win) bWins += 1;
            if (r.score !== null) bScores.push(r.score);
          }
          if (hasA && hasB) {
            abCount += 1;
            if (r.win) abWins += 1;
            if (r.score !== null) abScores.push(r.score);
          }
        }
        if (abCount < minCo || aCount === 0 || bCount === 0) continue;
        strataEval += 1;
        totalCo += abCount;
        const liftW = abWins / abCount - Math.max(aWins / aCount, bWins / bCount);
        weightedWinNum += liftW * abCount;
        if (abScores.length > 0 && aScores.length > 0 && bScores.length > 0) {
          const meanAB = summarizeBalanceValues(abScores).mean!;
          const bestSingle = Math.max(summarizeBalanceValues(aScores).mean!, summarizeBalanceValues(bScores).mean!);
          weightedScoreNum += (meanAB - bestSingle) * abCount;
          scoreWeightDen += abCount;
        }
      }

      if (strataEval > 0) {
        pairs.push({
          pair: [a, b],
          strataEvaluated: strataEval,
          totalCoOccurrences: totalCo,
          weightedLiftWinRate: weightedWinNum / totalCo,
          weightedLiftScore: scoreWeightDen > 0 ? weightedScoreNum / scoreWeightDen : null,
        });
      }
    }
  }

  pairs.sort((x, y) => (y.weightedLiftScore ?? y.weightedLiftWinRate) - (x.weightedLiftScore ?? x.weightedLiftWinRate));
  return {
    advisoryOnly: true,
    totalRuns,
    strataCount: byStratum.size,
    pairs,
    summary:
      totalRuns === 0
        ? 'No valid episodes for stratified synergy diagnostics.'
        : `Evaluated ${pairs.length} pairs across ${byStratum.size} matched strata (${totalRuns} runs).`,
  };
}

export interface AblationTagEntry {
  readonly tag: string;
  readonly pairedRuns: number;
  readonly baselineScoreMean: number | null;
  readonly ablatedScoreMean: number | null;
  readonly causalScoreDelta: number | null;
  readonly causalWinRateDelta: number;
}

export interface CounterfactualAblationReport {
  readonly advisoryOnly: true;
  readonly tags: readonly AblationTagEntry[];
  readonly summary: string;
}

/**
 * Paired fixed-seed counterfactual ablation: measures exact causal contribution of each tag
 * by re-running the same seeds/policies with that tag suppressed via `suppressTagOverrides`.
 */
export function analyzeCounterfactualAblation<TState, TAction>(
  options: BalanceRunOptions<TState, TAction> & {
    readonly targetTags: readonly string[];
    readonly suppressTagOverrides: (
      base: Readonly<Record<string, BalanceParamValue>>,
      tag: string,
    ) => Readonly<Record<string, BalanceParamValue>>;
    readonly extractScore?: (finalState: TState) => number | null;
    readonly isWin?: (finalState: TState) => boolean;
  },
): CounterfactualAblationReport {
  const base = options.baseOverrides ?? {};
  const baselineByKey = new Map<string, { readonly win: boolean; readonly score: number | null }>();

  for (const policy of options.policies) {
    for (const seed of options.seeds) {
      const ep = runEpisode(options, policy, seed, base);
      if (ep.outcome === 'invalid') continue;
      const score = options.extractScore ? options.extractScore(ep.state) : null;
      const win = options.isWin ? options.isWin(ep.state) : ep.outcome === 'completed';
      baselineByKey.set(`${policy.id}:${seed}`, {
        win,
        score: score !== null && Number.isFinite(score) ? score : null,
      });
    }
  }

  const tags: AblationTagEntry[] = [];
  for (const tag of options.targetTags) {
    const ablatedOverrides = options.suppressTagOverrides(base, tag);
    let paired = 0;
    let baseWins = 0;
    let ablatedWins = 0;
    const baseScores: number[] = [];
    const ablatedScores: number[] = [];

    for (const policy of options.policies) {
      for (const seed of options.seeds) {
        const ref = baselineByKey.get(`${policy.id}:${seed}`);
        if (!ref) continue;
        const ep = runEpisode(options, policy, seed, ablatedOverrides);
        if (ep.outcome === 'invalid') continue;
        paired += 1;
        if (ref.win) baseWins += 1;
        const abWin = options.isWin ? options.isWin(ep.state) : ep.outcome === 'completed';
        if (abWin) ablatedWins += 1;
        const abScore = options.extractScore ? options.extractScore(ep.state) : null;
        if (ref.score !== null && abScore !== null && Number.isFinite(abScore)) {
          baseScores.push(ref.score);
          ablatedScores.push(abScore);
        }
      }
    }

    const baseMean = baseScores.length > 0 ? summarizeBalanceValues(baseScores).mean : null;
    const abMean = ablatedScores.length > 0 ? summarizeBalanceValues(ablatedScores).mean : null;
    tags.push({
      tag,
      pairedRuns: paired,
      baselineScoreMean: baseMean,
      ablatedScoreMean: abMean,
      causalScoreDelta: baseMean !== null && abMean !== null ? baseMean - abMean : null,
      causalWinRateDelta: paired > 0 ? (baseWins - ablatedWins) / paired : 0,
    });
  }

  tags.sort((a, b) => (b.causalScoreDelta ?? b.causalWinRateDelta) - (a.causalScoreDelta ?? a.causalWinRateDelta));
  return {
    advisoryOnly: true,
    tags,
    summary: `Ran counterfactual ablation for ${tags.length} tag(s) over ${baselineByKey.size} baseline seed-policy pairs.`,
  };
}

export interface FirstSynergyTimingReport {
  readonly advisoryOnly: true;
  readonly totalRuns: number;
  readonly triggeredRuns: number;
  readonly triggeredRatio: number | null;
  readonly p25Progress: number | null;
  readonly p50Progress: number | null;
  readonly p90Progress: number | null;
  readonly summary: string;
}

export function analyzeFirstSynergyTiming<TState, TAction>(
  options: BalanceRunOptions<TState, TAction> & {
    readonly isSynergyTriggered: (state: TState, stepIndex: number, history: readonly TState[]) => boolean;
  },
): FirstSynergyTimingReport {
  const firstProgress: number[] = [];
  let totalRuns = 0;

  for (const policy of options.policies) {
    for (const seed of options.seeds) {
      const ep = runEpisode(options, policy, seed, options.baseOverrides);
      if (ep.outcome === 'invalid' || ep.history.length === 0) continue;
      totalRuns += 1;
      const denom = Math.max(1, ep.history.length - 1);
      for (let i = 0; i < ep.history.length; i += 1) {
        if (options.isSynergyTriggered(ep.history[i]!, i, ep.history)) {
          firstProgress.push(i / denom);
          break;
        }
      }
    }
  }

  firstProgress.sort((a, b) => a - b);
  const triggeredRuns = firstProgress.length;
  const triggeredRatio = totalRuns > 0 ? triggeredRuns / totalRuns : null;
  const p25Progress = percentileSorted(firstProgress, 0.25);
  const p50Progress = percentileSorted(firstProgress, 0.5);
  const p90Progress = percentileSorted(firstProgress, 0.9);
  const summary =
    totalRuns === 0
      ? 'No valid runs for first-synergy timing.'
      : triggeredRuns === 0
        ? `0/${totalRuns} runs triggered a cross-system synergy.`
        : `${triggeredRuns}/${totalRuns} runs triggered synergy (median progress ${(p50Progress! * 100).toFixed(1)}%, P90 ${(p90Progress! * 100).toFixed(1)}%).`;

  return { advisoryOnly: true, totalRuns, triggeredRuns, triggeredRatio, p25Progress, p50Progress, p90Progress, summary };
}

export interface BurstConcentrationReport {
  readonly advisoryOnly: true;
  readonly totalRuns: number;
  readonly meanTop10Share: number | null;
  readonly meanPeakToMeanRatio: number | null;
  readonly summary: string;
}

export function analyzeBurstConcentration<TState, TAction>(
  options: BalanceRunOptions<TState, TAction> & {
    readonly extractBurstValue: (state: TState, stepIndex: number, history: readonly TState[]) => number | null;
  },
): BurstConcentrationReport {
  const topShares: number[] = [];
  const peakRatios: number[] = [];

  for (const policy of options.policies) {
    for (const seed of options.seeds) {
      const ep = runEpisode(options, policy, seed, options.baseOverrides);
      if (ep.outcome === 'invalid' || ep.history.length === 0) continue;
      const vals: number[] = [];
      for (let i = 0; i < ep.history.length; i += 1) {
        const v = options.extractBurstValue(ep.history[i]!, i, ep.history);
        if (v !== null && Number.isFinite(v) && v >= 0) vals.push(v);
      }
      const total = vals.reduce((acc, v) => acc + v, 0);
      if (vals.length === 0 || total <= 1e-9) continue;
      const sorted = [...vals].sort((a, b) => b - a);
      const topK = Math.max(1, Math.ceil(sorted.length * 0.1));
      const topSum = sorted.slice(0, topK).reduce((acc, v) => acc + v, 0);
      const mean = total / vals.length;
      topShares.push(topSum / total);
      peakRatios.push(sorted[0]! / mean);
    }
  }

  const meanTop10Share = topShares.length > 0 ? summarizeBalanceValues(topShares).mean : null;
  const meanPeakToMeanRatio = peakRatios.length > 0 ? summarizeBalanceValues(peakRatios).mean : null;
  return {
    advisoryOnly: true,
    totalRuns: topShares.length,
    meanTop10Share,
    meanPeakToMeanRatio,
    summary:
      topShares.length === 0
        ? 'No burst samples collected.'
        : `Top-10% turn share ${(meanTop10Share! * 100).toFixed(1)}%, peak-to-mean ratio ${meanPeakToMeanRatio!.toFixed(2)}x across ${topShares.length} runs.`,
  };
}

export interface DroughtTailReport {
  readonly advisoryOnly: true;
  readonly totalRuns: number;
  readonly meanMaxStreak: number | null;
  readonly p90MaxStreak: number | null;
  readonly p95MaxStreak: number | null;
  readonly worstStreak: number | null;
  readonly summary: string;
}

export function analyzeDroughtTail<TState, TAction>(
  options: BalanceRunOptions<TState, TAction> & {
    readonly isDroughtMiss: (state: TState, stepIndex: number, history: readonly TState[]) => boolean;
  },
): DroughtTailReport {
  const maxStreaks: number[] = [];
  for (const policy of options.policies) {
    for (const seed of options.seeds) {
      const ep = runEpisode(options, policy, seed, options.baseOverrides);
      if (ep.outcome === 'invalid' || ep.history.length === 0) continue;
      let cur = 0;
      let best = 0;
      for (let i = 0; i < ep.history.length; i += 1) {
        if (options.isDroughtMiss(ep.history[i]!, i, ep.history)) {
          cur += 1;
          if (cur > best) best = cur;
        } else {
          cur = 0;
        }
      }
      maxStreaks.push(best);
    }
  }

  maxStreaks.sort((a, b) => a - b);
  const meanMaxStreak = maxStreaks.length > 0 ? summarizeBalanceValues(maxStreaks).mean : null;
  const p90MaxStreak = percentileSorted(maxStreaks, 0.9);
  const p95MaxStreak = percentileSorted(maxStreaks, 0.95);
  const worstStreak = maxStreaks.length > 0 ? maxStreaks[maxStreaks.length - 1]! : null;
  return {
    advisoryOnly: true,
    totalRuns: maxStreaks.length,
    meanMaxStreak,
    p90MaxStreak,
    p95MaxStreak,
    worstStreak,
    summary:
      maxStreaks.length === 0
        ? 'No valid runs for drought tail diagnostics.'
        : `Bad-luck drought tail across ${maxStreaks.length} runs: mean=${meanMaxStreak!.toFixed(2)}, P90=${p90MaxStreak!.toFixed(1)}, P95=${p95MaxStreak!.toFixed(1)}, worst=${worstStreak}.`,
  };
}

export interface BreakpointStep {
  readonly fromValue: BalanceParamValue;
  readonly toValue: BalanceParamValue;
  readonly metricDelta: number;
  readonly slopePerUnit: number | null;
  readonly isCliff: boolean;
}

export interface BreakpointSensitivityReport {
  readonly advisoryOnly: true;
  readonly param: string;
  readonly metric: string;
  readonly steps: readonly BreakpointStep[];
  readonly cliffs: readonly BreakpointStep[];
  readonly summary: string;
}

/** Detects discrete integer threshold cliffs (e.g. 3-hit vs 4-hit kill breakpoints) from a sweep report. */
export function analyzeBreakpointSensitivity<TAction, TCheckpoint>(
  sweep: ParameterSweepReport<TAction, TCheckpoint>,
  metric: string,
  cliffMultiplier = 2.0,
): BreakpointSensitivityReport {
  const points = sweep.candidates
    .map((cand, idx) => ({
      value: sweep.values[idx] ?? cand.overrides[sweep.param]!,
      mean: cand.overallMetrics[metric]?.stats.mean ?? null,
    }))
    .filter((pt): pt is { readonly value: BalanceParamValue; readonly mean: number } => pt.mean !== null);

  const rawSteps: Array<{
    fromValue: BalanceParamValue;
    toValue: BalanceParamValue;
    metricDelta: number;
    slopePerUnit: number | null;
  }> = [];

  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1]!;
    const cur = points[i]!;
    const metricDelta = cur.mean - prev.mean;
    const slopePerUnit =
      typeof prev.value === 'number' && typeof cur.value === 'number' && Math.abs(cur.value - prev.value) > 1e-9
        ? metricDelta / (cur.value - prev.value)
        : null;
    rawSteps.push({ fromValue: prev.value, toValue: cur.value, metricDelta, slopePerUnit });
  }

  const absMagnitudes = rawSteps.map((s) => Math.abs(s.slopePerUnit ?? s.metricDelta));
  const avgMag = absMagnitudes.length > 0 ? absMagnitudes.reduce((a, b) => a + b, 0) / absMagnitudes.length : 0;
  const threshold = Math.max(1e-6, avgMag * Math.max(1.1, cliffMultiplier));

  const steps: BreakpointStep[] = rawSteps.map((s) => ({
    ...s,
    isCliff: Math.abs(s.slopePerUnit ?? s.metricDelta) >= threshold,
  }));
  const cliffs = steps.filter((s) => s.isCliff);

  return {
    advisoryOnly: true,
    param: sweep.param,
    metric,
    steps,
    cliffs,
    summary:
      steps.length === 0
        ? `Insufficient covered sweep points for breakpoint detection on ${sweep.param}.`
        : `Detected ${cliffs.length} threshold cliff(s) across ${steps.length} step(s) on ${sweep.param} -> ${metric}.`,
  };
}
