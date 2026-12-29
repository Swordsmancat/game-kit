import type { CommandDescriptor, ConsoleMode } from './protocol';
import { combineCommandSchemas as alternatives, input, visual, type CommandSchema } from './commandSchema';

export interface CommandDefinition extends CommandDescriptor {
  readonly inputSchema: CommandSchema;
  readonly mcp: {
    readonly tool: string;
    readonly selector?: { readonly key: 'op' | 'kind'; readonly value: string; readonly default?: boolean };
  };
}

const sessionModes = { modes: ['headless', 'replay'] } as const;
const querySession = input(['session'], [], sessionModes);
const pagedQuery = input(['session'], ['cursor', 'limit'], sessionModes);
const pauseOrResume = alternatives([input(['session'], ['expectedRevision']), visual([], ['expectedRevision'])]);
const experimentInput = input(['experiment'], ['game', 'split']);
const auditOptions = [
  'field', 'metric', 'baselinePolicy', 'targetPolicy', 'lowThreshold', 'visual', 'frame', 'frameMeta', 'bible',
  'contactFrames', 'strict', 'searchBudget', 'profiles', 'goals',
] as const;
const experiment = {
  game: 'p1-2d-outpost', policies: ['merchant-first'], seeds: [101, 202], metrics: ['finalScore'],
};
const price = 'shop.relic-compass.cost';
const values = [10, 12, 15];
const visualTarget = { game: experiment.game, mode: 'visual', cdp: 'http://127.0.0.1:9222' };
const courtyard = {
  tick: 0, zone: 'courtyard', x: 0, z: 0, cameraYaw: 0, bag: [],
  shrineActivated: false, objectiveCompleted: false, triggerCount: 0,
};

function operation(tool: string, value: string, isDefault = false): CommandDefinition['mcp'] {
  return { tool, selector: { key: 'op', value, default: isDefault } };
}

function kind(tool: string, value: string, isDefault = false): CommandDefinition['mcp'] {
  return { tool, selector: { key: 'kind', value, default: isDefault } };
}

const definitions: readonly Omit<CommandDefinition, 'modes'>[] = [
  {
    id: 'inspect', group: 'discovery', access: 'read', mcp: { tool: 'game_inspect' },
    description: 'Discover games or inspect capabilities, scenarios, actions, parameters, policies, metrics and commands.',
    inputSchema: alternatives([input([], ['game'], sessionModes), visual()]),
    errorCodes: ['GAME_NOT_FOUND'],
    example: { command: 'inspect', game: 'p1-2d-outpost' },
  },
  {
    id: 'content', group: 'discovery', access: 'write', mcp: { tool: 'game_content' },
    description: 'Find live rows and source pointers by game and query (key or text), optionally group. Use view guide for constraints, references and edit templates. Verify direct edits read-only with verify:true against Git HEAD (omit game for all content projects) or previous (snapshot data or original content). For one game, group with optional id and fields asserts the change scope. Use view summary for concise checks. Preview edit (update/create/delete or array), intent or program. Review then commit with apply=preview.data or repeat with approve=data.approval. Optional verify checks after commit. Check applied even on failure. Restore with undo=data.undo. Writes require a write-enabled host. Restart loaded games.',
    inputSchema: alternatives([input(['game'], ['group', 'view'], { contentQuery: true }), input(['game', 'group', 'id'], ['view'], { contentQuery: true }),
      input(['game', 'query'], ['group']), input(['verify'], ['view']), input(['game', 'verify'], ['previous', 'view']),
      input(['game', 'verify', 'group'], ['id', 'fields', 'previous', 'view']),
      input(['game', 'edit'], ['approve', 'verify', 'view'], { contentEdit: true }), input(['game', 'undo'], ['view']),
      input(['game', 'intent'], ['choices', 'approve', 'verify', 'view']), input(['game', 'program'], ['args', 'choices', 'approve', 'verify', 'view']),
      input(['game', 'apply'], ['verify', 'view'])]),
    errorCodes: ['GAME_NOT_FOUND', 'UNSUPPORTED_CAPABILITY', 'INVALID_PLAN', 'STALE_REVISION', 'REQUEST_CONFLICT', 'VALIDATION_FAILED', 'ASSERTION_FAILED'],
    example: { command: 'content', game: 'p1-2d-outpost', group: 'items', id: 'relic-compass' },
  },
  {
    id: 'selector', group: 'discovery', access: 'read', mcp: { tool: 'game_selector' },
    description: 'Discover project vocabulary with game alone. Generate a selector from the complete intent, optionally with a candidate. Resolve ambiguous terms with choices mapping term to option value. Supply scenario for a new opening or session for a read-only current view. Pass the returned context to refine the last selection, or use saveAs and from for named scopes.',
    inputSchema: alternatives([input(['game'], ['domain']), input(['game', 'intent'], ['domain', 'candidate', 'choices']),
      input(['game', 'intent', 'scenario'], ['domain', 'candidate', 'choices', 'seed', 'context', 'from', 'saveAs']),
      input(['session', 'intent'], ['game', 'domain', 'candidate', 'choices', 'context', 'from', 'saveAs', 'expectedRevision'])]),
    errorCodes: ['GAME_NOT_FOUND', 'UNSUPPORTED_CAPABILITY', 'INVALID_PLAN', 'SCENARIO_NOT_FOUND', 'SESSION_NOT_FOUND', 'STALE_REVISION', 'VALIDATION_FAILED'],
    example: { command: 'selector', game: 'rail-breach', intent: '找出距离玩家3格内最近的两个敌人' },
  },
  {
    id: 'selector-map', group: 'discovery', access: 'write', mcp: { tool: 'game_selector_map' },
    description: '2D map selection and copy-on-write editing. Call without arguments for the schema. Provide map and intent, optionally context/from/saveAs. For edits pass edit {op:mark,value}, {op:set,values}, {op:delete}, or {op:create,rows} without a selection. Preview first, then repeat with approve set to the exact preview. Returns new map data only. Never writes a game or file.',
    inputSchema: alternatives([input(), input(['map', 'intent'], ['candidate', 'choices', 'context', 'from', 'saveAs', 'edit', 'approve']),
      input(['map', 'edit'], ['approve'])]),
    errorCodes: ['INVALID_PLAN', 'VALIDATION_FAILED'],
    example: { command: 'selector-map' },
  },
  {
    id: 'session.start', group: 'session', access: 'write', mcp: operation('game_session', 'start'),
    description: 'Start an isolated game session with independent storage and parameter overrides.',
    inputSchema: input(['game'], ['session', 'scenario', 'seed', 'overrides'], sessionModes),
    errorCodes: ['GAME_NOT_FOUND', 'SCENARIO_NOT_FOUND', 'UNSUPPORTED_CAPABILITY', 'PARAMETER_VALIDATION_FAILED'],
    example: { command: 'session.start', game: 'p1-2d-outpost', scenario: 'outpost-opening', seed: 101 },
  },
  {
    id: 'session.list', group: 'session', access: 'read', mcp: operation('game_session', 'list'),
    description: 'List active isolated sessions and their revision, mode and config hash.',
    inputSchema: input([], [], sessionModes),
    errorCodes: [],
    example: { command: 'session.list' },
  },
  {
    id: 'session.reset', group: 'session', access: 'write', mcp: operation('game_session', 'reset'),
    description: 'Reset a session to initial scenario state and apply nextRun parameter changes.',
    inputSchema: input(['session'], ['scenario', 'seed', 'expectedRevision'], sessionModes),
    errorCodes: ['SESSION_NOT_FOUND', 'SCENARIO_NOT_FOUND', 'STALE_REVISION', 'REQUEST_CONFLICT'],
    example: { command: 'session.reset', session: 'outpost-a' },
  },
  {
    id: 'session.stop', group: 'session', access: 'write', mcp: operation('game_session', 'stop'),
    description: 'Dispose an isolated session with an optional revision guard.',
    inputSchema: input(['session'], ['expectedRevision'], sessionModes),
    errorCodes: ['SESSION_NOT_FOUND', 'STALE_REVISION', 'REQUEST_CONFLICT'],
    example: { command: 'session.stop', session: 'outpost-a' },
  },
  {
    id: 'pause', group: 'session', access: 'write', mcp: operation('game_session', 'pause'),
    description: 'Pause a session or live client.',
    inputSchema: pauseOrResume,
    errorCodes: ['SESSION_NOT_FOUND', 'STALE_REVISION', 'REQUEST_CONFLICT'],
    example: { command: 'pause', session: 'outpost-a' },
  },
  {
    id: 'resume', group: 'session', access: 'write', mcp: operation('game_session', 'resume'),
    description: 'Resume a paused session or live client.',
    inputSchema: pauseOrResume,
    errorCodes: ['SESSION_NOT_FOUND', 'STALE_REVISION', 'REQUEST_CONFLICT'],
    example: { command: 'resume', session: 'outpost-a' },
  },
  {
    id: 'semantic.preview', group: 'execution', access: 'read', mcp: { tool: 'game_semantic_preview' },
    description: 'Preview declared game actions in the current session. Supply intent or a version 1 program with ordered steps {intent, id?, after?, when?: {exists, domain?, not?}} and typed ${name} arguments in args. Inspect actions[].semantic for patterns. Optional selector context scopes the first action. Reuse data.program. Only game_semantic_apply commits data.preview.',
    inputSchema: alternatives([input(['session', 'intent'], ['expectedRevision', 'choices', 'context']),
      input(['session', 'program'], ['args', 'expectedRevision', 'choices', 'context'])]),
    errorCodes: ['SESSION_NOT_FOUND', 'STALE_REVISION', 'UNSUPPORTED_CAPABILITY', 'INVALID_PLAN', 'INVALID_ACTION', 'VALIDATION_FAILED', 'STEP_LIMIT_EXCEEDED'],
    example: { command: 'semantic.preview', session: 'rail', intent: '把距离玩家最近的一个敌人拉近' },
  },
  {
    id: 'semantic.apply', group: 'execution', access: 'write', mcp: { tool: 'game_semantic_apply' },
    description: 'Submit an approved, unchanged data.preview from game_semantic_preview in the same live session. Rechecks revision, targets, legality and effects before execution. Use requestId for idempotent retries.',
    inputSchema: input(['session', 'approve'], ['expectedRevision', 'includeRepro']),
    errorCodes: ['SESSION_NOT_FOUND', 'STALE_REVISION', 'REQUEST_CONFLICT', 'INVALID_PLAN', 'INVALID_ACTION', 'VALIDATION_FAILED', 'STEP_LIMIT_EXCEEDED', 'TIME_LIMIT_EXCEEDED'],
    example: { command: 'semantic.apply', session: 'rail', approve: {
      id: 'session/1700000000000/1/0/2', session: 'rail', revision: 0, game: 'rail-breach', gameVersion: '0.2.0', contentVersion: '0.2.0', scenario: 'climax',
      steps: [{ intent: '把距离玩家最近的一个敌人拉近', status: 'ready', targetIds: [1], selector: 'select enemy where true order by distance asc limit 1',
        effects: [{ legal: true, deltas: [{ targetId: 'player', field: 'magnetCharge', before: 2, after: 0 }, { targetId: '1', field: 'x', before: 2, after: 1 }] }] }],
      plan: { steps: [{ action: { kind: 'pull', enemyId: 1 } }] },
    } },
  },
  {
    id: 'execute', group: 'execution', access: 'write', mcp: { tool: 'game_execute' },
    description: 'Pre-validate and execute a restricted plan of actions, snapshots, overrides and assertions.',
    inputSchema: alternatives([
      input(['session', 'plan'], ['game', 'expectedRevision', 'includeRepro']),
      input(['game', 'plan'], ['scenario', 'seed', 'overrides', 'includeRepro', 'expectedRevision']),
      visual(['plan'], ['expectedRevision', 'includeRepro']),
    ]),
    errorCodes: ['INVALID_PLAN', 'INVALID_ACTION', 'INVALID_PATH', 'ASSERTION_FAILED', 'STALE_REVISION', 'REQUEST_CONFLICT', 'STEP_LIMIT_EXCEEDED', 'TIME_LIMIT_EXCEEDED'],
    example: { command: 'execute', game: 'p1-2d-outpost', plan: { protocolVersion: 1, scenario: 'outpost-opening', seed: 101, steps: [] } },
  },
  {
    id: 'query.state', group: 'query', access: 'read', mcp: kind('game_query', 'state'),
    description: 'Read a state summary or specific field paths.',
    inputSchema: alternatives([input(['session'], ['fields', 'full'], sessionModes), visual([], ['fields', 'full'])]),
    errorCodes: ['SESSION_NOT_FOUND', 'INVALID_PATH'],
    example: { command: 'query.state', session: 'outpost-a', fields: ['gold', 'bag'] },
  },
  {
    id: 'query.actions', group: 'query', access: 'read', mcp: kind('game_query', 'actions'),
    description: 'Query availableActions and blockedActions with reasons for the current state.',
    inputSchema: querySession,
    errorCodes: ['SESSION_NOT_FOUND'],
    example: { command: 'query.actions', session: 'outpost-a' },
  },
  {
    id: 'query.diff', group: 'query', access: 'read', mcp: kind('game_query', 'diff'),
    description: 'Read state changes since the previous step or a named snapshot.',
    inputSchema: input(['session'], ['fromSnapshot'], sessionModes),
    errorCodes: ['SESSION_NOT_FOUND', 'SNAPSHOT_NOT_FOUND'],
    example: { command: 'query.diff', session: 'outpost-a', fromSnapshot: 'before-buy' },
  },
  {
    id: 'query.events', group: 'query', access: 'read', mcp: kind('game_query', 'events'),
    description: 'Read paginated domain events emitted by a session.',
    inputSchema: pagedQuery,
    errorCodes: ['SESSION_NOT_FOUND'],
    example: { command: 'query.events', session: 'outpost-a', cursor: 0, limit: 20 },
  },
  {
    id: 'query.logs', group: 'query', access: 'read', mcp: kind('game_query', 'logs'),
    description: 'Read paginated session logs.',
    inputSchema: pagedQuery,
    errorCodes: ['SESSION_NOT_FOUND'],
    example: { command: 'query.logs', session: 'outpost-a', cursor: 0, limit: 20 },
  },
  {
    id: 'snapshot.save', group: 'snapshot', access: 'write', mcp: operation('game_snapshot', 'save'),
    description: 'Save a named checkpoint with history, events and active and pending overrides.',
    inputSchema: input(['session', 'name'], ['expectedRevision']),
    errorCodes: ['SESSION_NOT_FOUND', 'STALE_REVISION', 'REQUEST_CONFLICT'],
    example: { command: 'snapshot.save', session: 'outpost-a', name: 'before-buy' },
  },
  {
    id: 'snapshot.load', group: 'snapshot', access: 'write', mcp: operation('game_snapshot', 'load'),
    description: 'Restore a saved session including action history, checkpoints and overrides.',
    inputSchema: input(['session', 'name'], ['expectedRevision']),
    errorCodes: ['SESSION_NOT_FOUND', 'SNAPSHOT_NOT_FOUND', 'VERSION_MISMATCH', 'STALE_REVISION', 'REQUEST_CONFLICT'],
    example: { command: 'snapshot.load', session: 'outpost-a', name: 'before-buy' },
  },
  {
    id: 'snapshot.fork', group: 'snapshot', access: 'write', mcp: operation('game_snapshot', 'fork'),
    description: 'Fork an isolated session starting at actionIndex 0 from a saved snapshot.',
    inputSchema: input(['session', 'name'], ['newSession', 'expectedRevision']),
    errorCodes: ['SESSION_NOT_FOUND', 'SNAPSHOT_NOT_FOUND', 'STALE_REVISION', 'REQUEST_CONFLICT'],
    example: { command: 'snapshot.fork', session: 'outpost-a', name: 'before-buy', newSession: 'outpost-branch' },
  },
  {
    id: 'tune', group: 'tuning', access: 'write', mcp: { tool: 'game_tune' },
    description: 'List, describe, set, reset, diff or export session parameters with boundary enforcement.',
    inputSchema: alternatives([
      input(['session', 'op'], ['group', 'tag'], { op: 'list' }),
      input(['session', 'op', 'id'], [], { op: 'describe' }),
      input(['session', 'op', 'overrides'], ['boundary', 'expectedRevision'], { op: 'set' }),
      input(['session', 'op'], ['ids', 'boundary', 'expectedRevision'], { op: 'reset' }),
      input(['session', 'op'], [], { op: 'diff' }),
      input(['session', 'op'], [], { op: 'export' }),
    ]),
    errorCodes: ['SESSION_NOT_FOUND', 'PARAMETER_VALIDATION_FAILED', 'STALE_REVISION', 'REQUEST_CONFLICT'],
    example: { command: 'tune', session: 'outpost-a', op: 'set', overrides: { [price]: 12 } },
  },
  {
    id: 'replay.record', group: 'replay', access: 'read', mcp: operation('game_replay', 'record'),
    description: 'Export a tuning-aware ReproRecord from a session or live client.',
    inputSchema: alternatives([querySession, visual()]),
    errorCodes: ['SESSION_NOT_FOUND'],
    example: { command: 'replay.record', session: 'outpost-a' },
  },
  {
    id: 'replay.run', group: 'replay', access: 'read', mcp: operation('game_replay', 'run'),
    description: 'Strictly replay a ReproRecord with tuning overrides and locate the first divergence.',
    inputSchema: alternatives([
      input(['game', 'record'], ['allowVersionMismatch', 'overrides'], { modes: ['replay'] }),
      visual(['record'], ['expectedRevision']),
    ]),
    errorCodes: ['GAME_NOT_FOUND', 'UNSUPPORTED_CAPABILITY', 'VERSION_MISMATCH', 'ASSERTION_FAILED', 'INVALID_PLAN'],
    example: {
      command: 'replay.run', game: 'p1-3d-explorer',
      record: {
        gameVersion: '0.2.0', contentVersion: 'explorer-c2', sceneId: 'explorer-courtyard', seed: 303,
        initialState: { ...courtyard, seed: 303, collectedItemIds: [] }, steps: [],
        checkpoints: [{ stepIndex: 0, value: courtyard }],
      },
    },
  },
  {
    id: 'verify.playable', group: 'diagnostics', access: 'read', mcp: { tool: 'game_verify' },
    description: 'Verify declared levels from a ReproRecord or report gaps. searchTimeoutMs records an external timeout for one level and seed.',
    inputSchema: alternatives([
      input(['game'], ['record', 'level'], sessionModes),
      input(['game', 'level', 'seed', 'searchTimeoutMs'], [], sessionModes),
    ]),
    errorCodes: ['GAME_NOT_FOUND', 'INVALID_PLAN'],
    example: { command: 'verify.playable', game: 'rail-breach' },
  },
  {
    id: 'capture', group: 'replay', access: 'read', mcp: { tool: 'game_capture' },
    description: 'Capture a frame from a live game client at an explicit CDP endpoint.',
    inputSchema: visual(),
    errorCodes: ['GAME_NOT_FOUND', 'UNSUPPORTED_CAPABILITY'],
    example: { command: 'capture', ...visualTarget },
  },
  {
    id: 'sim.run', group: 'simulation', access: 'read', mcp: operation('game_compare', 'run'),
    description: 'Run a baseline simulation over policies and seeds.',
    inputSchema: experimentInput,
    errorCodes: ['GAME_NOT_FOUND', 'SCENARIO_NOT_FOUND', 'INVALID_PLAN', 'PARAMETER_VALIDATION_FAILED'],
    example: { command: 'sim.run', experiment },
  },
  {
    id: 'sim.compare', group: 'simulation', access: 'read', mcp: operation('game_compare', 'compare', true),
    description: 'Compare baseline and candidate overrides on paired seeds.',
    inputSchema: experimentInput,
    errorCodes: ['GAME_NOT_FOUND', 'SCENARIO_NOT_FOUND', 'INVALID_PLAN', 'PARAMETER_VALIDATION_FAILED'],
    example: { command: 'sim.compare', experiment: { ...experiment, candidates: [{ id: 'lower-cost', overrides: { [price]: 12 } }] } },
  },
  {
    id: 'sim.sweep', group: 'simulation', access: 'read', mcp: operation('game_compare', 'sweep'),
    description: 'Sweep a parameter across candidate values on paired seeds.',
    inputSchema: input(['experiment', 'param', 'values'], ['game', 'split']),
    errorCodes: ['GAME_NOT_FOUND', 'INVALID_PLAN', 'PARAMETER_VALIDATION_FAILED'],
    example: { command: 'sim.sweep', experiment, param: price, values },
  },
  {
    id: 'sim.table', group: 'simulation', access: 'read', mcp: { tool: 'game_table' },
    description: 'Compile a growth table (version, levels, columns with unit, curve, anchors, rounding). Optionally compare a previous spec and project production under the same plan.',
    inputSchema: input(['table'], ['previous', 'production']),
    errorCodes: ['INVALID_PLAN'],
    example: { command: 'sim.table', table: { version: '1', levels: 2, columns: {
      cost: { unit: 'coin', curve: 'linear', anchors: [{ level: 1, value: 5 }, { level: 2, value: 9 }], rounding: 'round', cumulative: true },
    } } },
  },
  {
    id: 'sim.recommend', group: 'simulation', access: 'read', mcp: { tool: 'game_recommend' },
    description: 'Diagnose gameplay constraint failures, search experiment.space on tuning seeds, undo each proposed change and retest one locked candidate on disjoint holdout seeds. Never applies it.',
    inputSchema: input(['experiment'], ['game', 'budget', 'strategy']),
    errorCodes: ['GAME_NOT_FOUND', 'SCENARIO_NOT_FOUND', 'INVALID_PLAN', 'PARAMETER_VALIDATION_FAILED'],
    example: { command: 'sim.recommend', experiment: { ...experiment, seeds: { tuning: [101], holdout: [303] },
      space: [{ param: price, values }], constraints: [{ metric: 'finalScore', op: 'gte', value: 1 }] } },
  },
  {
    id: 'sim.search', group: 'simulation', access: 'read', mcp: { tool: 'game_search' },
    description: 'Search a constrained parameter space with a budget (grid or adaptive) and return Pareto tradeoffs or infeasibility diagnosis.',
    inputSchema: input(['experiment'], ['game', 'split', 'budget', 'strategy']),
    errorCodes: ['GAME_NOT_FOUND', 'INVALID_PLAN', 'PARAMETER_VALIDATION_FAILED'],
    example: { command: 'sim.search', experiment: { ...experiment, space: [{ param: price, values }], objectives: [{ metric: 'finalScore', direction: 'max' }] }, budget: 3 },
  },
  {
    id: 'analyze', group: 'diagnostics', access: 'read', mcp: kind('game_validate', 'analyze'),
    description: 'Run game diagnostics or a balance/pacing analysis (dominant-strategy, dead-stat, economy-flow, sensitivity, action-entropy, skill-gap, tension, pacing-curve, synergy-lift, archetype-envelopes).',
    inputSchema: alternatives([
      input(['game'], ['session']),
      input(['experiment'], ['game', 'split', 'analyzer', 'metric'], { analyzer: 'dominant-strategy' }),
      input(['experiment', 'analyzer'], ['game', 'split', 'field', 'metric'], { analyzer: 'dead-stat' }),
      input(['experiment', 'analyzer'], ['game', 'split', 'field'], { analyzer: 'economy-flow' }),
      input(['experiment', 'analyzer', 'param', 'values'], ['game', 'split', 'metric'], { analyzer: 'sensitivity' }),
      input(['experiment', 'analyzer'], ['game', 'split'], { analyzer: 'action-entropy' }),
      input(['experiment', 'analyzer'], ['game', 'split', 'metric', 'baselinePolicy', 'targetPolicy'], { analyzer: 'skill-gap' }),
      input(['experiment', 'analyzer'], ['game', 'split', 'field', 'lowThreshold'], { analyzer: 'tension' }),
      input(['experiment', 'analyzer'], ['game', 'split', 'field', 'metric'], { analyzer: 'pacing-curve' }),
      input(['experiment', 'analyzer'], ['game', 'split', 'field', 'metric'], { analyzer: 'synergy-lift' }),
      input(['experiment', 'analyzer'], ['game', 'split', 'field', 'metric'], { analyzer: 'archetype-envelopes' }),
    ]),
    errorCodes: ['GAME_NOT_FOUND', 'SESSION_NOT_FOUND', 'VALIDATION_FAILED', 'INVALID_PLAN', 'PARAMETER_VALIDATION_FAILED'],
    example: { command: 'analyze', analyzer: 'sensitivity', experiment, param: price, values, metric: 'finalScore' },
  },
  {
    id: 'validate', group: 'diagnostics', access: 'read', mcp: kind('game_validate', 'validate', true),
    description: 'Run game content validation and registered diagnostics, reporting pass, fail and uncovered results.',
    inputSchema: input(['game'], ['session']),
    errorCodes: ['GAME_NOT_FOUND', 'SESSION_NOT_FOUND', 'VALIDATION_FAILED'],
    example: { command: 'validate', game: 'p1-2d-outpost' },
  },
  {
    id: 'audit', group: 'diagnostics', access: 'read', mcp: kind('game_validate', 'audit'),
    description: 'Run validation, play and search gates, advisory diagnostics, optional whitebox filtering and visual checks. Supply profiles and/or goals before running for a diagnosis of risks, missing evidence and inapplicable reports. All raw results remain available. `strict` still requires every gate to pass. The CLI writes audit-report.json.',
    inputSchema: alternatives([
      input(['game'], auditOptions),
      input(['experiment'], ['game', 'split', ...auditOptions]),
    ]),
    errorCodes: ['GAME_NOT_FOUND', 'SCENARIO_NOT_FOUND', 'VALIDATION_FAILED', 'INVALID_PLAN', 'PARAMETER_VALIDATION_FAILED'],
    example: { command: 'audit', game: 'p1-2d-outpost' },
  },
];

function schemaModes(schema: CommandSchema): readonly ConsoleMode[] {
  const mode = schema.properties.mode!;
  return (mode.type === 'string' ? mode.enum : []) as readonly ConsoleMode[];
}

export const BUILTIN_COMMANDS: readonly CommandDefinition[] = definitions.map((command) => ({
  ...command, modes: schemaModes(command.inputSchema),
}));

/** Restrict advertised arguments, commands and examples to the selected transport. */
export function commandsForModes(supported: readonly ConsoleMode[]): readonly CommandDefinition[] {
  const commands: CommandDefinition[] = [];
  for (const command of BUILTIN_COMMANDS) {
    const modes = command.modes.filter((mode) => supported.includes(mode));
    if (!modes.length) continue;
    if (modes.length === command.modes.length) {
      commands.push(command);
      continue;
    }
    const variants: CommandSchema[] = [];
    for (const schema of command.inputSchema.anyOf ?? [command.inputSchema]) {
      const available = schemaModes(schema);
      const allowed = available.filter((mode) => supported.includes(mode));
      if (!allowed.length) continue;
      if (allowed.length === available.length) variants.push(schema);
      else variants.push({ ...schema, properties: { ...schema.properties, mode: { type: 'string', enum: allowed } } });
    }
    const inputSchema = alternatives(variants);
    let example = command.example;
    if (modes.length === 1 && modes[0] === 'visual') {
      const { session: _session, ...args } = example;
      example = { ...visualTarget, ...args };
    }
    commands.push({ ...command, modes, inputSchema, example });
  }
  return commands;
}
