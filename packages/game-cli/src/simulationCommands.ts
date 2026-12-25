/** Bind a validated Balance Lab plan to an adapter, with fresh storage on every episode. */
import { createMemoryStorage } from '@game-kit/core';
import {
  CONSOLE_PROTOCOL_VERSION,
  type ConsoleResponse,
  type SessionManager,
} from '@game-kit/plugin-dev-console/pure';
import { validateParameterOverrides, type ParameterValue } from '@game-kit/plugin-tuning/pure';
import {
  analyzeActionEntropy,
  analyzeArchetypeEnvelopes,
  analyzeDeadStat,
  analyzeDominantStrategy,
  analyzeEconomyFlow,
  analyzePacingCurve,
  analyzeSensitivity,
  analyzeSkillGap,
  analyzeSynergyLift,
  analyzeTension,
  isBalanceValueList,
  parseBalanceExperiment,
  runBalanceRecommendation,
  runConstrainedSearch,
  runAdaptiveSearch,
  runPairedComparison,
  runParameterSweep,
  type BalanceParamValue,
  type ExperimentSpec,
} from '@game-kit/sim-tools';

export type { ExperimentSpec } from '@game-kit/sim-tools';

export interface SimCommandRequest {
  readonly protocolVersion?: number;
  readonly game?: string;
  readonly experiment?: ExperimentSpec;
  readonly split?: string;
  readonly param?: string;
  readonly values?: readonly BalanceParamValue[];
  readonly budget?: number;
  readonly strategy?: 'grid' | 'adaptive';
  readonly analyzer?: 'dominant-strategy' | 'dead-stat' | 'economy-flow' | 'sensitivity' | 'action-entropy' | 'skill-gap' | 'tension' | 'pacing-curve' | 'synergy-lift' | 'archetype-envelopes';
  readonly field?: string;
  readonly metric?: string;
  readonly baselinePolicy?: string;
  readonly targetPolicy?: string;
  readonly lowThreshold?: number;
}

type Overrides = Readonly<Record<string, ParameterValue>>;

function readField(state: unknown, field: string): number | null {
  if (typeof state !== 'object' || state === null || !Object.hasOwn(state, field)) return null;
  const value = (state as Record<string, unknown>)[field];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function readStringField(state: unknown, field: string): string | null {
  if (typeof state !== 'object' || state === null || !Object.hasOwn(state, field)) return null;
  const value = (state as Record<string, unknown>)[field];
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function readStringArray(state: unknown, field: string): readonly string[] {
  if (typeof state !== 'object' || state === null || !Object.hasOwn(state, field)) return [];
  const value = (state as Record<string, unknown>)[field];
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
}

export function runSimulationCommand(
  manager: SessionManager,
  kind: 'sim.compare' | 'sim.sweep' | 'sim.search' | 'sim.recommend' | 'sim.run' | 'analyze.lab',
  req: SimCommandRequest,
  requestId: string,
): ConsoleResponse {
  const envelope = { protocolVersion: CONSOLE_PROTOCOL_VERSION, requestId } as const;
  const success = (data: unknown): ConsoleResponse => ({ ...envelope, ok: true, data });
  const invalid = (message: string, details?: unknown): ConsoleResponse => ({
    ...envelope, ok: false, error: { code: 'INVALID_PLAN', message, details },
  });
  const parsed = parseBalanceExperiment(req.experiment, req.split, CONSOLE_PROTOCOL_VERSION);
  if (!parsed.ok) return invalid(parsed.message);
  const { experiment: exp, seeds } = parsed;
  if (req.protocolVersion !== undefined && req.protocolVersion !== CONSOLE_PROTOCOL_VERSION) {
    return invalid(`Expected protocolVersion ${CONSOLE_PROTOCOL_VERSION}`);
  }
  if (req.game !== undefined && req.game !== exp.game) return invalid('game must match experiment.game');
  const searching = kind === 'sim.search' || kind === 'sim.recommend';
  if (req.budget !== undefined && (!searching || !Number.isSafeInteger(req.budget) || req.budget < 1)) {
    return invalid('budget must be a positive safe integer for sim.search or sim.recommend');
  }
  if (searching && !exp.space) return invalid(`${kind} requires experiment.space`);
  const analyzer = kind === 'analyze.lab' && req.analyzer === undefined ? 'dominant-strategy' : req.analyzer;
  if (analyzer !== undefined && (kind !== 'analyze.lab' ||
      !['dominant-strategy', 'sensitivity', 'dead-stat', 'economy-flow', 'action-entropy', 'skill-gap', 'tension', 'pacing-curve', 'synergy-lift', 'archetype-envelopes'].includes(analyzer))) {
    return invalid('Unknown or misplaced analyzer');
  }
  if (req.field !== undefined && ((analyzer !== 'economy-flow' && analyzer !== 'dead-stat' && analyzer !== 'tension' &&
      analyzer !== 'pacing-curve' && analyzer !== 'synergy-lift' && analyzer !== 'archetype-envelopes') ||
      typeof req.field !== 'string' || !req.field.trim() || req.field !== req.field.trim())) {
    return invalid('field must be an identifier for economy-flow, dead-stat, tension, pacing-curve, synergy-lift, or archetype-envelopes');
  }
  if (req.metric !== undefined && (!analyzer || analyzer === 'economy-flow' || analyzer === 'action-entropy' || analyzer === 'tension' ||
      typeof req.metric !== 'string' || !req.metric.trim() || req.metric !== req.metric.trim())) {
    return invalid('Expected a metric identifier for a supported analyzer');
  }
  const adapter = manager.getAdapter(exp.game);
  if (!adapter) {
    return { ...envelope, ok: false, error: { code: 'GAME_NOT_FOUND', message: `Unknown game "${exp.game}"` } };
  }
  const scenarioId = exp.scenario ?? adapter.defaultScenario;
  const scenario = adapter.scenarios.find((s) => s.id === scenarioId);
  if (!scenario) {
    return { ...envelope, ok: false, error: { code: 'SCENARIO_NOT_FOUND', message: `Unknown scenario "${scenarioId}"` } };
  }
  const policies = [];
  for (const id of exp.policies) {
    const policy = adapter.policies.find((p) => p.id === id);
    if (!policy) return invalid(`Unknown policy "${id}" for game "${adapter.id}"`);
    policies.push(policy);
  }
  const metrics = [];
  for (const id of exp.metrics) {
    const metric = adapter.metrics.find((m) => m.id === id);
    if (!metric) return invalid(`Unknown metric "${id}" for game "${adapter.id}"`);
    metrics.push(metric);
  }
  const metric = req.metric ?? exp.metrics[0]!;
  if ((analyzer === 'dominant-strategy' || analyzer === 'sensitivity' || analyzer === 'skill-gap') && !exp.metrics.includes(metric)) {
    return invalid(`Metric "${metric}" must be in experiment.metrics`);
  }

  const defaults: Record<string, ParameterValue> = Object.create(null);
  for (const p of adapter.parameters.parameters) defaults[p.id] = p.defaultValue;
  const baseOverrides = exp.base && exp.base !== 'default' ? exp.base : {};
  const base = Object.freeze({ ...defaults, ...baseOverrides });
  const validate = (current: Overrides, changes: Overrides, skipConstraints = false): ConsoleResponse | null => {
    const check = validateParameterOverrides(adapter.parameters, current, changes, { skipConstraints });
    return check.ok ? null : invalid(check.issues.map((issue) => issue.message).join('; '), check.issues);
  };
  const baseError = validate(defaults, baseOverrides);
  if (baseError) return baseError;
  for (const candidate of exp.candidates ?? []) {
    const error = validate(base, candidate.overrides);
    if (error) return error;
  }
  // Each dimension can be valid only in combination with another. Check merged constraints during search.
  for (const dim of exp.space ?? []) {
    for (const value of dim.values) {
      const error = validate(base, { [dim.param]: value }, true);
      if (error) return error;
    }
  }

  const cache = new WeakMap<Overrides, Overrides>();
  cache.set(baseOverrides, base);
  const resolveParams = (overrides: Overrides): Overrides => {
    const cached = cache.get(overrides);
    if (cached) return cached;
    const merged = Object.freeze({ ...defaults, ...overrides });
    cache.set(overrides, merged);
    return merged;
  };
  const common = {
    gameVersion: adapter.gameVersion,
    contentVersion: adapter.contentVersion,
    baseOverrides, policies, seeds, metrics,
    maxStepsPerRun: exp.maxStepsPerRun ?? 64,
    constraints: exp.constraints,
    isTerminal: adapter.isTerminal,
    detectAnomaly: adapter.detectAnomaly,
    extractCheckpoint: adapter.extractCheckpoint,
    createInitialState: (seed: number, overrides: Overrides) =>
      scenario.createInitialState(seed, resolveParams(overrides), createMemoryStorage()),
    applyAction: (state: unknown, action: { readonly kind: string }, overrides: Overrides) =>
      adapter.applyAction(state, action, resolveParams(overrides)).state,
  };

  if (kind === 'sim.sweep' || analyzer === 'sensitivity') {
    const { param, values } = req;
    if (typeof param !== 'string' || !param.trim() || !isBalanceValueList(values)) {
      return invalid(`${analyzer ?? kind} requires param and non-empty distinct values`);
    }
    for (const value of values) {
      const error = validate(base, { [param]: value });
      if (error) return error;
    }
    return success(analyzer === 'sensitivity'
      ? analyzeSensitivity({ ...common, param, values, metric, baseValue: base[param]! })
      : runParameterSweep({ ...common, param, values }));
  }
  if (req.param !== undefined || req.values !== undefined) {
    return invalid('param and values apply only to sim.sweep and sensitivity');
  }
  if (analyzer === 'dominant-strategy') {
    const report = runPairedComparison({ ...common, candidates: [] });
    return success(analyzeDominantStrategy(report, { metric }));
  }
  if (analyzer === 'dead-stat') {
    const field = req.field ?? 'hull';
    const outcome = req.metric ?? 'score';
    const spec = metrics.find((m) => m.id === outcome);
    // Older plans use a numeric state field such as "score" instead of a registered metric.
    if (!spec && req.metric !== undefined) {
      const initial = common.createInitialState(seeds[0]!, baseOverrides);
      if (readField(initial, outcome) === null) return invalid(`Unknown outcome metric or field "${outcome}"`);
    }
    return success(analyzeDeadStat({
      ...common, field,
      extractField: (state) => readField(state, field),
      extractOutcome: spec?.extract ?? ((state) => readField(state, outcome)),
    }));
  }
  if (analyzer === 'economy-flow') {
    const resource = req.field ?? 'gold';
    const options = { ...common, resource, extractResource: (state: unknown) => readField(state, resource),
      observe: adapter.observeEconomy };
    if (!adapter.economyResources?.includes(resource)) return success(analyzeEconomyFlow(options));
    return success(analyzeEconomyFlow({
      ...options,
      applyActionWithEconomy(state, action, overrides) {
        const outcome = adapter.applyAction(state, action, resolveParams(overrides), resource);
        return { state: outcome.state, movements: outcome.movements ?? null };
      },
    }));
  }
  if (analyzer === 'action-entropy') {
    return success(analyzeActionEntropy(common));
  }
  if (analyzer === 'skill-gap') {
    const baselinePolicy = req.baselinePolicy ?? exp.policies[0]!;
    const targetPolicy = req.targetPolicy ?? exp.policies[exp.policies.length - 1]!;
    if (!exp.policies.includes(baselinePolicy) || !exp.policies.includes(targetPolicy)) {
      return invalid('baselinePolicy and targetPolicy must be included in experiment.policies');
    }
    const report = runPairedComparison({ ...common, candidates: [] });
    return success(analyzeSkillGap(report, { metric, baselinePolicy, targetPolicy }));
  }
  if (analyzer === 'tension') {
    const resource = req.field ?? 'hull';
    return success(analyzeTension({
      ...common,
      resource,
      lowThresholdRatio: req.lowThreshold,
      extractResource: (state) => readField(state, resource),
    }));
  }
  if (analyzer === 'pacing-curve') {
    const pressureField = req.field ?? 'hull';
    const outputField = req.metric ?? 'score';
    const outputSpec = metrics.find((m) => m.id === outputField);
    return success(analyzePacingCurve({
      ...common,
      extractPressure: (state) => readField(state, pressureField),
      extractOutput: (state) => outputSpec ? outputSpec.extract(state, 0, [state]) : readField(state, outputField),
    }));
  }
  if (analyzer === 'synergy-lift') {
    const tagField = req.field ?? 'bag';
    const scoreField = req.metric ?? 'score';
    const scoreSpec = metrics.find((m) => m.id === scoreField);
    return success(analyzeSynergyLift({
      ...common,
      extractTags: (state) => {
        const fieldTags = readStringArray(state, tagField);
        if (fieldTags.length > 0 || req.field !== undefined) return fieldTags;
        return adapter.extractVisitedContent ? adapter.extractVisitedContent(state) : [];
      },
      extractScore: (state) => scoreSpec ? scoreSpec.extract(state, 0, [state]) : readField(state, scoreField),
    }));
  }
  if (analyzer === 'archetype-envelopes') {
    if (!exp.archetypeEnvelopes) {
      return invalid('archetype-envelopes requires experiment.archetypeEnvelopes');
    }
    const archField = req.field ?? 'doctrine';
    const winField = req.metric ?? 'score';
    const winSpec = metrics.find((m) => m.id === winField);
    return success(analyzeArchetypeEnvelopes({
      ...common,
      envelopes: exp.archetypeEnvelopes,
      classifyArchetype: (state) => readStringField(state, archField),
      isWin: (state) => {
        const val = winSpec ? winSpec.extract(state, 0, [state]) : readField(state, winField);
        return val !== null && val > 0;
      },
    }));
  }
  if (searching) {
    const search = {
      ...common,
      space: exp.space!,
      objectives: exp.objectives ?? [],
      budget: req.budget ?? exp.budget ?? 16,
      searchSeed: exp.searchSeed,
      validateOverrides: (merged: Overrides) => {
        const check = validateParameterOverrides(adapter.parameters, defaults, merged);
        return check.ok ? [] : check.issues.map((issue) => issue.message);
      },
    };
    if (kind === 'sim.recommend') {
      if (req.split !== undefined || exp.candidates?.length) return invalid('sim.recommend selects from space, not split or candidates');
      if (!exp.constraints?.some(c => c.metric !== 'invalidStateCount')) return invalid('A gameplay constraint is required');
      const holdout = parseBalanceExperiment(exp, 'holdout', CONSOLE_PROTOCOL_VERSION);
      if (!holdout.ok) return invalid(holdout.message);
      return success(runBalanceRecommendation({ ...search, strategy: req.strategy, baseOverrides: base,
        constraints: exp.constraints, holdoutSeeds: holdout.seeds }));
    }
    const searchRunner = req.strategy === 'adaptive' ? runAdaptiveSearch : runConstrainedSearch;
    return success(searchRunner(search));
  }
  return success(runPairedComparison({ ...common, candidates: kind === 'sim.run' ? [] : exp.candidates ?? [] }));
}
