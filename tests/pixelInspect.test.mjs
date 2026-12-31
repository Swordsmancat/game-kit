import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, it, onTestFinished } from 'vitest';

const world = '@game-kit/plugin-pixel-world';
const stage = '@game-kit/plugin-pixel-stage';
const cli = resolve('scripts/pixel-inspect.mjs');
function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'pixel inspection-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }));
  return dir;
}
function inspect(dir, ...args) {
  return JSON.parse(execFileSync(process.execPath, [cli, '--project', dir, ...args], { encoding: 'utf8' }));
}

it('keeps the installed package surface separate from pure helpers, type imports and lazy scenes', () => {
  const dir = fixture();
  const sdk = join(dir, 'node_modules', world);
  mkdirSync(sdk, { recursive: true });
  writeFileSync(join(sdk, 'package.json'), JSON.stringify({ name: world, version: '0.2.0-test', exports: { '.': './world.js' } }));
  writeFileSync(join(sdk, 'world.js'), `throw Error('must not execute installed code'); export function createPixelWorld() {}`);
  writeFileSync(join(dir, 'main.ts'), `import type { PixelStage } from '${stage}';
    export { buildPixelTerrain } from '${world}/pure'; export const openScene = () => import('./scene');`);
  writeFileSync(join(dir, 'scene.ts'), `export { createPixelWorld } from '${world}';`);
  writeFileSync(join(dir, 'unused.ts'), `import '${stage}';`);
  const result = inspect(dir, '--entry', 'main.ts');
  expect(result.packages[world]).toMatchObject({ installed: '0.2.0-test', exports: {
    createPixelWorld: true, createPixelLandscape: false, createPixelWheelSpray: false,
  } });
  expect(result.packages[stage].installed).toBeNull();
  expect(result.imports).toHaveLength(2);
  expect(result.imports).toEqual(expect.arrayContaining([
    expect.objectContaining({ from: 'main.ts', specifier: `${world}/pure`, viaDynamicImport: false }),
    expect.objectContaining({ from: 'scene.ts', specifier: world, viaDynamicImport: true }),
  ]));
  expect(result.renderer).toBe('unverified');
});

it.runIf(process.platform === 'win32' || process.env.E2E_CHANNEL)(
  'samples the displayed game surface without initializing unused canvases or mistaking assets for the scene', () => {
    const dir = fixture();
    const file = join(dir, 'play.html');
    writeFileSync(file, `<canvas id="cache" hidden></canvas><canvas id="game"></canvas><canvas id="empty"></canvas>
      <script>
        document.querySelector('#cache').getContext('2d').fillRect(0,0,1,1);
        function start() { return document.querySelector('#game').getContext('2d') }
        function paint(c) { c.drawImage(document.querySelector('#cache'),0,0) }
        paint(start());
      </script>`);
    const report = inspect(dir, '--url', pathToFileURL(file).href);
    expect(report.canvases).toMatchObject([
      { id: 'game', context: '2d', draw: { method: 'drawImage' } },
      { id: 'empty', context: null, draw: null },
    ]);
    expect(report.canvases[0].createdAt.join(' ')).toContain('start');
    expect(report.canvases[0].draw.stack.join(' ')).toContain('paint');
    expect(report.renderer).toBe('unverified');
  }, 15_000);
