/**
 * Peak-moment intensity & Setup->Payoff cascade diagnostic (pure, DOM-free).
 * Catches timid "polite" climax buttons (low burst ratio) and flat single-beat activations lacking domino cascade.
 */
import type {
  ClimaxBurstOptions,
  ClimaxBurstReport,
  ExperienceFinding,
  ExperienceGateStatus,
} from './types';

function median(values: readonly number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

export function analyzeClimaxBurst(options: ClimaxBurstOptions): ClimaxBurstReport {
  const {
    samples,
    minBurstRatio = 2.5,
    minCascadeDepth = 2,
    minSetupCount = 1,
  } = options;

  if (!samples.length) {
    return {
      status: 'uncovered',
      findings: [],
      sampleCount: 0,
      medianBurstRatio: null,
      medianCascadeDepth: null,
      medianSetupCount: null,
    };
  }

  const ratios: number[] = [];
  const cascades: number[] = [];
  const setups: number[] = [];

  for (const s of samples) {
    if (Number.isFinite(s.baselineOutput) && s.baselineOutput > 0 && Number.isFinite(s.climaxOutput)) {
      ratios.push(s.climaxOutput / s.baselineOutput);
    }
    if (Number.isFinite(s.cascadeDepth)) {
      cascades.push(s.cascadeDepth);
    }
    if (s.setupCount !== undefined && Number.isFinite(s.setupCount)) {
      setups.push(s.setupCount);
    }
  }

  const medianBurstRatio = median(ratios);
  const medianCascadeDepth = median(cascades);
  const medianSetupCount = median(setups);

  const findings: ExperienceFinding[] = [];

  if (medianBurstRatio !== null && medianBurstRatio < minBurstRatio) {
    findings.push({
      code: 'TIMID_CLIMAX_PAYOFF',
      severity: 'fail',
      message: `Climax payoff burst ratio is only ${medianBurstRatio.toFixed(2)}x baseline (required >= ${minBurstRatio.toFixed(2)}x); peak moment feels timid.`,
      evidence: {
        medianBurstRatio: Number(medianBurstRatio.toFixed(2)),
        minBurstRatio,
        sampleCount: samples.length,
      },
    });
  }

  if (medianCascadeDepth !== null && medianCascadeDepth < minCascadeDepth) {
    findings.push({
      code: 'NO_SETUP_PAYOFF_CASCADE',
      severity: 'fail',
      message: `Climax cascade depth is only ${medianCascadeDepth.toFixed(1)} step(s) (required >= ${minCascadeDepth}); lacks multi-step domino/synergy payoff.`,
      evidence: {
        medianCascadeDepth: Number(medianCascadeDepth.toFixed(2)),
        minCascadeDepth,
        sampleCount: samples.length,
      },
    });
  } else if (medianSetupCount !== null && medianSetupCount < minSetupCount) {
    findings.push({
      code: 'NO_SETUP_PAYOFF_CASCADE',
      severity: 'fail',
      message: `Climax trigger has median setup count ${medianSetupCount.toFixed(1)} (< ${minSetupCount}); payoff is decoupled from player setup.`,
      evidence: {
        medianSetupCount: Number(medianSetupCount.toFixed(2)),
        minSetupCount,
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
    sampleCount: samples.length,
    medianBurstRatio,
    medianCascadeDepth,
    medianSetupCount,
  };
}
