import type { ClimaxBurstOptions, ClimaxBurstReport, ExperienceFinding } from './types';

function median(values: number[]): number | null {
  if (!values.length) return null;
  values.sort((a, b) => a - b);
  const mid = Math.floor(values.length / 2);
  return values.length % 2 === 1 ? values[mid]! : (values[mid - 1]! + values[mid]!) / 2;
}

export function analyzeClimaxBurst(options: ClimaxBurstOptions): ClimaxBurstReport {
  const { samples, minBurstRatio = 2.5, minCascadeDepth = 2, minSetupCount = 1, required = false } = options;
  const ratios: number[] = [], cascades: number[] = [], setups: number[] = [];
  for (const s of samples) {
    if (Number.isFinite(s.baselineOutput) && s.baselineOutput > 0 && Number.isFinite(s.climaxOutput / s.baselineOutput)) {
      ratios.push(s.climaxOutput / s.baselineOutput);
    }
    if (Number.isFinite(s.cascadeDepth)) cascades.push(s.cascadeDepth);
    if (s.setupCount !== undefined && Number.isFinite(s.setupCount)) setups.push(s.setupCount);
  }
  const medianBurstRatio = median(ratios), medianCascadeDepth = median(cascades), medianSetupCount = median(setups);
  const findings: ExperienceFinding[] = [];
  const enforced = typeof required === 'boolean' ? required : required.length > 0;
  let missing = false;
  for (const [metric, value, threshold] of [
    ['burst', medianBurstRatio, minBurstRatio], ['cascade', medianCascadeDepth, minCascadeDepth], ['setup', medianSetupCount, minSetupCount],
  ] as const) {
    // A full legacy gate checks optional setup only when measured or explicitly requested.
    const gate = typeof required === 'boolean'
      ? required && (metric !== 'setup' || value !== null || options.minSetupCount !== undefined) : required.includes(metric);
    if (value === null) { missing ||= gate; continue; }
    if (value < threshold) findings.push({
      code: metric === 'burst' ? 'TIMID_CLIMAX_PAYOFF' : 'NO_SETUP_PAYOFF_CASCADE',
      severity: gate ? 'fail' : 'warn',
      message: `Median ${metric} ${value.toFixed(2)} is below the ${gate ? 'required' : 'reference'} value ${threshold}.`,
      evidence: { metric, value, threshold, sampleCount: samples.length },
    });
  }
  const failed = findings.some(f => f.severity === 'fail');
  const gateStatus = !enforced ? null : failed ? 'fail' : missing ? 'uncovered' : 'pass';
  const uncovered = missing || !(ratios.length || cascades.length || setups.length);
  return {
    status: failed ? 'fail' : uncovered ? 'uncovered' : findings.length ? 'warn' : 'pass', gateStatus, enforced,
    findings, sampleCount: samples.length, medianBurstRatio, medianCascadeDepth, medianSetupCount,
  };
}
