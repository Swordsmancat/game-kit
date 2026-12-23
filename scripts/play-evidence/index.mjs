import { parseArgs } from 'node:util';
import { mkdirSync, mkdtempSync, realpathSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { join, resolve } from 'node:path';
import { capture } from './capture.mjs';
import { checkDelivery } from './delivery.mjs';
import { checkPair, readRun, saveJson } from './evidence.mjs';
import { buildBlindMotionPacket, loadAndVerifyBlindMotion } from './motionCritic.mjs';
import { spawnSync } from 'node:child_process';

const root = resolve(import.meta.dirname, '../..');
const usage = `node scripts/play-evidence/index.mjs record [--game ID] [--scenario ID --seed N | --start FILE]
  [--auto merchant|engineer|FILE | --seconds 30 --feedback] [--viewport 1280x720] [--dpr 1] [--touch] [--out DIR]
node scripts/play-evidence/index.mjs compare DIR_A DIR_B [--out DIR]
node scripts/play-evidence/index.mjs blind-motion RUN_DIR [--frames 6..8] [--start-ms N] [--end-ms N] [--label NAME] [--out DIR]
node scripts/play-evidence/index.mjs verify-motion PACKET_JSON [REVIEW_JSON]`;

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (!command || command === '--help') return console.log(usage);
  const options = { out: { type: 'string' } };
  if (command === 'record') {
    for (const key of ['game', 'auto', 'scenario', 'seed', 'start', 'seconds', 'viewport', 'dpr']) options[key] = { type: 'string' };
    options.touch = { type: 'boolean' };
    options.feedback = { type: 'boolean' };
  } else if (command === 'blind-motion') {
    for (const key of ['frames', 'start-ms', 'end-ms', 'label']) options[key] = { type: 'string' };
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
      actions: run.replay.steps.length - run.start.steps.length, delivery: checkDelivery(run.delivery), warnings: run.warnings }));
    if (run.failure) process.exitCode = 1;
  } else if (command === 'compare' && positionals.length === 2) {
    const dirs = positionals.map(dir => realpathSync(dir));
    if (dirs[0] === dirs[1]) throw new Error('需要两次独立的录制');
    const runs = dirs.map(dir => readRun(dir));
    const delivery = checkPair(...runs);
    if (delivery.status !== 'same') {
      for (const run of runs) run.warnings.push(`实机资源 ${delivery.status}，仅供历史复查`);
      process.exitCode = 1;
    }
    const worker = spawnSync(process.execPath, [join(import.meta.dirname, 'replay.mjs')], {
      cwd: root, timeout: 15000, maxBuffer: 16 << 20, encoding: 'utf8',
      input: JSON.stringify({ game: runs[0].game, records: runs.map(run => run.replay) }),
    });
    if (worker.error) throw worker.error;
    if (worker.status !== 0) throw new Error(worker.stderr.trim() || '回放验证中断');
    const results = JSON.parse(worker.stdout);
    for (const [i, run] of runs.entries()) {
      const { verified, finalState } = results[i];
      run.reconstructed = finalState;
      if (!verified) {
        run.warnings.push('缺少已核实的终态检查点，仅供历史复查');
        process.exitCode = 1;
      }
    }
    const { render } = await import('./review.mjs');
    const file = render(createDir('compare-'), dirs, runs);
    console.log(JSON.stringify({ file, delivery, warnings: runs.map(run => run.warnings) }));
  } else if (command === 'blind-motion' && positionals.length === 1) {
    const runDir = realpathSync(positionals[0]);
    const outDir = createDir('blind-motion-');
    const frameCount = values.frames === undefined ? 6 : Number(values.frames);
    const { packet, packetPath, htmlPath } = buildBlindMotionPacket({
      runDir,
      outDir,
      clipLabel: values.label ?? 'clip',
      frameCount,
      startMs: values['start-ms'] === undefined ? undefined : Number(values['start-ms']),
      endMs: values['end-ms'] === undefined ? undefined : Number(values['end-ms']),
    });
    console.log(JSON.stringify({
      dir: outDir,
      packetPath,
      htmlPath,
      packetSha256: packet.packetSha256,
      frameCount: packet.frameCount,
      sampleTimestampsMs: packet.sampleTimestampsMs,
      warnings: packet.warnings,
      status: 'uncovered',
    }));
  } else if (command === 'verify-motion' && (positionals.length === 1 || positionals.length === 2)) {
    const verdict = loadAndVerifyBlindMotion(resolve(positionals[0]), positionals[1] ? resolve(positionals[1]) : null);
    console.log(JSON.stringify(verdict, null, 2));
    if (!verdict.ok) process.exitCode = 1;
  } else throw new Error(usage);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 2;
});
