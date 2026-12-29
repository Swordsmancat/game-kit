import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';
import { frameAt, swingTime, walkPhase } from '../tools/asset-pipelines/art_playback.mjs';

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

it('advances only by resolved travel and aligns the pictured contact even on a miss', () => {
  const move = { durationMs: 600, events: [{ name: 'contact', index: 1, timeMs: 360 }],
    frames: [{ startMs: 0 }, { startMs: 360 }, { startMs: 440 }] };
  let phase = walkPhase(0, 12, 48);
  expect(phase).toBe(.25);
  phase = walkPhase(phase, 24, 48);
  expect(phase).toBe(.75);
  expect(walkPhase(phase, 0, 48)).toBe(.75);
  expect(walkPhase(phase, 20, 48, true)).toBe(.75);
  expect(walkPhase(phase, 12, 48)).toBe(0);
  expect(walkPhase(phase, 1, null)).toBeNull();
  const sample = (elapsed, cancel) => frameAt(move, swingTime(move, elapsed, 400, 160, cancel));
  expect([sample(159), sample(160), sample(239), sample(240), sample(400)]).toEqual([0, 1, 1, 2, 2]);
  expect(sample(160, true)).toBeNull();
  expect(swingTime({ ...move, events: [] }, 160, 400, 160)).toBeNull();
  expect(frameAt({ ...move, loop: true }, 600)).toBe(0);
});

it('keeps old exports but invalidates selection evidence on retime or changed pixels', () => {
  const { cwd, cmd, pil } = workspace();
  mkdirSync(join(cwd, 'raw'));
  pil(`for i, c in enumerate(['red', 'green', 'blue']): Image.new('RGBA',(16,16),c).save(f'raw/{i}.png')`);
  const run = (...args) => {
    const result = cmd(...args);
    expect(result.status, result.stderr).toBe(0);
    return JSON.parse(result.stdout);
  };
  run('cut', 'raw', '--out', 'first', '--action', 'strike', '--contact', '1@80', '--duration-ms', '200');
  run('cut', 'raw', '--out', 'second', '--action', 'strike', '--contact', '1@120', '--duration-ms', '200');
  const set = (...args) => run('set', 'actor.json', ...args);
  const old = set('--master', 'raw/0.png', '--pick', 'first', '--add', 'second', '--out', 'old');
  expect(old.currentPackage).toBe(join(cwd, 'old'));
  const oldMove = JSON.parse(readFileSync(join(cwd, 'old/moves.json'), 'utf8')).moves[0];
  expect(oldMove.frames[1].startMs).toBe(80);
  expect(oldMove.frames.at(-1).startMs + oldMove.frames.at(-1).durationMs).toBe(200);
  expect(oldMove.events[0].timeMs).toBe(80);
  set('--record', 'agent', '--revision', old.revision, '--note', 'reviewed 80 ms version');
  const changed = set('--pick', 'second');
  expect(changed).toMatchObject({ currentPackage: null, previousPackages: [old.currentPackage], evidence: [] });
  expect(cmd('set', 'actor.json', '--out', 'blocked', '--revision', old.revision).status).toBe(2);
  expect(set('--out', 'new').currentPackage).toBe(join(cwd, 'new'));
  pil(`Image.new('RGBA',(16,16),'orange').save('second/frames/0001.png')`);
  expect(set().currentPackage).toBeNull();
  expect(cmd('set', 'actor.json', '--out', 'blocked').status).toBe(2);
  expect(readdirSync(cwd)).not.toContain('blocked');
  expect(pil(`print(Image.open('old/move-00.png').getpixel((17, 1)))`).trim()).toBe('(0, 128, 0, 255)');
});

it('rejects mixed atlas clocks and out-of-tree repair layers before launching the editor', () => {
  const { cwd, cmd, pil } = workspace();
  mkdirSync(join(cwd, 'cut'));
  pil(`Image.new('RGBA',(4,4),'yellow').save('cut/1.png')`);
  const meta = { frames: 2, fps: 24, action: 'run', loop: true, cell_width: 4, cell_height: 4 };
  function check(frame) {
    const frames = [{ rgba: '1.png', durationMs: 81 }, frame];
    writeFileSync(join(cwd, 'cut/atlas.json'), JSON.stringify({ meta, frames }));
    return cmd('aseprite', 'cut', '--out', 'new.aseprite').stderr;
  }
  expect(check({ rgba: '1.png' })).toMatch(/durationMs/);
  expect(check({ rgba: '1.png', durationMs: 22, baseRgba: '../other.png' })).toMatch(/run-relative/);
  expect(readdirSync(cwd)).toEqual(['cut']);
});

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
