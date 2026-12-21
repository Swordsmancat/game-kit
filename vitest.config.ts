import { defineConfig } from 'vitest/config';
import { discoverWorkspaceAliases } from './scripts/workspaceAliases.mjs';
import { adapterRegistryId, discoverWorkspaceAdapterManifests, renderAdapterRegistry } from './scripts/workspaceAdapters.mjs';

export default defineConfig({
  plugins: [{
    name: 'game-kit-adapters',
    resolveId(id) {
      if (id === adapterRegistryId) return `\0${id}`;
    },
    load(id) {
      if (id === `\0${adapterRegistryId}`) {
        return renderAdapterRegistry(discoverWorkspaceAdapterManifests(import.meta.dirname));
      }
    },
  }],
  resolve: {
    alias: discoverWorkspaceAliases(import.meta.dirname),
  },
  test: {
    include: ['tests/**/*.test.{ts,mjs}'],
  },
});
