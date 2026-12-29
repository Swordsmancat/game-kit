import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { packLocalSdk } from '../scripts/pack-local-sdk.mjs';

let root;
function temporaryRoot() {
  return root = mkdtempSync(join(tmpdir(), 'sdk staging '));
}
afterEach(() => rmSync(root, { recursive: true, force: true }));

function fixture() {
  const repoRoot = temporaryRoot();
  const outRoot = join(repoRoot, 'out');
  const core = join(repoRoot, 'packages/core');
  const file = (name, value) => writeFileSync(join(core, name), typeof value === 'string' ? value : JSON.stringify(value));
  mkdirSync(join(core, 'src'), { recursive: true });
  writeFileSync(join(repoRoot, 'package.json'), JSON.stringify({ private: true, version: '1.0.0' }));
  file('package.json', { name: '@game-kit/core', license: 'ISC', exports: {
    '.': './src/index.ts', './pure': { types: './src/pure.d.ts', default: './src/pure.mjs' },
  } });
  file('tsconfig.json', { compilerOptions: { target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', types: [], skipLibCheck: true } });
  file('src/index.ts', 'export const answer = 42;');
  file('src/pure.mjs', 'export { count } from "./sibling.mjs";');
  file('src/sibling.mjs', 'export const count = 3;');
  file('src/pure.d.ts', 'export { count } from "./sibling.mjs";');
  file('src/sibling.d.mts', 'export declare const count: number;');
  const pack = overrides => packLocalSdk({ repoRoot, outRoot, ...overrides });
  return { file, pack, outRoot, latest: join(outRoot, 'latest.json') };
}

it('requires an explicit CLI release version and points to a non-publishing candidate before writing anything', () => {
  const out = join(temporaryRoot(), 'releases');
  const result = spawnSync(process.execPath, [join(dirname(import.meta.dirname), 'scripts/pack-local-sdk.mjs'), '--out', out], { encoding: 'utf8' });
  expect(result.status).toBe(2);
  expect(result.stderr).toMatch(/sdk:pack -- --version .* --only/);
  expect(existsSync(out)).toBe(false);
});

it('admits only one concurrent build and preserves the old install across candidates, failures and version reuse', async () => {
  const { pack, file, latest, outRoot } = fixture();
  const race = await Promise.allSettled([pack(), pack()]);
  expect(race.filter(r => r.status === 'fulfilled')).toHaveLength(1);
  expect(String(race.find(r => r.status === 'rejected').reason)).toMatch(/already exists/);
  const pointer = readFileSync(latest, 'utf8');
  const released = JSON.parse(pointer);
  const original = released.packages['@game-kit/core'];
  expect(original.license).toBe('ISC');
  expect(original.files['dist/pure.js']).toMatch(/^[a-f0-9]{64}$/);
  expect(released.verification).toMatchObject({ nodeImports: 2, bundlerDeclarations: 2 });
  const tarball = readFileSync(original.tarball);
  file('src/index.ts', 'export const answer = 43;');
  await expect(pack()).rejects.toThrow(/already exists/);
  const candidate = await pack({ only: ['core'] });
  expect(candidate.packages['@game-kit/core'].sha256).not.toBe(original.sha256);
  expect(candidate.releaseDir).not.toBe(released.releaseDir);
  expect(existsSync(join(dirname(candidate.releaseDir), 'latest.json'))).toBe(false);
  file('src/pure.mjs', 'throw new Error("broken installed entry");');
  await expect(pack({ version: '2.0.0' })).rejects.toThrow(/broken installed entry/);
  expect(readFileSync(latest, 'utf8')).toBe(pointer);
  expect(readFileSync(join(outRoot, '1.0.0/manifest.json'), 'utf8')).toBe(pointer);
  expect(readFileSync(original.tarball)).toEqual(tarball);
  expect(readdirSync(outRoot).sort()).toEqual(['1.0.0', 'candidates', 'latest.json']);
}, 30_000);

it('does not leave a version behind when latest cannot be replaced', async () => {
  const { pack, latest, outRoot } = fixture();
  mkdirSync(latest, { recursive: true });
  const marker = join(latest, 'keep');
  writeFileSync(marker, 'untouched');
  await expect(pack()).rejects.toThrow(/rename/);
  expect(readFileSync(marker, 'utf8')).toBe('untouched');
  expect(readdirSync(outRoot)).toEqual(['latest.json']);
}, 15_000);

it('rejects unresolved declarations in the actual archive and never falls back to a full release', async () => {
  const { pack, file, outRoot } = fixture();
  await expect(pack({ only: [] })).rejects.toThrow(/No SDK packages/);
  await expect(pack({ only: ['core', 'missing'] })).rejects.toThrow(/Unknown SDK package/);
  await expect(pack({ version: '../1.0.0' })).rejects.toThrow(/Invalid SDK version/);
  file('src/pure.d.ts', 'export type { Value } from "./omitted";');
  await expect(pack()).rejects.toThrow(/omitted/);
  expect(readdirSync(outRoot)).toEqual([]);
}, 15_000);

it('catches undeclared and wrong-channel dependencies even if a sibling could provide them', async () => {
  const { pack, file, outRoot } = fixture();
  file('src/pure.mjs', 'import "pixi.js";');
  await expect(pack()).rejects.toThrow(/undeclared.*pixi\.js/);
  file('src/pure.mjs', 'export const count = 3;');
  file('src/pure.d.ts', 'export type { Adapter } from "pixi.js";');
  await expect(pack()).rejects.toThrow(/undeclared.*pixi\.js/);
  for (const peer of ['three', 'steamworks-ffi-node']) {
    file('package.json', { name: '@game-kit/core', exports: { '.': './src/index.ts' }, peerDependencies: { [peer]: '*' } });
    await expect(pack()).rejects.toThrow(/unexpected (3D|Steam) dependency/);
  }
  expect(readdirSync(outRoot)).toEqual([]);
}, 15_000);

it('installs the dependency closure, vendor notices, build helpers and only skips Electron execution', async () => {
  const repoRoot = dirname(import.meta.dirname);
  const release = await packLocalSdk({ repoRoot, outRoot: temporaryRoot(), version: '0.9.0-check',
    only: ['plugin-pixelfx', 'plugin-douyin', 'plugin-steam', 'cli-guards'] });
  const fx = release.packages['@game-kit/plugin-pixelfx'];
  expect(fx.license).toBe('UNLICENSED');
  for (const name of ['vendor/LICENSE', 'vendor/NOTICE.md']) {
    const original = readFileSync(join(repoRoot, 'packages/plugin-pixelfx', name));
    expect(fx.files[name]).toBe(createHash('sha256').update(original).digest('hex'));
  }
  expect(release.packages['@game-kit/core'].files['vendor/LICENSE']).toBeUndefined();
  expect(release.packages['@game-kit/plugin-pixel-stage'].version).toBe(release.version);
  expect(release.packages['@game-kit/plugin-steam'].peerDependenciesMeta['steamworks-ffi-node'].optional).toBe(true);
  expect(release.verification.peers).toMatchObject({ 'pixi.js': expect.any(String), esbuild: expect.any(String), electron: expect.any(String) });
  expect(release.verification.peers).not.toHaveProperty('three');
  expect(release.verification.peers).not.toHaveProperty('steamworks-ffi-node');
  expect(release.verification.electronOnly).toEqual(['@game-kit/desktop-host/main', '@game-kit/desktop-host/preload']);
  expect(release.verification.nodeImports).toBe(release.verification.bundlerDeclarations - 2);
}, 30_000);
