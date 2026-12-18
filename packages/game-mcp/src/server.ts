/** JSON-RPC transport over the shared console command contract. */
import type { DispatchRequest, GameCliDispatcher } from '@game-kit/game-cli';
import {
  BUILTIN_COMMANDS,
  combineCommandSchemas,
  validateCommandRequest,
  type CommandDefinition,
  type ConsoleResponse,
} from '@game-kit/plugin-dev-console/pure';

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

const tools = new Map<string, CommandDefinition[]>();
for (const command of BUILTIN_COMMANDS) {
  const group = tools.get(command.mcp.tool);
  if (group) group.push(command);
  else tools.set(command.mcp.tool, [command]);
}

function toolInputs({ mcp, inputSchema }: CommandDefinition): readonly CommandDefinition['inputSchema'][] {
  const selector = mcp.selector;
  if (!selector) return [inputSchema];
  const field = { type: 'string', enum: [selector.value] } as const;
  return (inputSchema.anyOf ?? [inputSchema]).map((variant) => ({
    ...variant,
    properties: { ...variant.properties, [selector.key]: field },
    required: selector.default ? variant.required : [...variant.required, selector.key],
  }));
}

export const GAME_MCP_TOOLS: readonly McpToolDefinition[] = Array.from(tools, ([name, commands]) => ({
  name,
  description: commands.map(({ description, mcp }) => mcp.selector
    ? `(${mcp.selector.value}) ${description}`
    : description).join(' '),
  inputSchema: combineCommandSchemas(commands.flatMap(toolInputs)),
}));

class InvalidToolArguments extends Error {}

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function mapMcpToolToDispatch(
  toolName: string,
  args: Readonly<Record<string, unknown>>,
): DispatchRequest {
  const commands = tools.get(toolName);
  if (!commands) throw new InvalidToolArguments(`Unknown tool "${toolName}"`);
  if (!isObject(args)) throw new InvalidToolArguments('Tool arguments must be an object');
  const command = commands.find(({ mcp: { selector } }) => !selector
    || args[selector.key] === selector.value
    || (selector.default && args[selector.key] === undefined));
  if (!command) throw new InvalidToolArguments(`Missing or invalid ${commands[0]!.mcp.selector!.key} for ${toolName}`);

  // A tool's routing selector is transport metadata. Only a command's own
  // arguments (including tune.op) may reach a dispatcher or a visual client.
  const selector = command.mcp.selector?.key;
  const request: Record<string, unknown> & DispatchRequest = { command: command.id };
  for (const key of Object.keys(args)) {
    if (key === selector) continue;
    if (!Object.hasOwn(command.inputSchema.properties, key)) {
      throw new InvalidToolArguments(`Unexpected argument "${key}" for ${toolName}`);
    }
    request[key] = args[key];
  }
  const issue = validateCommandRequest(request);
  if (issue) throw new InvalidToolArguments(issue);
  return request;
}

type RpcId = JsonRpcResponse['id'];
type IdentifiedRequest = JsonRpcRequest & { readonly id: RpcId };
type VisualDriver = (req: DispatchRequest) => Promise<ConsoleResponse>;
type ToolCall = { id: RpcId; request: DispatchRequest };

export interface GameMcpServer {
  handleRequest(req: IdentifiedRequest): JsonRpcResponse;
  handleRequest(req: unknown): JsonRpcResponse | undefined;
  handleRequestAsync(req: IdentifiedRequest): Promise<JsonRpcResponse>;
  handleRequestAsync(req: unknown): Promise<JsonRpcResponse | undefined>;
}

function error(id: RpcId, code: number, message: string): JsonRpcResponse {
  return { jsonrpc: '2.0', id, error: { code, message } };
}

function failure(id: RpcId, cause: unknown): JsonRpcResponse {
  if (cause instanceof InvalidToolArguments) return error(id, -32602, cause.message);
  return error(id, -32603, cause instanceof Error ? cause.message : 'Internal error');
}

function prepare(req: unknown): JsonRpcResponse | ToolCall | undefined {
  if (!isObject(req)) return error(null, -32600, 'Invalid request');
  const id = req.id ?? null;
  if (id !== null && typeof id !== 'string' && !(typeof id === 'number' && Number.isFinite(id))) {
    return error(null, -32600, 'Invalid request id');
  }
  if (req.jsonrpc !== '2.0' || typeof req.method !== 'string') return error(id, -32600, 'Invalid request');
  // MCP notifications have no request id. In particular, notifications/initialized
  // must not produce a spurious method-not-found line on stdout.
  if (req.id === undefined) return undefined;
  if (req.params !== undefined && !isObject(req.params)) return error(id, -32602, 'Expected object params');
  switch (req.method) {
    case 'initialize':
      return {
        jsonrpc: '2.0', id,
        result: {
          protocolVersion: '2024-11-05',
          serverInfo: { name: 'game-kit-mcp', version: '0.1.0' },
          capabilities: { tools: {} },
        },
      };
    case 'ping':
      return { jsonrpc: '2.0', id, result: {} };
    case 'tools/list':
      return { jsonrpc: '2.0', id, result: { tools: GAME_MCP_TOOLS } };
    case 'tools/call': {
      const name = req.params?.name;
      const args = req.params?.arguments;
      if (typeof name !== 'string' || (args !== undefined && !isObject(args))) {
        return error(id, -32602, 'Expected a tool name and object arguments');
      }
      try {
        return { id, request: mapMcpToolToDispatch(name, args ?? {}) };
      } catch (cause) {
        return failure(id, cause);
      }
    }
    default:
      return error(id, -32601, `Method not found: ${req.method}`);
  }
}

function toolResult(id: RpcId, response: ConsoleResponse): JsonRpcResponse {
  return {
    jsonrpc: '2.0', id,
    result: {
      isError: !response.ok,
      content: [{ type: 'text', text: JSON.stringify(response) }],
      structuredContent: response,
    },
  };
}

export function createGameMcpServer(dispatcher: GameCliDispatcher, visual?: VisualDriver): GameMcpServer {
  function dispatch(call: ToolCall): JsonRpcResponse {
    try {
      return toolResult(call.id, dispatcher.dispatch(call.request));
    } catch (cause) {
      return failure(call.id, cause);
    }
  }

  function handleRequest(req: IdentifiedRequest): JsonRpcResponse;
  function handleRequest(req: unknown): JsonRpcResponse | undefined;
  function handleRequest(req: unknown): JsonRpcResponse | undefined {
    const call = prepare(req);
    return call && 'request' in call ? dispatch(call) : call;
  }

  function handleRequestAsync(req: IdentifiedRequest): Promise<JsonRpcResponse>;
  function handleRequestAsync(req: unknown): Promise<JsonRpcResponse | undefined>;
  async function handleRequestAsync(req: unknown): Promise<JsonRpcResponse | undefined> {
    const call = prepare(req);
    if (!call || !('request' in call)) return call;
    if (call.request.mode !== 'visual' || !call.request.cdp || !visual) return dispatch(call);
    try {
      return toolResult(call.id, await visual(call.request));
    } catch (cause) {
      return failure(call.id, cause);
    }
  }

  return { handleRequest, handleRequestAsync };
}
