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

export function checkPair(a, b) {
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
  return compareDelivery(a.delivery, b.delivery);
}

function recordingFailure({ source, errors, timeline, delivery }) {
  if (errors.length) return 'RUN_FAILED 录制期间发生页面异常或操作失败';
  const { script, schedule, durationMs } = timeline;
  if (source !== 'auto' || (!delivery && schedule === undefined)) return;
  if (!script.length || !Array.isArray(schedule) || schedule.length !== script.length || schedule.some((entry, i) =>
    !entry || entry.step !== i + 1 || entry.error !== undefined || !Number.isFinite(entry.startedMs) ||
    !Number.isFinite(entry.armedMs) || !Number.isFinite(entry.finishedMs) || entry.startedMs < (schedule[i - 1]?.finishedMs ?? 0) ||
    entry.armedMs < entry.startedMs || entry.finishedMs < entry.armedMs || entry.finishedMs > durationMs)) {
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
  if (run.failure) warnings.push(run.failure);
  if (!run.delivery?.resources.length || run.delivery.unresolved) warnings.push('实机资源未完整核实');
  if (audio !== 'signal') warnings.push(`录音 ${audio}`);
  if (!run.timeline.inputs.length) warnings.push('未记录到输入');
  if (!run.timeline.observations.length) warnings.push('没有新增规则动作');
  return { ...run, warnings, audio, checksums: hashes };
}
