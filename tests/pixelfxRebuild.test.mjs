import { execFileSync, execSync, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';

const kit = resolve(import.meta.dirname, '..');
const cli = join(kit, 'tools/asset-pipelines/pixelfx_cli.mjs');
const source = 'art/pixelfx/flare.js';
const prov = 'assets/provenance.json';
const out = 'src/art/fx';
const sheet = `${out}/hit.manifest.json`;
const bible = 'art/colors.json';
const read = (root, path) => readFileSync(join(root, path));
const json = (root, path) => JSON.parse(read(root, path));
const save = (root, path, value) => writeFileSync(join(root, path), JSON.stringify(value));
const call = (root, ...args) => execFileSync(process.execPath, [cli, '--project', root, ...args], { cwd: kit, encoding: 'utf8' });
const verify = (root, ...args) => {
  const result = spawnSync(process.execPath, [cli, 'verify', '--project', root, '--provenance', prov, ...args], { cwd: kit, encoding: 'utf8' });
  expect(result.stdout, result.stderr).toContain('"assets"');
  const report = JSON.parse(result.stdout);
  expect(result.status).toBe(report.ok ? 0 : 1);
  return report.assets[0];
};
function temp() {
  const dir = mkdtempSync(join(tmpdir(), 'pixelfx portable '));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function draft(dir) {
  call(dir, 'new', 'flare');
  appendFileSync(join(dir, source), '\nexport const act = { hits: [{ t: 0.125, stop: 0.075 }] };\n');
  save(dir, bible, { palette_tokens: { ice: { hex: ['#002040', '#267b9c', '#8cffff'] } } });
}
const recipe = ['--file', source, '--license', 'LicenseRef-Test', '--name', 'hit', '--out-dir', out,
  '--provenance', prov, '--bible', bible, '--ramp', 'ice', '--fps', '9', '--seed', '11', '--layer', 'front', '--composite'];
const trusted = ['--file', source];

describe('project-local pixelfx repair evidence', () => {
  it('moves the entire project between unrelated roots and replays the exact recipe without overwriting the baseline', () => {
    const first = join(temp(), 'original');
    const moved = join(temp(), 'other-name');
    mkdirSync(first);
    draft(first);
    call(first, 'export', ...recipe, '--opts', '{"size":0.7,"seed":29,"flip":true,"light":0.8}');
    const before = read(first, prov);
    renameSync(first, moved);
    expect(existsSync(first)).toBe(false);
    const [asset] = json(moved, prov).assets;
    expect(asset).toMatchObject({ pathBase: 'project', source: `local:${source}`, rawFile: source, license: 'LicenseRef-Test',
      outputPath: `${out}/hit.color.png`, meta2d: { anchor: [0.5, 0.5] },
      importParams: { seed: 29, fps: 9, layer: 'front', bible, ramp: 'ice', opts: { size: 0.7, flip: true, light: 0.8 },
        lightOutputPath: `${out}/hit.light.png`, compositeOutputPath: `${out}/hit.composite.png` },
      rebuild: { exporter: { commit: expect.stringMatching(/^[a-f0-9]{40}$/) } } });
    expect(asset.importParams.palette).toContain('#267b9c');
    expect(json(moved, sheet)).toMatchObject({ pivot: [48, 48], act: { hits: [{ t: 0.125, freeze: 0.075 }] } });
    call(moved, 'check', source);
    call(moved, 'render', source, '--bible', bible, '--ramp', 'ice');
    expect(existsSync(join(moved, '.local/pixelfx-records/custom/flare/contact.png'))).toBe(true);
    expect(verify(moved)).toMatchObject({ outputs: 'available', inputs: 'ready', rebuild: 'not-run' });
    expect(verify(moved, ...trusted)).toMatchObject({ rebuild: 'match', issues: [] });
    expect(read(moved, prov)).toEqual(before);
    const meta = json(moved, sheet);
    meta.pivot[1]++;
    meta.act.hits[0].freeze += 0.01;
    meta.frames.reverse();
    meta.source = 'local:elsewhere.js';
    save(moved, sheet, meta);
    const modified = verify(moved, ...trusted);
    expect(modified.rebuild).toBe('mismatch');
    expect(modified.issues).toEqual(expect.arrayContaining(['Mismatch: sheet.pivot', 'Mismatch: sheet.act', 'Mismatch: sheet.frames', 'Mismatch: sheet.source']));
    expect(json(moved, sheet)).toEqual(meta);
  });

  it('compares decoded pixels and catches silent option drift even if an option is unused', () => {
    const root = temp();
    draft(root);
    call(root, 'export', ...recipe);
    const python = process.platform === 'win32' ? 'python' : 'python3';
    const png = (change) => execFileSync(python, ['-c', `from PIL import Image
for path in ['${out}/hit.color.png', '${out}/hit.light.png']:
    image = Image.open(path).convert('RGBA')
    ${change}
    image.save(path, compress_level=1)`], { cwd: root });
    const oldBytes = read(root, `${out}/hit.color.png`);
    png('pass');
    expect(read(root, `${out}/hit.color.png`).equals(oldBytes)).toBe(false);
    expect(verify(root, ...trusted).rebuild).toBe('match');
    const manifest = json(root, prov);
    manifest.assets[0].importParams.opts.unused = 12;
    save(root, prov, manifest);
    expect(verify(root, ...trusted)).toMatchObject({ inputs: 'changed', rebuild: 'mismatch' });
    delete manifest.assets[0].importParams.opts.unused;
    save(root, prov, manifest);
    png('image.putpixel((0, 0), (11, 22, 33, 255))');
    expect(verify(root, ...trusted).issues).toEqual(expect.arrayContaining(['Mismatch: color', 'Mismatch: light']));
    rmSync(join(root, `${out}/hit.light.png`));
    expect(verify(root, ...trusted)).toMatchObject({ outputs: 'missing', rebuild: 'blocked' });
  });

  it('separates missing authoring dependencies, palette and source from usable outputs and never imports on inspection', () => {
    const root = temp();
    draft(root);
    call(root, 'export', ...recipe);
    const entry = json(root, prov).assets[0];
    const math = Object.keys(entry.rebuild.dependencies).find((path) => path.endsWith('/math.js'));
    expect(math).toBeTruthy();
    const marker = join(root, 'side-effect');
    appendFileSync(join(root, source), `\nimport { writeFileSync } from 'node:fs'; writeFileSync(${JSON.stringify(marker)}, 'ran');`);
    expect(verify(root)).toMatchObject({ inputs: 'changed', rebuild: 'not-run' });
    expect(existsSync(marker)).toBe(false);
    rmSync(join(root, math));
    expect(verify(root, ...trusted)).toMatchObject({ outputs: 'available', inputs: 'missing', rebuild: 'blocked', issues: expect.arrayContaining([`Missing dependency: ${math}`]) });
    rmSync(join(root, bible));
    rmSync(join(root, source));
    expect(verify(root)).toMatchObject({ outputs: 'available', inputs: 'missing', issues: expect.arrayContaining([`Missing source: ${source}`, `Missing palette: ${bible}`]) });
  });

  it('keeps library identity distinct and checks project and legacy pixel paths in the same manifest', () => {
    const root = temp();
    const id = 'ice/frost-nova';
    call(root, 'export', '--id', id, '--out-dir', out, '--provenance', prov, '--fps', '2', '--opts', '{"light":0}');
    const manifest = json(root, prov);
    const [asset] = manifest.assets;
    expect(asset).toMatchObject({ license: 'MIT', rebuild: { rawFileBase: 'library' }, importParams: { hasLight: false, lightOutputPath: null } });
    expect(verify(root, '--id', id).rebuild).toBe('match');
    manifest.assets.push({ ...asset, id: 'legacy', pathBase: undefined, outputPath: `../${asset.outputPath}` });
    save(root, prov, manifest);
    const python = process.platform === 'win32' ? 'python' : 'python3';
    const inspect = () => {
      const result = spawnSync(python, ['tools/asset-pipelines/validate_asset_manifest.py', '--project', root, '--manifest', prov, '--check-pixels'], { cwd: kit, encoding: 'utf8' });
      return JSON.parse(result.stdout).issues.filter((issue) => issue.field === 'outputPath').map((issue) => issue.assetId);
    };
    expect(inspect()).toEqual([]);
    rmSync(join(root, asset.outputPath));
    expect(inspect()).toEqual([asset.id, 'legacy']);
  });

  it('honors npm and external gk working directories and refuses traversal, linked trees and incomplete legacy recipes', () => {
    const root = temp();
    const outside = temp();
    save(root, 'package.json', { scripts: { 'gk:pixelfx': `node "${cli.replaceAll('\\', '/')}"` } });
    execSync(`npm run --silent pixelfx:new -- flare --project "${root}" --loop`, { cwd: kit });
    execSync(`npm run --silent gk:pixelfx -- export --file ${source} --license LicenseRef-Test --out-dir ${out} --provenance ${prov}`, { cwd: root });
    expect(verify(root, ...trusted).rebuild).toBe('match');
    const invalid = (...args) => spawnSync(process.execPath, [cli, 'export', '--project', root, '--file', source, '--license', 'Test', ...args], { encoding: 'utf8' });
    expect(invalid('--out-dir', '../escape').stderr).toMatch(/project path/);
    expect(invalid('--out-dir', out, '--bible', '../escape.json').stderr).toMatch(/project path/);
    expect(invalid('--out-dir', out, '--name', '../escape').stderr).toMatch(/Invalid effect name/);
    symlinkSync(outside, join(root, 'junction'), 'junction');
    expect(invalid('--out-dir', 'junction').stderr).toMatch(/link/);
    const manifest = json(root, prov);
    const entry = manifest.assets[0];
    entry.rawFile = '../escape.js';
    save(root, prov, manifest);
    expect(verify(root).inputs).toBe('invalid');
    delete entry.pathBase;
    delete entry.rebuild;
    entry.rawFile = 'games/archive/flare.js';
    entry.outputPath = `../${entry.outputPath}`;
    entry.importParams.lightOutputPath = `../${entry.importParams.lightOutputPath}`;
    save(root, prov, manifest);
    expect(verify(root)).toMatchObject({ outputs: 'available', inputs: 'legacy', rebuild: 'blocked' });
  });
});
