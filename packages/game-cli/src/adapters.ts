/**
 * Built-in workspace game adapter registry for the local CLI and MCP server.
 */
import type { GameAdapter } from '@game-kit/plugin-dev-console/pure';
import { createOutpostDevAdapter } from '../../../games/p1-2d-outpost/src/dev/adapter';
import { createExplorerDevAdapter } from '../../../experiments/p1-3d-explorer/src/dev/adapter';

export function loadBuiltinGameAdapters(): readonly GameAdapter[] {
  return [
    createOutpostDevAdapter() as unknown as GameAdapter,
    createExplorerDevAdapter() as unknown as GameAdapter,
  ];
}
