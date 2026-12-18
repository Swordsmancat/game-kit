/**
 * Balance Lab simulation and analyzer command execution extracted from dispatcher.ts.
 * Enforces tuning/holdout split isolation, full merged cross-parameter validation,
 * terminal-state awareness, and zero-reallocation cached parameter maps.
 */
import { createMemoryStorage } from '@game-kit/core';
import {
  CONSOLE_PROTOCOL_VERSION,
  type ConsoleResponse,
  type SessionManager,
} from '@game-kit/plugin-dev-console/pure';
import {
  validateParameterOverrides,
  type ParameterValue,
} from '@game-kit/plugin-tuning/pure';
import {
  analyzeDeadStat,
  analyzeDominantStrategy,
  analyzeEconomyFlow,
  runConstrainedSearch,
  runPairedComparison,
  runParameterSweep,
  type BalanceParamValue,
  type ExperimentCandidate,
  type ExperimentConstraint,
  type SearchDimension,
} from '@game-kit/sim-tools';

export interface ExperimentSpec {
  readonly protocolVersion?: number;
  readonly game: string;
  readonly scenario?: string;
  readonly base?: 'default' | Readonly<Record<string, BalanceParamValue>>;
  readonly candidates?: readonly ExperimentCandidate[];
  readonly policies: readonly string[];
  readonly seeds: Readonly<Record<string, readonly number[]>> | readonly number[];
  readonly metrics: readonly string[];
  readonly constraints?: readonly ExperimentConstraint[];
  readonly maxStepsPerRun?: number;
  readonly space?: readonly SearchDimension[];
  readonly objectives?: readonly { readonly metric: string; readonly direction: 'max' | 'min' }[];
  readonly budget?: number;
  readonly searchSeed?: number;
}

export interface SimCommandRequest {
  readonly game?: string;
  readonly experiment?: ExperimentSpec;
  readonly split?: string;
  readonly param?: string;
  readonly values?: readonly BalanceParamValue[];
  readonly budget?: number;
  readonly analyzer?: 'dominant-strategy' | 'dead-stat' | 'economy-flow';
  readonly field?: string;
  readonly metric?: string;
}

function makeErr(
  requestId: string,
  code: NonNullable<ConsoleResponse['error']>['code'],
  message: string,
  details?: unknown,
): ConsoleResponse {
  return {
    protocolVersion: CONSOLE_PROTOCOL_VERSION,
    requestId,
    ok: false,
    error: { code, message, details },
  };
}

function checkSeedSplitLeakage(seeds: ExperimentSpec['seeds']): readonly number[] {
  if (Array.isArray(seeds)) return [];
  const rec = seeds as Readonly<Record<string, readonly number[]>>;
  const tuning = rec.tuning;
  const holdout = rec.holdout;
  if (!Array.isArray(tuning) || !Array.isArray(holdout)) return [];
  const tuningSet = new Set(tuning);
  const overlap: number[] = [];
  for (const s of holdout) {
    if (tuningSet.has(s) && !overlap.includes(s)) overlap.push(s);
  }
  return overlap;
}

function resolveSeeds(seeds: ExperimentSpec['seeds'], split?: string): readonly number[] | null {
  if (Array.isArray(seeds)) return seeds;
  const record = seeds as Readonly<Record<string, readonly number[]>>;
  const key = split ?? 'tuning';
  return record[key] ?? null;
}

export function runSimulationCommand(
  manager: SessionManager,
  kind: 'sim.compare' | 'sim.sweep' | 'sim.search' | 'sim.run' | 'analyze.lab',
  req: SimCommandRequest,
  requestId: string,
): ConsoleResponse {
  const exp = req.experiment;
  if (!exp) {
    return makeErr(requestId, 'INVALID_PLAN', `${kind} requires an experiment payload`);
  }
  const adapter = manager.getAdapter(req.game ?? exp.game);
  if (!adapter) {
    return makeErr(requestId, 'GAME_NOT_FOUND', `Unknown game "${req.game ?? exp.game}"`);
  }
  const scenarioId = exp.scenario ?? adapter.defaultScenario;
  const scenario = adapter.scenarios.find((s) => s.id === scenarioId);
  if (!scenario) {
    return makeErr(requestId, 'SCENARIO_NOT_FOUND', `Unknown scenario "${scenarioId}"`);
  }
  const overlap = checkSeedSplitLeakage(exp.seeds);
  if (overlap.length > 0) {
    return makeErr(
      requestId,
      'INVALID_PLAN',
      `Seed leakage detected: tuning and holdout splits overlap on seeds [${overlap.join(', ')}]`,
      { overlap },
    );
  }
  const seeds = resolveSeeds(exp.seeds, req.split);
  if (!seeds || seeds.length === 0) {
    return makeErr(requestId, 'INVALID_PLAN', `No seeds found for split "${req.split ?? 'tuning'}"`);
  }

  const policies = [];
  for (const pid of exp.policies) {
    const pol = adapter.policies.find((p) => p.id === pid);
    if (!pol) return makeErr(requestId, 'INVALID_PLAN', `Unknown policy "${pid}" for game "${adapter.id}"`);
    policies.push(pol);
  }
  const metrics = [];
  for (const mid of exp.metrics) {
    const met = adapter.metrics.find((m) => m.id === mid);
    if (!met) return makeErr(requestId, 'INVALID_PLAN', `Unknown metric "${mid}" for game "${adapter.id}"`);
    metrics.push(met);
  }

  const baseValues: Record<string, ParameterValue> = {};
  for (const p of adapter.parameters.parameters) baseValues[p.id] = p.defaultValue;
  const baseOverrides = exp.base && exp.base !== 'default' ? exp.base : {};
  if (Object.keys(baseOverrides).length > 0) {
    const check = validateParameterOverrides(adapter.parameters, baseValues, baseOverrides);
    if (!check.ok) {
      return makeErr(
        requestId,
        'PARAMETER_VALIDATION_FAILED',
        check.issues.map((i) => i.message).join('; '),
        check.issues,
      );
    }
  }

  // Cache merged parameter object per candidate overrides reference to avoid per-step allocation.
  const mergedParamsCache = new WeakMap<
    Readonly<Record<string, BalanceParamValue>>,
    Readonly<Record<string, ParameterValue>>
  >();
  const resolveParams = (
    overrides: Readonly<Record<string, BalanceParamValue>>,
  ): Readonly<Record<string, ParameterValue>> => {
    const cached = mergedParamsCache.get(overrides);
    if (cached) return cached;
    const merged = Object.freeze({ ...baseValues, ...overrides });
    mergedParamsCache.set(overrides, merged);
    return merged;
  };

  const common = {
    gameVersion: adapter.gameVersion,
    contentVersion: adapter.contentVersion,
    baseOverrides,
    policies,
    seeds,
    maxStepsPerRun: exp.maxStepsPerRun ?? 64,
    metrics,
    constraints: exp.constraints,
    isTerminal: adapter.isTerminal,
    createInitialState: (seed: number, overrides: Readonly<Record<string, BalanceParamValue>>) =>
      scenario.createInitialState(seed, resolveParams(overrides), createMemoryStorage()),
    applyAction: (
      state: unknown,
      action: { readonly kind: string },
      overrides: Readonly<Record<string, BalanceParamValue>>,
    ) => adapter.applyAction(state, action, resolveParams(overrides)).state,
    detectAnomaly: adapter.detectAnomaly,
    extractCheckpoint: adapter.extractCheckpoint,
  };

  if (kind === 'analyze.lab') {
    const analyzer = req.analyzer ?? 'dominant-strategy';
    if (analyzer === 'dominant-strategy') {
      const report = runPairedComparison({ ...common, candidates: [] });
      const targetMetric = req.metric ?? exp.metrics[0] ?? 'finalScore';
      return {
        protocolVersion: CONSOLE_PROTOCOL_VERSION,
        requestId,
        ok: true,
        data: analyzeDominantStrategy(report, { metric: targetMetric }),
      };
    }
    const mergedBase = resolveParams(baseOverrides);
    const readField = (st: unknown, field: string): number | null => {
      if (typeof st !== 'object' || st === null) return null;
      const val = (st as Record<string, unknown>)[field];
      return typeof val === 'number' && Number.isFinite(val) ? val : null;
    };
    if (analyzer === 'dead-stat') {
      const field = req.field ?? 'hull';
      const outcomeField = req.metric ?? 'score';
      return {
        protocolVersion: CONSOLE_PROTOCOL_VERSION,
        requestId,
        ok: true,
        data: analyzeDeadStat({
          field,
          policies,
          seeds,
          maxStepsPerRun: common.maxStepsPerRun,
          createInitialState: (seed) => scenario.createInitialState(seed, mergedBase, createMemoryStorage()),
          applyAction: (st, act) => adapter.applyAction(st, act, mergedBase).state,
          extractField: (st) => readField(st, field),
          extractOutcome: (st) => readField(st, outcomeField),
        }),
      };
    }
    const resource = req.field ?? 'gold';
    return {
      protocolVersion: CONSOLE_PROTOCOL_VERSION,
      requestId,
      ok: true,
      data: analyzeEconomyFlow({
        resource,
        policies,
        seeds,
        maxStepsPerRun: common.maxStepsPerRun,
        createInitialState: (seed) => scenario.createInitialState(seed, mergedBase, createMemoryStorage()),
        applyAction: (st, act) => adapter.applyAction(st, act, mergedBase).state,
        extractResource: (st) => readField(st, resource),
      }),
    };
  }

  if (kind === 'sim.sweep') {
    const param = req.param;
    const values = req.values;
    if (!param || !values || values.length === 0) {
      return makeErr(requestId, 'INVALID_PLAN', 'sim.sweep requires param and non-empty values');
    }
    for (const v of values) {
      const check = validateParameterOverrides(
        adapter.parameters,
        { ...baseValues, ...baseOverrides },
        { [param]: v },
      );
      if (!check.ok) {
        return makeErr(
          requestId,
          'PARAMETER_VALIDATION_FAILED',
          check.issues.map((i) => i.message).join('; '),
          check.issues,
        );
      }
    }
    const report = runParameterSweep({ ...common, param, values });
    return { protocolVersion: CONSOLE_PROTOCOL_VERSION, requestId, ok: true, data: report };
  }

  if (kind === 'sim.search') {
    const space = exp.space ?? [];
    if (space.length === 0) {
      return makeErr(requestId, 'INVALID_PLAN', 'sim.search requires non-empty experiment.space');
    }
    // 1. Validate individual parameter types/ranges/steps without cross-parameter constraints
    for (const dim of space) {
      for (const v of dim.values) {
        const check = validateParameterOverrides(
          adapter.parameters,
          { ...baseValues, ...baseOverrides },
          { [dim.param]: v },
          { skipConstraints: true },
        );
        if (!check.ok) {
          return makeErr(
            requestId,
            'PARAMETER_VALIDATION_FAILED',
            check.issues.map((i) => i.message).join('; '),
            check.issues,
          );
        }
      }
    }
    // 2. Validate every generated combination against full cross-parameter constraints
    const report = runConstrainedSearch({
      ...common,
      space,
      objectives: exp.objectives ?? [],
      budget: req.budget ?? exp.budget ?? 16,
      searchSeed: exp.searchSeed,
      validateOverrides: (merged) => {
        const check = validateParameterOverrides(adapter.parameters, baseValues, merged);
        return check.ok ? [] : check.issues.map((i) => i.message);
      },
    });
    return { protocolVersion: CONSOLE_PROTOCOL_VERSION, requestId, ok: true, data: report };
  }

  const candidates = kind === 'sim.run' ? [] : (exp.candidates ?? []);
  for (const cand of candidates) {
    const check = validateParameterOverrides(
      adapter.parameters,
      { ...baseValues, ...baseOverrides },
      cand.overrides,
    );
    if (!check.ok) {
      return makeErr(
        requestId,
        'PARAMETER_VALIDATION_FAILED',
        check.issues.map((i) => i.message).join('; '),
        check.issues,
      );
    }
  }
  const report = runPairedComparison({ ...common, candidates });
  return { protocolVersion: CONSOLE_PROTOCOL_VERSION, requestId, ok: true, data: report };
}
