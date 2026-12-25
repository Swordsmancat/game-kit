import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { indexWebm } from './webm.mjs';
import { compareDelivery, summarizeDelivery } from './delivery.mjs';

const files = ['start.json', 'replay.json', 'timeline.json', 'play.webm'];
const hash = data => createHash('sha256').update(data).digest('hex');
export const readJson = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
export const saveJson = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });

export function audioStatus(audioPackets, peak) {
  if (!audioPackets) return 'missing';
  if (!Number.isFinite(peak)) return 'unverified';
  return peak > 0.0001 ? 'signal' : 'near-silent';
}

export function checkPair(a, b, root) {
  if (a.game !== b.game || a.start.gameVersion !== b.start.gameVersion || a.start.contentVersion !== b.start.contentVersion) {
    throw new Error('VERSION_MISMATCH 游戏或内容版本不同');
  }
  // A scene restored through replay changes provenance without changing the start.
  const comparable = start => ({ ...start, origin: start.origin === 'synthetic' ? 'synthetic' : 'regular' });
  if (!isDeepStrictEqual(comparable(a.start), comparable(b.start))) {
    throw new Error('START_MISMATCH 场景、种子、初始状态、规则参数或起点历史不同');
  }
  if (a.failure || b.failure) throw new Error(a.failure || b.failure);
  if (a.checksums && isDeepStrictEqual(a.checksums, b.checksums)) throw new Error('同一份录制不能作对照');
  // Presentation deltas are reported by diagnose. Every capture identity field must still match.
  const setup = run => {
    const capture = run.timeline?.capture;
    if (!capture) return capture;
    const { settings, ...identity } = capture;
    return identity;
  };
  if (!isDeepStrictEqual(setup(a), setup(b))) throw new Error('CAPTURE_MISMATCH 录制项目、工具、运行版本或场景设置不同');
  return compareDelivery(a.delivery, b.delivery, root);
}

// A gesture can commit zero or many actions. Check physical receipts separately
// from the project's optional assertions on the committed suffix and final checkpoint.
function receipt(step, events) {
  const has = type => events.some(e => e.type === type);
  if (step.mark || step.reset) return true;
  if (step.click) return events.some(e => e.type === 'click' && e.target === step.click);
  if (step.move) return events.some(e => e.type === 'pointermove' && Math.abs(e.x - step.move.x) < 1 && Math.abs(e.y - step.move.y) < 1);
  if (step.mouseDown || step.mouseUp) return events.some(e => e.type === (step.mouseDown ? 'pointerdown' : 'pointerup') &&
    e.button === ['left', 'middle', 'right'].indexOf(step.mouseDown ?? step.mouseUp));
  if (step.press) return has('keydown') && has('keyup');
  if (step.down || step.up) return has(step.down ? 'keydown' : 'keyup');
  if (step.focus || step.blur) return events.some(e => e.window && e.type === (step.focus ? 'focus' : 'blur'));
  const type = step.touchStart ? 'pointerdown' : step.touchMove ? 'pointermove' : step.touchCancel ? 'pointercancel' : 'pointerup';
  return events.some(e => e.pointerType === 'touch' && e.type === type);
}

export function checkIntent({ timeline, replay, start }) {
  const { script, inputs, expect } = timeline;
  const missingInputs = [];
  if (script) {
    const received = new Map();
    for (const event of inputs) {
      if (!event.step) continue;
      if (!received.has(event.step)) received.set(event.step, []);
      received.get(event.step).push(event);
    }
    for (const [i, step] of script.entries()) {
      const mark = step.mark && !Number.isFinite(timeline.schedule?.[i]?.matchedMs);
      if (mark || !receipt(step, received.get(i + 1) ?? [])) missingInputs.push(i + 1);
    }
  }
  const result = { missingInputs, actions: replay.steps.length - start.steps.length, outcome: 'undeclared' };
  if (expect === undefined) return result;
  const { actions, final } = expect ?? {};
  if ((!actions && !final) || Object.keys(expect).some(k => !['actions', 'final'].includes(k)) ||
      (actions !== undefined && !Array.isArray(actions)) ||
      (final !== undefined && (!final || typeof final !== 'object' || Array.isArray(final) || !Object.keys(final).length))) {
    throw new Error('expect 需要 actions 数组或 final 检查点字段');
  }
  if (actions) {
    let i = 0;
    while (i < actions.length && i < result.actions) {
      const actual = replay.steps[start.steps.length + i].input;
      const matches = typeof actions[i] === 'string' ? actions[i] === actual.kind : isDeepStrictEqual(actions[i], actual);
      if (!matches) break;
      i++;
    }
    if (i !== actions.length || i !== result.actions) result.firstWrongAction = start.steps.length + i + 1;
  }
  const last = replay.checkpoints.find(cp => cp.stepIndex === replay.steps.length)?.value;
  result.wrongFields = Object.keys(final ?? {}).filter(key => !isDeepStrictEqual(last?.[key], final[key]));
  result.outcome = result.firstWrongAction || result.wrongFields.length ? 'mismatch' : 'matched';
  return result;
}

function recordingFailure({ source, errors, timeline, delivery }) {
  if (errors.length) return 'RUN_FAILED 录制期间发生页面异常或操作失败';
  const { script, schedule, durationMs } = timeline;
  if (source !== 'auto' || (!delivery && schedule === undefined)) return;
  if (!script.length || !Array.isArray(schedule) || schedule.length !== script.length || schedule.some((entry, i) =>
    !entry || entry.step !== i + 1 || entry.error !== undefined || !Number.isFinite(entry.startedMs) ||
    !Number.isFinite(entry.armedMs) || !Number.isFinite(entry.finishedMs) || entry.startedMs < (schedule[i - 1]?.finishedMs ?? 0) ||
    entry.armedMs < entry.startedMs || entry.finishedMs < entry.armedMs || entry.finishedMs > durationMs ||
    (script[i].mark && !(entry.matchedMs >= entry.startedMs && entry.matchedMs <= entry.armedMs)))) {
    return 'RUN_INCOMPLETE 自动操作未完整执行';
  }
}

function inspect({ start, replay, timeline, source }) {
  if (!['manual', 'auto'].includes(source) || (source === 'auto') !== Array.isArray(timeline.script)) {
    throw new Error('来源与操作脚本不符');
  }
  if (!start.configHash || !start.gameVersion || !start.contentVersion) throw new Error('缺失起点版本或参数哈希');
  for (const key of ['gameVersion', 'contentVersion', 'seed', 'sceneId', 'initialOverrides', 'initialState']) {
    if (!isDeepStrictEqual(start[key], replay[key])) throw new Error(`VERSION_MISMATCH 起点与回放不符 ${key}`);
  }
  const prefix = start.steps.length;
  if (!isDeepStrictEqual(start.steps, replay.steps.slice(0, prefix))) throw new Error('回放缺失起点历史');
  const { durationMs, inputs, observations } = timeline;
  if (!Number.isFinite(durationMs) || durationMs <= 0) throw new Error('缺失录制时长');
  for (const list of [inputs, observations]) {
    if (!Array.isArray(list) || list.some(({ ms }, i) => !Number.isFinite(ms) || ms < (list[i - 1]?.ms ?? 0) || ms > durationMs)) {
      throw new Error('缺失时间线或时间戳越界');
    }
  }
  let step = prefix;
  for (const { throughStep } of observations) {
    if (!Number.isInteger(throughStep) || throughStep <= step) throw new Error('规则动作索引异常');
    step = throughStep;
  }
  if (step !== replay.steps.length) throw new Error('时间线未覆盖回放动作');
}

export function readRun(dir) {
  const metadata = readJson(join(dir, 'manifest.json'));
  if (!metadata.checksums) throw new Error('缺失证据校验值');
  return inspectFiles(dir, metadata);
}

export function sealRun(dir, metadata) {
  const run = inspectFiles(dir, metadata);
  const { checksums, audio, warnings } = run;
  const delivery = run.delivery && summarizeDelivery(run.delivery);
  saveJson(join(dir, 'manifest.json'), { ...metadata, checksums, audio, warnings, delivery });
  return run;
}

function inspectFiles(dir, metadata) {
  const { format, game, source, recordedAt, checksums, errors } = metadata;
  if (![1, 2].includes(format) || !/^[a-z0-9][a-z0-9-]*$/.test(game)) throw new Error('不支持的证据版本或游戏目录');
  if (!Array.isArray(errors)) throw new Error('缺失录制错误记录');
  const run = { game, source, recordedAt, errors };
  const hashes = {};
  for (const file of files) {
    const data = readFileSync(join(dir, file));
    hashes[file] = hash(data);
    if (checksums && checksums[file] !== hashes[file]) throw new Error(`证据已改动或损坏 ${file}`);
    if (file === 'play.webm') Object.assign(run, indexWebm(data));
    else run[file.slice(0, -5)] = JSON.parse(data.toString('utf8'));
  }
  inspect(run);
  const seen = new Set();
  for (const { name, ms, sha256 } of run.timeline.shots ?? []) {
    if (!/^[\w-]+$/.test(name) || seen.has(name) || !Number.isFinite(ms) || ms < 0 || ms > run.timeline.durationMs ||
        hash(readFileSync(join(dir, name + '.png'))) !== sha256) throw new Error('命名截图缺失、损坏或时间异常');
    seen.add(name);
  }
  if (format === 2) {
    run.delivery = run.timeline.delivery;
    if (!run.delivery || !isDeepStrictEqual(run.timeline.errors, errors) ||
        (checksums && !isDeepStrictEqual(metadata.delivery, summarizeDelivery(run.delivery)))) {
      throw new Error('实机资源或运行错误与时间线不符');
    }
  }
  const audio = audioStatus(run.audioPackets, run.timeline.peak);
  const warnings = [...errors];
  run.failure = recordingFailure(run);
  if (run.timeline.capture || run.timeline.expect !== undefined) {
    run.intent = checkIntent(run);
    if (!run.failure && run.intent.missingInputs.length) run.failure = `RUN_INCOMPLETE 缺失或误投手势 #${run.intent.missingInputs.join(',')}`;
    if (!run.failure && run.intent.outcome === 'mismatch') run.failure = `OUTCOME_MISMATCH 动作或终态不符 ${JSON.stringify(run.intent)}`;
  }
  if (run.failure) warnings.push(run.failure);
  if (!run.delivery?.resources.length || run.delivery.unresolved) warnings.push('实机资源未完整核实');
  if (audio !== 'signal') warnings.push(`录音 ${audio}`);
  if (!run.timeline.inputs.length) warnings.push('未记录到输入');
  if (!run.timeline.observations.length) warnings.push('没有新增规则动作');
  return { ...run, warnings, audio, checksums: hashes };
}
