/**
 * Runnable wrapper for the unified `game-kit` CLI (`packages/game-cli/src/bin.ts`)
 * and MCP stdio server (`--mcp` -> `packages/game-mcp/src/bin.ts`).
 * Uses esbuild with workspace aliases so it runs directly from source on Node >= 22.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { discoverWorkspaceAliases } from './workspaceAliases.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const isMcp = args[0] === '--mcp';
const entryFile = isMcp
  ? join(repoRoot, 'packages', 'game-mcp', 'src', 'bin.ts')
  : join(repoRoot, 'packages', 'game-cli', 'src', 'bin.ts');
const cacheDir = join(repoRoot, 'node_modules', '.cache', 'game-kit-cli');
mkdirSync(cacheDir, { recursive: true });
const outFile = join(cacheDir, isMcp ? 'mcp.mjs' : 'cli.mjs');

const aliases = discoverWorkspaceAliases(repoRoot);
const aliasPlugin = {
  name: 'game-kit-workspace-aliases',
  setup(b) {
    const entries = Object.entries(aliases).sort((a, c) => c[0].length - a[0].length);
    for (const [spec, target] of entries) {
      const escaped = spec.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      b.onResolve({ filter: new RegExp(`^${escaped}$`) }, () => ({ path: target }));
    }
  },
};

await build({
  entryPoints: [entryFile],
  outfile: outFile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  packages: 'external',
  plugins: [aliasPlugin],
});

const forwardedArgs = isMcp ? args.slice(1) : args;
const res = spawnSync(process.execPath, [outFile, ...forwardedArgs], {
  cwd: process.cwd(),
  stdio: 'inherit',
});
process.exit(res.status ?? 1);
