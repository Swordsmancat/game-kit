/**
 * Multi-run incremental / roguelite progression pacing diagnostic (pure, DOM-free).
 * Catches Run 1 trivial clears, 1-run full shop buyouts, dead stall runs, and flat progression.
 */
import type {
  ExperienceFinding,
  ExperienceGateStatus,
  ProgressionCurveOptions,
  ProgressionCurveReport,
} from './types';

export function analyzeProgressionCurve(options: ProgressionCurveOptions): ProgressionCurveReport {
  const {
    runs,
    totalTreeNodes,
    requireRun1Wall = true,
    maxRun1Buys = 2,
    maxRun1PoolShare = 0.65,
    forbidDeadStallRuns = true,
    requireEventualClear = true,
  } = options;

  if (!runs.length) {
    return {
      status: 'uncovered',
      findings: [],
      totalRuns: 0,
      run1Won: null,
      run1Buys: null,
      firstWinRun: null,
      deadStallRuns: 0,
      progressLiftRatio: null,
    };
  }

  const ordered = [...runs].sort((a, b) => a.run - b.run);
  const run1 = ordered[0]!;
  const firstWin = ordered.find((r) => r.won);
  const firstWinRun = firstWin ? firstWin.run : null;

  const bestProgress = Math.max(...ordered.map((r) => r.progress));
  const progressLiftRatio = run1.progress > 0 ? bestProgress / run1.progress : null;

  let deadStallRuns = 0;
  for (const step of ordered) {
    if (firstWinRun !== null && step.run >= firstWinRun) break;
    if (!step.won && step.upgradesBought === 0) {
      deadStallRuns += 1;
    }
  }

  const findings: ExperienceFinding[] = [];

  if (requireRun1Wall && run1.won) {
    findings.push({
      code: 'TRIVIAL_RUN1_CLEAR',
      severity: 'fail',
      message: `Run 1 cleared the chapter with zero upgrades (progress=${run1.progress}); incremental/roguelite pacing lacks an initial difficulty wall.`,
      evidence: { run1Won: true, run1Progress: run1.progress, run1Earned: run1.earned },
    });
  }

  const run1PoolShare =
    totalTreeNodes && totalTreeNodes > 0 && run1.unlockedNodes !== undefined
      ? run1.unlockedNodes / totalTreeNodes
      : null;

  if (run1.upgradesBought > maxRun1Buys || (run1PoolShare !== null && run1PoolShare >= maxRun1PoolShare && run1.upgradesBought > maxRun1Buys)) {
    findings.push({
      code: 'SHOP_BUYOUT_COLLAPSE',
      severity: 'fail',
      message: `Run 1 bought ${run1.upgradesBought} upgrades (limit <= ${maxRun1Buys}), collapsing multi-run progressive unlocking into a 1-run buyout.`,
      evidence: {
        run1Buys: run1.upgradesBought,
        maxRun1Buys,
        run1Earned: run1.earned,
        run1PoolShare: run1PoolShare !== null ? Number(run1PoolShare.toFixed(3)) : null,
      },
    });
  } else if (totalTreeNodes && totalTreeNodes >= 4 && run1.upgradesBought >= Math.ceil(totalTreeNodes * maxRun1PoolShare)) {
    findings.push({
      code: 'SHOP_BUYOUT_COLLAPSE',
      severity: 'fail',
      message: `Run 1 bought ${run1.upgradesBought}/${totalTreeNodes} nodes in one run (>= ${Math.round(maxRun1PoolShare * 100)}% of tree).`,
      evidence: { run1Buys: run1.upgradesBought, totalTreeNodes },
    });
  }

  if (forbidDeadStallRuns && deadStallRuns > 0) {
    findings.push({
      code: 'DEAD_RUN_STALL',
      severity: 'warn',
      message: `${deadStallRuns} pre-clear run(s) ended with 0 affordable upgrades, causing frustrating dead runs.`,
      evidence: { deadStallRuns, totalRuns: ordered.length },
    });
  }

  if (requireEventualClear && firstWinRun === null) {
    findings.push({
      code: 'FLAT_PROGRESSION',
      severity: 'fail',
      message: `No breakthrough victory achieved across ${ordered.length} upgraded runs.`,
      evidence: {
        totalRuns: ordered.length,
        run1Progress: run1.progress,
        bestProgress,
        progressLiftRatio: progressLiftRatio !== null ? Number(progressLiftRatio.toFixed(2)) : null,
      },
    });
  } else if (
    !run1.won &&
    ordered.length >= 3 &&
    progressLiftRatio !== null &&
    progressLiftRatio < 1.3
  ) {
    findings.push({
      code: 'FLAT_PROGRESSION',
      severity: 'fail',
      message: `Upgrades produced minimal progress lift (${progressLiftRatio.toFixed(2)}x < 1.30x across ${ordered.length} runs).`,
      evidence: { run1Progress: run1.progress, bestProgress, progressLiftRatio: Number(progressLiftRatio.toFixed(2)) },
    });
  }

  const status: ExperienceGateStatus = findings.some((f) => f.severity === 'fail')
    ? 'fail'
    : findings.some((f) => f.severity === 'warn')
      ? 'warn'
      : 'pass';

  return {
    status,
    findings,
    totalRuns: ordered.length,
    run1Won: run1.won,
    run1Buys: run1.upgradesBought,
    firstWinRun,
    deadStallRuns,
    progressLiftRatio,
  };
}
