import { runParameterSweep } from './sweep';
import type { BalanceParamValue, PairedMetricDelta, ParameterSweepOptions } from './types';

export interface SensitivityPoint {
  readonly value: BalanceParamValue;
  readonly pairedCount: number;
  readonly baseMean: number | null;
  readonly candidateMean: number | null;
  readonly meanDelta: number | null;
  /** Finite difference from the effective baseline. Undefined for categorical or unchanged inputs. */
  readonly deltaPerUnit: number | null;
  readonly improvedCount: number;
  readonly regressedCount: number;
  readonly byPolicy: Readonly<Record<string, PairedMetricDelta>>;
  readonly uncovered: boolean;
}

export interface SensitivityReport {
  readonly status: 'pass' | 'warn' | 'uncovered';
  readonly param: string;
  readonly baseValue: BalanceParamValue;
  readonly metric: string;
  readonly higherIsBetter: boolean;
  readonly seeds: readonly number[];
  readonly points: readonly SensitivityPoint[];
  readonly summary: string;
}

/** Recreate the scenario on the same seeds and policy RNG streams, varying one parameter. */
export function analyzeSensitivity<TState, TAction, TCheckpoint = unknown>(
  options: ParameterSweepOptions<TState, TAction, TCheckpoint> & {
    readonly metric: string;
    readonly baseValue: BalanceParamValue;
  },
): SensitivityReport {
  const { param, metric } = options;
  const spec = options.metrics.find((m) => m.id === metric);
  if (!spec) throw new RangeError(`Unknown sensitivity metric "${metric}"`);
  const baseValue = options.baseOverrides?.[param] ?? options.baseValue;
  const sweep = runParameterSweep({
    ...options,
    baseOverrides: { ...options.baseOverrides, [param]: baseValue },
    metrics: [spec],
    constraints: [],
  });
  let pairedChanges = 0;
  let changedOutcomes = 0;
  const points = sweep.candidates.map((candidate, index): SensitivityPoint => {
    const value = options.values[index]!;
    const byPolicy: Record<string, PairedMetricDelta> = Object.create(null);
    let pairedCount = 0;
    let baseSum = 0;
    let candidateSum = 0;
    let deltaSum = 0;
    let improvedCount = 0;
    let regressedCount = 0;
    for (const policy of sweep.policies) {
      const pair = candidate.pairedDeltasByPolicy[policy]![0]!;
      byPolicy[policy] = pair;
      if (pair.meanDelta === null || pair.baseMean === null || pair.candidateMean === null) continue;
      pairedCount += pair.pairedCount;
      baseSum += pair.baseMean * pair.pairedCount;
      candidateSum += pair.candidateMean * pair.pairedCount;
      deltaSum += pair.meanDelta * pair.pairedCount;
      improvedCount += pair.improvedCount;
      regressedCount += pair.regressedCount;
    }
    if (value !== baseValue) {
      pairedChanges += pairedCount;
      changedOutcomes += improvedCount + regressedCount;
    }
    const meanDelta = pairedCount ? deltaSum / pairedCount : null;
    const deltaPerUnit = meanDelta !== null && typeof value === 'number' && typeof baseValue === 'number' && value !== baseValue
      ? meanDelta / (value - baseValue) : null;
    return {
      value, pairedCount, byPolicy, improvedCount, regressedCount, meanDelta,
      baseMean: pairedCount ? baseSum / pairedCount : null,
      candidateMean: pairedCount ? candidateSum / pairedCount : null,
      deltaPerUnit: Number.isFinite(deltaPerUnit) ? deltaPerUnit : null,
      uncovered: pairedCount === 0,
    };
  });
  return {
    status: !pairedChanges ? 'uncovered' : changedOutcomes ? 'pass' : 'warn',
    param, baseValue, metric, higherIsBetter: spec.higherIsBetter !== false, seeds: sweep.seeds, points,
    summary: !pairedChanges
      ? `No matched observations for a change to ${param}.`
      : `${metric} changed in ${changedOutcomes} of ${pairedChanges} paired observations at the tested changes to ${param}.`,
  };
}
