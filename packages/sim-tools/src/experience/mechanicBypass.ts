import type {
  ExperienceFinding,
  ExperienceGateStatus,
  MechanicBypassOptions,
  MechanicBypassReport,
  MechanicRunObservation,
  StrategyComparisonSummary,
} from './types';

function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  let sum = 0;
  for (const v of values) sum += v;
  return sum / values.length;
}

function indexBySeed(runs: readonly MechanicRunObservation[]): Map<number, MechanicRunObservation> {
  const map = new Map<number, MechanicRunObservation>();
  for (const run of runs) map.set(run.seed, run);
  return map;
}

function worstStatus(findings: readonly ExperienceFinding[], covered: boolean): ExperienceGateStatus {
  if (!covered) return 'uncovered';
  if (findings.some((f) => f.severity === 'fail')) return 'fail';
  if (findings.some((f) => f.severity === 'warn')) return 'warn';
  return 'pass';
}

/**
 * Audits whether a claimed core/new mechanic genuinely drives outcomes and player strategy:
 * - DECORATIVE_RULE: turning the mechanic off produces identical wins & state fingerprints.
 * - INVERSE_INCENTIVE: avoiding the core mechanic beats normal engagement.
 * - LOW_MECHANIC_CONTRIBUTION: mechanic accounts for too little output or zero impactful triggers.
 * - UNPRESSURED_CAP_HOARDING: player sits at max charge/cap with no cost or reason to release.
 * - BYPASSABLE_CORE: ignoring, greedy-myopic play, or blind spam matches normal victory & score.
 */
export function analyzeMechanicBypass(options: MechanicBypassOptions): MechanicBypassReport {
  const {
    mechanicId,
    normal,
    ablation,
    ignore,
    myopic,
    spam,
    inverted,
    allowAlternateVictory = false,
    minContributionShare = 0.15,
    maxIdleAtCapRatio = 0.5,
    maxBypassWinGap = 0.05,
    bypassMetricFloor = 0.85,
    inverseWinMargin = 0.02,
    inverseMetricMargin = 0.05,
  } = options;

  if (normal.length === 0) {
    return {
      mechanicId,
      status: 'uncovered',
      findings: [],
      normalRuns: 0,
      normalWinRate: null,
      meanContributionShare: null,
      impactTriggerRate: null,
      meanIdleAtCapRatio: null,
      ablationDivergenceRate: null,
      comparisons: [],
    };
  }

  const findings: ExperienceFinding[] = [];
  const normalBySeed = indexBySeed(normal);
  const normalWinRate = normal.filter((r) => r.won).length / normal.length;

  // 1. Direct contribution share & trigger impact
  const shares: number[] = [];
  let totalTriggers = 0;
  let totalImpactTriggers = 0;
  let hasTriggerData = false;
  const idleRatios: number[] = [];

  for (const r of normal) {
    if (r.mechanicOutput !== undefined && r.totalOutput !== undefined && r.totalOutput > 0) {
      shares.push(r.mechanicOutput / r.totalOutput);
    }
    if (r.mechanicTriggers !== undefined) {
      hasTriggerData = true;
      totalTriggers += r.mechanicTriggers;
      totalImpactTriggers += r.mechanicImpactTriggers ?? 0;
    }
    if (r.idleAtCapRatio !== undefined && Number.isFinite(r.idleAtCapRatio)) {
      idleRatios.push(r.idleAtCapRatio);
    }
  }

  const meanContributionShare = mean(shares);
  const impactTriggerRate = hasTriggerData && totalTriggers > 0 ? totalImpactTriggers / totalTriggers : null;
  const meanIdleAtCapRatio = mean(idleRatios);

  if (meanContributionShare !== null && meanContributionShare < minContributionShare) {
    findings.push({
      code: 'LOW_MECHANIC_CONTRIBUTION',
      severity: 'fail',
      message: `Mechanic "${mechanicId}" contributed only ${(meanContributionShare * 100).toFixed(1)}% of total output (threshold ${(minContributionShare * 100).toFixed(0)}%).`,
      evidence: { meanContributionShare, minContributionShare, sampledRuns: shares.length },
    });
  } else if (hasTriggerData && totalTriggers > 0 && totalImpactTriggers === 0) {
    findings.push({
      code: 'LOW_MECHANIC_CONTRIBUTION',
      severity: 'fail',
      message: `Mechanic "${mechanicId}" triggered ${totalTriggers} time(s) but produced 0 state-changing impacts.`,
      evidence: { totalTriggers, totalImpactTriggers },
    });
  }

  if (meanIdleAtCapRatio !== null && meanIdleAtCapRatio > maxIdleAtCapRatio) {
    const severity = (impactTriggerRate === 0 || (meanContributionShare !== null && meanContributionShare < minContributionShare))
      ? 'fail'
      : 'warn';
    findings.push({
      code: 'UNPRESSURED_CAP_HOARDING',
      severity,
      message: `Mechanic "${mechanicId}" stayed at cap for ${(meanIdleAtCapRatio * 100).toFixed(1)}% of play time (threshold ${(maxIdleAtCapRatio * 100).toFixed(0)}%) without compelling release pressure.`,
      evidence: { meanIdleAtCapRatio, maxIdleAtCapRatio, impactTriggerRate },
    });
  }

  // 2. Rule ablation check (catches decorative rules like otter-blind bridge edges never read)
  let ablationDivergenceRate: number | null = null;
  if (ablation && ablation.length > 0) {
    let paired = 0;
    let diverged = 0;
    for (const ab of ablation) {
      const base = normalBySeed.get(ab.seed);
      if (!base) continue;
      paired += 1;
      const winDiff = base.won !== ab.won;
      const metricDiff = Math.abs(base.metric - ab.metric) > 1e-6;
      const stateDiff = base.stateFingerprint !== undefined && ab.stateFingerprint !== undefined
        ? base.stateFingerprint !== ab.stateFingerprint
        : false;
      if (winDiff || metricDiff || stateDiff) diverged += 1;
    }
    if (paired > 0) {
      ablationDivergenceRate = diverged / paired;
      if (ablationDivergenceRate === 0) {
        findings.push({
          code: 'DECORATIVE_RULE',
          severity: 'fail',
          message: `Disabling mechanic "${mechanicId}" across ${paired} paired seed(s) produced identical outcomes and states; the rule is decorative.`,
          evidence: { pairedSeeds: paired, divergedSeeds: diverged },
        });
      }
    }
  }

  // 3. Paired strategy comparisons (ignore, myopic, spam, inverted)
  const comparisons: StrategyComparisonSummary[] = [];
  const entries: readonly (readonly ['ignore' | 'myopic' | 'spam' | 'inverted', readonly MechanicRunObservation[] | undefined])[] = [
    ['ignore', ignore],
    ['myopic', myopic],
    ['spam', spam],
    ['inverted', inverted],
  ];

  for (const [strategy, runs] of entries) {
    if (!runs || runs.length === 0) continue;
    const matchedNormal: MechanicRunObservation[] = [];
    const matchedAlt: MechanicRunObservation[] = [];
    for (const alt of runs) {
      const base = normalBySeed.get(alt.seed);
      if (!base) continue;
      matchedNormal.push(base);
      matchedAlt.push(alt);
    }
    if (matchedNormal.length === 0) continue;
    const nWin = matchedNormal.filter((r) => r.won).length / matchedNormal.length;
    const aWin = matchedAlt.filter((r) => r.won).length / matchedAlt.length;
    const nMetric = mean(matchedNormal.map((r) => r.metric)) ?? 0;
    const aMetric = mean(matchedAlt.map((r) => r.metric)) ?? 0;
    const metricRatio = nMetric > 0 ? aMetric / nMetric : null;

    const isInverse = strategy === 'inverted' && (
      aWin > nWin + inverseWinMargin ||
      (nMetric > 0 && aMetric > nMetric * (1 + inverseMetricMargin))
    );
    const isBypass = strategy !== 'inverted' && nWin > 0 && aWin >= nWin - maxBypassWinGap &&
      (metricRatio === null || metricRatio >= bypassMetricFloor);

    comparisons.push({
      strategy,
      pairedSeeds: matchedNormal.length,
      normalWinRate: nWin,
      strategyWinRate: aWin,
      normalMeanMetric: nMetric,
      strategyMeanMetric: aMetric,
      metricRatio,
      bypassed: isBypass,
      inverseIncentive: isInverse,
    });

    if (isInverse) {
      findings.push({
        code: 'INVERSE_INCENTIVE',
        severity: 'fail',
        message: `Actively avoiding "${mechanicId}" (${strategy}) outperformed normal play (win ${(aWin * 100).toFixed(1)}% vs ${(nWin * 100).toFixed(1)}%, metric ${aMetric.toFixed(2)} vs ${nMetric.toFixed(2)}).`,
        evidence: { strategy, normalWinRate: nWin, strategyWinRate: aWin, normalMeanMetric: nMetric, strategyMeanMetric: aMetric },
      });
    } else if (isBypass) {
      findings.push({
        code: 'BYPASSABLE_CORE',
        severity: allowAlternateVictory ? 'warn' : 'fail',
        message: `Strategy "${strategy}" bypassed "${mechanicId}" with ${(aWin * 100).toFixed(1)}% win rate vs normal ${(nWin * 100).toFixed(1)}% (metric ratio ${metricRatio?.toFixed(2) ?? 'n/a'}).`,
        evidence: { strategy, normalWinRate: nWin, strategyWinRate: aWin, metricRatio },
      });
    }
  }

  const covered = ablationDivergenceRate !== null || meanContributionShare !== null || hasTriggerData ||
    meanIdleAtCapRatio !== null || comparisons.length > 0;

  return {
    mechanicId,
    status: worstStatus(findings, covered),
    findings,
    normalRuns: normal.length,
    normalWinRate,
    meanContributionShare,
    impactTriggerRate,
    meanIdleAtCapRatio,
    ablationDivergenceRate,
    comparisons,
  };
}
