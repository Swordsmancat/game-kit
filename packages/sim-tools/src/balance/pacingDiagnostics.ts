/**
 * Pure ceiling diagnostics for pacing, synergy co-occurrence lift, and stratified archetype envelopes.
 * ZERO DOM / ZERO Node I/O.
 *
 * Advisory-only by invariant: these diagnostics produce structured reports for human review
 * and MUST NEVER be turned into hard pass/fail auto-rejection gates (prevents Goodhart / reward hacking).
 */
import { runEpisode } from './episode';
import { summarizeBalanceValues } from './statistics';
import type { BalanceRunOptions } from './types';

export interface PacingBucketSummary {
  readonly bucketIndex: number;
  readonly progressRange: readonly [number, number];
  readonly sampleCount: number;
  readonly pressureMean: number | null;
  readonly pressureStdDev: number | null;
  readonly outputMean: number | null;
  readonly outputStdDev: number | null;
  readonly pressureDeltaFromPrev: number | null;
  readonly outputDeltaFromPrev: number | null;
}

export interface PolicyPacingSummary {
  readonly policyId: string;
  readonly runs: number;
  readonly buckets: readonly PacingBucketSummary[];
  readonly pressureRange: number | null;
  readonly outputRange: number | null;
  readonly flatlineDetected: boolean;
  readonly lateCliffDetected: boolean;
}

export interface PacingCurveReport {
  readonly advisoryOnly: true;
  readonly bucketCount: number;
  readonly totalRuns: number;
  readonly buckets: readonly PacingBucketSummary[];
  readonly byPolicy: Readonly<Record<string, PolicyPacingSummary>>;
  readonly flatlineDetected: boolean;
  readonly lateCliffDetected: boolean;
  readonly summary: string;
}

export interface AnalyzePacingCurveOptions<TState, TAction> extends BalanceRunOptions<TState, TAction> {
  readonly extractPressure: (state: TState, stepIndex: number) => number | null;
  readonly extractOutput: (state: TState, stepIndex: number) => number | null;
  /** Number of normalized progress buckets (default 5: 0-20% .. 80-100%). */
  readonly bucketCount?: number;
  /** Minimum pressure swing across buckets before flagging flatline (default 0.05). */
  readonly flatlineThreshold?: number;
}

function computeStdDev(values: readonly number[], mean: number | null): number | null {
  if (values.length === 0 || mean === null) return null;
  let sumSq = 0;
  for (const v of values) {
    const d = v - mean;
    sumSq += d * d;
  }
  return Math.sqrt(sumSq / values.length);
}

function buildBuckets(
  bucketCount: number,
  pressureSamples: readonly number[][],
  outputSamples: readonly number[][],
): readonly PacingBucketSummary[] {
  const out: PacingBucketSummary[] = [];
  let prevPressure: number | null = null;
  let prevOutput: number | null = null;
  for (let b = 0; b < bucketCount; b += 1) {
    const pVals = pressureSamples[b]!;
    const oVals = outputSamples[b]!;
    const pSummary = pVals.length > 0 ? summarizeBalanceValues(pVals) : null;
    const oSummary = oVals.length > 0 ? summarizeBalanceValues(oVals) : null;
    const pressureMean = pSummary ? pSummary.mean : null;
    const outputMean = oSummary ? oSummary.mean : null;
    out.push({
      bucketIndex: b,
      progressRange: [b / bucketCount, (b + 1) / bucketCount],
      sampleCount: Math.max(pVals.length, oVals.length),
      pressureMean,
      pressureStdDev: computeStdDev(pVals, pressureMean),
      outputMean,
      outputStdDev: computeStdDev(oVals, outputMean),
      pressureDeltaFromPrev: pressureMean !== null && prevPressure !== null ? pressureMean - prevPressure : null,
      outputDeltaFromPrev: outputMean !== null && prevOutput !== null ? outputMean - prevOutput : null,
    });
    if (pressureMean !== null) prevPressure = pressureMean;
    if (outputMean !== null) prevOutput = outputMean;
  }
  return out;
}

function summarizePacingShape(
  buckets: readonly PacingBucketSummary[],
  flatlineThreshold: number,
): { pressureRange: number | null; outputRange: number | null; flatlineDetected: boolean; lateCliffDetected: boolean } {
  const pMeans = buckets.map((b) => b.pressureMean).filter((v): v is number => v !== null);
  const oMeans = buckets.map((b) => b.outputMean).filter((v): v is number => v !== null);
  const pressureRange = pMeans.length >= 2 ? Math.max(...pMeans) - Math.min(...pMeans) : null;
  const outputRange = oMeans.length >= 2 ? Math.max(...oMeans) - Math.min(...oMeans) : null;
  const flatlineDetected = pressureRange !== null && pressureRange < flatlineThreshold;
  const last = buckets[buckets.length - 1];
  const earlyPressures = buckets.slice(0, Math.max(1, buckets.length - 2))
    .map((b) => b.pressureMean)
    .filter((v): v is number => v !== null);
  const earlyMean = earlyPressures.length > 0
    ? earlyPressures.reduce((a, v) => a + v, 0) / earlyPressures.length
    : null;
  const lateCliffDetected =
    last?.pressureDeltaFromPrev !== null &&
    last?.pressureDeltaFromPrev !== undefined &&
    earlyMean !== null &&
    last.pressureDeltaFromPrev > Math.max(0.25, Math.abs(earlyMean) * 0.75);
  return { pressureRange, outputRange, flatlineDetected, lateCliffDetected };
}

/** Normalized progress-bucket pacing curve diagnostic (advisory-only, never a hard gate). */
export function analyzePacingCurve<TState, TAction>(
  options: AnalyzePacingCurveOptions<TState, TAction>,
): PacingCurveReport {
  const bucketCount = Math.max(2, Math.min(10, Math.floor(options.bucketCount ?? 5)));
  const flatlineThreshold = Math.max(0, options.flatlineThreshold ?? 0.05);
  const allPressure: number[][] = Array.from({ length: bucketCount }, () => []);
  const allOutput: number[][] = Array.from({ length: bucketCount }, () => []);
  const byPolicy: Record<string, PolicyPacingSummary> = Object.create(null);
  let totalRuns = 0;

  for (const policy of options.policies) {
    const pPressure: number[][] = Array.from({ length: bucketCount }, () => []);
    const pOutput: number[][] = Array.from({ length: bucketCount }, () => []);
    let policyRuns = 0;
    for (const seed of options.seeds) {
      const ep = runEpisode(options, policy, seed, options.baseOverrides);
      if (ep.outcome === 'invalid' || ep.history.length === 0) continue;
      policyRuns += 1;
      totalRuns += 1;
      const denom = Math.max(1, ep.history.length - 1);
      for (let i = 0; i < ep.history.length; i += 1) {
        const b = Math.min(bucketCount - 1, Math.floor((i / denom) * bucketCount));
        const state = ep.history[i]!;
        const pressure = options.extractPressure(state, i);
        if (pressure !== null && Number.isFinite(pressure)) {
          pPressure[b]!.push(pressure);
          allPressure[b]!.push(pressure);
        }
        const output = options.extractOutput(state, i);
        if (output !== null && Number.isFinite(output)) {
          pOutput[b]!.push(output);
          allOutput[b]!.push(output);
        }
      }
    }
    const buckets = buildBuckets(bucketCount, pPressure, pOutput);
    const shape = summarizePacingShape(buckets, flatlineThreshold);
    byPolicy[policy.id] = {
      policyId: policy.id,
      runs: policyRuns,
      buckets,
      ...shape,
    };
  }

  const buckets = buildBuckets(bucketCount, allPressure, allOutput);
  const overallShape = summarizePacingShape(buckets, flatlineThreshold);
  const notes: string[] = [];
  if (overallShape.flatlineDetected) notes.push('flat pressure curve');
  if (overallShape.lateCliffDetected) notes.push('late pressure cliff');
  const summary = totalRuns === 0
    ? 'No valid episodes for pacing diagnostics.'
    : `Pacing curve across ${totalRuns} runs (${bucketCount} buckets): ` +
      (notes.length > 0 ? notes.join(', ') : 'healthy pressure variation');

  return {
    advisoryOnly: true,
    bucketCount,
    totalRuns,
    buckets,
    byPolicy,
    flatlineDetected: overallShape.flatlineDetected,
    lateCliffDetected: overallShape.lateCliffDetected,
    summary,
  };
}

export interface TagMarginalImpact {
  readonly tag: string;
  readonly runsWithTag: number;
  readonly runsWithoutTag: number;
  readonly winRateWith: number;
  readonly winRateWithout: number;
  readonly marginalWinRateDelta: number;
  readonly scoreMeanWith: number | null;
  readonly scoreMeanWithout: number | null;
  readonly marginalScoreDelta: number | null;
  readonly lowImpact: boolean;
}

export interface SynergyLiftEntry {
  readonly pair: readonly [string, string];
  readonly coOccurrenceRuns: number;
  readonly winRateBoth: number;
  readonly bestSingleWinRate: number;
  readonly liftWinRate: number;
  readonly scoreMeanBoth: number | null;
  readonly bestSingleScoreMean: number | null;
  readonly liftScoreMean: number | null;
}

export interface SynergyLiftReport {
  readonly advisoryOnly: true;
  readonly totalRuns: number;
  readonly tagImpacts: readonly TagMarginalImpact[];
  readonly lowImpactTags: readonly string[];
  readonly synergyPairs: readonly SynergyLiftEntry[];
  readonly summary: string;
}

export interface AnalyzeSynergyLiftOptions<TState, TAction> extends BalanceRunOptions<TState, TAction> {
  readonly extractTags: (finalState: TState, history: readonly TState[]) => readonly string[];
  readonly extractScore?: (finalState: TState) => number | null;
  readonly isWin?: (finalState: TState) => boolean;
  /** Minimum runs containing a pair before computing co-occurrence lift (default 2). */
  readonly minCoOccurrenceRuns?: number;
  /** Marginal score/win delta threshold below which a tag is flagged low-impact (default 0.02). */
  readonly lowImpactThreshold?: number;
}

/** Simulation-driven marginal impact & co-occurrence synergy lift diagnostic (advisory-only). */
export function analyzeSynergyLift<TState, TAction>(
  options: AnalyzeSynergyLiftOptions<TState, TAction>,
): SynergyLiftReport {
  const minPairRuns = Math.max(1, Math.floor(options.minCoOccurrenceRuns ?? 2));
  const lowImpactThreshold = Math.max(0, options.lowImpactThreshold ?? 0.02);
  const records: { tags: ReadonlySet<string>; win: boolean; score: number | null }[] = [];
  const allTags = new Set<string>();

  for (const policy of options.policies) {
    for (const seed of options.seeds) {
      const ep = runEpisode(options, policy, seed, options.baseOverrides);
      if (ep.outcome === 'invalid') continue;
      const rawTags = options.extractTags(ep.state, ep.history);
      const unique = new Set<string>();
      for (const t of rawTags) {
        if (t && t.trim()) {
          unique.add(t);
          allTags.add(t);
        }
      }
      const score = options.extractScore ? options.extractScore(ep.state) : null;
      const win = options.isWin ? options.isWin(ep.state) : ep.outcome === 'completed';
      records.push({ tags: unique, win, score: score !== null && Number.isFinite(score) ? score : null });
    }
  }

  const sortedTags = [...allTags].sort();
  const tagStats = new Map<string, { runs: number; winRate: number; scoreMean: number | null }>();
  const tagImpacts: TagMarginalImpact[] = [];

  for (const tag of sortedTags) {
    let withCount = 0;
    let withWins = 0;
    let withoutCount = 0;
    let withoutWins = 0;
    const withScores: number[] = [];
    const withoutScores: number[] = [];
    for (const rec of records) {
      if (rec.tags.has(tag)) {
        withCount += 1;
        if (rec.win) withWins += 1;
        if (rec.score !== null) withScores.push(rec.score);
      } else {
        withoutCount += 1;
        if (rec.win) withoutWins += 1;
        if (rec.score !== null) withoutScores.push(rec.score);
      }
    }
    const winRateWith = withCount > 0 ? withWins / withCount : 0;
    const winRateWithout = withoutCount > 0 ? withoutWins / withoutCount : 0;
    const scoreMeanWith = withScores.length > 0 ? summarizeBalanceValues(withScores).mean : null;
    const scoreMeanWithout = withoutScores.length > 0 ? summarizeBalanceValues(withoutScores).mean : null;
    const marginalWinRateDelta = withCount > 0 && withoutCount > 0 ? winRateWith - winRateWithout : 0;
    const marginalScoreDelta =
      scoreMeanWith !== null && scoreMeanWithout !== null ? scoreMeanWith - scoreMeanWithout : null;
    const scoreScale = scoreMeanWithout !== null && Math.abs(scoreMeanWithout) > 1e-6
      ? Math.abs(marginalScoreDelta ?? 0) / Math.abs(scoreMeanWithout)
      : null;
    const lowImpact =
      withCount >= minPairRuns &&
      withoutCount >= minPairRuns &&
      Math.abs(marginalWinRateDelta) < lowImpactThreshold &&
      (scoreScale === null || scoreScale < lowImpactThreshold);

    tagStats.set(tag, { runs: withCount, winRate: winRateWith, scoreMean: scoreMeanWith });
    tagImpacts.push({
      tag,
      runsWithTag: withCount,
      runsWithoutTag: withoutCount,
      winRateWith,
      winRateWithout,
      marginalWinRateDelta,
      scoreMeanWith,
      scoreMeanWithout,
      marginalScoreDelta,
      lowImpact,
    });
  }

  const synergyPairs: SynergyLiftEntry[] = [];
  for (let i = 0; i < sortedTags.length; i += 1) {
    const a = sortedTags[i]!;
    const statA = tagStats.get(a)!;
    for (let j = i + 1; j < sortedTags.length; j += 1) {
      const b = sortedTags[j]!;
      const statB = tagStats.get(b)!;
      let bothCount = 0;
      let bothWins = 0;
      const bothScores: number[] = [];
      for (const rec of records) {
        if (rec.tags.has(a) && rec.tags.has(b)) {
          bothCount += 1;
          if (rec.win) bothWins += 1;
          if (rec.score !== null) bothScores.push(rec.score);
        }
      }
      if (bothCount < minPairRuns) continue;
      const winRateBoth = bothWins / bothCount;
      const bestSingleWinRate = Math.max(statA.winRate, statB.winRate);
      const scoreMeanBoth = bothScores.length > 0 ? summarizeBalanceValues(bothScores).mean : null;
      const bestSingleScoreMean =
        statA.scoreMean !== null && statB.scoreMean !== null
          ? Math.max(statA.scoreMean, statB.scoreMean)
          : statA.scoreMean ?? statB.scoreMean;
      synergyPairs.push({
        pair: [a, b],
        coOccurrenceRuns: bothCount,
        winRateBoth,
        bestSingleWinRate,
        liftWinRate: winRateBoth - bestSingleWinRate,
        scoreMeanBoth,
        bestSingleScoreMean,
        liftScoreMean:
          scoreMeanBoth !== null && bestSingleScoreMean !== null ? scoreMeanBoth - bestSingleScoreMean : null,
      });
    }
  }

  synergyPairs.sort((x, y) => {
    const sx = x.liftScoreMean ?? x.liftWinRate;
    const sy = y.liftScoreMean ?? y.liftWinRate;
    return sy - sx;
  });

  const lowImpactTags = tagImpacts.filter((t) => t.lowImpact).map((t) => t.tag);
  const summary = records.length === 0
    ? 'No valid episodes for synergy lift diagnostics.'
    : `Evaluated ${tagImpacts.length} tags and ${synergyPairs.length} pairs across ${records.length} runs (${lowImpactTags.length} low-impact tags).`;

  return {
    advisoryOnly: true,
    totalRuns: records.length,
    tagImpacts,
    lowImpactTags,
    synergyPairs,
    summary,
  };
}

export interface ArchetypeEnvelopeSpec {
  readonly tier: 'baseline' | 'highroll';
  readonly targetFormedWinRate: readonly [number, number];
  readonly maxGlobalExpectedWinRate: number;
}

export interface ArchetypeEnvelopeEntry {
  readonly archetype: string;
  readonly tier: 'baseline' | 'highroll';
  readonly formedRuns: number;
  readonly totalRuns: number;
  readonly formationRate: number;
  readonly formedWinRate: number | null;
  readonly globalExpectedWinRate: number;
  readonly targetFormedWinRate: readonly [number, number];
  readonly maxGlobalExpectedWinRate: number;
  readonly withinTargetBand: boolean | null;
  readonly withinGlobalCap: boolean;
}

export interface ArchetypeEnvelopeReport {
  readonly advisoryOnly: true;
  readonly totalRuns: number;
  readonly entries: readonly ArchetypeEnvelopeEntry[];
  readonly summary: string;
}

export interface AnalyzeArchetypeEnvelopesOptions<TState, TAction> extends BalanceRunOptions<TState, TAction> {
  readonly envelopes: Readonly<Record<string, ArchetypeEnvelopeSpec>>;
  readonly classifyArchetype: (finalState: TState, history: readonly TState[]) => string | null;
  readonly isWin: (finalState: TState) => boolean;
}

/** Stratified baseline vs highroll archetype win-rate envelope diagnostic (advisory-only). */
export function analyzeArchetypeEnvelopes<TState, TAction>(
  options: AnalyzeArchetypeEnvelopesOptions<TState, TAction>,
): ArchetypeEnvelopeReport {
  const counts = new Map<string, { formed: number; wins: number }>();
  for (const key of Object.keys(options.envelopes)) {
    counts.set(key, { formed: 0, wins: 0 });
  }
  let totalRuns = 0;

  for (const policy of options.policies) {
    for (const seed of options.seeds) {
      const ep = runEpisode(options, policy, seed, options.baseOverrides);
      if (ep.outcome === 'invalid') continue;
      totalRuns += 1;
      const arch = options.classifyArchetype(ep.state, ep.history);
      if (arch && counts.has(arch)) {
        const bucket = counts.get(arch)!;
        bucket.formed += 1;
        if (options.isWin(ep.state)) bucket.wins += 1;
      }
    }
  }

  const entries: ArchetypeEnvelopeEntry[] = Object.entries(options.envelopes).map(([archetype, spec]) => {
    const stat = counts.get(archetype)!;
    const formationRate = totalRuns > 0 ? stat.formed / totalRuns : 0;
    const formedWinRate = stat.formed > 0 ? stat.wins / stat.formed : null;
    const globalExpectedWinRate = formedWinRate !== null ? formationRate * formedWinRate : 0;
    const [minWin, maxWin] = spec.targetFormedWinRate;
    const withinTargetBand = formedWinRate !== null ? formedWinRate >= minWin && formedWinRate <= maxWin : null;
    const withinGlobalCap = globalExpectedWinRate <= spec.maxGlobalExpectedWinRate;
    return {
      archetype,
      tier: spec.tier,
      formedRuns: stat.formed,
      totalRuns,
      formationRate,
      formedWinRate,
      globalExpectedWinRate,
      targetFormedWinRate: spec.targetFormedWinRate,
      maxGlobalExpectedWinRate: spec.maxGlobalExpectedWinRate,
      withinTargetBand,
      withinGlobalCap,
    };
  });

  const capExceeded = entries.filter((e) => !e.withinGlobalCap).length;
  const summary = totalRuns === 0
    ? 'No valid episodes for archetype envelope diagnostics.'
    : `Evaluated ${entries.length} archetype envelopes across ${totalRuns} runs (${capExceeded} above global expected cap).`;

  return {
    advisoryOnly: true,
    totalRuns,
    entries,
    summary,
  };
}
