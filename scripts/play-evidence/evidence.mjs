import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { indexWebm } from './webm.mjs';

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
  saveJson(join(dir, 'manifest.json'), { ...metadata, checksums, audio, warnings });
  return run;
}

function inspectFiles(dir, metadata) {
  const { format, game, source, recordedAt, checksums, errors } = metadata;
  if (format !== 1 || !/^[a-z0-9][a-z0-9-]*$/.test(game)) throw new Error('不支持的证据版本或游戏目录');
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
  const audio = audioStatus(run.audioPackets, run.timeline.peak);
  const warnings = [...errors];
  if (audio !== 'signal') warnings.push(`录音 ${audio}`);
  if (!run.timeline.inputs.length) warnings.push('未记录到输入');
  if (!run.timeline.observations.length) warnings.push('没有新增规则动作');
  return { ...run, warnings, audio, checksums: hashes };
}
