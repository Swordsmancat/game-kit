import { parseArgs } from 'node:util';
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { join, resolve } from 'node:path';
import { capture } from './capture.mjs';
import { checkDelivery } from './delivery.mjs';
import { readJson, readRun, saveJson } from './evidence.mjs';
import { buildBlindMotionPacket, loadAndVerifyBlindMotion } from './motionCritic.mjs';
import { assertProject, framework, projectScope } from './project.mjs';
import { compareRuns, reconstruct, validateRequired } from './comparison.mjs';
import { diagnosticOptions, diagnosticHandoff, handoffMarkdown, studyHandoff } from './handoff.mjs';
import { studyDecisionPreview } from './study-view.mjs';

const usage = `node scripts/play-evidence/index.mjs record [--project DIR] [--game ID] [--scenario ID --seed N | --start FILE]
  [--page trial.html --scene NAME --bridge controlled|readonly|observe]
  [--auto merchant|engineer|FILE | --seconds 30 --feedback] [--viewport 1280x720] [--dpr 1] [--touch] [--out DIR]
node scripts/play-evidence/index.mjs observe outpost-compass|beacon-attack --before-project DIR --project DIR [--out DIR]
node scripts/play-evidence/index.mjs compare DIR_A DIR_B [--project DIR] [--require FIELD ...] [--out DIR]
node scripts/play-evidence/index.mjs review DIR_A DIR_B [--project DIR] [--before-project DIR] [--allow PATH ...] [--require FIELD ...] [--out DIR]
node scripts/play-evidence/index.mjs retake DIR_A [--project DIR] [--before-project DIR] [--allow PATH ...] [--require FIELD ...] [--out DIR]
  --require: scene, language, camera, speed, reducedMotion, rules (repeat per field)
node scripts/play-evidence/index.mjs blind-motion RUN_DIR [--frames 6..8] [--start-ms N] [--end-ms N] [--label NAME] [--out DIR]
node scripts/play-evidence/index.mjs verify-motion PACKET_JSON [REVIEW_JSON [--facts PRIVATE.json --run-dir DIR]]
node scripts/play-evidence/index.mjs readability TRACKS.json [--out DIR]
node scripts/play-evidence/index.mjs decision SAMPLES.json [--out DIR]
node scripts/play-evidence/index.mjs fun-lab TRIALS.json [--out DIR]
node scripts/play-evidence/index.mjs fun-study STUDY.json [--run ID --step N] [--prediction FILE] [--plan PLAN.json] [--trace SERIES.json ...] [--out DIR]
node scripts/play-evidence/index.mjs fun-study-preview STUDY.json [--run ID --step N] [--out DIR]
node scripts/play-evidence/index.mjs handoff [--fun-lab TRIALS.json ...] [--readability TRACKS.json ...] [--decision-samples SAMPLES.json ...]
  [--intent TEXT] [--action TEXT] [--expect TEXT] [--counterexample TEXT] [--out DIR]`;

async function feedback(dir) {
  const terminal = createInterface({ input: process.stdin, output: process.stderr });
  try {
    const text = await terminal.question('玩家自述，输入即单独保存到本机，回车跳过。\n');
    if (text.trim()) saveJson(join(dir, 'feedback.json'), { source: 'self-report', at: new Date().toISOString(), text });
  } finally { terminal.close(); }
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (!command || command === '--help') return console.log(usage);
  const review = command === 'review' || command === 'retake';
  const options = { out: { type: 'string' } };
  if (review || ['record', 'compare', 'observe'].includes(command)) options.project = { type: 'string' };
  if (command === 'observe') options['before-project'] = { type: 'string' };
  if (review || command === 'compare') options.require = { type: 'string', multiple: true };
  if (command === 'fun-study') {
    options.trace = { type: 'string', multiple: true };
    options.plan = { type: 'string' };
    options.prediction = { type: 'string' };
  }
  if (command === 'fun-study-preview' || command === 'fun-study') {
    options.run = { type: 'string' };
    options.step = { type: 'string' };
  }
  if (command === 'handoff') {
    Object.assign(options, diagnosticOptions);
    for (const key of ['intent', 'action', 'expect', 'counterexample']) options[key] = { type: 'string' };
  }
  if (review) {
    options.allow = { type: 'string', multiple: true };
    options['before-project'] = { type: 'string' };
  }
  if (command === 'record') {
    for (const key of ['game', 'auto', 'scenario', 'seed', 'start', 'seconds', 'viewport', 'dpr', 'page', 'scene', 'bridge']) options[key] = { type: 'string' };
    options.touch = { type: 'boolean' };
    options.feedback = { type: 'boolean' };
  } else if (command === 'blind-motion') {
    for (const key of ['frames', 'start-ms', 'end-ms', 'label']) options[key] = { type: 'string' };
  } else if (command === 'verify-motion') {
    options.facts = { type: 'string' };
    options['run-dir'] = { type: 'string' };
  }
  const { values, positionals } = parseArgs({ args, options, allowPositionals: true });
  if (Object.values(values).includes('') || (values.auto && (values.seconds || values.feedback))) throw new Error(usage);
  if (values.feedback && !process.stdin.isTTY) throw new Error('请在交互终端采集玩家自述');
  const required = validateRequired(values.require);
  const observation = command === 'observe' && await import('./observation.mjs');
  if (observation && (!values.project || !values['before-project'] || positionals.length !== 1 ||
      !Object.hasOwn(observation.recipes, positionals[0]))) throw new Error(usage);
  const recipe = observation && observation.recipes[positionals[0]];
  const scope = projectScope(values.project, recipe?.game ?? values.game, Boolean(observation) || values.bridge === 'observe');
  const out = resolve(values.out ?? join(scope?.root ?? framework, '.local', 'play-evidence'));
  const createDir = prefix => {
    mkdirSync(out, { recursive: true });
    return mkdtempSync(join(out, prefix));
  };
  if (observation) {
    const before = projectScope(values['before-project'], recipe.game, true);
    const result = await observation.observeProjects(createDir('observe-'), recipe, before, scope);
    console.log(JSON.stringify(result));
    if (!result.ok) process.exitCode = 1;
    return;
  }
  // Project measurements, not verified replays or blind reviews. Never load code named by the data.
  let focus;
  if (values.step !== undefined || values.run !== undefined) {
    if (!values.run || !/^\d+$/.test(values.step) || !Number.isSafeInteger(Number(values.step))) throw new Error(usage);
    focus = { runId: values.run, stepSeq: Number(values.step) };
  }
  if (command === 'fun-study-preview') {
    if (positionals.length !== 1) throw new Error(usage);
    const input = readJson(positionals[0]);
    const preview = studyDecisionPreview(input, focus ?? input.plan?.focus);
    if (!values.out) return console.log(JSON.stringify(preview, null, 2));
    const dir = createDir('fun-study-preview-');
    const file = join(dir, 'preview.json');
    saveJson(file, preview);
    return console.log(JSON.stringify({ file }));
  }
  if (command === 'fun-study') {
    if (positionals.length !== 1) throw new Error(usage);
    const { report, markdown: brief } = studyHandoff(positionals[0], { ...values, focus });
    if (!values.out) return console.log(JSON.stringify(report, null, 2));
    const dir = createDir('fun-study-');
    const file = join(dir, 'report.json'), markdown = join(dir, 'handoff.md');
    saveJson(file, report);
    writeFileSync(markdown, brief, { flag: 'wx' });
    return console.log(JSON.stringify({ file, markdown }));
  }
  if (command === 'handoff') {
    if (positionals.length) throw new Error(usage);
    const handoff = diagnosticHandoff(values);
    if (!values.out) return console.log(JSON.stringify(handoff, null, 2));
    const dir = createDir('handoff-');
    const file = join(dir, 'handoff.json'), markdown = join(dir, 'handoff.md');
    saveJson(file, handoff);
    writeFileSync(markdown, handoffMarkdown(handoff), { flag: 'wx' });
    return console.log(JSON.stringify({ file, markdown }));
  }
  if (['readability', 'decision', 'fun-lab'].includes(command)) {
    if (positionals.length !== 1) throw new Error(usage);
    const analyze = command === 'fun-lab' ? (await import('./fun-lab.mjs')).analyzeFunLab
      : command === 'readability' ? (await import('./readability.mjs')).analyzeReadability
      : (await import('./decision.mjs')).analyzeDecision;
    const report = analyze(readJson(positionals[0]));
    if (values.out) {
      const file = join(createDir(`${command}-`), 'report.json');
      saveJson(file, report);
      console.log(JSON.stringify({ file }));
    } else console.log(JSON.stringify(report, null, 2));
    return;
  }
  async function record(opts) {
    if (!opts.auto) console.error('请先取得玩家同意。仅录当前游戏标签页的画面、声音、按键代码和指针输入。');
    const dir = createDir(opts.retakeOf ? 'retake-' : opts.auto ? 'auto-' : 'manual-');
    try {
      const run = await capture(framework, dir, { ...opts, scope });
      if (opts.feedback) await feedback(dir);
      if (scope && run.start && !run.failure && !opts.retakeOf) {
        run.verifiedCheckpoints = reconstruct([run], [scope])[0].verified;
      }
      return { run, dir };
    } catch (error) {
      saveJson(join(dir, 'failure.json'), { status: 'RUN_FAILED', phase: 'capture' });
      console.error(`已保留未完成录制：${dir}`);
      throw error;
    }
  }
  if (command === 'record' && !positionals.length) {
    const { run, dir } = await record(values);
    if (run.status === 'observation-only') {
      console.log(JSON.stringify({ dir, ...run }));
      if (run.errors.length) process.exitCode = 1;
      return;
    }
    console.log(JSON.stringify({ dir, source: run.source, game: run.game, scenario: run.start.sceneId, seed: run.start.seed,
      verifiedCheckpoints: run.verifiedCheckpoints,
      frames: run.frames.length, audio: run.audio, peak: run.timeline.peak, inputs: run.timeline.inputs.length, intent: run.intent,
      actions: run.replay.steps.length - run.start.steps.length, delivery: checkDelivery(run.delivery, scope?.root), warnings: run.warnings }));
    if (run.failure || run.verifiedCheckpoints === false) process.exitCode = 1;
  } else if ((review || command === 'compare') && positionals.length === (command === 'retake' ? 1 : 2)) {
    const before = values['before-project'] ? projectScope(values['before-project'], scope?.game) : scope;
    const dirs = positionals.map(dir => realpathSync(dir));
    if (dirs[0] === dirs[1]) throw new Error('需要两次独立录制');
    const runs = dirs.map(readRun);
    if (command === 'retake') {
      const [baseline] = runs;
      assertProject(baseline, before);
      const settings = baseline.timeline.capture;
      if (baseline.failure || !settings || baseline.source !== 'auto') throw new Error('复拍需要完整的新格式自动录制');
      if (baseline.timeline.shots) throw new Error('这份录制使用项目操作驱动，须从原项目入口复拍');
      const { page, scene, bridge } = settings;
      const { run, dir } = await record({ game: baseline.game, page, scene, bridge, auto: join(dirs[0], 'timeline.json'),
        retakeOf: baseline.checksums['play.webm'], ...(bridge === 'controlled' && { start: join(dirs[0], 'start.json') }) });
      dirs.push(dir);
      runs.push(run);
      if (run.failure) console.error(`已保留失败复拍：${dir}`);
    }
    const report = compareRuns(createDir(review ? 'review-' : 'compare-'), dirs, runs, [before, scope], { review, allowed: values.allow, required });
    console.log(JSON.stringify({ dirs, ...report }));
    if (report.reasons.length) process.exitCode = 1;
  } else if (command === 'blind-motion' && positionals.length === 1) {
    const runDir = realpathSync(positionals[0]);
    const outDir = createDir('blind-motion-');
    const frameCount = values.frames === undefined ? 6 : Number(values.frames);
    const { packet, packetPath, htmlPath } = buildBlindMotionPacket({ runDir, outDir, clipLabel: values.label ?? 'clip',
      frameCount, startMs: values['start-ms'] === undefined ? undefined : Number(values['start-ms']),
      endMs: values['end-ms'] === undefined ? undefined : Number(values['end-ms']) });
    console.log(JSON.stringify({ dir: outDir, packetPath, htmlPath, packetSha256: packet.packetSha256, frameCount: packet.frameCount,
      sampleTimestampsMs: packet.sampleTimestampsMs, warnings: packet.warnings, status: 'uncovered' }));
  } else if (command === 'verify-motion' && (positionals.length === 1 || positionals.length === 2)) {
    if (Boolean(values.facts) !== Boolean(values['run-dir']) || (values.facts && !positionals[1])) {
      throw new Error('事件核对需要 REVIEW_JSON、--facts PRIVATE.json 和 --run-dir 原录制目录。');
    }
    const verdict = loadAndVerifyBlindMotion(resolve(positionals[0]), positionals[1] ? resolve(positionals[1]) : null,
      values.facts && resolve(values.facts), values['run-dir'] && resolve(values['run-dir']));
    console.log(JSON.stringify(verdict, null, 2));
    if (!verdict.ok) process.exitCode = 1;
  } else throw new Error(usage);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 2;
});
