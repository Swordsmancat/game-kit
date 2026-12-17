import { existsSync } from 'node:fs';
import { readFile, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { checkWorkspaceBoundaries } from '../scripts/check-boundaries.mjs';
import { scaffoldNewGame } from '../scripts/new-game.mjs';
import { discoverTypecheckConfigs } from '../scripts/typecheck-workspace.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function runBin(binName: string, args: string[], cwd: string): void {
  const exe = process.platform === 'win32' ? `${binName}.cmd` : binName;
  const fullBin = join(REPO_ROOT, 'node_modules', '.bin', exe);
  const res = spawnSync(fullBin, args, {
    cwd,
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  if (res.status !== 0) {
    throw new Error(`${binName} ${args.join(' ')} failed (exit ${res.status}):\n${res.stdout}\n${res.stderr}`);
  }
}

describe('P0: new-game scaffold generates isolated games without manual path edits', () => {
  const createdDirs: string[] = [];

  afterEach(async () => {
    while (createdDirs.length > 0) {
      await rm(createdDirs.pop()!, { recursive: true, force: true });
    }
  });

  it(
    'scaffolds two distinct games with isolated ids/storage/outputs that typecheck, pass boundaries, and build independently',
    async () => {
      const pathsBefore = await readFile(join(REPO_ROOT, 'tsconfig.paths.json'), 'utf8');

      const alphaDir = join(REPO_ROOT, 'games', 'scaffold-test-alpha');
      const betaDir = join(REPO_ROOT, 'games', 'scaffold-test-beta');
      await rm(alphaDir, { recursive: true, force: true });
      await rm(betaDir, { recursive: true, force: true });
      createdDirs.push(alphaDir, betaDir);

      const alpha = scaffoldNewGame({
        repoRoot: REPO_ROOT,
        slug: 'scaffold-test-alpha',
        title: 'Alpha Tactics',
      });
      const beta = scaffoldNewGame({
        repoRoot: REPO_ROOT,
        slug: 'scaffold-test-beta',
        title: 'Beta Forge',
      });

      // 1. Isolation of identifiers, storage keys, ports, and output directories.
      expect(alpha.appId).not.toBe(beta.appId);
      expect(alpha.settingsKey).not.toBe(beta.settingsKey);
      expect(alpha.saveKey).not.toBe(beta.saveKey);
      expect(alpha.packageName).not.toBe(beta.packageName);
      expect(alpha.targetDir).not.toBe(beta.targetDir);

      // 2. Zero manual edits to tsconfig.paths.json.
      const pathsAfter = await readFile(join(REPO_ROOT, 'tsconfig.paths.json'), 'utf8');
      expect(pathsAfter).toBe(pathsBefore);

      // 3. Auto-discovered by typecheck & boundary checks.
      const discovered = discoverTypecheckConfigs(REPO_ROOT).map((p) => p.replace(/\\/g, '/'));
      expect(discovered.some((p) => p.endsWith('games/scaffold-test-alpha/tsconfig.core.json'))).toBe(true);
      expect(discovered.some((p) => p.endsWith('games/scaffold-test-beta/tsconfig.core.json'))).toBe(true);

      const boundaries = checkWorkspaceBoundaries(REPO_ROOT);
      expect(boundaries.violations).toEqual([]);

      // 4. Independent typecheck + web build + standalone Electron build for both games.
      for (const game of [alpha, beta]) {
        runBin('tsc', ['--noEmit', '-p', join(game.targetDir, 'tsconfig.core.json')], REPO_ROOT);
        runBin('tsc', ['--noEmit', '-p', join(game.targetDir, 'tsconfig.json')], REPO_ROOT);
        runBin('tsc', ['--noEmit', '-p', join(game.targetDir, 'tsconfig.electron.json')], REPO_ROOT);

        runBin('vite', ['build'], game.targetDir);
        const electronRes = spawnSync(
          process.execPath,
          [join(game.targetDir, 'scripts', 'build-electron.mjs'), '--standalone'],
          { cwd: game.targetDir, encoding: 'utf8' },
        );
        if (electronRes.status !== 0) {
          throw new Error(`build-electron failed:\n${electronRes.stdout}\n${electronRes.stderr}`);
        }

        expect(existsSync(join(game.targetDir, 'dist', 'index.html'))).toBe(true);
        expect(existsSync(join(game.targetDir, 'dist-electron', 'main.cjs'))).toBe(true);
        expect(existsSync(join(game.targetDir, 'dist-electron', 'preload.cjs'))).toBe(true);

        const mainBundle = await readFile(join(game.targetDir, 'dist-electron', 'main.cjs'), 'utf8');
        expect(mainBundle).toContain(game.appId);
        expect(mainBundle).toContain(game.settingsKey);
      }
    },
    60_000,
  );
});
