/// <reference path="../../../scripts/gameAdapterRegistry.d.ts" />
import type { GameAdapter } from '@game-kit/plugin-dev-console/pure';
import { registry } from 'virtual:game-kit-adapters';

export {
  discoverWorkspaceAdapterManifests,
  type DiscoveredAdapterManifest,
} from '../../../scripts/workspaceAdapters.mjs';

// Only a discovered adapter has an authoring root. Never trust paths supplied by a tool call.
const roots = new WeakMap<GameAdapter, string>();
export function projectRoot(adapter: GameAdapter): string | undefined {
  return roots.get(adapter);
}

function instantiateAdapter({ id, exports, packageDir }: (typeof registry)[number]): GameAdapter {
  const factories = Object.keys(exports).filter((name) => /^create\w*DevAdapter$/.test(name));
  const factory = exports[factories[0] ?? 'default'];
  if (factories.length > 1 || typeof factory !== 'function') {
    throw new Error(`Adapter "${id}" must export a single create*DevAdapter() factory or a default factory`);
  }
  const adapter: GameAdapter = factory();
  if (adapter?.id !== id) {
    throw new Error(`Adapter "${id}" returned id "${adapter?.id}". Set gameKit.id to match the adapter.`);
  }
  if (adapter.content) roots.set(adapter, packageDir);
  return adapter;
}

/** Create fresh adapters for each dispatcher. Explicit overrides retain precedence. */
export function loadBuiltinGameAdapters(extraAdapters: readonly GameAdapter[] = [], game?: string): readonly GameAdapter[] {
  const byId = new Map<string, GameAdapter>();
  for (const entry of registry) {
    if (!game || entry.id === game) byId.set(entry.id, instantiateAdapter(entry));
  }
  for (const adapter of extraAdapters) {
    if (!game || adapter.id === game) byId.set(adapter.id, adapter);
  }
  return Array.from(byId.values());
}
