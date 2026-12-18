/**
 * Canonical self-describing command registry shared across CLI, MCP, and human dev console.
 * Only advertises implemented commands and modes; returns `UNSUPPORTED_CAPABILITY` for unknown ones.
 * ZERO DOM / ZERO Node I/O.
 */
import {
  CONSOLE_PROTOCOL_VERSION,
  type CommandDescriptor,
  type ConsoleResponse,
  type GameAdapter,
} from './protocol';
import type { SessionManager } from './sessionTypes';

export const BUILTIN_COMMANDS: readonly CommandDescriptor[] = [
  {
    id: 'inspect',
    group: 'discovery',
    description: 'Inspect game capabilities, versions, modes, scenarios, actions, parameters, policies, metrics, and commands.',
    modes: ['headless', 'replay'],
    access: 'read',
    errorCodes: ['GAME_NOT_FOUND'],
    example: { command: 'inspect', game: 'p1-2d-outpost' },
  },
  {
    id: 'session.start',
    group: 'session',
    description: 'Start an isolated game session with independent memory storage and parameter overrides.',
    modes: ['headless', 'replay'],
    access: 'write',
    errorCodes: ['GAME_NOT_FOUND', 'SCENARIO_NOT_FOUND', 'UNSUPPORTED_CAPABILITY', 'PARAMETER_VALIDATION_FAILED'],
    example: { command: 'session.start', game: 'p1-2d-outpost', scenario: 'outpost-opening', seed: 101 },
  },
  {
    id: 'session.list',
    group: 'session',
    description: 'List active isolated sessions and their current revision/mode/configHash.',
    modes: ['headless', 'replay'],
    access: 'read',
    errorCodes: [],
    example: { command: 'session.list' },
  },
  {
    id: 'session.reset',
    group: 'session',
    description: 'Reset a session back to initial scenario state while applying nextRun parameter boundaries.',
    modes: ['headless', 'replay'],
    access: 'write',
    errorCodes: ['SESSION_NOT_FOUND', 'SCENARIO_NOT_FOUND', 'STALE_REVISION', 'REQUEST_CONFLICT'],
    example: { command: 'session.reset', session: 'outpost-a' },
  },
  {
    id: 'session.stop',
    group: 'session',
    description: 'Stop and dispose an isolated session with optional expectedRevision guard.',
    modes: ['headless', 'replay'],
    access: 'write',
    errorCodes: ['SESSION_NOT_FOUND', 'STALE_REVISION', 'REQUEST_CONFLICT'],
    example: { command: 'session.stop', session: 'outpost-a' },
  },
  {
    id: 'pause',
    group: 'session',
    description: 'Mark an isolated session as paused.',
    modes: ['headless'],
    access: 'write',
    errorCodes: ['SESSION_NOT_FOUND'],
    example: { command: 'pause', session: 'outpost-a' },
  },
  {
    id: 'resume',
    group: 'session',
    description: 'Resume a paused session.',
    modes: ['headless'],
    access: 'write',
    errorCodes: ['SESSION_NOT_FOUND'],
    example: { command: 'resume', session: 'outpost-a' },
  },
  {
    id: 'execute',
    group: 'execution',
    description: 'Pre-validate and execute a restricted batch plan of actions, snapshots, tuning overrides, and assertions.',
    modes: ['headless'],
    access: 'write',
    errorCodes: ['INVALID_PLAN', 'INVALID_ACTION', 'INVALID_PATH', 'ASSERTION_FAILED', 'STALE_REVISION', 'REQUEST_CONFLICT', 'STEP_LIMIT_EXCEEDED', 'TIME_LIMIT_EXCEEDED'],
    example: { command: 'execute', game: 'p1-2d-outpost', plan: { protocolVersion: 1, scenario: 'outpost-opening', seed: 101, steps: [] } },
  },
  {
    id: 'query.state',
    group: 'query',
    description: 'Read bounded state summary or specific field paths from a session.',
    modes: ['headless', 'replay'],
    access: 'read',
    errorCodes: ['SESSION_NOT_FOUND'],
    example: { command: 'query.state', session: 'outpost-a', fields: ['gold', 'bag'] },
  },
  {
    id: 'query.actions',
    group: 'query',
    description: 'Query legal availableActions and blockedActions (with reasons) for the current session state.',
    modes: ['headless', 'replay'],
    access: 'read',
    errorCodes: ['SESSION_NOT_FOUND'],
    example: { command: 'query.actions', session: 'outpost-a' },
  },
  {
    id: 'query.diff',
    group: 'query',
    description: 'Read bounded state diff from previous step or named snapshot.',
    modes: ['headless', 'replay'],
    access: 'read',
    errorCodes: ['SESSION_NOT_FOUND', 'SNAPSHOT_NOT_FOUND'],
    example: { command: 'query.diff', session: 'outpost-a', fromSnapshot: 'before-buy' },
  },
  {
    id: 'query.events',
    group: 'query',
    description: 'Read paginated domain events emitted by a session.',
    modes: ['headless', 'replay'],
    access: 'read',
    errorCodes: ['SESSION_NOT_FOUND'],
    example: { command: 'query.events', session: 'outpost-a', cursor: 0, limit: 20 },
  },
  {
    id: 'query.logs',
    group: 'query',
    description: 'Read paginated session operational logs.',
    modes: ['headless', 'replay'],
    access: 'read',
    errorCodes: ['SESSION_NOT_FOUND'],
    example: { command: 'query.logs', session: 'outpost-a', cursor: 0, limit: 20 },
  },
  {
    id: 'snapshot.save',
    group: 'snapshot',
    description: 'Save a faithful named checkpoint snapshot (state, history, events, active & pending overrides) inside a session.',
    modes: ['headless'],
    access: 'write',
    errorCodes: ['SESSION_NOT_FOUND'],
    example: { command: 'snapshot.save', session: 'outpost-a', name: 'before-buy' },
  },
  {
    id: 'snapshot.load',
    group: 'snapshot',
    description: 'Restore a session to a previously saved snapshot, including action history, checkpoints, and overrides.',
    modes: ['headless'],
    access: 'write',
    errorCodes: ['SESSION_NOT_FOUND', 'SNAPSHOT_NOT_FOUND', 'VERSION_MISMATCH', 'STALE_REVISION'],
    example: { command: 'snapshot.load', session: 'outpost-a', name: 'before-buy' },
  },
  {
    id: 'snapshot.fork',
    group: 'snapshot',
    description: 'Fork an isolated new session starting cleanly at actionIndex 0 from a saved snapshot.',
    modes: ['headless'],
    access: 'write',
    errorCodes: ['SESSION_NOT_FOUND', 'SNAPSHOT_NOT_FOUND'],
    example: { command: 'snapshot.fork', session: 'outpost-a', name: 'before-buy', newSession: 'outpost-branch' },
  },
  {
    id: 'tune',
    group: 'tuning',
    description: 'List, describe, set, reset, diff, or export session parameter overrides with boundary enforcement.',
    modes: ['headless'],
    access: 'write',
    errorCodes: ['SESSION_NOT_FOUND', 'PARAMETER_VALIDATION_FAILED', 'STALE_REVISION'],
    example: { command: 'tune', session: 'outpost-a', op: 'set', overrides: { 'shop.relic-compass.cost': 12 } },
  },
  {
    id: 'replay.record',
    group: 'replay',
    description: 'Export a deterministic, tuning-aware ReproRecord from a session.',
    modes: ['headless', 'replay'],
    access: 'read',
    errorCodes: ['SESSION_NOT_FOUND'],
    example: { command: 'replay.record', session: 'outpost-a' },
  },
  {
    id: 'replay.run',
    group: 'replay',
    description: 'Strictly replay a ReproRecord (including initial and per-step tuning overrides) and locate the first divergence.',
    modes: ['replay'],
    access: 'read',
    errorCodes: ['GAME_NOT_FOUND', 'UNSUPPORTED_CAPABILITY', 'VERSION_MISMATCH', 'ASSERTION_FAILED'],
    example: { command: 'replay.run', game: 'p1-2d-outpost' },
  },
  {
    id: 'sim.run',
    group: 'simulation',
    description: 'Run baseline multi-policy/multi-seed headless simulation.',
    modes: ['headless'],
    access: 'read',
    errorCodes: ['GAME_NOT_FOUND', 'SCENARIO_NOT_FOUND', 'INVALID_PLAN', 'PARAMETER_VALIDATION_FAILED'],
    example: { command: 'sim.run', game: 'p1-2d-outpost', split: 'tuning' },
  },
  {
    id: 'sim.compare',
    group: 'simulation',
    description: 'Run paired multi-policy/multi-seed balance comparison between base and candidate overrides.',
    modes: ['headless'],
    access: 'read',
    errorCodes: ['GAME_NOT_FOUND', 'SCENARIO_NOT_FOUND', 'INVALID_PLAN', 'PARAMETER_VALIDATION_FAILED'],
    example: { command: 'sim.compare', game: 'p1-2d-outpost', split: 'tuning' },
  },
  {
    id: 'sim.sweep',
    group: 'simulation',
    description: 'Sweep a single parameter across candidate values on paired seeds.',
    modes: ['headless'],
    access: 'read',
    errorCodes: ['GAME_NOT_FOUND', 'INVALID_PLAN', 'PARAMETER_VALIDATION_FAILED'],
    example: { command: 'sim.sweep', game: 'p1-2d-outpost', param: 'shop.relic-compass.cost', values: [10, 12, 15] },
  },
  {
    id: 'sim.search',
    group: 'simulation',
    description: 'Run budgeted lazy constrained candidate search with full cross-parameter validation and covered Pareto tradeoffs.',
    modes: ['headless'],
    access: 'read',
    errorCodes: ['GAME_NOT_FOUND', 'INVALID_PLAN', 'PARAMETER_VALIDATION_FAILED'],
    example: { command: 'sim.search', game: 'p1-2d-outpost', budget: 12 },
  },
  {
    id: 'analyze',
    group: 'diagnostics',
    description: 'Run game diagnostics and Balance Lab design analyzers (dominant-strategy, dead-stat, economy-flow).',
    modes: ['headless'],
    access: 'read',
    errorCodes: ['GAME_NOT_FOUND', 'SESSION_NOT_FOUND', 'VALIDATION_FAILED'],
    example: { command: 'analyze', game: 'p1-2d-outpost' },
  },
  {
    id: 'validate',
    group: 'diagnostics',
    description: 'Run game content validation and registered diagnostics, reporting pass/fail/uncovered.',
    modes: ['headless'],
    access: 'read',
    errorCodes: ['GAME_NOT_FOUND', 'SESSION_NOT_FOUND', 'VALIDATION_FAILED'],
    example: { command: 'validate', game: 'p1-2d-outpost' },
  },
];

export interface InspectGameData {
  readonly protocolVersion: typeof CONSOLE_PROTOCOL_VERSION;
  readonly game: string;
  readonly title: string;
  readonly gameVersion: string;
  readonly contentVersion: string;
  readonly modes: readonly string[];
  readonly defaultScenario: string;
  readonly scenarios: readonly { readonly id: string; readonly description: string; readonly origin: string; readonly defaultSeed: number }[];
  readonly actions: readonly { readonly kind: string; readonly description: string; readonly example: Readonly<Record<string, unknown>> }[];
  readonly parameters: readonly {
    readonly id: string;
    readonly description: string;
    readonly type: string;
    readonly defaultValue: unknown;
    readonly boundary: string;
    readonly group: string;
  }[];
  readonly policies: readonly { readonly id: string; readonly description: string }[];
  readonly metrics: readonly { readonly id: string; readonly description: string; readonly unit?: string; readonly higherIsBetter?: boolean }[];
  readonly diagnostics: readonly { readonly id: string; readonly description: string }[];
  readonly commands: readonly CommandDescriptor[];
}

export function inspectGameAdapter(
  manager: SessionManager,
  gameId: string,
  requestId = 'inspect-1',
): ConsoleResponse<InspectGameData> {
  const adapter: GameAdapter | null = manager.getAdapter(gameId);
  if (!adapter) {
    return {
      protocolVersion: CONSOLE_PROTOCOL_VERSION,
      requestId,
      ok: false,
      error: { code: 'GAME_NOT_FOUND', message: `Unknown game "${gameId}"` },
    };
  }
  return {
    protocolVersion: CONSOLE_PROTOCOL_VERSION,
    requestId,
    ok: true,
    data: {
      protocolVersion: CONSOLE_PROTOCOL_VERSION,
      game: adapter.id,
      title: adapter.title,
      gameVersion: adapter.gameVersion,
      contentVersion: adapter.contentVersion,
      modes: adapter.modes,
      defaultScenario: adapter.defaultScenario,
      scenarios: adapter.scenarios.map((s) => ({
        id: s.id,
        description: s.description,
        origin: s.origin,
        defaultSeed: s.defaultSeed,
      })),
      actions: adapter.actions.map((a) => ({
        kind: a.kind,
        description: a.description,
        example: a.example,
      })),
      parameters: adapter.parameters.parameters.map((p) => ({
        id: p.id,
        description: p.description,
        type: p.type,
        defaultValue: p.defaultValue,
        boundary: p.boundary,
        group: p.group,
      })),
      policies: adapter.policies.map((p) => ({ id: p.id, description: p.description })),
      metrics: adapter.metrics.map((m) => ({
        id: m.id,
        description: m.description,
        unit: m.unit,
        higherIsBetter: m.higherIsBetter,
      })),
      diagnostics: (adapter.diagnostics ?? []).map((d) => ({ id: d.id, description: d.description })),
      commands: BUILTIN_COMMANDS,
    },
  };
}
