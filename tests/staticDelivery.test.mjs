import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { captureStaticDelivery } from '../scripts/play-evidence/static-delivery.mjs';
import { compareStaticDelivery, lockStaticDirectory, sealStaticDelivery, viteDependencies } from '../scripts/play-evidence/static-package.mjs';
import convoy from '../scripts/play-evidence/outpost-static-route.mjs';

function release({ onTestFinished }) {
  const root = mkdtempSync(join(tmpdir(), 'static-package-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, 'index.html'), '<button>Go</button>');
  writeFileSync(join(root, 'lazy.js'), 'export default 1');
  return root;
}

it('distinguishes an untouched route on a different release from a changed load set and outcome', async context => {
  const root = release(context);
  const bundle = await lockStaticDirectory(root);
  const run = { kind: 'static', status: 'passed', bundle, entry: 'index.html', route: 'go', actions: [{ click: 'go' }],
    loaded: ['index.html'], result: { score: 5 } };
  const before = sealStaticDelivery(run);
  writeFileSync(join(root, 'lazy.js'), 'export default 2');
  const compare = patch => compareStaticDelivery(before, sealStaticDelivery({ ...run, ...patch }));
  expect(compare({ bundle: await lockStaticDirectory(root) })).toEqual({
    bundle: 'changed', loaded: 'same', result: 'same', route: 'same',
  });
  expect(compare({ route: 'lazy', loaded: ['index.html', 'lazy.js'] })).toEqual({
    bundle: 'same', loaded: 'changed', result: 'same', route: 'changed',
  });
  expect(compare({ result: { score: 6 } })).toEqual({ bundle: 'same', loaded: 'same', result: 'changed', route: 'same' });
  expect(() => compareStaticDelivery(before, { ...before, status: 'failed' })).toThrow(/未通过/);
  expect(() => compareStaticDelivery(before, { ...before, result: { score: 4 } })).toThrow(/记录已变更/);
  expect(() => compare({ loaded: ['index.html', '../outside.js'] })).toThrow(/加载集合/);
  expect(() => compare({ result: { score: NaN } })).toThrow(/操作结果/);
  expect(() => compare({ bundle: { ...bundle, files: bundle.files.slice(0, 1) } })).toThrow(/摘要/);
});

it('includes a Vite manifest in the lock and rejects unresolved dynamic imports', async context => {
  const root = release(context);
  const before = await lockStaticDirectory(root);
  mkdirSync(join(root, '.vite'));
  const manifest = join(root, '.vite/manifest.json');
  const entry = { file: 'index.html', isEntry: true, dynamicImports: ['lazy'] };
  writeFileSync(manifest, JSON.stringify({ entry, lazy: { file: 'lazy.js', isDynamicEntry: true } }));
  const bundle = await lockStaticDirectory(root);
  expect(bundle.sha256).not.toBe(before.sha256);
  const paths = new Set(bundle.files.map(file => file.path));
  expect(viteDependencies(root, paths)[0].dynamicImports).toEqual(['lazy.js']);
  writeFileSync(manifest, JSON.stringify({ entry }));
  expect(() => viteDependencies(root, paths)).toThrow(/引用缺失/);
});

it('refuses alternate entry traversal and unvisited links including Windows junctions', async context => {
  const root = release(context);
  await expect(captureStaticDelivery(root, { ...convoy, entry: '../index.html' })).rejects.toThrow(/相对 HTML/);
  await expect(captureStaticDelivery(root, { ...convoy, entry: 'index.html?gameKitDev=1' })).rejects.toThrow(/相对 HTML/);
  await expect(captureStaticDelivery(root, { ...convoy, verify: undefined })).rejects.toThrow(/判据/);
  symlinkSync(release(context), join(root, 'escape'), 'junction');
  await expect(lockStaticDirectory(root)).rejects.toThrow(/链接/);
});

it('checks both the promised and actual convoy amounts against the approved sample', () => {
  const result = { preview: '遇险商队：接受后 +18 金币，船体 -4', before: { gold: 64, hull: 7 }, after: { gold: 82, hull: 3 }, goldDelta: 18 };
  expect(convoy.verify(result)).toBe(true);
  expect(() => convoy.verify({ ...result, preview: result.preview.replace('-4', '-1') })).toThrow();
  expect(() => convoy.verify({ ...result, after: { gold: 82, hull: 6 } })).toThrow();
  expect(() => convoy.verify({ ...result, after: { gold: 65, hull: 3 } })).toThrow();
});
