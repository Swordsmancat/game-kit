/**
 * Auto-discovers all workspace TypeScript projects (`packages/*`, `templates/*`, `games/*`, and
 * root `tsconfig.tests.json`) and runs `tsc --noEmit` on each.
 *
 * Adding a new plugin or game automatically enrolls it in `npm run typecheck` with zero manual
 * edits to root `package.json`.
 */
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const WORKSPACE_ROOTS = ['packages', 'templates', 'games'];

function tsconfigSortRank(filename) {
  if (filename === 'tsconfig.core.json') return 0;
  if (filename === 'tsconfig.json') return 1;
  if (filename === 'tsconfig.electron.json') return 2;
  return 3;
}

/** Discovers all `tsconfig*.json` targets under workspace directories plus root `tsconfig.tests.json`. */
export function discoverTypecheckConfigs(repoRoot) {
  const rootAbs = resolve(repoRoot);
  const configs = [];

  for (const group of WORKSPACE_ROOTS) {
    const groupDir = join(rootAbs, group);
    if (!existsSync(groupDir)) continue;
    const subdirs = readdirSync(groupDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b));

    for (const dirName of subdirs) {
      const pkgDir = join(groupDir, dirName);
      const tsconfigs = readdirSync(pkgDir, { withFileTypes: true })
        .filter((entry) => entry.isFile() && /^tsconfig(\..+)?\.json$/.test(entry.name))
        .map((entry) => entry.name)
        .sort((a, b) => tsconfigSortRank(a) - tsconfigSortRank(b) || a.localeCompare(b));

      for (const file of tsconfigs) {
        configs.push(join(pkgDir, file));
      }
    }
  }

  const p13dConfig = join(rootAbs, 'experiments', 'p1-3d-explorer', 'tsconfig.json');
  if (existsSync(p13dConfig)) {
    configs.push(p13dConfig);
  }

  const rootTestsConfig = join(rootAbs, 'tsconfig.tests.json');
  if (existsSync(rootTestsConfig)) {
    configs.push(rootTestsConfig);
  }

  return configs;
}

function resolveTscBin(repoRoot) {
  const binName = process.platform === 'win32' ? 'tsc.cmd' : 'tsc';
  const localBin = join(repoRoot, 'node_modules', '.bin', binName);
  return existsSync(localBin) ? localBin : binName;
}

function runCli() {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const configs = discoverTypecheckConfigs(repoRoot);
  const tscBin = resolveTscBin(repoRoot);
  const useShell = process.platform === 'win32';

  let failed = 0;
  for (const configPath of configs) {
    const rel = relative(repoRoot, configPath).replace(/\\/g, '/');
    const res = spawnSync(tscBin, ['--noEmit', '-p', configPath], {
      cwd: repoRoot,
      stdio: 'inherit',
      shell: useShell,
    });
    if (res.status !== 0) {
      console.error(`[typecheck] FAILED: ${rel}`);
      failed += 1;
    }
  }

  if (failed > 0) {
    console.error(`[typecheck] ${failed}/${configs.length} project(s) failed.`);
    process.exit(1);
  }
  console.log(`[typecheck] Passed ${configs.length} auto-discovered TypeScript project(s).`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  runCli();
}
