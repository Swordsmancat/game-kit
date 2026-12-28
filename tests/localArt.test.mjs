import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';

const cli = resolve(import.meta.dirname, '../tools/asset-pipelines/local_art.py');
const python = process.platform === 'win32' ? 'python' : 'python3';
function workspace() {
  const cwd = mkdtempSync(join(tmpdir(), 'gk-art-'));
  onTestFinished(() => rmSync(cwd, { recursive: true, force: true }));
  const options = { cwd, encoding: 'utf8', env: { ...process.env, PYTHONUTF8: '1', GAME_KIT_ART_HOME: join(cwd, 'offline') } };
  const cmd = (...args) => spawnSync(python, [cli, ...args], options);
  const pil = code => execFileSync(python, ['-c', `from PIL import Image\n${code}`], options);
  return { cwd, cmd, pil };
}

it('preflights nested same-name icons without a server, reports bad images, and refuses output over sources', () => {
  const { cwd, cmd, pil } = workspace();
  for (const sub of ['gold', '青铜']) mkdirSync(join(cwd, 'items', sub), { recursive: true });
  pil(`for sub in ['gold', '青铜']: Image.new('RGBA', (48,24), 'orange').save(f'items/{sub}/key.png')`);
  writeFileSync(join(cwd, 'items/bad.png'), 'not png');
  const result = cmd('batch', 'items', '--type', 'icon', '--dry-run', '--width', '320', '--height', '160');
  expect(result.status, result.stderr).toBe(1);
  const report = JSON.parse(result.stdout);
  expect(report.model.ready).toBe(false);
  expect(report.images.map(i => [i.name, i.target])).toEqual([['gold/key.png', [320, 160]], ['青铜/key.png', [320, 160]]]);
  expect(report.failed.map(i => i.name)).toEqual(['bad.png']);
  expect(cmd('enhance', 'items/gold/key.png', '--out', 'items/gold/key.png', '--dry-run').stderr).toMatch(/already exists/);
  expect(cmd('animate', 'items/gold/key.png', '--frames', '21', '--dry-run').stderr).toMatch(/17k/);
  expect(cmd('enhance', 'items/gold/key.png', '--model', 'flux2-klein', '--strength', '0.8', '--dry-run').stderr).toMatch(/reference conditioning/);
  expect(readdirSync(cwd)).toEqual(['items']);
});

it('protects existing artwork and rejects atlas frames outside the animation directory before launching Aseprite', () => {
  const { cwd, cmd, pil } = workspace();
  mkdirSync(join(cwd, 'motion'));
  pil(`Image.new('RGBA', (4, 4), 'blue').save('source.png')`);
  const source = readFileSync(join(cwd, 'source.png'));
  writeFileSync(join(cwd, 'edited.aseprite'), 'manual edits');
  const existing = cmd('aseprite', 'source.png', '--out', 'edited.aseprite');
  expect(existing.status).toBe(2);
  expect(existing.stderr).toMatch(/already exists/);
  expect(readFileSync(join(cwd, 'edited.aseprite'), 'utf8')).toBe('manual edits');
  writeFileSync(join(cwd, 'motion/atlas.json'), JSON.stringify({
    meta: { action: 'run', frames: 1, cell_width: 4, cell_height: 4, fps: 24, loop: true },
    frames: [{ rgba: '../source.png' }],
  }));
  const escaped = cmd('aseprite', 'motion/atlas.json', '--out', 'new.aseprite');
  expect(escaped.status).toBe(2);
  expect(escaped.stderr).toMatch(/run-relative image path/);
  expect(readFileSync(join(cwd, 'source.png'))).toEqual(source);
  expect(readdirSync(cwd)).toEqual(['edited.aseprite', 'motion', 'source.png']);
});

it('rebuilds paired animations offline, preserving held poses, timing and original files, and rejects escaped paths', () => {
  const { cwd, cmd, pil } = workspace();
  const dir = join(cwd, '.local/art/sample');
  mkdirSync(dir, { recursive: true });
  pil(`import os
os.chdir('.local/art/sample')
frames = [Image.new('RGBA',(24,24),c) for c in ['red','green','blue']]
frames[0].save('source.png')
frames[0].save('result.png',save_all=True,append_images=frames[1:],duration=[80,160,90],loop=1)`);
  const items = [{ status: 'failed', name: 'invalid.png' }, { status: 'done', source: 'source.png', result: 'result.png', name: '起跑.png' }];
  const save = () => writeFileSync(join(dir, 'run.json'), JSON.stringify({ format: 'game-kit/local-art/1', items }));
  save();
  const source = readFileSync(join(dir, 'source.png'));
  const output = cmd('compare');
  expect(output.status, output.stderr).toBe(0);
  const timing = pil(`from PIL import ImageSequence
im=Image.open('.local/art/sample/compare-motion-002.apng')
print(im.info['loop'], [(round(f.info['duration']),f.getpixel((796,220))) for f in ImageSequence.Iterator(im)])`);
  expect(timing.trim()).toBe('1 [(80, (255, 0, 0)), (160, (0, 128, 0)), (90, (0, 0, 255))]');
  expect(readFileSync(join(dir, 'source.png'))).toEqual(source);
  items[1].result = '../source.png';
  save();
  expect(cmd('compare', dir).status).toBe(2);
});
