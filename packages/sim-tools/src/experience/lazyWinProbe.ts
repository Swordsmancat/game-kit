/**
 * Adversarial Lazy-Win Search Probe (DOM-free / Node-free).
 *
 * Prevents "strawman control false-greens" (Goodhart's Law): instead of trusting a single
 * author-chosen clumsy bot to prove a game has real difficulty, evaluates a diverse battery
 * of minimal-effort / lazy strategies (e.g., Lv.1-only spam, no upgrades, no active skills,
 * no walls, corner-camp, zero parry) and fails immediately if ANY lazy strategy reliably wins.
 */
import type {
  ExperienceFinding,
  ExperienceGateStatus,
  LazyStrategySummary,
  LazyWinProbeOptions,
  LazyWinProbeReport,
} from './types';

function mean(values: readonly number[]): number {
  if (values.length === 0) return 0;
  let sum = 0;
  for (const v of values) sum += v;
  return sum / values.length;
}

export function analyzeLazyWinProbe(options: LazyWinProbeOptions): LazyWinProbeReport {
  const minDistinctStrategies = options.minDistinctStrategies ?? 3;
  const maxAllowedWinRate = options.maxAllowedWinRate ?? 0.15;
  const maxAllowedProgress = options.maxAllowedProgress ?? 0.92;

  if (options.runs.length === 0) {
    return {
      status: 'uncovered',
      findings: [],
      strategyCount: 0,
      exploitingStrategies: [],
      worstLazyWinRate: 0,
      worstLazyProgress: 0,
      summaries: [],
    };
  }

  const grouped = new Map<string, typeof options.runs[number][]>();
  for (const r of options.runs) {
    const list = grouped.get(r.strategyId) ?? [];
    list.push(r);
    grouped.set(r.strategyId, list);
  }

  const summaries: LazyStrategySummary[] = [];
  const findings: ExperienceFinding[] = [];
  const exploitingStrategies: string[] = [];
  let worstLazyWinRate = 0;
  let worstLazyProgress = 0;

  for (const [strategyId, runs] of grouped.entries()) {
    const wins = runs.filter((r) => r.won).length;
    const winRate = wins / runs.length;
    const meanProgress = mean(runs.map((r) => r.progressRatio));
    const exploited = winRate > maxAllowedWinRate;

    if (winRate > worstLazyWinRate) worstLazyWinRate = winRate;
    if (meanProgress > worstLazyProgress) worstLazyProgress = meanProgress;
    if (exploited) exploitingStrategies.push(strategyId);

    summaries.push({
      strategyId,
      runs: runs.length,
      wins,
      winRate,
      meanProgress,
      exploited,
    });

    if (exploited) {
      findings.push({
        code: 'LAZY_WIN_EXPLOIT',
        severity: 'fail',
        message: `Lazy strategy "${strategyId}" won ${(winRate * 100).toFixed(0)}% (${wins}/${runs.length}) — core depth/difficulty can be bypassed by minimal effort.`,
        evidence: {
          strategyId,
          wins,
          runs: runs.length,
          winRate: Number(winRate.toFixed(3)),
          meanProgress: Number(meanProgress.toFixed(3)),
          maxAllowedWinRate,
        },
      });
    } else if (meanProgress > maxAllowedProgress) {
      findings.push({
        code: 'LAZY_WIN_EXPLOIT',
        severity: 'warn',
        message: `Lazy strategy "${strategyId}" reached ${(meanProgress * 100).toFixed(0)}% progress without winning — margin against lazy play is dangerously thin.`,
        evidence: {
          strategyId,
          wins,
          runs: runs.length,
          winRate: Number(winRate.toFixed(3)),
          meanProgress: Number(meanProgress.toFixed(3)),
          maxAllowedProgress,
        },
      });
    }
  }

  if (grouped.size < minDistinctStrategies) {
    findings.push({
      code: 'LAZY_WIN_EXPLOIT',
      severity: 'warn',
      message: `Only ${grouped.size} lazy strategy tested (expected >= ${minDistinctStrategies}) — single-strawman controls can hide real lazy-win exploits.`,
      evidence: {
        strategyCount: grouped.size,
        minDistinctStrategies,
      },
    });
  }

  const hasFail = findings.some((f) => f.severity === 'fail');
  const hasWarn = findings.some((f) => f.severity === 'warn');
  const status: ExperienceGateStatus = hasFail ? 'fail' : hasWarn ? 'warn' : 'pass';

  return {
    status,
    findings,
    strategyCount: grouped.size,
    exploitingStrategies,
    worstLazyWinRate,
    worstLazyProgress,
    summaries,
  };
}
