/**
 * Build & spatial divergence diagnostic (pure, DOM-free).
 * Anti-"Empty-Arena-1-Loop" gate: verifies that spatial architecture / build planning genuinely
 * beats sloppy placement AND that at least 2 distinct strategic archetypes are viable.
 */
import type {
  BuildArchetypeSummary,
  BuildDivergenceOptions,
  BuildDivergenceReport,
  ExperienceFinding,
  ExperienceGateStatus,
} from './types';

export function analyzeBuildDivergence(options: BuildDivergenceOptions): BuildDivergenceReport {
  const {
    observations,
    minViableBuilds = 2,
    viableWinRate = 0.5,
    maxSloppyMetricRatio = 0.8,
    minSloppyWinGap = 0.2,
  } = options;

  if (!observations.length) {
    return {
      status: 'uncovered',
      findings: [],
      intendedBuilds: [],
      sloppyControl: null,
      viableBuildCount: 0,
      sloppyToBestMetricRatio: null,
    };
  }

  const byId = new Map<string, { isSloppy: boolean; wins: number; runs: number; sumMetric: number }>();
  for (const obs of observations) {
    const entry = byId.get(obs.archetypeId) ?? {
      isSloppy: Boolean(obs.isSloppyControl),
      wins: 0,
      runs: 0,
      sumMetric: 0,
    };
    entry.runs += 1;
    if (obs.won) entry.wins += 1;
    entry.sumMetric += obs.metric;
    if (obs.isSloppyControl) entry.isSloppy = true;
    byId.set(obs.archetypeId, entry);
  }

  const intendedBuilds: BuildArchetypeSummary[] = [];
  let sloppyControl: BuildArchetypeSummary | null = null;

  for (const [archetypeId, stats] of byId.entries()) {
    const winRate = stats.runs > 0 ? stats.wins / stats.runs : 0;
    const meanMetric = stats.runs > 0 ? stats.sumMetric / stats.runs : 0;
    const summary: BuildArchetypeSummary = {
      archetypeId,
      isSloppyControl: stats.isSloppy,
      runs: stats.runs,
      winRate,
      meanMetric,
      viable: winRate >= viableWinRate,
    };
    if (stats.isSloppy) sloppyControl = summary;
    else intendedBuilds.push(summary);
  }

  const viableBuildCount = intendedBuilds.filter((b) => b.viable).length;
  const bestIntended = intendedBuilds.reduce<BuildArchetypeSummary | null>(
    (best, cur) => (!best || cur.meanMetric > best.meanMetric ? cur : best),
    null,
  );
  const sloppyToBestMetricRatio =
    sloppyControl && bestIntended && bestIntended.meanMetric > 0
      ? sloppyControl.meanMetric / bestIntended.meanMetric
      : null;

  const findings: ExperienceFinding[] = [];

  if (viableBuildCount < minViableBuilds) {
    findings.push({
      code: 'SINGLE_DOMINANT_BUILD',
      severity: 'fail',
      message: `Only ${viableBuildCount} distinct build archetype(s) are viable (required >= ${minViableBuilds}); gameplay collapses to a single solved loop.`,
      evidence: {
        viableBuildCount,
        minViableBuilds,
        testedIntendedBuilds: intendedBuilds.length,
      },
    });
  }

  if (sloppyControl && bestIntended) {
    const winGap = bestIntended.winRate - sloppyControl.winRate;
    const metricTooClose = sloppyToBestMetricRatio !== null && sloppyToBestMetricRatio >= maxSloppyMetricRatio;
    const winTooClose = sloppyControl.winRate >= viableWinRate && winGap < minSloppyWinGap;
    if (metricTooClose || winTooClose) {
      findings.push({
        code: 'LAYOUT_INDIFFERENCE',
        severity: 'fail',
        message: `Sloppy/unplanned layout (${sloppyControl.archetypeId}: win=${(sloppyControl.winRate * 100).toFixed(0)}%, metric=${sloppyControl.meanMetric.toFixed(1)}) rivals engineered build (${bestIntended.archetypeId}: win=${(bestIntended.winRate * 100).toFixed(0)}%, metric=${bestIntended.meanMetric.toFixed(1)}); spatial/build decisions lack real weight.`,
        evidence: {
          sloppyWinRate: Number(sloppyControl.winRate.toFixed(3)),
          bestWinRate: Number(bestIntended.winRate.toFixed(3)),
          sloppyToBestMetricRatio: sloppyToBestMetricRatio !== null ? Number(sloppyToBestMetricRatio.toFixed(3)) : null,
          maxSloppyMetricRatio,
        },
      });
    }
  }

  const status: ExperienceGateStatus = findings.some((f) => f.severity === 'fail')
    ? 'fail'
    : findings.some((f) => f.severity === 'warn')
      ? 'warn'
      : 'pass';

  return {
    status,
    findings,
    intendedBuilds,
    sloppyControl,
    viableBuildCount,
    sloppyToBestMetricRatio,
  };
}
