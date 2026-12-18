/**
 * Workspace game adapter discovery and built-in registry for the local CLI and MCP server.
 * Supports declarative `package.json#gameKit.devAdapter` discovery for new games
 * while keeping zero-config built-in adapters available for bundled/Vitest runs.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { GameAdapter } from '@game-kit/plugin-dev-console/pure';
import { createOutpostDevAdapter } from '../../../games/p1-2d-outpost/src/dev/adapter';
import { createExplorerDevAdapter } from '../../../experiments/p1-3d-explorer/src/dev/adapter';

export interface DiscoveredAdapterManifest {
  readonly id: string;
  readonly packageDir: string;
  readonly devAdapterEntry: string;
}

/** Scans `games/*` and `experiments/*` for packages declaring `gameKit.devAdapter` or `src/dev/adapter.ts`. */
export function discoverWorkspaceAdapterManifests(repoRoot: string): readonly DiscoveredAdapterManifest[] {
  const found: DiscoveredAdapterManifest[] = [];
  for (const parent of ['games', 'experiments']) {
    const baseDir = join(repoRoot, parent);
    if (!existsSync(baseDir)) continue;
    for (const entry of readdirSync(baseDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const pkgDir = join(baseDir, entry.name);
      const pkgPath = join(pkgDir, 'package.json');
      let id = entry.name;
      let relAdapter = 'src/dev/adapter.ts';
      if (existsSync(pkgPath)) {
        try {
          const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as {
            readonly gameKit?: { readonly id?: string; readonly devAdapter?: string };
          };
          if (pkg.gameKit?.id) id = pkg.gameKit.id;
          if (pkg.gameKit?.devAdapter) relAdapter = pkg.gameKit.devAdapter;
        } catch {
          // Ignore malformed package.json during discovery.
        }
      }
      const absEntry = join(pkgDir, relAdapter);
      if (existsSync(absEntry)) {
        found.push({
          id,
          packageDir: pkgDir.replace(/\\/g, '/'),
          devAdapterEntry: absEntry.replace(/\\/g, '/'),
        });
      }
    }
  }
  return found;
}

export function loadBuiltinGameAdapters(extraAdapters: readonly GameAdapter[] = []): readonly GameAdapter[] {
  const builtin: GameAdapter[] = [
    createOutpostDevAdapter() as unknown as GameAdapter,
    createExplorerDevAdapter() as unknown as GameAdapter,
  ];
  const byId = new Map<string, GameAdapter>();
  for (const a of [...builtin, ...extraAdapters]) {
    byId.set(a.id, a);
  }
  return Array.from(byId.values());
}
