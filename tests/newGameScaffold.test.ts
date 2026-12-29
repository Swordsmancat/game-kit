import { existsSync } from 'node:fs';
import { mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { execFileSync, spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, onTestFinished } from 'vitest';
import { prepareGameKitBundle } from '../scripts/gameKitBuild.mjs';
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
    env: binName === 'vite' ? { ...process.env, NODE_ENV: 'production' } : process.env,
  });
  if (res.status !== 0) {
    throw new Error(`${binName} ${args.join(' ')} failed (exit ${res.status}):\n${res.stdout}\n${res.stderr}`);
  }
}

describe('new-game scaffold generates isolated games without manual path edits', () => {
  it(
    'scaffolds two distinct games with isolated ids/storage/outputs that typecheck, pass boundaries, and build independently',
    async () => {
      const pathsBefore = await readFile(join(REPO_ROOT, 'tsconfig.paths.json'), 'utf8');

      // Isolate discovery from concurrently running registry tests, retaining workspace module resolution.
      const root = await mkdtemp(join(REPO_ROOT, '.scaffold-'));
      onTestFinished(() => rm(root, { recursive: true, force: true, maxRetries: 3 }));
      await symlink(join(REPO_ROOT, 'packages'), join(root, 'packages'), 'junction');

      const alpha = scaffoldNewGame({
        repoRoot: REPO_ROOT,
        slug: 'scaffold-test-alpha',
        title: 'Alpha Tactics',
        targetDir: join(root, 'games', 'scaffold-test-alpha'),
      });
      const beta = scaffoldNewGame({
        repoRoot: REPO_ROOT,
        slug: 'scaffold-test-beta',
        title: "Beta's Forge",
        targetDir: join(root, 'games', 'scaffold-test-beta'),
        devTools: true,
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
      const discovered = discoverTypecheckConfigs(root).map((p) => p.replace(/\\/g, '/'));
      expect(discovered.some((p) => p.endsWith('games/scaffold-test-alpha/tsconfig.core.json'))).toBe(true);
      expect(discovered.some((p) => p.endsWith('games/scaffold-test-beta/tsconfig.core.json'))).toBe(true);

      const boundaries = checkWorkspaceBoundaries(root);
      expect(boundaries.violations).toEqual([]);

      expect(existsSync(join(alpha.targetDir, 'src/dev'))).toBe(false);
      const minimal = JSON.parse(await readFile(join(alpha.targetDir, 'package.json'), 'utf8'));
      expect(Object.keys({ ...minimal.dependencies, ...minimal.devDependencies }))
        .not.toContainEqual(expect.stringMatching(/^@game-kit\/plugin-dev-/));
      const bundle = await prepareGameKitBundle(root, 'cli');
      const cli = (args: string[], data?: unknown) => JSON.parse(execFileSync(process.execPath, [bundle, ...args], {
        cwd: root, encoding: 'utf8', input: JSON.stringify(data),
      })).data;
      expect(cli(['inspect']).games).toMatchObject([{ id: beta.slug }]);
      expect(cli(['inspect', '--game', beta.slug])).toMatchObject({
        title: beta.title, policies: [], metrics: [], modes: ['headless', 'replay'],
      });
      const { repro } = cli(['execute', '--game', beta.slug, '--plan', '-', '--include-repro'], {
        seed: 5, steps: [{ action: { kind: 'roll' } }, { action: { kind: 'reset', seed: 7 } }],
      });
      expect(repro.checkpoints).toMatchObject([
        { stepIndex: 0, value: { seed: 5, turn: 1 } },
        { stepIndex: 1, value: { seed: 5, turn: 2, lastRoll: expect.any(Number) } },
        { stepIndex: 2, value: { seed: 7, turn: 1, lastRoll: null } },
      ]);
      expect(cli(['replay', 'run', '--game', beta.slug, '--record', '-'], repro))
        .toMatchObject({ verifiedCheckpoints: true, finalState: repro.checkpoints[2].value });

      // A generated game uses its own revised economy in both the live catalog and headless replay.
      const path = join(beta.targetDir, 'src/core/rewards.json');
      const rewards = JSON.parse(await readFile(path, 'utf8'));
      Object.assign(rewards.tables.rewards[0], { scorePerPoint: 7, goldPerPoint: 0 });
      await writeFile(path, JSON.stringify(rewards));
      await prepareGameKitBundle(root, 'cli');
      const found = cli(['content', 'find', '回合奖励', '--game', beta.slug]);
      expect(found.matches).toMatchObject([{ id: 'roll', row: { scorePerPoint: 7, goldPerPoint: 0 } }]);
      const rolled = cli(['execute', '--game', beta.slug, '--plan', '-', '--include-repro'], {
        seed: 5, steps: [{ action: { kind: 'roll' } }],
      }).repro.checkpoints[1].value;
      expect(rolled.score).toBe(rolled.lastRoll * 7);
      expect(rolled.gold).toBe(repro.checkpoints[0].value.gold);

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

        const dist = join(game.targetDir, 'dist');
        for (const file of await readdir(dist, { recursive: true, withFileTypes: true })) {
          if (!file.isFile()) continue;
          expect(file.name).toMatch(/\.(?:html|js|css)$/);
          const content = await readFile(join(file.parentPath, file.name), 'utf8');
          expect(content).not.toMatch(/__GAME_KIT_DEV__|gameKitDev|replay\.record|replay\.run|createStarterDevAdapter/);
        }
        const mainBundle = await readFile(join(game.targetDir, 'dist-electron', 'main.cjs'), 'utf8');
        expect(mainBundle).toContain(game.appId);
        expect(mainBundle).toContain(game.settingsKey);
      }
    },
    60_000,
  );
});
