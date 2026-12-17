/**
 * Unified command dispatcher shared by CLI, local IPC/NDJSON daemon, and MCP server.
 * Guarantees identical rules, validation, error codes, and JSON envelope across all transports.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createMemoryStorage } from '@game-kit/core';
import {
  CONSOLE_PROTOCOL_VERSION,
  createSessionManager,
  inspectGameAdapter,
  type ConsoleMode,
  type ConsoleResponse,
  type ExecutionPlan,
  type GameAdapter,
  type SessionManager,
} from '@game-kit/plugin-dev-console/pure';
import {
  validateParameterOverrides,
  type ParameterBoundary,
  type ParameterValue,
} from '@game-kit/plugin-tuning/pure';
import {
  runConstrainedSearch,
  runPairedComparison,
  runParameterSweep,
  type BalanceParamValue,
  type ExperimentCandidate,
  type ExperimentConstraint,
  type ReproRecord,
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
}

export interface DispatchRequest {
  readonly command: string;
  readonly requestId?: string;
  readonly game?: string;
  readonly session?: string;
  readonly scenario?: string;
  readonly seed?: number;
  readonly mode?: ConsoleMode;
  readonly expectedRevision?: number;
  readonly plan?: ExecutionPlan<Record<string, unknown>>;
  readonly fields?: readonly string[];
  readonly full?: boolean;
  readonly fromSnapshot?: string;
  readonly name?: string;
  readonly newSession?: string;
  readonly cursor?: number;
  readonly limit?: number;
  readonly op?: 'list' | 'describe' | 'set' | 'reset' | 'diff' | 'export';
  readonly id?: string;
  readonly group?: string;
  readonly tag?: string;
  readonly overrides?: Readonly<Record<string, ParameterValue>>;
  readonly ids?: readonly string[];
  readonly boundary?: ParameterBoundary;
  readonly record?: ReproRecord<unknown, { readonly kind: string }, unknown>;
  readonly allowVersionMismatch?: boolean;
  readonly experiment?: ExperimentSpec;
  readonly split?: string;
  readonly param?: string;
  readonly values?: readonly BalanceParamValue[];
  readonly budget?: number;
  readonly artifactDir?: string;
}

export interface GameCliDispatcher {
  readonly manager: SessionManager;
  dispatch(req: DispatchRequest): ConsoleResponse;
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

function resolveSeeds(seeds: ExperimentSpec['seeds'], split?: string): readonly number[] | null {
  if (Array.isArray(seeds)) return seeds;
  const record = seeds as Readonly<Record<string, readonly number[]>>;
  const key = split ?? 'tuning';
  return record[key] ?? null;
}

function writeArtifactJson(baseDir: string, requestId: string, filename: string, payload: unknown): string {
  const dir = join(baseDir, requestId);
  mkdirSync(dir, { recursive: true });
  const fullPath = join(dir, filename);
  writeFileSync(fullPath, `${JSON.stringify(payload, null, 2)}
`, 'utf8');
  return fullPath.replace(/\\/g, '/');
}

export function createGameCliDispatcher(options: {
  readonly adapters: readonly GameAdapter[];
  readonly defaultArtifactDir?: string;
}): GameCliDispatcher {
  const manager = createSessionManager();
  for (const adapter of options.adapters) {
    manager.registerAdapter(adapter);
  }
  const defaultArtifactDir = options.defaultArtifactDir;
  let reqCounter = 0;

  const runSimCommand = (
    kind: 'sim.compare' | 'sim.sweep' | 'sim.search' | 'sim.run',
    req: DispatchRequest,
    requestId: string,
  ): ConsoleResponse => {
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
        return makeErr(requestId, 'PARAMETER_VALIDATION_FAILED', check.issues.map((i) => i.message).join('; '), check.issues);
      }
    }

    const common = {
      gameVersion: adapter.gameVersion,
      contentVersion: adapter.contentVersion,
      baseOverrides,
      policies,
      seeds,
      maxStepsPerRun: exp.maxStepsPerRun ?? 64,
      metrics,
      constraints: exp.constraints,
      createInitialState: (seed: number, overrides: Readonly<Record<string, BalanceParamValue>>) =>
        scenario.createInitialState(seed, { ...baseValues, ...overrides }, createMemoryStorage()),
      applyAction: (
        state: unknown,
        action: { readonly kind: string },
        overrides: Readonly<Record<string, BalanceParamValue>>,
      ) => adapter.applyAction(state, action, { ...baseValues, ...overrides }).state,
      detectAnomaly: adapter.detectAnomaly,
      extractCheckpoint: adapter.extractCheckpoint,
    };

    if (kind === 'sim.sweep') {
      const param = req.param;
      const values = req.values;
      if (!param || !values || values.length === 0) {
        return makeErr(requestId, 'INVALID_PLAN', 'sim.sweep requires param and non-empty values');
      }
      for (const v of values) {
        const check = validateParameterOverrides(adapter.parameters, { ...baseValues, ...baseOverrides }, { [param]: v });
        if (!check.ok) {
          return makeErr(requestId, 'PARAMETER_VALIDATION_FAILED', check.issues.map((i) => i.message).join('; '), check.issues);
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
      for (const dim of space) {
        for (const v of dim.values) {
          const check = validateParameterOverrides(adapter.parameters, { ...baseValues, ...baseOverrides }, { [dim.param]: v });
          if (!check.ok) {
            return makeErr(requestId, 'PARAMETER_VALIDATION_FAILED', check.issues.map((i) => i.message).join('; '), check.issues);
          }
        }
      }
      const report = runConstrainedSearch({
        ...common,
        space,
        objectives: exp.objectives ?? [],
        budget: req.budget ?? exp.budget ?? 16,
      });
      return { protocolVersion: CONSOLE_PROTOCOL_VERSION, requestId, ok: true, data: report };
    }

    const candidates = kind === 'sim.run' ? [] : (exp.candidates ?? []);
    for (const cand of candidates) {
      const check = validateParameterOverrides(adapter.parameters, { ...baseValues, ...baseOverrides }, cand.overrides);
      if (!check.ok) {
        return makeErr(requestId, 'PARAMETER_VALIDATION_FAILED', check.issues.map((i) => i.message).join('; '), check.issues);
      }
    }
    const report = runPairedComparison({ ...common, candidates });
    return { protocolVersion: CONSOLE_PROTOCOL_VERSION, requestId, ok: true, data: report };
  };

  return {
    manager,
    dispatch(req) {
      const requestId = req.requestId ?? `cli-${++reqCounter}`;
      const artifactDir = req.artifactDir ?? defaultArtifactDir;

      switch (req.command) {
        case 'inspect': {
          if (!req.game) {
            return {
              protocolVersion: CONSOLE_PROTOCOL_VERSION,
              requestId,
              ok: true,
              data: {
                games: manager.listAdapters().map((a) => ({
                  id: a.id,
                  title: a.title,
                  gameVersion: a.gameVersion,
                  contentVersion: a.contentVersion,
                  modes: a.modes,
                })),
              },
            };
          }
          return inspectGameAdapter(manager, req.game, requestId);
        }
        case 'session.start': {
          if (!req.game) return makeErr(requestId, 'INVALID_PLAN', 'session.start requires game');
          return manager.startSession({
            game: req.game,
            session: req.session,
            scenario: req.scenario,
            seed: req.seed,
            mode: req.mode,
            overrides: req.overrides,
            requestId,
          });
        }
        case 'session.list':
          return manager.listSessions();
        case 'session.reset': {
          if (!req.session) return makeErr(requestId, 'INVALID_PLAN', 'session.reset requires session');
          return manager.resetSession({
            session: req.session,
            scenario: req.scenario,
            seed: req.seed,
            expectedRevision: req.expectedRevision,
            requestId,
          });
        }
        case 'session.stop': {
          if (!req.session) return makeErr(requestId, 'INVALID_PLAN', 'session.stop requires session');
          return manager.stopSession(req.session, requestId);
        }
        case 'pause': {
          if (!req.session) return makeErr(requestId, 'INVALID_PLAN', 'pause requires session');
          return manager.setPaused(req.session, true, requestId);
        }
        case 'resume': {
          if (!req.session) return makeErr(requestId, 'INVALID_PLAN', 'resume requires session');
          return manager.setPaused(req.session, false, requestId);
        }
        case 'execute': {
          if (!req.plan) return makeErr(requestId, 'INVALID_PLAN', 'execute requires plan');
          let sessionId = req.session;
          let ephemeral = false;
          if (!sessionId) {
            if (!req.game) return makeErr(requestId, 'INVALID_PLAN', 'execute requires either session or game');
            const started = manager.startSession({
              game: req.game,
              scenario: req.plan.scenario ?? req.scenario,
              seed: req.plan.seed ?? req.seed,
              mode: req.mode ?? 'headless',
              overrides: req.plan.overrides ?? req.overrides,
              requestId: `${requestId}:boot`,
            });
            if (!started.ok) return started;
            sessionId = started.session!;
            ephemeral = true;
          }
          const res = manager.executeInSession({
            session: sessionId,
            plan: req.plan,
            expectedRevision: req.expectedRevision,
            requestId,
          });
          if (ephemeral) {
            manager.stopSession(sessionId, `${requestId}:cleanup`);
          }
          const payloadData = res.data as { readonly repro?: unknown } | undefined;
          if (artifactDir && payloadData?.repro) {
            const reproPath = writeArtifactJson(artifactDir, requestId, 'repro.json', payloadData.repro);
            return {
              ...res,
              artifacts: { ...(res.artifacts ?? {}), repro: reproPath },
            };
          }
          return res;
        }
        case 'query.state': {
          if (!req.session) return makeErr(requestId, 'INVALID_PLAN', 'query.state requires session');
          return manager.queryState({ session: req.session, fields: req.fields, full: req.full, requestId });
        }
        case 'query.diff': {
          if (!req.session) return makeErr(requestId, 'INVALID_PLAN', 'query.diff requires session');
          return manager.queryDiff({ session: req.session, fromSnapshot: req.fromSnapshot, requestId });
        }
        case 'query.events': {
          if (!req.session) return makeErr(requestId, 'INVALID_PLAN', 'query.events requires session');
          return manager.queryEvents({ session: req.session, cursor: req.cursor, limit: req.limit, requestId });
        }
        case 'query.logs': {
          if (!req.session) return makeErr(requestId, 'INVALID_PLAN', 'query.logs requires session');
          return manager.queryLogs({ session: req.session, cursor: req.cursor, limit: req.limit, requestId });
        }
        case 'snapshot.save': {
          if (!req.session || !req.name) return makeErr(requestId, 'INVALID_PLAN', 'snapshot.save requires session and name');
          return manager.saveSnapshot({ session: req.session, name: req.name, requestId });
        }
        case 'snapshot.load': {
          if (!req.session || !req.name) return makeErr(requestId, 'INVALID_PLAN', 'snapshot.load requires session and name');
          return manager.loadSnapshot({
            session: req.session,
            name: req.name,
            expectedRevision: req.expectedRevision,
            requestId,
          });
        }
        case 'snapshot.fork': {
          if (!req.session || !req.name) return makeErr(requestId, 'INVALID_PLAN', 'snapshot.fork requires session and name');
          return manager.forkSnapshot({
            session: req.session,
            name: req.name,
            newSession: req.newSession,
            requestId,
          });
        }
        case 'tune': {
          if (!req.session || !req.op) return makeErr(requestId, 'INVALID_PLAN', 'tune requires session and op');
          return manager.tune({
            session: req.session,
            op: req.op,
            id: req.id,
            group: req.group,
            tag: req.tag,
            overrides: req.overrides,
            ids: req.ids,
            boundary: req.boundary,
            expectedRevision: req.expectedRevision,
            requestId,
          });
        }
        case 'replay.record': {
          if (!req.session) return makeErr(requestId, 'INVALID_PLAN', 'replay.record requires session');
          const rec = manager.recordRepro(req.session, requestId);
          if (rec.ok && artifactDir && rec.data) {
            const reproPath = writeArtifactJson(artifactDir, requestId, 'repro.json', rec.data);
            return { ...rec, artifacts: { repro: reproPath } };
          }
          return rec;
        }
        case 'replay.run': {
          if (!req.game || !req.record) return makeErr(requestId, 'INVALID_PLAN', 'replay.run requires game and record');
          return manager.replayRecord({
            game: req.game,
            record: req.record,
            allowVersionMismatch: req.allowVersionMismatch,
            overrides: req.overrides,
            requestId,
          });
        }
        case 'sim.run':
        case 'sim.compare':
        case 'sim.sweep':
        case 'sim.search':
          return runSimCommand(req.command, req, requestId);
        case 'analyze':
        case 'validate': {
          if (!req.game) return makeErr(requestId, 'INVALID_PLAN', `${req.command} requires game`);
          return manager.runDiagnostics({
            game: req.game,
            session: req.session,
            kind: req.command,
            requestId,
          });
        }
        default:
          return makeErr(requestId, 'UNSUPPORTED_CAPABILITY', `Unsupported command "${req.command}"`);
      }
    },
  };
}
