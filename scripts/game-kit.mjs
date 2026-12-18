/**
 * Runnable wrapper for the unified `game-kit` CLI (`packages/game-cli/src/bin.ts`)
 * and MCP stdio server (`--mcp` -> `packages/game-mcp/src/bin.ts`).
 * Caches the esbuild output and skips bundling when all workspace source files are older
 * than the cached artifact, eliminating per-invocation build overhead for AI loops.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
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

function newestMtimeMs(dir) {
  if (!existsSync(dir)) return 0;
  let newest = 0;
  const stack = [dir];
  while (stack.length > 0) {
    const cur = stack.pop();
    for (const ent of readdirSync(cur, { withFileTypes: true })) {
      if (ent.name === 'node_modules' || ent.name === 'dist' || ent.name === 'dist-electron') continue;
      const full = join(cur, ent.name);
      if (ent.isDirectory()) {
        stack.push(full);
      } else if (ent.name.endsWith('.ts') || ent.name === 'package.json') {
        const m = statSync(full).mtimeMs;
        if (m > newest) newest = m;
      }
    }
  }
  return newest;
}

function needsRebuild(targetFile) {
  if (process.env.GAME_KIT_REBUILD === '1' || !existsSync(targetFile)) return true;
  const outMtime = statSync(targetFile).mtimeMs;
  const selfMtime = statSync(fileURLToPath(import.meta.url)).mtimeMs;
  if (selfMtime > outMtime) return true;
  for (const root of ['packages', 'games', 'experiments']) {
    if (newestMtimeMs(join(repoRoot, root)) > outMtime) return true;
  }
  return false;
}

if (needsRebuild(outFile)) {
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
}

const forwardedArgs = isMcp ? args.slice(1) : args;
const res = spawnSync(process.execPath, [outFile, ...forwardedArgs], {
  cwd: process.cwd(),
  stdio: 'inherit',
});
process.exit(res.status ?? 1);
