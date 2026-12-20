/**
 * Pure playfeel & degeneracy telemetry analyzers (ZERO DOM, ZERO Node I/O):
 * - `analyzeActionEntropy`: Shannon entropy & top-action share to catch dead cards / spam loops
 * - `analyzeSkillGap`: paired baseline-vs-target policy gap for strategic depth & human fairness
 * - `analyzeTension`: close-call low-resource ratio & trajectory reversals for pacing/flow
 */
import { runEpisode } from './episode';
import { summarizeBalanceValues } from './statistics';
import type { BalanceMetricSummary, BalanceRunOptions, PairedComparisonReport } from './types';

export interface PolicyEntropySummary {
  readonly status: 'pass' | 'warn' | 'uncovered';
  readonly runs: number;
  readonly totalActions: number;
  readonly distinctActions: number;
  readonly shannonEntropy: number | null;
  readonly normalizedEntropy: number | null;
  readonly topAction: string | null;
  readonly topActionShare: number | null;
  readonly actionCounts: Readonly<Record<string, number>>;
}

export interface ActionEntropyReport extends PolicyEntropySummary {
  readonly totalRuns: number;
  readonly byPolicy: Readonly<Record<string, PolicyEntropySummary>>;
  readonly summary: string;
}

/** `kind:detail` key for an action, where detail is its `itemId`, `decision` or `doctrine`. */
export function actionChoiceKey<TAction>(action: TAction): string {
  if (typeof action === 'object' && action !== null && 'kind' in action) {
    const rec = action as Record<string, unknown>;
    const detail = rec.itemId ?? rec.decision ?? rec.doctrine;
    return detail !== undefined ? `${String(rec.kind)}:${String(detail)}` : String(rec.kind);
  }
  return String(action);
}

function summarizeEntropy(
  counts: Map<string, number>,
  runs: number,
  minEntropyWarn: number,
  maxTopShareWarn: number,
): PolicyEntropySummary {
  let totalActions = 0;
  let topAction: string | null = null;
  let topCount = 0;
  const actionCounts: Record<string, number> = Object.create(null);
  const keys = [...counts.keys()].sort();
  for (const key of keys) {
    const count = counts.get(key)!;
    actionCounts[key] = count;
    totalActions += count;
    if (count > topCount) {
      topCount = count;
      topAction = key;
    }
  }
  const distinctActions = keys.length;
  if (totalActions === 0) {
    return {
      status: 'uncovered',
      runs,
      totalActions: 0,
      distinctActions: 0,
      shannonEntropy: null,
      normalizedEntropy: null,
      topAction: null,
      topActionShare: null,
      actionCounts,
    };
  }
  let entropy = 0;
  for (const key of keys) {
    const p = counts.get(key)! / totalActions;
    if (p > 0) entropy -= p * Math.log2(p);
  }
  const normalizedEntropy = distinctActions > 1 ? entropy / Math.log2(distinctActions) : 0;
  const topActionShare = topCount / totalActions;
  const warn = distinctActions < 2 || entropy < minEntropyWarn || topActionShare > maxTopShareWarn;
  return {
    status: warn ? 'warn' : 'pass',
    runs,
    totalActions,
    distinctActions,
    shannonEntropy: entropy,
    normalizedEntropy,
    topAction,
    topActionShare,
    actionCounts,
  };
}

export function analyzeActionEntropy<TState, TAction>(
  options: BalanceRunOptions<TState, TAction> & {
    readonly extractActionKey?: (action: TAction, stateBefore: TState, stepIndex: number) => string | null;
    readonly onlyCompleted?: boolean;
    readonly minEntropyWarn?: number;
    readonly maxTopShareWarn?: number;
  },
): ActionEntropyReport {
  const extractKey = options.extractActionKey ?? ((action: TAction) => actionChoiceKey(action));
  const onlyCompleted = options.onlyCompleted !== false;
  const minEntropyWarn = options.minEntropyWarn ?? 0.5;
  const maxTopShareWarn = options.maxTopShareWarn ?? 0.85;

  const overallCounts = new Map<string, number>();
  const byPolicy: Record<string, PolicyEntropySummary> = Object.create(null);
  let overallRuns = 0;
  const totalRuns = options.policies.length * options.seeds.length;

  for (const policy of options.policies) {
    const policyCounts = new Map<string, number>();
    let policyRuns = 0;
    for (const seed of options.seeds) {
      const episode = runEpisode(options, policy, seed);
      if (onlyCompleted && episode.outcome !== 'completed') continue;
      if (episode.outcome === 'invalid') continue;
      policyRuns += 1;
      overallRuns += 1;
      for (let i = 0; i < episode.inputs.length; i += 1) {
        const key = extractKey(episode.inputs[i]!, episode.history[i]!, i);
        if (!key) continue;
        policyCounts.set(key, (policyCounts.get(key) ?? 0) + 1);
        overallCounts.set(key, (overallCounts.get(key) ?? 0) + 1);
      }
    }
    byPolicy[policy.id] = summarizeEntropy(policyCounts, policyRuns, minEntropyWarn, maxTopShareWarn);
  }

  const overall = summarizeEntropy(overallCounts, overallRuns, minEntropyWarn, maxTopShareWarn);
  const summary =
    overall.status === 'uncovered'
      ? 'No eligible actions observed across simulated runs.'
      : overall.status === 'warn'
        ? `Low action diversity: H=${overall.shannonEntropy!.toFixed(3)} bits, distinct=${overall.distinctActions}, top="${overall.topAction}" (${(overall.topActionShare! * 100).toFixed(1)}%).`
        : `Action entropy healthy: H=${overall.shannonEntropy!.toFixed(3)} bits across ${overall.distinctActions} distinct actions (${overall.totalActions} samples).`;

  return { ...overall, totalRuns, byPolicy, summary };
}

export type SkillGapClassification = 'healthy' | 'shallow_or_inverted' | 'excessive_gap' | 'uncovered';

export interface SkillGapReport {
  readonly status: 'pass' | 'warn' | 'uncovered';
  readonly classification: SkillGapClassification;
  readonly metric: string;
  readonly baselinePolicy: string;
  readonly targetPolicy: string;
  readonly higherIsBetter: boolean;
  readonly pairedCount: number;
  readonly totalSeeds: number;
  readonly baselineMean: number | null;
  readonly targetMean: number | null;
  readonly rawGap: number | null;
  readonly relativeGap: number | null;
  readonly summary: string;
}

export function analyzeSkillGap<TAction, TCheckpoint>(
  report: PairedComparisonReport<TAction, TCheckpoint>,
  options: {
    readonly metric: string;
    readonly baselinePolicy: string;
    readonly targetPolicy: string;
    readonly minGapRatio?: number;
    readonly maxGapRatio?: number;
  },
): SkillGapReport {
  const { metric, baselinePolicy, targetPolicy, minGapRatio = 0.05, maxGapRatio } = options;
  const matched = report.matchedBaseMetrics[metric];
  if (!matched) throw new RangeError(`Unknown skill-gap metric "${metric}"`);
  const baselineMean = matched.policyMeans[baselinePolicy] ?? null;
  const targetMean = matched.policyMeans[targetPolicy] ?? null;
  const base = {
    metric,
    baselinePolicy,
    targetPolicy,
    higherIsBetter: matched.higherIsBetter,
    pairedCount: matched.pairedCount,
    totalSeeds: report.seeds.length,
    baselineMean,
    targetMean,
  };
  if (matched.pairedCount === 0 || baselineMean === null || targetMean === null) {
    return {
      ...base,
      status: 'uncovered',
      classification: 'uncovered',
      rawGap: null,
      relativeGap: null,
      summary: `Need matched observations for both "${baselinePolicy}" and "${targetPolicy}" on ${metric}.`,
    };
  }
  const direction = matched.higherIsBetter ? 1 : -1;
  const rawGap = direction * (targetMean - baselineMean);
  const denom = Math.abs(baselineMean);
  const relativeGap = denom > 1e-9 ? rawGap / denom : null;

  let classification: SkillGapClassification = 'healthy';
  if (rawGap <= 0 || (relativeGap !== null && relativeGap < minGapRatio)) {
    classification = 'shallow_or_inverted';
  } else if (maxGapRatio !== undefined && relativeGap !== null && relativeGap > maxGapRatio) {
    classification = 'excessive_gap';
  }
  const status = classification === 'healthy' ? 'pass' : 'warn';
  const pct = relativeGap !== null ? `${(relativeGap * 100).toFixed(1)}%` : 'n/a';
  const summary =
    classification === 'shallow_or_inverted'
      ? `Skill gap too narrow/inverted on ${metric}: "${targetPolicy}" (${targetMean}) vs "${baselinePolicy}" (${baselineMean}), gap=${rawGap.toFixed(3)} (${pct}).`
      : classification === 'excessive_gap'
        ? `Skill/fairness gap exceeds ceiling on ${metric}: "${targetPolicy}" (${targetMean}) vs "${baselinePolicy}" (${baselineMean}), gap=${rawGap.toFixed(3)} (${pct}).`
        : `Healthy skill gap on ${metric}: "${targetPolicy}" (${targetMean}) leads "${baselinePolicy}" (${baselineMean}) by ${rawGap.toFixed(3)} (${pct}) over ${matched.pairedCount} seeds.`;

  return { ...base, status, classification, rawGap, relativeGap, summary };
}

export interface PolicyTensionSummary {
  readonly status: 'pass' | 'warn' | 'uncovered';
  readonly runs: number;
  readonly closeCallRuns: number;
  readonly closeCallRatio: number | null;
  readonly minRatioStats: BalanceMetricSummary;
  readonly reversalCountTotal: number;
  readonly meanReversalsPerRun: number | null;
}

export interface TensionReport extends PolicyTensionSummary {
  readonly resource: string;
  readonly lowThresholdRatio: number;
  readonly totalRuns: number;
  readonly byPolicy: Readonly<Record<string, PolicyTensionSummary>>;
  readonly summary: string;
}

function summarizeTension(
  minRatios: readonly number[],
  closeCallRuns: number,
  reversalCountTotal: number,
  minCloseCallRatioWarn: number,
  maxCloseCallRatioWarn: number,
): PolicyTensionSummary {
  const runs = minRatios.length;
  if (runs === 0) {
    return {
      status: 'uncovered',
      runs: 0,
      closeCallRuns: 0,
      closeCallRatio: null,
      minRatioStats: summarizeBalanceValues([]),
      reversalCountTotal: 0,
      meanReversalsPerRun: null,
    };
  }
  const closeCallRatio = closeCallRuns / runs;
  const warn = closeCallRatio < minCloseCallRatioWarn || closeCallRatio > maxCloseCallRatioWarn;
  return {
    status: warn ? 'warn' : 'pass',
    runs,
    closeCallRuns,
    closeCallRatio,
    minRatioStats: summarizeBalanceValues(minRatios),
    reversalCountTotal,
    meanReversalsPerRun: reversalCountTotal / runs,
  };
}

export function analyzeTension<TState, TAction>(
  options: BalanceRunOptions<TState, TAction> & {
    readonly resource: string;
    readonly extractResource: (state: TState) => number | null;
    readonly extractMaxResource?: (state: TState) => number | null;
    readonly lowThresholdRatio?: number;
    readonly minCloseCallRatioWarn?: number;
    readonly maxCloseCallRatioWarn?: number;
    readonly onlyCompleted?: boolean;
  },
): TensionReport {
  const lowThresholdRatio = options.lowThresholdRatio ?? 0.3;
  const minCloseCallRatioWarn = options.minCloseCallRatioWarn ?? 0.15;
  const maxCloseCallRatioWarn = options.maxCloseCallRatioWarn ?? 0.95;
  const onlyCompleted = options.onlyCompleted !== false;

  const allMinRatios: number[] = [];
  let allCloseCalls = 0;
  let allReversals = 0;
  const byPolicy: Record<string, PolicyTensionSummary> = Object.create(null);
  const totalRuns = options.policies.length * options.seeds.length;

  for (const policy of options.policies) {
    const policyMinRatios: number[] = [];
    let policyCloseCalls = 0;
    let policyReversals = 0;
    for (const seed of options.seeds) {
      const episode = runEpisode(options, policy, seed);
      if (onlyCompleted && episode.outcome !== 'completed') continue;
      if (episode.outcome === 'invalid' || episode.history.length === 0) continue;
      const initialVal = options.extractResource(episode.history[0]!);
      const maxVal = options.extractMaxResource?.(episode.history[0]!) ?? initialVal;
      if (maxVal === null || !Number.isFinite(maxVal) || maxVal <= 0) continue;

      let minRatio = Infinity;
      let prevVal: number | null = null;
      let lastDirection = 0; // -1 falling, +1 rising
      let reversals = 0;
      let validSteps = 0;
      for (const state of episode.history) {
        const cur = options.extractResource(state);
        if (cur === null || !Number.isFinite(cur)) continue;
        validSteps += 1;
        const ratio = cur / maxVal;
        if (ratio < minRatio) minRatio = ratio;
        if (prevVal !== null) {
          const delta = cur - prevVal;
          const dir = delta > 1e-9 ? 1 : delta < -1e-9 ? -1 : 0;
          if (dir !== 0) {
            if (lastDirection !== 0 && dir !== lastDirection) reversals += 1;
            lastDirection = dir;
          }
        }
        prevVal = cur;
      }
      if (validSteps === 0 || !Number.isFinite(minRatio)) continue;
      policyMinRatios.push(minRatio);
      allMinRatios.push(minRatio);
      if (minRatio <= lowThresholdRatio) {
        policyCloseCalls += 1;
        allCloseCalls += 1;
      }
      policyReversals += reversals;
      allReversals += reversals;
    }
    byPolicy[policy.id] = summarizeTension(
      policyMinRatios,
      policyCloseCalls,
      policyReversals,
      minCloseCallRatioWarn,
      maxCloseCallRatioWarn,
    );
  }

  const overall = summarizeTension(
    allMinRatios,
    allCloseCalls,
    allReversals,
    minCloseCallRatioWarn,
    maxCloseCallRatioWarn,
  );
  const summary =
    overall.status === 'uncovered'
      ? `No valid ${options.resource} trajectories observed.`
      : overall.status === 'warn'
        ? `Tension outside target band on ${options.resource}: ${(overall.closeCallRatio! * 100).toFixed(1)}% close calls (threshold <= ${(lowThresholdRatio * 100).toFixed(0)}%), mean reversals=${overall.meanReversalsPerRun!.toFixed(2)}.`
        : `Tension healthy on ${options.resource}: ${(overall.closeCallRatio! * 100).toFixed(1)}% close calls, mean reversals=${overall.meanReversalsPerRun!.toFixed(2)}.`;

  return { ...overall, resource: options.resource, lowThresholdRatio, totalRuns, byPolicy, summary };
}
