import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { discoverWorkspaceAliases } from '../../scripts/workspaceAliases.mjs';

export default defineConfig({
  base: './',
  resolve: {
    alias: discoverWorkspaceAliases(resolve(import.meta.dirname, '../..')),
  },
});
