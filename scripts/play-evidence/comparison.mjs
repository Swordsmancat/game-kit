import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { isDeepStrictEqual as equal } from 'node:util';
import { checkPair, saveJson } from './evidence.mjs';
import { compareDelivery } from './delivery.mjs';
import { assertProject, framework } from './project.mjs';
import { render } from './review.mjs';
import { presentationFields } from './tab.mjs';

export function reconstruct(runs, scopes, review = false) {
  const records = runs.map(({ start, replay, timeline }, i) => ({ start, replay, project: scopes[i]?.root,
    apiSha256: timeline.capture?.apiSha256, sdkVersion: timeline.capture?.sdkVersion, historical: review && i === 0 }));
  const worker = spawnSync(process.execPath, [join(import.meta.dirname, 'replay.mjs')], {
    cwd: framework, timeout: 15000, maxBuffer: 16 << 20, encoding: 'utf8',
    input: JSON.stringify({ game: runs[0].game, records }),
  });
  if (worker.error) throw worker.error;
  if (worker.status !== 0) throw new Error(worker.stderr.trim() || '回放验证中断');
  return JSON.parse(worker.stdout);
}

function difference(a, b, project = item => item) {
  let common = 0;
  while (common < a.length && common < b.length && equal(project(a[common]), project(b[common]))) common++;
  const same = common === a.length && common === b.length;
  return { common, same, first: same ? null : common + 1, lengths: [a.length, b.length] };
}

function input({ ms, pointerId, ...event }) {
  return event; // Browser-assigned identifiers and wall time are not instructions.
}

export function validateRequired(required = []) {
  if (!Array.isArray(required) || required.some(field => !presentationFields.includes(field))) {
    throw new Error(`--require 仅支持 ${presentationFields.join(', ')}`);
  }
  return [...new Set(required)];
}

function marks({ script = [], schedule, shots = [] }) {
  const frames = new Map(shots.map(shot => [shot.name, shot.ms]));
  const samples = new Map();
  for (const [i, step] of script.entries()) {
    if (!step.mark) continue;
    if (frames.has(step.mark)) throw new Error('重复的画面节点：' + step.mark);
    const entry = schedule?.[i];
    frames.set(step.mark, entry?.matchedMs);
    samples.set(step.mark, entry);
  }
  return { frames, samples };
}

function observed(settings, field, timing) {
  // Older captures silently substituted the document or browser locale.
  if (field === 'language' && timing?.settingsSource !== 'bridge.snapshot') return null;
  const value = settings?.[field];
  return typeof value === 'boolean' || Number.isFinite(value) || (typeof value === 'string' && value.trim()) ? value : null;
}

function compareConditions(timelines, marks, required) {
  const names = marks.map(({ samples }) => [...samples.keys()]);
  const sameOrder = equal(names[0], names[1]);
  const points = [{ point: 'start', ms: timelines.map(t => t.timing?.startSettingsMs ?? null), settings: timelines.map(t => t.capture?.settings) }];
  for (const name of new Set(names.flat())) {
    const entries = marks.map(({ samples }) => samples.get(name));
    points.push({ point: 'mark', name, ms: entries.map(e => e?.matchedMs ?? null), settings: entries.map(e => e?.settings) });
  }
  points.push({ point: 'end', ms: timelines.map(t => t.timing?.endSettingsMs ?? null), settings: timelines.map(t => t.endSettings) });
  const aligned = sameOrder && names[0].length > 0 && timelines.every(({ durationMs }, side) => points.every(({ ms }, i) =>
    Number.isFinite(ms[side]) && ms[side] >= (points[i - 1]?.ms[side] ?? 0) && ms[side] <= durationMs));

  return presentationFields.map(field => {
    const observations = points.map(({ settings, ...point }) => ({ ...point,
      values: settings.map((state, i) => observed(state, field, timelines[i].timing)) }));
    const changed = [];
    const scope = timelines.map((_, side) => {
      let first, count = 0;
      changed[side] = false;
      for (const { values } of observations) {
        const value = values[side];
        if (value === null) continue;
        first ??= value;
        if (value !== first) changed[side] = true;
        count++;
      }
      if (!count) return 'none';
      if (observations[0].values[side] === null || observations.at(-1).values[side] === null) return 'partial';
      if (count === 2) return 'endpoints';
      return count === names[side].length + 2 ? 'marked' : 'partial';
    });
    const differs = observations.some(({ values: [a, b] }) => a !== null && b !== null && a !== b);
    const status = differs ? 'different' : aligned && scope.every(s => s === 'marked') ? 'same' : 'unknown';
    return { field, required: required.includes(field), status, scope, changed, observations };
  });
}

export function diagnose(a, b, required = []) {
  const left = marks(a.timeline), right = marks(b.timeline);
  const aligned = [...new Set([...left.frames.keys(), ...right.frames.keys()])].map(name =>
    ({ name, ms: [left.frames.get(name) ?? null, right.frames.get(name) ?? null] }));
  const conditions = compareConditions([a.timeline, b.timeline], [left, right], validateRequired(required));
  const checkpoints = difference(a.replay.checkpoints, b.replay.checkpoints);
  const last = checkpoints.common - 1;
  checkpoints.lastCommonStep = a.replay.checkpoints[last]?.stepIndex ?? null;
  checkpoints.firstSteps = [a, b].map(run => run.replay.checkpoints[last + 1]?.stepIndex ?? null);
  const setup = run => {
    const { page, scene, settings, bridge } = run.timeline.capture ?? {};
    return { page, scene, settings, bridge, endSettings: run.timeline.endSettings, device: run.timeline.device };
  };
  const script = difference(a.timeline.script ?? [], b.timeline.script ?? []);
  const inputs = difference(a.timeline.inputs, b.timeline.inputs, input);
  const actions = difference(a.replay.steps, b.replay.steps);
  const facts = [a, b].map(run => {
    const { start, replay, timeline, intent } = run;
    const end = replay.checkpoints.find(cp => cp.stepIndex === replay.steps.length)?.value;
    const fields = Object.keys(timeline.expect?.final ?? {});
    return { game: run.game, scene: start.sceneId, seed: start.seed, gameVersion: start.gameVersion,
      contentVersion: start.contentVersion, configHash: start.configHash, origin: start.origin, prefix: start.steps.length,
      capture: timeline.capture, device: timeline.device, endSettings: timeline.endSettings, retakeOf: timeline.retakeOf,
      intent, final: Object.fromEntries(fields.map(k => [k, end?.[k]])), audio: run.audio };
  });
  const initial = ({ origin, ...start }) => ({ ...start, synthetic: origin === 'synthetic' });
  const sameSetup = Boolean(a.timeline.device && equal(setup(a), setup(b))) && conditions.every(({ required, status, changed }) =>
    status === 'same' || (!required && status === 'unknown' && changed[0] === changed[1]));
  return { sameSetup, sameStart: equal(initial(a.start), initial(b.start)), conditions, script, inputs, actions, checkpoints, facts, aligned };
}

export function compareRuns(dir, dirs, runs, scopes, { review, allowed = [], required = [] }) {
  const [a, b] = runs;
  if (a.game !== b.game) throw new Error('PROJECT_MISMATCH 不同游戏不能对照');
  for (const [i, run] of runs.entries()) {
    assertProject(run, scopes[i]);
    if (run.failure) throw new Error(run.failure);
  }
  if (equal(a.checksums, b.checksums)) throw new Error('同一份录制不能作对照');
  const delivery = review ? compareDelivery(a.delivery, b.delivery, scopes[0]?.root, scopes[1]?.root) : checkPair(a, b, scopes[0]?.root);
  const diagnosis = diagnose(a, b, required);
  const results = reconstruct(runs, scopes, review);
  const reasons = [];
  if (!diagnosis.sameSetup) {
    const fields = diagnosis.conditions.filter(c => c.status === 'different' || (c.required && c.status === 'unknown') || c.changed[0] !== c.changed[1]);
    reasons.push('设备或呈现条件不同或缺失' + fields.map(c => ` ${c.field}=${c.status}`).join(''));
  }
  if (!review && delivery.status !== 'same') reasons.push(`实机资源 ${delivery.status}，仅供历史复查`);
  if (review) {
    if (!diagnosis.sameStart) reasons.push('规则版本、起点或历史不同');
    if (!diagnosis.script.same || !diagnosis.inputs.same || !diagnosis.actions.same) reasons.push('操作脚本、实收手势或规则动作不同');
    if (!diagnosis.checkpoints.same) reasons.push('规则检查点不同');
    if (diagnosis.aligned.some(entry => entry.ms.includes(null))) reasons.push('画面节点不齐');
    if (!a.timeline.capture || !b.timeline.capture || a.timeline.capture.toolSha256 !== b.timeline.capture.toolSha256) reasons.push('工具版本不一致或缺失');
    if (delivery.onlyA.length || delivery.onlyB.length) reasons.push('两侧加载范围不同');
    const extra = delivery.changed.filter(path => !allowed.includes(path));
    if (extra.length) reasons.push(`未声明变更：${extra.join(', ')}`);
    if (delivery.current.some(item => !item.files || item.unresolved || item.missing?.length)) reasons.push('资源未完整核实');
    if (delivery.current[1].current !== 'unchanged') reasons.push('改后资源与当前版本不符');
    if (delivery.current[0].changed?.some(path => !allowed.includes(path))) reasons.push('基线存在未声明的磁盘变化');
  }
  for (const [i, run] of runs.entries()) {
    const result = results[i];
    run.reconstructed = result.finalState ?? result.reason;
    diagnosis.facts[i].verifiedCheckpoints = result.verified;
    const side = i ? 'B' : 'A';
    if (!result.verified) reasons.push(`${side}：${result.reason ?? '缺少已核实的终态检查点'}`);
    if (!run.timeline.inputs.length || !run.timeline.observations.length) reasons.push(`${side}：缺少实收输入或新增规则动作`);
  }
  const status = review ? 'review-only' : reasons.length ? 'unverified' : 'verified';
  const report = { status, reasons, allowed, delivery, ...diagnosis };
  const file = render(dir, dirs, runs, report);
  saveJson(join(dir, 'comparison.json'), report);
  return { file, ...report, warnings: runs.map(run => run.warnings) };
}
