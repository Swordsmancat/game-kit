/**
 * Lightweight MCP JSON-RPC 2.0 adapter that delegates 100% of game commands
 * to `@game-kit/game-cli`'s shared `GameCliDispatcher`, guaranteeing identical
 * validation, error codes, and deterministic results across CLI and MCP.
 */
import type { DispatchRequest, GameCliDispatcher } from '@game-kit/game-cli';
import type { ConsoleResponse } from '@game-kit/plugin-dev-console/pure';

export interface McpToolDefinition {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Readonly<Record<string, unknown>>;
}

export interface JsonRpcRequest {
  readonly jsonrpc: '2.0';
  readonly id?: string | number | null;
  readonly method: string;
  readonly params?: Readonly<Record<string, unknown>>;
}

export interface JsonRpcResponse {
  readonly jsonrpc: '2.0';
  readonly id: string | number | null;
  readonly result?: unknown;
  readonly error?: { readonly code: number; readonly message: string; readonly data?: unknown };
}

export const GAME_MCP_TOOLS: readonly McpToolDefinition[] = [
  {
    name: 'game_inspect',
    description: 'Discover games or inspect a game adapter (versions, modes, scenarios, actions, parameters, policies, metrics, commands).',
    inputSchema: { type: 'object', properties: { game: { type: 'string' }, requestId: { type: 'string' } } },
  },
  {
    name: 'game_session',
    description: 'Manage isolated sessions (start | list | reset | stop | pause | resume).',
    inputSchema: {
      type: 'object',
      required: ['op'],
      properties: {
        op: { type: 'string', enum: ['start', 'list', 'reset', 'stop', 'pause', 'resume'] },
        game: { type: 'string' },
        session: { type: 'string' },
        scenario: { type: 'string' },
        seed: { type: 'number' },
        expectedRevision: { type: 'number' },
      },
    },
  },
  {
    name: 'game_execute',
    description: 'Pre-validate and run a restricted batch plan of actions, snapshots, tuning overrides, and assertions.',
    inputSchema: {
      type: 'object',
      required: ['plan'],
      properties: {
        game: { type: 'string' },
        session: { type: 'string' },
        plan: { type: 'object' },
        includeRepro: { type: 'boolean' },
        expectedRevision: { type: 'number' },
        requestId: { type: 'string' },
      },
    },
  },
  {
    name: 'game_query',
    description: 'Query bounded state, legal actions, diff, events, or logs from an isolated session.',
    inputSchema: {
      type: 'object',
      required: ['kind', 'session'],
      properties: {
        kind: { type: 'string', enum: ['state', 'actions', 'diff', 'events', 'logs'] },
        session: { type: 'string' },
        fields: { type: 'array', items: { type: 'string' } },
        fromSnapshot: { type: 'string' },
        cursor: { type: 'number' },
        limit: { type: 'number' },
      },
    },
  },
  {
    name: 'game_snapshot',
    description: 'Save, load, or fork named checkpoint snapshots in a session.',
    inputSchema: {
      type: 'object',
      required: ['op', 'session', 'name'],
      properties: {
        op: { type: 'string', enum: ['save', 'load', 'fork'] },
        session: { type: 'string' },
        name: { type: 'string' },
        newSession: { type: 'string' },
        expectedRevision: { type: 'number' },
      },
    },
  },
  {
    name: 'game_tune',
    description: 'List, describe, set, reset, diff, or export session parameter overrides.',
    inputSchema: {
      type: 'object',
      required: ['session', 'op'],
      properties: {
        session: { type: 'string' },
        op: { type: 'string', enum: ['list', 'describe', 'set', 'reset', 'diff', 'export'] },
        id: { type: 'string' },
        overrides: { type: 'object' },
        ids: { type: 'array', items: { type: 'string' } },
        boundary: { type: 'string' },
        expectedRevision: { type: 'number' },
      },
    },
  },
  {
    name: 'game_replay',
    description: 'Record or strictly replay a ReproRecord and locate the first divergence.',
    inputSchema: {
      type: 'object',
      required: ['op'],
      properties: {
        op: { type: 'string', enum: ['record', 'run'] },
        game: { type: 'string' },
        session: { type: 'string' },
        record: { type: 'object' },
        mode: { type: 'string' },
        allowVersionMismatch: { type: 'boolean' },
      },
    },
  },
  {
    name: 'game_compare',
    description: 'Run paired Balance Lab comparison or parameter sweep.',
    inputSchema: {
      type: 'object',
      required: ['experiment'],
      properties: {
        op: { type: 'string', enum: ['compare', 'sweep', 'run'] },
        experiment: { type: 'object' },
        split: { type: 'string' },
        param: { type: 'string' },
        values: { type: 'array' },
      },
    },
  },
  {
    name: 'game_search',
    description: 'Run budgeted constrained candidate search and return feasible Pareto tradeoffs.',
    inputSchema: {
      type: 'object',
      required: ['experiment'],
      properties: {
        experiment: { type: 'object' },
        split: { type: 'string' },
        budget: { type: 'number' },
      },
    },
  },
  {
    name: 'game_validate',
    description: 'Run game content validation and registered diagnostics.',
    inputSchema: {
      type: 'object',
      required: ['game'],
      properties: {
        game: { type: 'string' },
        session: { type: 'string' },
        kind: { type: 'string', enum: ['validate', 'analyze'] },
        experiment: { type: 'object' },
        analyzer: { type: 'string', enum: ['dominant-strategy', 'dead-stat', 'economy-flow'] },
        field: { type: 'string' },
        metric: { type: 'string' },
      },
    },
  },
];

export function mapMcpToolToDispatch(
  toolName: string,
  args: Readonly<Record<string, unknown>>,
): DispatchRequest {
  switch (toolName) {
    case 'game_inspect':
      return { command: 'inspect', game: args.game as string | undefined, requestId: args.requestId as string | undefined };
    case 'game_session': {
      const op = String(args.op ?? '');
      const command = op === 'pause' || op === 'resume' ? op : `session.${op}`;
      return { ...(args as unknown as DispatchRequest), command };
    }
    case 'game_execute':
      return { ...(args as unknown as DispatchRequest), command: 'execute' };
    case 'game_query':
      return { ...(args as unknown as DispatchRequest), command: `query.${String(args.kind ?? 'state')}` };
    case 'game_snapshot':
      return { ...(args as unknown as DispatchRequest), command: `snapshot.${String(args.op ?? 'save')}` };
    case 'game_tune':
      return { ...(args as unknown as DispatchRequest), command: 'tune' };
    case 'game_replay':
      return { ...(args as unknown as DispatchRequest), command: `replay.${String(args.op ?? 'run')}` };
    case 'game_compare': {
      const op = String(args.op ?? 'compare');
      return { ...(args as unknown as DispatchRequest), command: `sim.${op}` };
    }
    case 'game_search':
      return { ...(args as unknown as DispatchRequest), command: 'sim.search' };
    case 'game_validate':
      return { ...(args as unknown as DispatchRequest), command: String(args.kind ?? 'validate') };
    default:
      return { command: toolName };
  }
}

export interface GameMcpServer {
  handleRequest(req: JsonRpcRequest): JsonRpcResponse;
}

export function createGameMcpServer(dispatcher: GameCliDispatcher): GameMcpServer {
  return {
    handleRequest(req) {
      const id = req.id ?? null;
      if (req.method === 'initialize') {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: '2024-11-05',
            serverInfo: { name: 'game-kit-mcp', version: '0.1.0' },
            capabilities: { tools: {} },
          },
        };
      }
      if (req.method === 'tools/list') {
        return {
          jsonrpc: '2.0',
          id,
          result: { tools: GAME_MCP_TOOLS },
        };
      }
      if (req.method === 'tools/call') {
        const toolName = String(req.params?.name ?? '');
        const toolArgs = (req.params?.arguments ?? {}) as Readonly<Record<string, unknown>>;
        const dispatchReq = mapMcpToolToDispatch(toolName, toolArgs);
        const res: ConsoleResponse = dispatcher.dispatch(dispatchReq);
        return {
          jsonrpc: '2.0',
          id,
          result: {
            isError: !res.ok,
            content: [{ type: 'text', text: JSON.stringify(res) }],
            structuredContent: res,
          },
        };
      }
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${req.method}` },
      };
    },
  };
}
