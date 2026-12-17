/**
 * Pure headless batch simulator (ZERO DOM, ZERO Node I/O).
 * Reuses real gameplay reducers across a sweep of seeds to surface:
 * - Metric distributions (min, max, mean, p50, p95)
 * - Unreachable content IDs across the simulated runs
 * - Reproducible anomaly records (seed, rules/content version, input log, first anomaly checkpoint)
 */
import { Rng } from '@game-kit/core';

export interface MetricSummary {
  readonly count: number;
  readonly min: number;
  readonly max: number;
  readonly mean: number;
  readonly p50: number;
  readonly p95: number;
}

export interface BatchAnomalyRecord<TAction, TCheckpoint = unknown> {
  readonly seed: number;
  readonly gameVersion: string;
  readonly contentVersion: string;
  readonly stepIndex: number;
  readonly reason: string;
  readonly inputs: readonly TAction[];
  readonly checkpoint: TCheckpoint;
}

export interface BatchSimOptions<TState, TAction, TCheckpoint = unknown> {
  readonly gameVersion: string;
  readonly contentVersion: string;
  readonly seeds: readonly number[];
  readonly maxStepsPerRun: number;
  readonly createInitialState: (seed: number) => TState;
  readonly applyAction: (state: TState, action: TAction) => TState;
  /** Returns next action to take, or `null` when the run is finished. */
  readonly decideAction: (state: TState, stepIndex: number, rng: Rng) => TAction | null;
  /** Optional invariant/anomaly detector checked after each step; return reason string if anomalous. */
  readonly detectAnomaly?: (state: TState, stepIndex: number) => string | null;
  /** Optional checkpoint serializer attached to anomaly records. */
  readonly snapshotCheckpoint?: (state: TState) => TCheckpoint;
  /** Numeric metrics extracted at end of each run (e.g., `{ score, turns, gold }`). */
  readonly extractMetrics: (finalState: TState, stepsExecuted: number) => Readonly<Record<string, number>>;
  /** Optional content reachability tracking: returns content IDs touched by this state. */
  readonly extractVisitedContent?: (state: TState) => readonly string[];
  /** Universe of content IDs to check reachability against. */
  readonly allContentIds?: readonly string[];
}

export interface BatchSimReport<TAction, TCheckpoint = unknown> {
  readonly gameVersion: string;
  readonly contentVersion: string;
  readonly runs: number;
  readonly anomalyCount: number;
  readonly anomalies: readonly BatchAnomalyRecord<TAction, TCheckpoint>[];
  readonly metrics: Readonly<Record<string, MetricSummary>>;
  readonly visitedContentCount: number;
  readonly totalContentCount: number;
  readonly unreachableContentIds: readonly string[];
}

function summarizeNumbers(values: readonly number[]): MetricSummary {
  if (values.length === 0) {
    return { count: 0, min: 0, max: 0, mean: 0, p50: 0, p95: 0 };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const pick = (q: number): number => {
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(q * (sorted.length - 1))));
    return sorted[idx] ?? 0;
  };
  return {
    count: sorted.length,
    min: sorted[0] ?? 0,
    max: sorted[sorted.length - 1] ?? 0,
    mean: Number((sum / sorted.length).toFixed(3)),
    p50: pick(0.5),
    p95: pick(0.95),
  };
}

export function runBatchSimulation<TState, TAction, TCheckpoint = unknown>(
  options: BatchSimOptions<TState, TAction, TCheckpoint>,
): BatchSimReport<TAction, TCheckpoint> {
  const metricBuckets = new Map<string, number[]>();
  const visitedContent = new Set<string>();
  const anomalies: BatchAnomalyRecord<TAction, TCheckpoint>[] = [];

  for (const seed of options.seeds) {
    const rng = new Rng(seed ^ 0x9e3779b9);
    let state = options.createInitialState(seed);
    const inputs: TAction[] = [];
    let anomalyRecorded = false;

    if (options.extractVisitedContent) {
      for (const id of options.extractVisitedContent(state)) visitedContent.add(id);
    }

    let stepIndex = 0;
    while (stepIndex < options.maxStepsPerRun) {
      const action = options.decideAction(state, stepIndex, rng);
      if (action === null) break;
      inputs.push(action);
      state = options.applyAction(state, action);
      stepIndex += 1;

      if (options.extractVisitedContent) {
        for (const id of options.extractVisitedContent(state)) visitedContent.add(id);
      }

      if (!anomalyRecorded && options.detectAnomaly) {
        const reason = options.detectAnomaly(state, stepIndex);
        if (reason) {
          anomalyRecorded = true;
          anomalies.push({
            seed,
            gameVersion: options.gameVersion,
            contentVersion: options.contentVersion,
            stepIndex,
            reason,
            inputs: [...inputs],
            checkpoint: options.snapshotCheckpoint
              ? options.snapshotCheckpoint(state)
              : (state as unknown as TCheckpoint),
          });
        }
      }
    }

    const runMetrics = options.extractMetrics(state, stepIndex);
    for (const [k, v] of Object.entries(runMetrics)) {
      let arr = metricBuckets.get(k);
      if (!arr) {
        arr = [];
        metricBuckets.set(k, arr);
      }
      arr.push(v);
    }
  }

  const metrics: Record<string, MetricSummary> = {};
  for (const [k, values] of metricBuckets.entries()) {
    metrics[k] = summarizeNumbers(values);
  }

  const allIds = options.allContentIds ?? [];
  const unreachableContentIds = allIds.filter((id) => !visitedContent.has(id));

  return {
    gameVersion: options.gameVersion,
    contentVersion: options.contentVersion,
    runs: options.seeds.length,
    anomalyCount: anomalies.length,
    anomalies,
    metrics,
    visitedContentCount: visitedContent.size,
    totalContentCount: allIds.length,
    unreachableContentIds,
  };
}
