/**
 * Canonical self-describing command registry shared across CLI, MCP, and human dev console.
 * Only advertises implemented commands and modes; returns `UNSUPPORTED_CAPABILITY` for unknown ones.
 * ZERO DOM / ZERO Node I/O.
 */
import { describeSemanticActions } from '@game-kit/plugin-selector/generate';
import type { SemanticActionSpec } from '@game-kit/plugin-selector/pure';
import {
  CONSOLE_PROTOCOL_VERSION,
  type ConsoleResponse,
  type GameAdapter,
} from './protocol';
import type { SessionManager } from './sessionTypes';
import { BUILTIN_COMMANDS, commandsForModes, type CommandDefinition } from './commandDefinitions';
import { isObject, validateInput } from './commandSchema';

export { BUILTIN_COMMANDS, commandsForModes, type CommandDefinition };
export { combineCommandSchemas } from './commandSchema';

export const VISUAL_COMMANDS: readonly string[] = BUILTIN_COMMANDS
  .filter((command) => command.modes.includes('visual'))
  .map((command) => command.id);

const commandsById = new Map(BUILTIN_COMMANDS.map((command) => [command.id, command]));

/** Leave unknown command names to the dispatcher's UNSUPPORTED_CAPABILITY path. */
export function validateCommandRequest(req: unknown): string | null {
  if (!isObject(req)) return 'Command request must be a JSON object';
  if (typeof req.command !== 'string' || !req.command.trim()) return 'Expected a non-empty command name';
  const definition = commandsById.get(req.command);
  if (!definition) return null;
  const issue = validateInput(definition.inputSchema, req);
  return issue && `${definition.id}: ${issue}`;
}

export interface InspectGameData {
  readonly protocolVersion: typeof CONSOLE_PROTOCOL_VERSION;
  readonly game: string;
  readonly title: string;
  readonly gameVersion: string;
  readonly contentVersion: string;
  readonly modes: readonly string[];
  readonly defaultScenario: string;
  readonly selectorDomains?: readonly string[];
  readonly content?: { readonly source: string; readonly tables: readonly string[] };
  readonly scenarios: readonly { readonly id: string; readonly description: string; readonly origin: string; readonly defaultSeed: number }[];
  readonly actions: readonly (SemanticActionSpec & { readonly description: string; readonly example: Readonly<Record<string, unknown>> })[];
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
  readonly economyResources?: readonly string[];
  readonly commands: readonly CommandDefinition[];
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
  const bindings = new Map(describeSemanticActions(adapter.actions, adapter.selectors).map(a => [a.kind, a.semantic]));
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
      ...(adapter.selectors && { selectorDomains: adapter.selectors.domains() }),
      ...(adapter.content && { content: { source: adapter.content.source, tables: Object.keys(adapter.content.tables) } }),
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
        ...(bindings.has(a.kind) && { semantic: bindings.get(a.kind) }),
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
      ...(adapter.economyResources && { economyResources: adapter.economyResources }),
      commands: commandsForModes(adapter.modes),
    },
  };
}
