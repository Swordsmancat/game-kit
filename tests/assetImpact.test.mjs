import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { analyzeAssetImpact } from '@game-kit/sim-tools/pure';
import { readAssetSnapshot } from '../scripts/asset-impact.mjs';

const pipeline = 'tools/asset-pipelines';
const preset = `${pipeline}/presets/dark-amber-pixel`;
const configPath = `${preset}/asset-impact.json`;
const bible = `${preset}/visual-bible.json`;
const css = 'test-results/pixel-font/theme.tokens.css';
const ts = 'test-results/pixel-font/themeTokens.ts';
const frame = 'pxl/frame/frame';
const theme = 'pixel-font.theme';
const temp = [];
let baseline;

function workspace() {
  const root = mkdtempSync(join(tmpdir(), 'game-kit-frame-'));
  temp.push(root);
  for (const path of [preset, ...['pxl_cli.mjs', 'vendor/pxl/UPSTREAM_PIN.json', 'compile_visual_bible.py', 'sprite_mode.py'].map(p => `${pipeline}/${p}`)]) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    cpSync(path, join(root, path), { recursive: true });
  }
  return root;
}

function compile(root) {
  execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-B', `${pipeline}/compile_visual_bible.py`,
    '--bible', bible, '--out-css', css, '--out-ts', ts], { cwd: root });
}

beforeAll(async () => {
  const root = workspace();
  compile(root);
  baseline = await readAssetSnapshot(root, configPath);
});
afterAll(() => {
  for (const root of temp) rmSync(root, { recursive: true, force: true });
});

const reasons = (plan, id) => plan.changes.find(change => change.id === id)?.reasons;

describe('asset impact from actual provenance and compiler products', () => {
  it('compares read-only CLI planning with an isolated full CSS and TS recompilation', async () => {
    const root = workspace();
    const config = JSON.parse(readFileSync(configPath, 'utf8'));
    config.recipes.find(r => r.id === theme).outputs.push(ts);
    writeFileSync(join(root, configPath), JSON.stringify(config));
    const cli = ['--experimental-strip-types', 'scripts/asset-impact.mjs', '--config', configPath, '--root', root];
    const run = (...args) => spawnSync(process.execPath, [...cli, ...args], { encoding: 'utf8' });
    compile(root);
    const capture = run();
    expect(capture.status, capture.stderr).toBe(0);
    const snapshot = JSON.parse(capture.stdout);
    const png = snapshot.assets[0].outputPath;
    expect(snapshot.files[png]).toBe(createHash('sha256').update(readFileSync(join(root, png))).digest('hex'));
    const previous = join(root, 'snapshot.json');
    writeFileSync(previous, capture.stdout);
    const source = JSON.parse(readFileSync(bible, 'utf8'));
    source.ui_chrome.frame_scale = 2;
    writeFileSync(join(root, bible), JSON.stringify(source));
    const stale = run('--before', previous);
    expect(stale.status, stale.stderr).toBe(0);
    const plan = JSON.parse(stale.stdout);
    expect(plan.changes).toEqual([expect.objectContaining({ id: theme, reasons: [`inputs:${bible}`], afterOutputs: [css, ts] })]);
    expect(plan.checkIds).toEqual(['tests/visualPipelineV2.test.ts', 'verify:pixel-font']);
    expect((await readAssetSnapshot(root, configPath)).files[css]).toBe(snapshot.files[css]);
    compile(root);
    const rebuilt = await readAssetSnapshot(root, configPath);
    expect([css, ts].filter(path => snapshot.files[path] !== rebuilt.files[path])).toEqual(plan.changes[0].afterOutputs);
    expect(reasons(analyzeAssetImpact(snapshot, rebuilt), theme)).toContain(`outputs:${ts}`);
    delete source.ui_chrome.texture_uri;
    writeFileSync(join(root, bible), JSON.stringify(source));
    const incomplete = run('--before', previous);
    expect(incomplete.status, incomplete.stderr).toBe(2);
    expect(JSON.parse(incomplete.stdout)).toMatchObject({ scope: 'all', unverified: [expect.stringContaining('ui_chrome.texture_uri')] });
  });

  it('distinguishes edited bytes from same-byte moves under the same provenance id', async () => {
    const root = workspace();
    compile(root);
    const source = baseline.assets[0].rawFile;
    writeFileSync(join(root, source), '\n// revised source\n', { flag: 'a' });
    const edited = await readAssetSnapshot(root, configPath);
    const changed = analyzeAssetImpact(baseline, edited);
    expect(reasons(changed, frame)).toEqual([`inputs:${source}`]);
    expect(reasons(changed, theme)).toEqual([`upstream:${frame}`]);
    expect(changed.pages).toContain('余火工坊 / 九宫格面板和按钮');
    const file = `${preset}/asset-provenance.json`;
    const manifest = JSON.parse(readFileSync(file, 'utf8'));
    const moved = `${preset}/renamed.px.js`;
    renameSync(join(root, source), join(root, moved));
    manifest.assets[0].rawFile = moved;
    writeFileSync(join(root, file), JSON.stringify(manifest));
    const plan = analyzeAssetImpact(edited, await readAssetSnapshot(root, configPath));
    expect(plan.changes).toContainEqual(expect.objectContaining({ id: frame, reasons: ['inputs-moved'], afterInputs: expect.arrayContaining([moved]) }));
    expect(plan.scope).toBe('affected');
  });

  it('distinguishes processor versions and nested parameter edits from record ordering', () => {
    const next = structuredClone(baseline);
    next.recipes.reverse();
    next.assets[0].importParams = Object.fromEntries(Object.entries(next.assets[0].importParams).reverse());
    expect(analyzeAssetImpact(baseline, next)).toMatchObject({ changes: [], checkIds: [], unverified: [] });
    next.recipes.find(r => r.id === frame).version += '.1';
    next.assets[0].importParams.hasNormalMap = true;
    next.recipes.find(r => r.id === theme).params = { scale: [2, 1] };
    const plan = analyzeAssetImpact(baseline, next);
    expect(reasons(plan, frame)).toEqual(['params', 'version']);
    expect(reasons(plan, theme)).toEqual(['params', `upstream:${frame}`]);
  });

  it('follows shared inputs without treating an inactive candidate as a shipped consumer; reselection matters even with identical bytes', () => {
    const old = structuredClone(baseline);
    old.assets.push({ ...old.assets[0], id: 'candidate', selectedInBuild: false });
    old.recipes.push({ ...old.recipes[0], id: 'candidate' });
    old.consumers.push({ page: '候选预览', uses: ['candidate'], checkIds: ['candidate.check'] });
    const next = structuredClone(old);
    next.assets[1].importParams = { trim: true };
    expect(analyzeAssetImpact(old, next)).toMatchObject({ changes: [], reviews: [], unverified: [] });
    next.assets[0].selectedInBuild = false;
    next.assets[1].selectedInBuild = true;
    const selected = analyzeAssetImpact(old, next);
    expect(reasons(selected, frame)).toEqual(['deselected']);
    expect(reasons(selected, 'candidate')).toEqual(['selected']);
    expect(reasons(selected, theme)).toEqual(['upstream:candidate', `upstream:${frame}`]);
    expect(selected.checkIds).toContain('candidate.check');
    expect(selected.unverified).toEqual([]);
  });

  it('propagates shared input changes through both graphs, preserving removed checks and excluding unrelated pages', () => {
    const old = structuredClone(baseline);
    const framePath = old.assets[0].outputPath;
    old.recipes.push({ ...old.recipes[1], id: 'tokens', inputs: [framePath], outputs: [ts] });
    old.files[ts] = createHash('sha256').update(readFileSync(join(temp[0], ts))).digest('hex');
    old.consumers.push({ page: 'tokens', uses: ['tokens'], checkIds: ['old.preview'] });
    const next = structuredClone(old);
    next.files[framePath] = null;
    const missing = analyzeAssetImpact(old, next);
    expect(missing.scope).toBe('all');
    expect(reasons(missing, theme)).toContain(`inputs:${framePath}`);
    expect(reasons(missing, 'tokens')).toContain(`inputs:${framePath}`);
    next.files[framePath] = old.files[framePath];
    next.recipes[2].inputs = [bible];
    next.recipes[0].version += '.1';
    next.consumers[2].checkIds = ['new.preview'];
    const changed = analyzeAssetImpact(old, next);
    expect(reasons(changed, 'tokens')).toContain(`upstream:${frame}`);
    expect(changed.reviews.find(row => row.page === 'tokens').checkIds).toEqual(['new.preview', 'old.preview']);
    const isolated = structuredClone(next);
    isolated.recipes[0].version += '.2';
    expect(analyzeAssetImpact(next, isolated).pages).not.toContain('tokens');
  });

  it('widens review on unresolved dynamic references or missing coverage, and rejects ambiguous identities', () => {
    const next = structuredClone(baseline);
    next.consumers[0].unresolved = ['dynamic-frame'];
    expect(analyzeAssetImpact(baseline, next)).toMatchObject({
      scope: 'all', changes: [], checkIds: ['tests/visualPipelineV2.test.ts', 'verify:pixel-font'],
      unverified: [expect.stringContaining('dynamic-frame')],
    });
    next.consumers = [];
    next.recipes[0].version += '.1';
    expect(analyzeAssetImpact(baseline, next).unverified).toContain(`after:${frame}:unmapped`);
    next.assets.push(next.assets[0]);
    expect(() => analyzeAssetImpact(baseline, next)).toThrow(/duplicate asset id/);
  });
});
