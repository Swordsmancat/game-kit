/**
 * Auto-discovers all workspace TypeScript projects (`packages/*`, `templates/*`, `games/*`, and
 * root `tsconfig.tests.json`) and runs `tsc --noEmit` on each.
 *
 * Adding a new plugin or game automatically enrolls it in `npm run typecheck` with zero manual
 * edits to root `package.json`.
 */
import { existsSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFile } from 'node:child_process';
import { availableParallelism } from 'node:os';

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

  for (const game of ['p1-3d-explorer', 'beacon-run']) {
    for (const file of ['tsconfig.core.json', 'tsconfig.json']) {
      const path = join(rootAbs, 'experiments', game, file);
      if (existsSync(path)) configs.push(path);
    }
  }

  const rootTestsConfig = join(rootAbs, 'tsconfig.tests.json');
  if (existsSync(rootTestsConfig)) {
    configs.push(rootTestsConfig);
  }

  return configs;
}

async function runCli() {
  const root = resolve(import.meta.dirname, '..');
  const configs = discoverTypecheckConfigs(root);
  const compiler = join(root, 'node_modules', 'typescript', 'bin', 'tsc');
  const jobs = Math.min(4, availableParallelism(), configs.length);
  let failed = 0;
  const pending = configs.values();
  async function worker() {
    for (const config of pending) {
      await new Promise(done => {
        execFile(process.execPath, [compiler, '--noEmit', '-p', config], { cwd: root, maxBuffer: 8 << 20 }, (error, stdout, stderr) => {
          if (stdout) process.stdout.write(stdout);
          if (stderr) process.stderr.write(stderr);
          if (error) {
            console.error('[typecheck] FAILED:', relative(root, config), stdout || stderr ? '' : error.message);
            failed++;
          }
          done();
        });
      });
    }
  }
  await Promise.all(Array.from({ length: jobs }, worker));
  if (failed) {
    console.error('[typecheck] Failed', failed, 'of', configs.length, 'projects');
    process.exitCode = 1;
  } else console.log('[typecheck] Passed all', configs.length, 'projects with', jobs, 'workers.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await runCli();
}
