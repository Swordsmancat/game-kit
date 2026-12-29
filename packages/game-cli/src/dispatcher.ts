/**
 * Unified command dispatcher shared by CLI, local IPC/NDJSON daemon, and MCP server.
 * Guarantees identical rules, validation, error codes, and JSON envelope across all transports.
 */
import {
  CONSOLE_PROTOCOL_VERSION,
  createSessionManager,
  inspectGameAdapter,
  validateCommandRequest,
  type ConsoleMode,
  type ConsoleResponse,
  type ExecutionPlan,
  type GameAdapter,
  type SessionManager,
} from '@game-kit/plugin-dev-console/pure';
import type { ParameterBoundary, ParameterValue } from '@game-kit/plugin-tuning/pure';
import { studyGrowthTable, type BalanceParamValue, type ReproRecord } from '@game-kit/sim-tools';
import { createUniqueRequestId, writeArtifactJson } from './artifactStore';
import { runSimulationCommand, type ExperimentSpec } from './simulationCommands';
import { runAuditCommand, type AuditCommandRequest } from './auditCommand';
import { verifyPlayable } from './playableVerification';
import { runSelectorCommand } from './selectorCommand';
import { runContentCommand, verifyWorkspaceContent } from './contentCommand';
import type { MapDocument } from './selectorMap';

export type { ExperimentSpec } from './simulationCommands';

export interface DispatchRequest extends Pick<AuditCommandRequest, 'profiles' | 'goals'> {
  readonly command: string;
  readonly requestId?: string;
  readonly game?: string;
  readonly domain?: string;
  readonly intent?: string;
  readonly candidate?: string;
  readonly choices?: Readonly<Record<string, string>>;
  readonly context?: unknown;
  readonly from?: string;
  readonly saveAs?: string;
  readonly map?: MapDocument;
  readonly edit?: unknown;
  readonly approve?: unknown;
  readonly apply?: unknown;
  readonly view?: 'summary' | 'focus' | 'detail' | 'trace' | 'guide' | 'snapshot';
  readonly verify?: boolean;
  readonly undo?: unknown;
  readonly program?: unknown;
  readonly args?: unknown;
  readonly session?: string;
  readonly scenario?: string;
  readonly seed?: number;
  readonly mode?: ConsoleMode;
  readonly cdp?: string;
  readonly expectedRevision?: number;
  readonly plan?: ExecutionPlan<Record<string, unknown>>;
  readonly includeRepro?: boolean;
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
  readonly query?: string;
  readonly tag?: string;
  readonly overrides?: Readonly<Record<string, ParameterValue>>;
  readonly ids?: readonly string[];
  readonly boundary?: ParameterBoundary;
  readonly record?: ReproRecord<unknown, { readonly kind: string }, unknown>;
  readonly level?: string;
  readonly searchTimeoutMs?: number;
  readonly allowVersionMismatch?: boolean;
  readonly experiment?: ExperimentSpec;
  readonly table?: unknown;
  readonly previous?: unknown;
  readonly production?: unknown;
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
  readonly visual?: boolean;
  readonly frame?: string;
  readonly frameMeta?: string;
  readonly bible?: string;
  readonly contactFrames?: readonly string[];
  readonly artifactDir?: string;
  readonly strict?: boolean;
  readonly searchBudget?: number;
}

export interface GameCliDispatcher {
  readonly manager: SessionManager;
  /** Local CLI output only. Never derive this path from a serialized command. */
  dispatch(req: DispatchRequest, evidenceDir?: string): ConsoleResponse;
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

function withReproArtifact(response: ConsoleResponse, artifactDir?: string): ConsoleResponse {
  const repro = (response.data as { readonly repro?: unknown } | undefined)?.repro;
  if (!artifactDir || !repro) return response;
  return { ...response, artifacts: { ...response.artifacts, repro: writeArtifactJson(artifactDir, response.requestId, 'repro.json', repro) } };
}

export function createGameCliDispatcher(options: {
  readonly adapters: readonly GameAdapter[];
  readonly defaultArtifactDir?: string;
  /** Host privilege. Never inferred from a request, including a preview approval. */
  readonly allowContentWrites?: boolean;
}): GameCliDispatcher {
  const manager = createSessionManager();
  for (const adapter of options.adapters) {
    manager.registerAdapter(adapter);
  }
  const defaultArtifactDir = options.defaultArtifactDir;

  return {
    manager,
    dispatch(req, evidenceDir) {
      const requestId = typeof req?.requestId === 'string' ? req.requestId : createUniqueRequestId('cli');
      if (req?.mode === 'visual' || req?.command === 'capture') {
        return makeErr(requestId, 'UNSUPPORTED_CAPABILITY', 'Use a direct visual client with --cdp and an opted-in development tab');
      }
      const issue = validateCommandRequest(req);
      if (issue) return makeErr(requestId, 'INVALID_PLAN', issue);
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
                  ...(a.selectors && { selectorDomains: a.selectors.domains() }),
                  ...(a.content && { contentTables: Object.keys(a.content.tables) }),
                })),
              },
            };
          }
          return inspectGameAdapter(manager, req.game, requestId);
        }
        case 'content':
          if (req.game === undefined) {
            if (!req.verify) return makeErr(requestId, 'INVALID_PLAN', 'Workspace verification requires verify:true');
            return verifyWorkspaceContent(manager.listAdapters(), req.view, requestId);
          }
          return runContentCommand(manager.getAdapter(req.game), req, requestId, options.allowContentWrites === true, evidenceDir);
        case 'selector':
        case 'selector-map':
          return runSelectorCommand(manager, req, requestId);
        case 'semantic.preview':
          return manager.previewSemantic({ session: req.session!, intent: req.intent, program: req.program, args: req.args,
            choices: req.choices, context: req.context, expectedRevision: req.expectedRevision, requestId });
        case 'semantic.apply':
          return withReproArtifact(manager.applySemantic({ session: req.session!, approve: req.approve, expectedRevision: req.expectedRevision,
            includeRepro: req.includeRepro, requestId }), artifactDir);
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
          return manager.listSessions(requestId);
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
          return manager.stopSession(req.session, requestId, req.expectedRevision);
        }
        case 'pause': {
          if (!req.session) return makeErr(requestId, 'INVALID_PLAN', 'pause requires session');
          return manager.setPaused(req.session, true, requestId, req.expectedRevision);
        }
        case 'resume': {
          if (!req.session) return makeErr(requestId, 'INVALID_PLAN', 'resume requires session');
          return manager.setPaused(req.session, false, requestId, req.expectedRevision);
        }
        case 'execute': {
          if (!req.plan) return makeErr(requestId, 'INVALID_PLAN', 'execute requires plan');
          let session = req.session;
          let plan = req.plan;
          if (!session) {
            if (!req.game) return makeErr(requestId, 'INVALID_PLAN', 'execute requires either session or game');
            // Consume opening fields here only. In an existing session these fields request a restart.
            const { scenario = req.scenario, seed = req.seed, overrides = req.overrides, ...steps } = plan;
            const boot = { game: req.game, scenario, seed, overrides, mode: req.mode ?? 'headless', requestId: `${requestId}:boot` };
            const bootIssue = validateCommandRequest({ command: 'session.start', ...boot });
            if (bootIssue) return makeErr(requestId, 'INVALID_PLAN', bootIssue);
            const started = manager.startSession(boot);
            if (!started.ok) return started;
            session = started.session!;
            plan = steps;
          }
          let res: ConsoleResponse;
          try {
            res = manager.executeInSession({ session, plan, expectedRevision: req.expectedRevision, includeRepro: req.includeRepro, requestId });
          } finally {
            if (!req.session) manager.stopSession(session, `${requestId}:cleanup`);
          }
          return withReproArtifact(res, artifactDir);
        }
        case 'query.state': {
          if (!req.session) return makeErr(requestId, 'INVALID_PLAN', 'query.state requires session');
          return manager.queryState({ session: req.session, fields: req.fields, full: req.full, requestId });
        }
        case 'query.actions': {
          if (!req.session) return makeErr(requestId, 'INVALID_PLAN', 'query.actions requires session');
          return manager.queryActions({ session: req.session, requestId });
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
          return manager.saveSnapshot({ session: req.session, name: req.name, requestId, expectedRevision: req.expectedRevision });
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
            expectedRevision: req.expectedRevision,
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
            mode: req.mode,
            allowVersionMismatch: req.allowVersionMismatch,
            overrides: req.overrides,
            requestId,
          });
        }
        case 'verify.playable': {
          const adapter = manager.getAdapter(req.game!);
          if (!adapter) return makeErr(requestId, 'GAME_NOT_FOUND', `Unknown game "${req.game}"`);
          if (req.level && !adapter.playableLevels?.some(level => level.id === req.level)) {
            return makeErr(requestId, 'INVALID_PLAN', `Unknown playable level "${req.level}" for game "${req.game}"`);
          }
          const data = verifyPlayable(adapter, req, requestId);
          const response = { protocolVersion: CONSOLE_PROTOCOL_VERSION, requestId, ok: true, data };
          if (!artifactDir) return response;
          const playableReport = writeArtifactJson(artifactDir, requestId, 'playable-report.json', {
            source: 'sim', requestId, ...data, record: req.record ?? null,
          });
          return { ...response, artifacts: { playableReport } };
        }
        case 'sim.table': {
          try {
            const data = studyGrowthTable(req.table, req.previous, req.production);
            return { protocolVersion: CONSOLE_PROTOCOL_VERSION, requestId, ok: true, data };
          } catch (error) {
            if (!(error instanceof Error)) throw error;
            return makeErr(requestId, 'INVALID_PLAN', error.message);
          }
        }
        case 'sim.recommend':
        case 'sim.run':
        case 'sim.compare':
        case 'sim.sweep':
        case 'sim.search':
          return runSimulationCommand(manager, req.command, req, requestId);
        case 'analyze': {
          if (req.experiment !== undefined || req.analyzer !== undefined) {
            return runSimulationCommand(manager, 'analyze.lab', req, requestId);
          }
          if (!req.game) return makeErr(requestId, 'INVALID_PLAN', 'analyze requires game or experiment');
          return manager.runDiagnostics({
            game: req.game,
            session: req.session,
            kind: 'analyze',
            requestId,
          });
        }
        case 'validate': {
          if (!req.game) return makeErr(requestId, 'INVALID_PLAN', 'validate requires game');
          return manager.runDiagnostics({
            game: req.game,
            session: req.session,
            kind: 'validate',
            requestId,
          });
        }
        case 'audit': {
          const res = runAuditCommand(manager, { ...req, artifactDir }, requestId);
          if (!artifactDir || res.data === undefined) return res;
          // On-disk evidence (`source: 'sim'`) for later gates; failing audits are kept too.
          const report = { source: 'sim', requestId, ok: res.ok, error: res.error ?? null, ...(res.data as Record<string, unknown>) };
          const reportPath = writeArtifactJson(artifactDir, requestId, 'audit-report.json', report);
          return { ...res, artifacts: { ...(res.artifacts ?? {}), auditReport: reportPath } };
        }
        default:
          return makeErr(requestId, 'UNSUPPORTED_CAPABILITY', `Unsupported command "${req.command}"`);
      }
    },
  };
}
