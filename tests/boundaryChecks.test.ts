import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { checkWorkspaceBoundaries } from '../scripts/check-boundaries.mjs';
import { discoverTypecheckConfigs } from '../scripts/typecheck-workspace.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

describe('R4: automatic workspace typecheck discovery & transitive boundary checks', () => {
  const tempDirs: string[] = [];

  const makeTempWorkspace = async (): Promise<string> => {
    const dir = await mkdtemp(join(tmpdir(), 'gamekit-r4-'));
    tempDirs.push(dir);
    return dir;
  };

  afterEach(async () => {
    while (tempDirs.length > 0) {
      await rm(tempDirs.pop()!, { recursive: true, force: true });
    }
  });

  it('passes all pure and boundary checks on the live game-kit repository', () => {
    const result = checkWorkspaceBoundaries(REPO_ROOT);
    expect(result.checkedEntries.length).toBeGreaterThanOrEqual(6);
    expect(result.violations).toEqual([]);
  });

  it('auto-discovers newly added plugins in typecheck and allows valid plugins while catching transitive pure/determinism violations', async () => {
    const ws = await makeTempWorkspace();

    // 1. Valid plugin: clean ./pure + `import type` from electron (allowed).
    const goodDir = join(ws, 'packages', 'plugin-good');
    await mkdir(join(goodDir, 'src'), { recursive: true });
    await writeFile(
      join(goodDir, 'package.json'),
      JSON.stringify({
        name: '@game-kit/plugin-good',
        exports: { '.': './src/index.ts', './pure': './src/pure.ts' },
      }),
    );
    await writeFile(join(goodDir, 'tsconfig.json'), JSON.stringify({ include: ['src/**/*.ts'] }));
    await writeFile(
      join(goodDir, 'src', 'pure.ts'),
      `import type { BrowserWindow } from 'electron';
export type WinRef = BrowserWindow;
export function add(a: number, b: number): number { return a + b; }
`,
    );
    await writeFile(join(goodDir, 'src', 'index.ts'), `export * from './pure';
`);

    // Verify typecheck auto-discovers the new plugin without manual package.json edits.
    const discovered = discoverTypecheckConfigs(ws);
    expect(discovered.some((p) => p.replace(/\\/g, '/').endsWith('packages/plugin-good/tsconfig.json'))).toBe(true);

    await writeFile(join(goodDir, 'src', 'prices.json'), JSON.stringify({ document: 'window', cost: 15 }));
    await writeFile(join(goodDir, 'src', 'prices.ts'), `import catalog from './prices.json'; export const price = catalog.cost;`);
    await writeFile(join(goodDir, 'src', 'pure.ts'), `export { price } from './prices';`, { flag: 'a' });
    const cleanResult = checkWorkspaceBoundaries(ws);
    expect(cleanResult.violations).toEqual([]);

    // 2. Bad plugin: ./pure transitively imports `pixi.js` via a helper and touches `document`.
    const badDir = join(ws, 'packages', 'plugin-bad');
    await mkdir(join(badDir, 'src'), { recursive: true });
    await writeFile(
      join(badDir, 'package.json'),
      JSON.stringify({
        name: '@game-kit/plugin-bad',
        exports: { '.': './src/index.ts', './pure': './src/pure.ts' },
      }),
    );
    await writeFile(join(badDir, 'src', 'pure.ts'), `export { helper } from './helper';
`);
    await writeFile(
      join(badDir, 'src', 'helper.ts'),
      `import { Application } from 'pixi.js';
export function helper() { return [Application, document.title]; }
`,
    );

    // 3. Bad game core: uses Date.now() and Math.random() in src/core/rules.ts.
    const gameDir = join(ws, 'games', 'bad-game');
    await mkdir(join(gameDir, 'src', 'core'), { recursive: true });
    await writeFile(join(gameDir, 'package.json'), JSON.stringify({ name: '@game-kit/bad-game' }));
    await writeFile(
      join(gameDir, 'src', 'core', 'rules.ts'),
      `export function step() { return Date.now() + Math.random(); }
`,
    );

    const badResult = checkWorkspaceBoundaries(ws);

    // Transitive pixi.js import caught with exact package, file, and chain.
    const pixiViolation = badResult.violations.find(
      (v) => v.pkg === '@game-kit/plugin-bad/pure' && v.rule === 'pure-forbidden-import',
    );
    expect(pixiViolation).toBeDefined();
    expect(pixiViolation?.file).toBe('packages/plugin-bad/src/helper.ts');
    expect(pixiViolation?.chain).toEqual([
      'packages/plugin-bad/src/pure.ts',
      'packages/plugin-bad/src/helper.ts',
      'pixi.js',
    ]);

    // Transitive DOM global usage caught.
    const domViolation = badResult.violations.find(
      (v) => v.pkg === '@game-kit/plugin-bad/pure' && v.rule === 'pure-dom-global',
    );
    expect(domViolation?.file).toBe('packages/plugin-bad/src/helper.ts');

    // Non-deterministic time and random in game core caught.
    expect(
      badResult.violations.some(
        (v) => v.pkg === '@game-kit/bad-game (src/core)' && v.rule === 'core-nondeterministic-time',
      ),
    ).toBe(true);
    expect(
      badResult.violations.some(
        (v) => v.pkg === '@game-kit/bad-game (src/core)' && v.rule === 'core-nondeterministic-random',
      ),
    ).toBe(true);
  });
});
