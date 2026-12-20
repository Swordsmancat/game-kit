/**
 * Unified single-command quality gate (`audit`) and whitebox variant filter.
 * Aggregates content/asset validation, adapter diagnostics, playfeel telemetry gates
 * (action-entropy, dominant-option, skill-gap, tension, agency, challenge, synergy), and optional
 * whitebox variant filtering so humans only review surviving candidates. Gate behaviour is
 * calibrated by `packages/fun-calibration` (`npm run calibrate:fun`).
 */
import { createMemoryStorage } from '@game-kit/core';
import {
  CONSOLE_PROTOCOL_VERSION,
  type ConsoleResponse,
  type SessionManager,
} from '@game-kit/plugin-dev-console/pure';
import { validateParameterOverrides, type ParameterValue } from '@game-kit/plugin-tuning/pure';
import {
  analyzeActionEntropy,
  analyzeAgency,
  analyzeArchetypeEnvelopes,
  analyzeBurstConcentration,
  analyzeChallenge,
  analyzeChoiceConcentration,
  analyzeDroughtTail,
  analyzeFirstSynergyTiming,
  analyzePacingCurve,
  analyzeSkillGap,
  analyzeSynergyLift,
  analyzeSynergyPresence,
  analyzeTension,
  parseBalanceExperiment,
  runPairedComparison,
  type BalanceParamValue,
  type ExperimentCandidate,
  type ExperimentSpec,
} from '@game-kit/sim-tools';

import { runVisualAudit, type VisualAuditSummary } from './visualAudit';

export interface AuditCommandRequest {
  readonly game?: string;
  readonly experiment?: ExperimentSpec;
  readonly split?: string;
  readonly field?: string;
  readonly metric?: string;
  readonly baselinePolicy?: string;
  readonly targetPolicy?: string;
  readonly lowThreshold?: number;
  readonly visual?: boolean;
  readonly frame?: string;
  readonly frameMeta?: string;
  readonly bible?: string;
  readonly contactFrames?: readonly string[];
  readonly artifactDir?: string;
}

export interface WhiteboxVariantAudit {
  readonly id: string;
  readonly overrides: Readonly<Record<string, BalanceParamValue>>;
  readonly survived: boolean;
  readonly rejectionReasons: readonly string[];
  readonly invalidStateCount: number;
  readonly actionEntropy: number | null;
  readonly distinctActions: number;
  readonly overallMetrics: Readonly<Record<string, number | null>>;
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

export function runAuditCommand(
  manager: SessionManager,
  req: AuditCommandRequest,
  requestId: string,
): ConsoleResponse {
  const envelope = { protocolVersion: CONSOLE_PROTOCOL_VERSION, requestId } as const;
  const invalid = (message: string, details?: unknown): ConsoleResponse => ({
    ...envelope,
    ok: false,
    error: { code: 'INVALID_PLAN', message, details },
  });

  const gameId = req.game ?? req.experiment?.game;
  if (!gameId) return invalid('audit requires game or experiment');
  const adapter = manager.getAdapter(gameId);
  if (!adapter) {
    return { ...envelope, ok: false, error: { code: 'GAME_NOT_FOUND', message: `Unknown game "${gameId}"` } };
  }

  // 1. Run registered content/asset validation & adapter diagnostics
  const validation = manager.runDiagnostics({ game: gameId, kind: 'validate', requestId: `${requestId}:validate` });

  // 2. Resolve experiment (explicit or synthesized defaults from adapter)
  let exp: ExperimentSpec;
  let seeds: readonly number[];
  if (req.experiment) {
    const parsed = parseBalanceExperiment(req.experiment, req.split, CONSOLE_PROTOCOL_VERSION);
    if (!parsed.ok) return invalid(parsed.message);
    if (req.game && req.game !== parsed.experiment.game) return invalid('game must match experiment.game');
    exp = parsed.experiment;
    seeds = parsed.seeds;
  } else {
    const policies = adapter.policies.map((p) => p.id);
    const metrics = adapter.metrics.map((m) => m.id);
    if (policies.length === 0 || metrics.length === 0) {
      return {
        ...envelope,
        ok: validation.ok,
        data: {
          game: gameId,
          gameVersion: adapter.gameVersion,
          contentVersion: adapter.contentVersion,
          validation: validation.data ?? null,
          gates: null,
          variants: null,
          summary: 'No simulation policies/metrics registered; ran static validation only.',
        },
      };
    }
    seeds = [101, 202, 303, 404, 505];
    exp = { game: gameId, policies, seeds, metrics, maxStepsPerRun: 64 };
  }

  const scenarioId = exp.scenario ?? adapter.defaultScenario;
  const scenario = adapter.scenarios.find((s) => s.id === scenarioId);
  if (!scenario) {
    return { ...envelope, ok: false, error: { code: 'SCENARIO_NOT_FOUND', message: `Unknown scenario "${scenarioId}"` } };
  }
  const policies = [];
  for (const id of exp.policies) {
    const p = adapter.policies.find((x) => x.id === id);
    if (!p) return invalid(`Unknown policy "${id}" for game "${adapter.id}"`);
    policies.push(p);
  }
  const metrics = [];
  for (const id of exp.metrics) {
    const m = adapter.metrics.find((x) => x.id === id);
    if (!m) return invalid(`Unknown metric "${id}" for game "${adapter.id}"`);
    metrics.push(m);
  }

  const defaults: Record<string, ParameterValue> = Object.create(null);
  for (const p of adapter.parameters.parameters) defaults[p.id] = p.defaultValue;
  const baseOverrides = exp.base && exp.base !== 'default' ? exp.base : {};
  const base = Object.freeze({ ...defaults, ...baseOverrides });
  const baseCheck = validateParameterOverrides(adapter.parameters, defaults, baseOverrides);
  if (!baseCheck.ok) {
    return invalid(baseCheck.issues.map((i) => i.message).join('; '), baseCheck.issues);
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
    baseOverrides,
    policies,
    seeds,
    metrics,
    maxStepsPerRun: exp.maxStepsPerRun ?? 64,
    constraints: exp.constraints,
    isTerminal: adapter.isTerminal,
    detectAnomaly: adapter.detectAnomaly,
    extractCheckpoint: adapter.extractCheckpoint,
    episodeCache: new Map<string, unknown>(),
    createInitialState: (seed: number, overrides: Overrides) =>
      scenario.createInitialState(seed, resolveParams(overrides), createMemoryStorage()),
    applyAction: (state: unknown, action: { readonly kind: string }, overrides: Overrides) =>
      adapter.applyAction(state, action, resolveParams(overrides)).state,
  };

  const primaryMetric = req.metric ?? exp.metrics[0]!;
  if (!exp.metrics.includes(primaryMetric)) {
    return invalid(`Metric "${primaryMetric}" must be in experiment.metrics`);
  }

  const paired = runPairedComparison({ ...common, candidates: [] });
  const primarySpec = metrics.find((m) => m.id === primaryMetric);
  const primaryMeans = paired.matchedBaseMetrics[primaryMetric];
  const direction = primaryMeans?.higherIsBetter === false ? -1 : 1;
  let bestPolicy = exp.policies[exp.policies.length - 1]!;
  for (const id of exp.policies) {
    const m = primaryMeans?.policyMeans[id];
    const best = primaryMeans?.policyMeans[bestPolicy];
    if (m !== null && m !== undefined && (best === null || best === undefined || direction * (m - best) > 0)) bestPolicy = id;
  }
  // Policies here are skill levels, so "one policy beats the rest" is expected; judge whether the
  // best player's options collapse onto one instead (`analyze dominant-strategy` stays for
  // experiments whose policies are rival strategies).
  const listAvailable = adapter.listAvailableActions;
  const dominantOption = analyzeChoiceConcentration({
    ...common,
    policy: bestPolicy,
    listOptions: listAvailable
      ? (state) => listAvailable(state, base).availableActions.map((entry) => entry.action)
      : undefined,
  });
  const entropy = analyzeActionEntropy(common);
  const isWin = adapter.isWin;
  const challenge = isWin ? analyzeChallenge({ ...common, isWin }) : null;
  const agency = analyzeAgency({
    ...common,
    outcome: isWin ? 'win' : primaryMetric,
    higherIsBetter: isWin ? true : primarySpec?.higherIsBetter !== false,
    extractOutcome: (ep) => {
      if (isWin) return isWin(ep.state) ? 1 : 0;
      return primarySpec ? primarySpec.extract(ep.state, ep.stepsExecuted, ep.history) : null;
    },
  });
  const baselinePolicy = req.baselinePolicy ?? exp.policies[0]!;
  const targetPolicy = req.targetPolicy ?? exp.policies[exp.policies.length - 1]!;
  const skillGap =
    exp.policies.length >= 2 && exp.policies.includes(baselinePolicy) && exp.policies.includes(targetPolicy)
      ? analyzeSkillGap(paired, { metric: primaryMetric, baselinePolicy, targetPolicy })
      : null;
  const extractPacing = adapter.extractPacing;
  const synergy = extractPacing
    ? analyzeSynergyPresence({
        ...common,
        policy: bestPolicy,
        isSynergyTriggered: (state, stepIndex, history) => Boolean(extractPacing(state, stepIndex, history).synergyTriggered),
      })
    : null;
  const tensionField = req.field ?? (extractPacing ? 'pacing.safety' : 'hull');
  const tension = analyzeTension({
    ...common,
    resource: tensionField,
    lowThresholdRatio: req.lowThreshold,
    // Warn only on too few close calls. Calibration flagged a faithful Slay-the-Spire core for
    // "too many", near-miss wins have no replicated fun benefit, and `challenge` covers "can't win".
    maxCloseCallRatioWarn: 1,
    extractResource: (state) => {
      if (req.field || !extractPacing) return readField(state, tensionField);
      const p = extractPacing(state, 0, [state]).pressure;
      return p === null || !Number.isFinite(p) ? null : Math.max(0, Math.min(1, 1 - p));
    },
    extractMaxResource: !req.field && extractPacing ? () => 1 : undefined,
  });

  // Advisory-only ceiling diagnostics (never affect hardFail / gateStatuses)
  // Prefer explicit GameAdapter hooks (V2) over fallback field heuristics.
  const pacingCurve = analyzePacingCurve({
    ...common,
    extractPressure: (state, stepIndex) =>
      extractPacing ? extractPacing(state, stepIndex, [state]).pressure : readField(state, tensionField),
    extractOutput: (state, stepIndex) =>
      extractPacing
        ? extractPacing(state, stepIndex, [state]).output
        : readField(state, 'score') ?? (primarySpec ? primarySpec.extract(state, 0, [state]) : null),
  });
  const firstSynergyTiming = extractPacing
    ? analyzeFirstSynergyTiming({
        ...common,
        isSynergyTriggered: (state, stepIndex, history) => Boolean(extractPacing(state, stepIndex, history).synergyTriggered),
      })
    : null;
  const burstConcentration = extractPacing
    ? analyzeBurstConcentration({
        ...common,
        extractBurstValue: (state, stepIndex, history) => extractPacing(state, stepIndex, history).burstValue ?? null,
      })
    : null;
  const droughtTail = extractPacing
    ? analyzeDroughtTail({
        ...common,
        isDroughtMiss: (state, stepIndex, history) => Boolean(extractPacing(state, stepIndex, history).droughtMiss),
      })
    : null;
  const synergyLift = analyzeSynergyLift({
    ...common,
    extractTags: (state, history) => {
      if (adapter.extractBuildTags) return adapter.extractBuildTags(state, history);
      const bag = readStringArray(state, 'bag');
      if (bag.length > 0) return bag;
      return adapter.extractVisitedContent ? adapter.extractVisitedContent(state) : [];
    },
    extractScore: (state) => readField(state, 'score') ?? (primarySpec ? primarySpec.extract(state, 0, [state]) : null),
    isWin: adapter.isWin,
  });
  const archetypeEnvelopes = exp.archetypeEnvelopes
    ? analyzeArchetypeEnvelopes({
        ...common,
        envelopes: exp.archetypeEnvelopes,
        classifyArchetype: (state, history) =>
          adapter.classifyArchetype ? adapter.classifyArchetype(state, history) : readStringField(state, 'doctrine'),
        isWin: (state) => (adapter.isWin ? adapter.isWin(state) : (readField(state, 'score') ?? 0) > 0),
      })
    : null;

  // 3. Optional whitebox variant negative-filter evaluation (surviving variants go to human selection)
  let variantsReport: {
    readonly total: number;
    readonly survivedCount: number;
    readonly prunedCount: number;
    readonly surviving: readonly WhiteboxVariantAudit[];
    readonly pruned: readonly WhiteboxVariantAudit[];
  } | null = null;

  const candidates: readonly ExperimentCandidate[] = exp.candidates ?? [];
  if (candidates.length > 0) {
    const evaluatedVariants: WhiteboxVariantAudit[] = [];
    for (const cand of candidates) {
      const check = validateParameterOverrides(adapter.parameters, base, cand.overrides);
      if (!check.ok) {
        evaluatedVariants.push({
          id: cand.id,
          overrides: cand.overrides,
          survived: false,
          rejectionReasons: check.issues.map((i) => i.message),
          invalidStateCount: 0,
          actionEntropy: null,
          distinctActions: 0,
          overallMetrics: {},
        });
        continue;
      }
      const merged = { ...baseOverrides, ...cand.overrides };
      const vPaired = runPairedComparison({ ...common, baseOverrides: merged, candidates: [] });
      const vEntropy = analyzeActionEntropy({ ...common, baseOverrides: merged });
      const reasons: string[] = [];
      if (vPaired.base.invalidStateCount > 0) {
        reasons.push(`invalidStateCount=${vPaired.base.invalidStateCount}`);
      }
      if (!vPaired.base.constraintsPassed) {
        const failed = vPaired.base.constraints.filter((c) => !c.passed).map((c) => `${c.constraint.metric} ${c.constraint.op} ${c.constraint.value}`);
        reasons.push(`constraints failed: ${failed.join(', ')}`);
      }
      if (vEntropy.status === 'warn') {
        reasons.push(`low action entropy (${vEntropy.shannonEntropy?.toFixed(2) ?? 'n/a'} bits)`);
      }
      const metricMeans: Record<string, number | null> = Object.create(null);
      for (const m of metrics) {
        metricMeans[m.id] = vPaired.base.overallMetrics[m.id]?.stats.mean ?? null;
      }
      evaluatedVariants.push({
        id: cand.id,
        overrides: cand.overrides,
        survived: reasons.length === 0,
        rejectionReasons: reasons,
        invalidStateCount: vPaired.base.invalidStateCount,
        actionEntropy: vEntropy.shannonEntropy,
        distinctActions: vEntropy.distinctActions,
        overallMetrics: metricMeans,
      });
    }
    const surviving = evaluatedVariants.filter((v) => v.survived);
    const pruned = evaluatedVariants.filter((v) => !v.survived);
    variantsReport = {
      total: evaluatedVariants.length,
      survivedCount: surviving.length,
      prunedCount: pruned.length,
      surviving,
      pruned,
    };
  }

  const visualReport: VisualAuditSummary | null =
    req.visual || req.frame || (req.contactFrames && req.contactFrames.length >= 2)
      ? runVisualAudit({
          game: gameId,
          frame: req.frame,
          frameMeta: req.frameMeta,
          bible: req.bible,
          contactFrames: req.contactFrames,
          artifactDir: req.artifactDir,
          requestId,
        })
      : null;

  const gateStatuses = {
    validation: validation.ok ? 'pass' : 'fail',
    invalidStates: paired.base.invalidStateCount === 0 ? 'pass' : 'fail',
    constraints: paired.base.constraintsPassed ? 'pass' : 'fail',
    actionEntropy: entropy.status,
    dominantOption: dominantOption.status,
    skillGap: skillGap?.status ?? 'uncovered',
    tension: tension.status,
    agency: agency.status,
    challenge: challenge?.status ?? 'uncovered',
    synergy: synergy?.status ?? 'uncovered',
    ...(visualReport ? { visual: visualReport.status } : {}),
  } as const;

  const hardFail =
    !validation.ok ||
    paired.base.invalidStateCount > 0 ||
    !paired.base.constraintsPassed ||
    visualReport?.status === 'fail';
  return {
    ...envelope,
    ok: !hardFail,
    ...(visualReport && Object.keys(visualReport.artifacts).length > 0 ? { artifacts: visualReport.artifacts } : {}),
    data: {
      game: gameId,
      gameVersion: adapter.gameVersion,
      contentVersion: adapter.contentVersion,
      gateStatuses,
      validation: validation.data ?? null,
      gates: {
        invalidStateCount: paired.base.invalidStateCount,
        constraints: paired.base.constraints,
        actionEntropy: entropy,
        dominantOption,
        skillGap,
        tension,
        agency,
        challenge,
        synergy,
      },
      ...(visualReport ? { visual: visualReport } : {}),
      advisoryDiagnostics: {
        pacingCurve,
        synergyLift,
        archetypeEnvelopes,
        firstSynergyTiming,
        burstConcentration,
        droughtTail,
      },
      variants: variantsReport,
    },
    ...(hardFail
      ? {
          error: {
            code: 'VALIDATION_FAILED' as const,
            message: 'One or more hard quality gates failed during audit',
          },
        }
      : {}),
  };
}
