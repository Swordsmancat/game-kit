/**
 * Single-parameter sweep built on top of paired comparison.
 */
import { runPairedComparison } from './comparison';
import type {
  ExperimentCandidate,
  ParameterSweepOptions,
  ParameterSweepReport,
} from './types';

/** Sweeps a single parameter across candidate values on paired seeds and policies. */
export function runParameterSweep<TState, TAction, TCheckpoint = unknown>(
  options: ParameterSweepOptions<TState, TAction, TCheckpoint>,
): ParameterSweepReport<TAction, TCheckpoint> {
  const candidates: ExperimentCandidate[] = options.values.map((v) => ({
    id: `${options.param}=${String(v)}`,
    overrides: { [options.param]: v },
  }));
  const report = runPairedComparison({ ...options, candidates });
  return {
    ...report,
    param: options.param,
    values: [...options.values],
  };
}
