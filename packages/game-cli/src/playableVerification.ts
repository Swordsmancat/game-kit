import {
  replayGameRecord, type ConsoleError, type GameAdapter, type PlayableLevel,
} from '@game-kit/plugin-dev-console/pure';
import { buildDefaultValues } from '@game-kit/plugin-tuning/pure';
import { PlayableRouteError } from '@game-kit/sim-tools';
import type { DispatchRequest } from './dispatcher';

export type PlayableVerificationStatus = 'verified-win' | 'demo-only' | 'unverified' | 'missing-route'
  | 'no-solution-found' | 'version-mismatch' | 'invalid-route';

/** One strict replay per candidate, even when it crosses multiple declared goals. */
function inspectRoute(adapter: GameAdapter, record: NonNullable<DispatchRequest['record']>, goals: readonly PlayableLevel[],
  requestId: string) {
  try {
    const response = replayGameRecord({ adapter, record, playableGoals: goals, requestId });
    const data = response.data;
    const evidence = data?.playable;
    const final = data && evidence ? {
      terminal: evidence.terminal, win: evidence.win, state: adapter.summarizeState(data.finalState),
    } : null;
    return { data, error: response.error, final };
  } catch (cause) {
    const error: ConsoleError = cause instanceof PlayableRouteError
      ? { code: cause.code, message: cause.message, actionIndex: cause.stepIndex }
      : { code: 'INTERNAL_ERROR', message: cause instanceof Error ? cause.message : String(cause) };
    return { data: undefined, error, final: null };
  }
}

export function verifyPlayable(adapter: GameAdapter, req: Pick<DispatchRequest, 'record' | 'level' | 'seed' | 'searchTimeoutMs'>,
  requestId: string) {
  const declared = adapter.playableLevels ?? [];
  const selected = req.level ? declared.filter(goal => goal.id === req.level) : declared;
  const { record, searchTimeoutMs } = req;
  const matching = record ? selected.filter(level => level.scenario === record.sceneId) : [];
  const route = record && matching.length ? inspectRoute(adapter, record, matching, requestId) : undefined;
  const levels = selected.map(level => {
    const scenario = adapter.scenarios.find(entry => entry.id === level.scenario);
    const candidate = record?.sceneId === level.scenario ? record : undefined;
    const result = candidate ? route : undefined;
    const data = result?.data;
    const evidence = data?.playable;
    const goal = evidence?.goals.find(item => item.id === level.id);
    const error = result?.error;
    const demo = level.origin === 'synthetic' || scenario?.origin === 'synthetic' || candidate?.origin === 'synthetic'
      || evidence?.synthetic === true || evidence?.defaultRules === false;
    let status: PlayableVerificationStatus;
    let invalidReason: string | null;
    if (!scenario) {
      status = 'unverified';
      invalidReason = 'Declared entry scenario is unavailable';
    } else if (searchTimeoutMs !== undefined) {
      status = 'no-solution-found';
      invalidReason = 'Reported search timed out. Solvability remains unknown.';
    } else if (!candidate) {
      status = 'missing-route';
      invalidReason = record ? `Record scene "${record.sceneId}" does not cover this level` : 'No route supplied';
    } else if (error) {
      status = error.code === 'VERSION_MISMATCH' ? 'version-mismatch' : 'invalid-route';
      invalidReason = error.message;
    } else if (!level.isCleared && declared.some(other => other !== level && !other.isCleared && other.scenario === level.scenario)) {
      status = 'unverified';
      invalidReason = 'Shared entry has multiple levels without distinct goal predicates';
    } else if (!demo && !candidate.configHash) {
      status = 'unverified';
      invalidReason = 'Missing configuration hash';
    } else if (!demo && evidence?.terminal && evidence.win === false && evidence.finalCheckpoint &&
        (adapter.isLegalAction || adapter.listAvailableActions) && candidate.steps.length) {
      status = 'no-solution-found';
      invalidReason = 'The supplied route ended in defeat. Other routes remain untested.';
    } else if (!goal || goal.missing || scenario.origin === 'replay') {
      status = 'unverified';
      invalidReason = goal?.missing ?? 'No verified normal entry or level goal';
    } else if (demo) {
      status = 'demo-only';
      invalidReason = evidence?.defaultRules === false ? 'Non-default rule parameters' : 'Constructed entry or synthetic input';
    } else {
      status = 'verified-win';
      invalidReason = null;
    }
    const verifiedCheckpoints = evidence?.finalCheckpoint === true && goal?.checkpointed === true;
    return {
      level: level.id, description: level.description, scenario: level.scenario, defaultSeed: scenario?.defaultSeed ?? null,
      origin: demo ? 'synthetic' : scenario?.origin ?? level.origin,
      source: searchTimeoutMs !== undefined ? 'reported-search-timeout' : candidate ? candidate.origin ?? 'record' : null,
      scene: candidate?.sceneId ?? (searchTimeoutMs !== undefined ? level.scenario : null),
      seed: candidate?.seed ?? req.seed ?? null, searchTimeoutMs: searchTimeoutMs ?? null,
      gameVersion: candidate?.gameVersion ?? null, contentVersion: candidate?.contentVersion ?? null,
      expectedGameVersion: adapter.gameVersion, expectedContentVersion: adapter.contentVersion,
      configHash: data?.configHash ?? candidate?.configHash ?? null, defaultRules: evidence?.defaultRules ?? null,
      status, invalidReason, errorCode: error?.code ?? null,
      firstDivergence: data?.firstDivergence ?? null, failedStep: error?.actionIndex ?? error?.planStep ?? null,
      executedSteps: data?.executedSteps ?? null, goalStep: goal?.stepIndex ?? null, verifiedCheckpoints,
      checkpointVerification: data?.firstDivergence ? 'failed' : verifiedCheckpoints ? 'verified' : error ? 'unchecked' : 'missing',
      final: result?.final ?? null,
    };
  });
  const applicability = !adapter.playableLevels ? 'undeclared' : declared.length ? 'declared' : 'not-applicable';
  return {
    game: adapter.id, gameVersion: adapter.gameVersion, contentVersion: adapter.contentVersion, applicability,
    defaultParameters: buildDefaultValues(adapter.parameters),
    level: req.level ?? null, levels,
    verified: levels.length > 0 && levels.length === declared.length && levels.every(level => level.status === 'verified-win'),
    coverage: {
      declaredLevels: declared.length, verifiedLevels: levels.filter(level => level.status === 'verified-win').length,
      limit: 'Only the supplied inputs, rule parameters and seed are covered. No search or other seeds were tested.',
    },
    ...(applicability === 'undeclared' ? { note: 'The adapter has not declared playable levels' } : {}),
    ...(applicability === 'not-applicable' ? { note: 'The adapter explicitly declares no win goals' } : {}),
  };
}
