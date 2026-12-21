import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { planImpact } from '../scripts/check-impact.mjs';

function workspace(files) {
  const root = mkdtempSync(join(tmpdir(), 'game-kit-impact-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
  return root;
}

describe('advisory regression planning', () => {
  it('distinguishes a /pure change from the root export and follows cycles, types and cross-package consumers', () => {
    const root = workspace({
      'packages/plugin-a/package.json': JSON.stringify({ name: '@game-kit/plugin-a', exports: {
        '.': './src/index.ts', './pure': { default: './src/math.ts' },
      } }),
      'packages/plugin-a/src/index.ts': 'export const ui = 1;',
      'packages/plugin-a/src/math.ts': 'export type Score = number;',
      'packages/plugin-b/package.json': JSON.stringify({ name: '@game-kit/plugin-b' }),
      'packages/plugin-b/src/index.ts': "export * from './types.js';",
      'packages/plugin-b/src/types.ts': "export type { Score } from '@game-kit/plugin-a/pure'; export * from './index';",
      'games/one/src/main.ts': "import type { Score } from '@game-kit/plugin-b';",
      'tests/direct.test.ts': "import type { Score } from '@game-kit/plugin-a/pure';",
      'tests/nested/indirect.test.mjs': "await import('@game-kit/plugin-b');",
      'tests/unrelated.test.ts': "import '@game-kit/plugin-a'; // import '@game-kit/plugin-a/pure'",
    });
    const plan = planImpact(root, ['packages\\plugin-a\\src\\math.ts', './packages/plugin-a/src/math.ts']);
    expect(plan.changes).toMatchObject([{
      path: 'packages/plugin-a/src/math.ts',
      directCallers: ['packages/plugin-b/src/types.ts', 'tests/direct.test.ts'],
      directTests: ['tests/direct.test.ts'], transitiveTests: ['tests/nested/indirect.test.mjs'],
      affectedWorkspaces: ['games/one', 'packages/plugin-a', 'packages/plugin-b'],
    }]);
    expect(plan.changes[0].reasons.join(' ')).toContain('@game-kit/plugin-a/pure');
    expect(plan.uncovered).toEqual([]);
    expect(plan.fullRegressionRequired).toBe(true);
    expect(plan.requiredChecks).toContain('npm run check:boundaries');
    expect(plan.additionalChecks.join(' ')).toMatch(/enabled.*disabled.*disposed/);
  });

  it('follows both adapter discovery conventions and flags runtime coverage even with matching tests', () => {
    const root = workspace({
      'games/one/src/dev/adapter.ts': "import '../core/play';",
      'games/one/src/core/play.ts': 'export const play = 1;',
      'experiments/two/package.json': JSON.stringify({ gameKit: { devAdapter: './custom.ts' } }),
      'experiments/two/custom.ts': 'export const game = 2;',
      'tests/registry.test.ts': "import { registry } from 'virtual:game-kit-adapters';",
    });
    const plan = planImpact(root, ['games/one/src/core/play.ts', 'experiments/two/custom.ts']);
    for (const change of plan.changes) {
      expect(change.transitiveTests).toEqual(['tests/registry.test.ts']);
      expect(plan.uncovered.some((reason) => reason.includes(change.path) && reason.includes('registration'))).toBe(true);
    }
    expect(plan.fullRegressionRequired).toBe(true);
  });

  it('includes scaffold consumers of starter rules and copied HTML beyond module imports', () => {
    const root = workspace({
      'templates/starter-game/src/core/actions.ts': 'export const roll = 1;',
      'templates/starter-game/index.html': '<main></main>',
      'scripts/new-game.mjs': 'export const generate = 1;',
      'tests/generate.test.mjs': "import '../scripts/new-game.mjs';",
      'tests/rules.test.ts': "import '../templates/starter-game/src/core/actions';",
    });
    const plan = planImpact(root, ['templates/starter-game/src/core/actions.ts', 'templates/starter-game/index.html']);
    expect(plan.changes).toMatchObject([
      { directTests: ['tests/rules.test.ts'], transitiveTests: ['tests/generate.test.mjs'] },
      { directTests: [], transitiveTests: ['tests/generate.test.mjs'] },
    ]);
    expect(plan.uncovered.join(' ')).toContain('generated files');
    expect(plan.requiredChecks).toEqual(expect.arrayContaining([
      'npm run typecheck', 'npm test', 'npm run build:starter', 'npm run build:starter:standalone', 'npm run test:e2e',
    ]));
  });

  it('maps raw presentation assets to their consumers without treating imports as playback evidence', () => {
    const root = workspace({
      'games/one/src/visual/tokens.css': 'body { color: red }',
      'games/one/src/visual/theme.ts': "import tokens from './tokens.css?raw';",
      'tests/theme.test.ts': "import '../games/one/src/visual/theme';",
    });
    const plan = planImpact(root, ['games/one/src/visual/tokens.css']);
    expect(plan.changes[0].transitiveTests).toEqual(['tests/theme.test.ts']);
    expect(plan.additionalChecks.join(' ')).toMatch(/viewport.*motion.*audio/);
  });
  it('reports unknown dependencies and preserves release, path generation and calibration obligations', () => {
    const root = workspace({
      'packages/sim-tools/src/balance/gates.ts': 'export const threshold = 1;',
      'tests/unknown.test.ts': "import './missing'; await import(variable);",
    });
    const plan = planImpact(root, ['packages/sim-tools/src/balance/gates.ts', 'packages/removed/package.json'], { release: true });
    expect(plan.fullRegressionRequired).toBe(true);
    expect(plan.requiredChecks).toEqual(expect.arrayContaining([
      'npm run sync:paths', 'npm run calibrate:fun', 'npm test', 'npm run verify:p3',
    ]));
    expect(plan.additionalChecks.join(' ')).toContain('RELEASE_DELIVERY_RECORD.md');
    const gaps = plan.uncovered.join(' ');
    expect(gaps).toContain('./missing');
    expect(gaps).toContain('Computed module');
    expect(gaps).toContain('packages/removed/package.json');
    expect(gaps).toContain('no mapped Vitest');
  });

  it('keeps the full plan available for absent paths and invalid discovery metadata', () => {
    const root = workspace({ 'games/one/package.json': JSON.stringify({ gameKit: { devAdapter: '../outside.ts' } }) });
    for (const paths of [[], ['games/one/package.json']]) {
      const plan = planImpact(root, paths);
      expect(plan.fullRegressionRequired).toBe(true);
      expect(plan.requiredChecks).toContain('npm test');
      expect(plan.uncovered.join(' ')).toMatch(/No explicit changed files|adapter must be a file/);
    }
  });
});
