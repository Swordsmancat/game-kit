/**
 * Unified single-command quality gate (`audit`) and whitebox variant filter.
 * Aggregates content/asset validation, adapter diagnostics, playfeel telemetry gates
 * (action-entropy, dominant-option, skill-gap, tension, agency, challenge, synergy), and optional
 * whitebox variant filtering so humans only review surviving candidates. Gate behaviour is
 * calibrated by `packages/fun-calibration` (`npm run calibrate:fun`).
 */
import { createMemoryStorage, mixSeed } from '@game-kit/core';
import {
  AUDIT_GATES,
  CONSOLE_PROTOCOL_VERSION,
  validateCommandRequest,
  type AuditGoal,
  type AuditProfile,
  type ConsoleResponse,
  type ExperienceProbeBundle,
  type SessionManager,
} from '@game-kit/plugin-dev-console/pure';
import { validateParameterOverrides, type ParameterValue } from '@game-kit/plugin-tuning/pure';
import {
  analyzeActionEntropy,
  analyzeArchetypeEnvelopes,
  analyzeBuildDivergence,
  analyzeBurstConcentration,
  analyzeChoiceConcentration,
  analyzeClimaxBurst,
  analyzeDroughtTail,
  analyzeEconomyTension,
  analyzeFeedbackPacing,
  analyzeFirstSynergyTiming,
  analyzeMechanicBypass,
  analyzePacingCurve,
  analyzeProgressionCurve,
  analyzeSignatureMoments,
  analyzeSkillGap,
  analyzeSynergyLift,
  analyzeSynergyPresence,
  analyzeTension,
  blindToHidden,
  formatConstraintKey,
  parseBalanceExperiment,
  runPairedComparison,
  type BalanceParamValue,
  type BalancePolicy,
  type ExperienceGateStatus,
  type ExperimentCandidate,
  type ExperimentSpec,
} from '@game-kit/sim-tools';

import { auditExpert, reservedPolicy, uniformPlayer } from './auditExpert';
import { diagnoseAudit, selectAuditScope } from './auditProfiles';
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
  /** Optional, additive diagnosis. The raw gates and strict verdict always use the full audit. */
  readonly profiles?: readonly AuditProfile[];
  readonly goals?: readonly AuditGoal[];
  /** Fail the audit when any fun gate is `warn` or `uncovered`, not only on hard failures. */
  readonly strict?: boolean;
  /** Rollout steps the search player may spend per run (default 20000); 0 turns it off. */
  readonly searchBudget?: number;
}

const DEFAULT_SEARCH_BUDGET = 20_000;

function auditVisual(req: AuditCommandRequest, game: string, requestId: string): VisualAuditSummary | null {
  if (!req.visual && !req.frame && !(req.contactFrames && req.contactFrames.length >= 2)) return null;
  return runVisualAudit({
    game, frame: req.frame, frameMeta: req.frameMeta, bible: req.bible,
    contactFrames: req.contactFrames, artifactDir: req.artifactDir, requestId,
  });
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

function evaluateExperienceBundle(bundle: ExperienceProbeBundle, requestedSeeds: readonly number[]) {
  const mechanicBypass = (bundle.mechanicBypass ?? []).map((opts) => analyzeMechanicBypass(opts));
  const signatureMoments = bundle.signatureMoments ? analyzeSignatureMoments(bundle.signatureMoments) : null;
  const feedbackPacing = bundle.feedbackPacing ? analyzeFeedbackPacing(bundle.feedbackPacing) : null;
  const progressionCurve = bundle.progressionCurve ? analyzeProgressionCurve(bundle.progressionCurve) : null;
  const climaxBurst = bundle.climaxBurst ? analyzeClimaxBurst(bundle.climaxBurst) : null;
  const buildDivergence = bundle.buildDivergence ? analyzeBuildDivergence(bundle.buildDivergence) : null;
  const economyTension = bundle.economyTension ? analyzeEconomyTension(bundle.economyTension) : null;
  const checks = { mechanicBypass, signatureMoments, feedbackPacing, progressionCurve, climaxBurst, buildDivergence, economyTension };
  const statuses: ExperienceGateStatus[] = [];
  const executed: string[] = [];
  const uncovered: string[] = [];
  const disabled: string[] = [];
  const advisory: string[] = [];
  for (const [name, result] of Object.entries(checks)) {
    const reports = Array.isArray(result) ? result : result ? [result] : [];
    if (!reports.length) { disabled.push(name); continue; }
    executed.push(name);
    if (reports.some(report => report.status === 'uncovered')) uncovered.push(name);
    if (name === 'climaxBurst' && climaxBurst) {
      if (climaxBurst.gateStatus === null) advisory.push(name);
      else statuses.push(climaxBurst.gateStatus);
    } else if ((name === 'progressionCurve' || name === 'buildDivergence' || name === 'economyTension') &&
        bundle.diagnosticOnly?.includes(name)) advisory.push(name);
    else for (const report of reports) statuses.push(report.status);
  }
  const status: ExperienceGateStatus =
    statuses.length === 0 || statuses.every((s) => s === 'uncovered') ||
      (climaxBurst?.gateStatus === 'uncovered' && !statuses.includes('fail'))
      ? 'uncovered'
      : statuses.includes('fail')
        ? 'fail'
        : statuses.includes('warn')
          ? 'warn'
          : 'pass';
  return {
    status,
    diagnosticOnly: statuses.length === 0 && executed.length > 0,
    coverage: { source: 'adapter', requestedSeeds, executed, uncovered, disabled, advisory },
    ...checks,
  };
}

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
  const scoped = req.profiles !== undefined || req.goals !== undefined;
  if (scoped) {
    // The public /audit entry point can also be called without the dispatcher.
    const issue = validateCommandRequest({ command: 'audit', game: gameId, profiles: req.profiles, goals: req.goals });
    if (issue) return invalid(issue);
  }
  const scope = scoped ? selectAuditScope(req) : null;
  const adapter = manager.getAdapter(gameId);
  if (!adapter) {
    return { ...envelope, ok: false, error: { code: 'GAME_NOT_FOUND', message: `Unknown game "${gameId}"` } };
  }

  // 1. Run registered content/asset validation & adapter diagnostics
  const validation = manager.runDiagnostics({ game: gameId, kind: 'validate', requestId: `${requestId}:validate` });

  const defaults: Record<string, ParameterValue> = Object.create(null);
  for (const p of adapter.parameters.parameters) defaults[p.id] = p.defaultValue;
  const automatic = !req.experiment && !adapter.policies.length && adapter.listAvailableActions && adapter.resampleHidden && adapter.isTerminal
    ? uniformPlayer(adapter, defaults) : null;
  // 2. Resolve experiment (explicit or synthesized defaults from adapter)
  let exp: ExperimentSpec;
  let seeds: readonly number[];
  const defaultSeeds = [101, 202, 303, 404, 505];
  if (req.experiment) {
    const parsed = parseBalanceExperiment(req.experiment, req.split, CONSOLE_PROTOCOL_VERSION);
    if (!parsed.ok) return invalid(parsed.message);
    if (req.game && req.game !== parsed.experiment.game) return invalid('game must match experiment.game');
    exp = parsed.experiment;
    seeds = parsed.seeds;
  } else {
    const policies = automatic ? [automatic.id] : adapter.policies.map((p) => p.id);
    const metrics = adapter.metrics.map((m) => m.id);
    if (policies.length === 0 || metrics.length === 0) {
      const visual = auditVisual(req, gameId, requestId);
      const probeDiag = adapter.runExperienceProbe
        ? evaluateExperienceBundle(adapter.runExperienceProbe(defaultSeeds, Object.freeze(defaults)), defaultSeeds)
        : null;
      const gateStatuses = {
        validation: validation.ok ? 'pass' : 'fail',
        ...Object.fromEntries(AUDIT_GATES.map(key => [key, 'uncovered'])) as Record<typeof AUDIT_GATES[number], 'uncovered'>,
        ...(probeDiag && !probeDiag.diagnosticOnly ? { experience: probeDiag.status } : {}),
        ...(visual ? { visual: visual.status } : {}),
      } as const;
      const ok = validation.ok && !req.strict && visual?.status !== 'fail' && probeDiag?.status !== 'fail';
      return {
        ...envelope,
        ok,
        ...(!ok ? { error: { code: 'VALIDATION_FAILED' as const, message: probeDiag?.status === 'fail'
          ? 'Experiential diagnostics failed' : req.strict
          ? 'Strict audit requires simulation coverage.' : 'One or more hard quality gates failed during audit' } } : {}),
        ...(visual && Object.keys(visual.artifacts).length ? { artifacts: visual.artifacts } : {}),
        data: {
          game: gameId,
          gameVersion: adapter.gameVersion,
          contentVersion: adapter.contentVersion,
          validation: validation.data ?? null,
          gateStatuses,
          ...(probeDiag ? { experienceDiagnostics: probeDiag } : {}),
          ...(scope ? { diagnosis: diagnoseAudit(scope, adapter, gateStatuses, validation.data) } : {}),
          ...(visual ? { visual } : {}),
          ...(req.strict ? { strict: { failingGates: AUDIT_GATES } } : {}),
          gates: null,
          variants: null,
          summary: `No simulation. Ran ${['static validation', ...(visual ? ['visual audit'] : []), ...(probeDiag ? ['experiential diagnostics'] : [])].join(', ')}.`,
        },
      };
    }
    seeds = defaultSeeds;
    exp = { game: gameId, policies, seeds, metrics, maxStepsPerRun: 240 };
  }

  const scenarioId = exp.scenario ?? adapter.defaultScenario;
  const scenario = adapter.scenarios.find((s) => s.id === scenarioId);
  if (!scenario) {
    return { ...envelope, ok: false, error: { code: 'SCENARIO_NOT_FOUND', message: `Unknown scenario "${scenarioId}"` } };
  }
  const resampleHidden = adapter.resampleHidden;
  const policies: BalancePolicy<unknown, { readonly kind: string }>[] = [];
  for (const id of exp.policies) {
    if (!automatic && reservedPolicy(id)) return invalid(`Policy id "${id}" is reserved for audit`);
    const p = automatic ?? adapter.policies.find((x) => x.id === id);
    if (!p) return invalid(`Unknown policy "${id}" for game "${adapter.id}"`);
    // Authored bots receive the full state; a redraw of what the player cannot see keeps them from peeking.
    policies.push(resampleHidden ? blindToHidden(p, resampleHidden) : p);
  }
  const metrics = [];
  for (const id of exp.metrics) {
    const m = adapter.metrics.find((x) => x.id === id);
    if (!m) return invalid(`Unknown metric "${id}" for game "${adapter.id}"`);
    metrics.push(m);
  }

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

  // Use the trial index for the policy stream. Never hand a bot the world seed through its RNG.
  const policySeeds = new Map(seeds.map((seed, trial) => [seed, mixSeed(0x504c4159, trial)]));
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
    policySeed: (seed: number) => policySeeds.get(seed)!,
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
  const extractPacing = adapter.extractPacing;
  const { expert, expertPolicy, expertPlay, listActions, agency, challenge, invalidRuns } = auditExpert({
    adapter, params: base, runs: common, primary: primarySpec!,
    primaryMeans: paired.matchedBaseMetrics[primaryMetric]?.policyMeans ?? {},
    budget: req.searchBudget ?? DEFAULT_SEARCH_BUDGET,
  });
  // Policies here are skill levels, so "one policy beats the rest" is expected; judge whether the
  // strongest player's options collapse onto one instead (`analyze dominant-strategy` stays for
  // experiments whose policies are rival strategies).
  const dominantOption = analyzeChoiceConcentration({
    ...expert,
    policy: expertPolicy,
    listOptions: listActions,
  });
  const entropy = analyzeActionEntropy(common);
  const baselinePolicy = req.baselinePolicy ?? exp.policies[0]!;
  const targetPolicy = req.targetPolicy ?? exp.policies[exp.policies.length - 1]!;
  const skillGap =
    exp.policies.length >= 2 && exp.policies.includes(baselinePolicy) && exp.policies.includes(targetPolicy)
      ? analyzeSkillGap(paired, { metric: primaryMetric, baselinePolicy, targetPolicy })
      : null;
  let synergySampled = false;
  let droughtSampled = false;
  const synergy = extractPacing
    ? analyzeSynergyPresence({
        ...expert,
        policy: expertPolicy,
        isSynergyTriggered: (state, stepIndex, history) => {
          const value = extractPacing(state, stepIndex, history).synergyTriggered;
          if (typeof value === 'boolean') synergySampled = true;
          return Boolean(value);
        },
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
        isDroughtMiss: (state, stepIndex, history) => {
          const value = extractPacing(state, stepIndex, history).droughtMiss;
          if (typeof value === 'boolean') droughtSampled = true;
          return Boolean(value);
        },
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
        const failed = vPaired.base.constraints.filter((c) => !c.passed).map((c) =>
          `${formatConstraintKey(c.constraint)}${c.status === 'uncovered' ? ' (uncovered)' : ''}`);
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

  const visualReport = auditVisual(req, gameId, requestId);
  const advisoryDiagnostics = { pacingCurve, synergyLift, archetypeEnvelopes, firstSynergyTiming, burstConcentration, droughtTail };

  const experienceDiagnostics = adapter.runExperienceProbe
    ? evaluateExperienceBundle(adapter.runExperienceProbe(seeds, base), seeds)
    : null;

  const invalidStateCount = paired.base.invalidStateCount + invalidRuns;
  const gateStatuses = {
    validation: validation.ok ? 'pass' : 'fail',
    invalidStates: invalidStateCount === 0 ? 'pass' : 'fail',
    constraints: paired.base.constraintsPassed ? 'pass' : 'fail',
    actionEntropy: entropy.status,
    dominantOption: dominantOption.status,
    skillGap: skillGap?.status ?? 'uncovered',
    tension: tension.status,
    agency: agency.status,
    challenge: challenge?.status ?? 'uncovered',
    synergy: synergy?.status ?? 'uncovered',
    expertPlay: expertPlay.status,
    ...(experienceDiagnostics && !experienceDiagnostics.diagnosticOnly ? { experience: experienceDiagnostics.status } : {}),
    ...(visualReport ? { visual: visualReport.status } : {}),
  } as const;

  const failures = Object.entries(gateStatuses).filter(([, status]) => req.strict ? status !== 'pass' : status === 'fail');
  const strictFailures = req.strict ? failures.map(([gate]) => gate) : [];
  const hardFail = failures.length > 0;
  return {
    ...envelope,
    ok: !hardFail,
    ...(visualReport && Object.keys(visualReport.artifacts).length > 0 ? { artifacts: visualReport.artifacts } : {}),
    data: {
      game: gameId,
      gameVersion: adapter.gameVersion,
      contentVersion: adapter.contentVersion,
      simulation: { scenario: scenarioId, seeds, policies: exp.policies, metric: primaryMetric, maxStepsPerRun: common.maxStepsPerRun, base: baseOverrides },
      gateStatuses,
      ...(req.strict ? { strict: { failingGates: strictFailures } } : {}),
      validation: validation.data ?? null,
      gates: {
        invalidStateCount,
        constraints: paired.base.constraints,
        actionEntropy: entropy,
        dominantOption,
        skillGap,
        tension,
        agency,
        challenge,
        synergy,
        expertPlay,
      },
      ...(visualReport ? { visual: visualReport } : {}),
      ...(experienceDiagnostics ? { experienceDiagnostics } : {}),
      advisoryDiagnostics,
      ...(scope ? { diagnosis: diagnoseAudit(scope, adapter, gateStatuses, validation.data, {
        base: paired.base, samePolicy: baselinePolicy === targetPolicy, synergySampled, droughtSampled, advisory: advisoryDiagnostics,
      }) } : {}),
      variants: variantsReport,
    },
    ...(hardFail
      ? {
          error: {
            code: 'VALIDATION_FAILED' as const,
            message: strictFailures.length > 0
              ? `Strict audit: gates not passing: ${strictFailures.join(', ')}`
              : 'One or more hard quality gates failed during audit',
          },
        }
      : {}),
  };
}
