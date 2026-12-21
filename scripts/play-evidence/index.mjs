import { parseArgs } from 'node:util';
import { mkdirSync, mkdtempSync, realpathSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { join, resolve } from 'node:path';
import { capture } from './capture.mjs';
import { checkPair, readRun, saveJson } from './evidence.mjs';
import { verifyReplay } from './replay.mjs';

const root = resolve(import.meta.dirname, '../..');
const usage = `node scripts/play-evidence/index.mjs record [--game ID] [--scenario ID --seed N | --start FILE]
  [--auto merchant|engineer|FILE | --seconds 30 --feedback] [--viewport 1280x720] [--dpr 1] [--touch] [--out DIR]
node scripts/play-evidence/index.mjs compare DIR_A DIR_B [--out DIR]`;

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (!command || command === '--help') return console.log(usage);
  const options = { out: { type: 'string' } };
  if (command === 'record') {
    for (const key of ['game', 'auto', 'scenario', 'seed', 'start', 'seconds', 'viewport', 'dpr']) options[key] = { type: 'string' };
    options.touch = { type: 'boolean' };
    options.feedback = { type: 'boolean' };
  }
  const { values, positionals } = parseArgs({ args, options, allowPositionals: true });
  if (Object.values(values).includes('') || (values.auto && (values.seconds || values.feedback))) throw new Error(usage);
  if (values.feedback && !process.stdin.isTTY) throw new Error('请在交互终端采集玩家自述');
  const out = resolve(values.out ?? join(root, 'test-results', 'play-evidence'));
  const createDir = prefix => {
    mkdirSync(out, { recursive: true });
    return mkdtempSync(join(out, prefix));
  };
  if (command === 'record' && !positionals.length) {
    if (!values.auto) console.error('请先取得玩家同意。仅录当前游戏标签页的画面、声音、按键代码和指针输入。');
    const dir = createDir(values.auto ? 'auto-' : 'manual-');
    const run = await capture(root, dir, values);
    if (values.feedback) {
      const terminal = createInterface({ input: process.stdin, output: process.stderr });
      try {
        const text = await terminal.question('玩家自述，输入即单独保存到本机，回车可跳过。\n');
        if (text.trim()) saveJson(join(dir, 'feedback.json'), { source: 'self-report', at: new Date().toISOString(), text });
      } finally { terminal.close(); }
    }
    console.log(JSON.stringify({ dir, source: run.source, game: run.game, scenario: run.start.sceneId, seed: run.start.seed,
      frames: run.frames.length, audio: run.audio, peak: run.timeline.peak, inputs: run.timeline.inputs.length,
      actions: run.replay.steps.length - run.start.steps.length, warnings: run.warnings }));
    if (run.errors.length) process.exitCode = 1;
  } else if (command === 'compare' && positionals.length === 2) {
    const dirs = positionals.map(dir => realpathSync(dir));
    if (dirs[0] === dirs[1]) throw new Error('需要两次独立的录制');
    const runs = dirs.map(dir => readRun(dir));
    checkPair(...runs);
    for (const [i, run] of runs.entries()) run.reconstructed = await verifyReplay(dirs[i], run);
    const { render } = await import('./review.mjs');
    const file = render(createDir('compare-'), dirs, runs);
    console.log(JSON.stringify({ file, warnings: runs.map(run => run.warnings) }));
  } else throw new Error(usage);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 2;
});
