import { defineConfig } from 'vitest/config';
import { discoverWorkspaceAliases } from './scripts/workspaceAliases.mjs';

export default defineConfig({
  resolve: {
    alias: discoverWorkspaceAliases(import.meta.dirname),
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
