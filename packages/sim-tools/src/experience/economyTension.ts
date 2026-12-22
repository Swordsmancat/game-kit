/**
 * Economy scarcity & difficulty tension diagnostic (pure, DOM-free).
 * Catches the classic AI "too easy + bloated gold" reward-hacking blindspot:
 *   1. OVERFUNDED_ECONOMY: winning builds hoard excessive idle currency (>30% unspent).
 *   2. UNDERBUILT_STOMP: a credible casual/no-upgrade/no-maze central baseline STILL clears easily.
 *   3. ZERO_PRESSURE_CRUISE: winning runs finish at untouched ~100% HP while spawn-camping threats early.
 */
import type {
  EconomyTensionOptions,
  EconomyTensionReport,
  EconomyTensionRun,
  ExperienceFinding,
  ExperienceGateStatus,
} from './types';

function mean(values: readonly number[]): number | null {
  if (!values.length) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function unspentRatio(run: EconomyTensionRun): number {
  if (run.totalEarned <= 0) return 0;
  return Math.max(0, run.endUnspent) / run.totalEarned;
}

export function analyzeEconomyTension(options: EconomyTensionOptions): EconomyTensionReport {
  const {
    intendedRuns,
    underbuiltControl = [],
    maxEndUnspentRatio = 0.3,
    maxUnderbuiltWinRate = 0.35,
    maxUnderbuiltProgress = 0.9,
    minUnderbuiltHealthForStomp = 0.65,
    maxUntouchedHealthRatio = 0.98,
    minMeanThreatDepth = 0.48,
  } = options;

  if (!intendedRuns.length) {
    return {
      status: 'uncovered',
      findings: [],
      intendedRunCount: 0,
      underbuiltRunCount: underbuiltControl.length,
      meanEndUnspentRatio: null,
      meanMinHealthRatio: null,
      meanThreatDepth: null,
      underbuiltWinRate: null,
      underbuiltMeanProgress: null,
    };
  }

  const winningIntended = intendedRuns.filter((r) => r.won);
  const econPool = winningIntended.length > 0 ? winningIntended : intendedRuns;

  const meanEndUnspentRatio = mean(econPool.map(unspentRatio));
  const healthSamples = econPool
    .map((r) => r.minHealthRatio)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const meanMinHealthRatio = mean(healthSamples);
  const depthSamples = econPool
    .map((r) => r.meanThreatDepth)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const meanThreatDepth = mean(depthSamples);

  const underbuiltWinRate =
    underbuiltControl.length > 0
      ? underbuiltControl.filter((r) => r.won).length / underbuiltControl.length
      : null;
  const underbuiltProgressSamples = underbuiltControl
    .map((r) => r.progressRatio ?? (r.won ? 1 : 0))
    .filter((v): v is number => Number.isFinite(v));
  const underbuiltMeanProgress = mean(underbuiltProgressSamples);
  const underbuiltHealthSamples = underbuiltControl
    .map((r) => r.minHealthRatio)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const underbuiltMeanHealth = mean(underbuiltHealthSamples);

  const findings: ExperienceFinding[] = [];

  if (meanEndUnspentRatio !== null && meanEndUnspentRatio > maxEndUnspentRatio) {
    findings.push({
      code: 'OVERFUNDED_ECONOMY',
      severity: 'fail',
      message: `Winning runs leave ${(meanEndUnspentRatio * 100).toFixed(1)}% of total earned currency unspent (limit <= ${(maxEndUnspentRatio * 100).toFixed(0)}%); resource scarcity and build tradeoffs collapse.`,
      evidence: {
        meanEndUnspentRatio: Number(meanEndUnspentRatio.toFixed(3)),
        maxEndUnspentRatio,
        sampledRuns: econPool.length,
      },
    });
  }

  if (underbuiltControl.length > 0 && underbuiltWinRate !== null) {
    const stompByWin = underbuiltWinRate >= maxUnderbuiltWinRate;
    const stompByCruise =
      underbuiltMeanProgress !== null &&
      underbuiltMeanProgress >= maxUnderbuiltProgress &&
      (underbuiltMeanHealth === null || underbuiltMeanHealth >= minUnderbuiltHealthForStomp);
    if (stompByWin || stompByCruise) {
      findings.push({
        code: 'UNDERBUILT_STOMP',
        severity: 'fail',
        message: `Underbuilt/no-upgrade baseline still clears easily (winRate=${(underbuiltWinRate * 100).toFixed(0)}%, progress=${((underbuiltMeanProgress ?? 0) * 100).toFixed(0)}%); enemy difficulty is too soft and upgrades/mazing feel optional.`,
        evidence: {
          underbuiltWinRate: Number(underbuiltWinRate.toFixed(3)),
          maxUnderbuiltWinRate,
          underbuiltMeanProgress: underbuiltMeanProgress !== null ? Number(underbuiltMeanProgress.toFixed(3)) : null,
          underbuiltMeanHealth: underbuiltMeanHealth !== null ? Number(underbuiltMeanHealth.toFixed(3)) : null,
        },
      });
    }
  }

  if (
    winningIntended.length > 0 &&
    meanMinHealthRatio !== null &&
    meanThreatDepth !== null &&
    meanMinHealthRatio >= maxUntouchedHealthRatio &&
    meanThreatDepth < minMeanThreatDepth
  ) {
    findings.push({
      code: 'ZERO_PRESSURE_CRUISE',
      severity: 'fail',
      message: `Winning runs finish nearly untouched (minHealth=${(meanMinHealthRatio * 100).toFixed(0)}%) while melting threats near entry (meanThreatDepth=${(meanThreatDepth * 100).toFixed(0)}% < ${(minMeanThreatDepth * 100).toFixed(0)}%); combat lacks mid-arena tension.`,
      evidence: {
        meanMinHealthRatio: Number(meanMinHealthRatio.toFixed(3)),
        maxUntouchedHealthRatio,
        meanThreatDepth: Number(meanThreatDepth.toFixed(3)),
        minMeanThreatDepth,
      },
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
    intendedRunCount: intendedRuns.length,
    underbuiltRunCount: underbuiltControl.length,
    meanEndUnspentRatio,
    meanMinHealthRatio,
    meanThreatDepth,
    underbuiltWinRate,
    underbuiltMeanProgress,
  };
}
