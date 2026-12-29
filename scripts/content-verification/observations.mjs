import assert from 'node:assert/strict';
import { difference } from '../play-evidence/difference.mjs';
import { Unverified } from './runtime.mjs';

function key({ route, stage }) {
  if (typeof route !== 'string' || !route || typeof stage !== 'string' || !stage) {
    throw new Unverified('检查点需要路线和阶段');
  }
  return JSON.stringify([route, stage]);
}

// Local to one handler invocation. A matching label or a successful prerequisite
// cannot discharge a checkpoint on another route, stage or run.
export function trackObservations(id, group, required, samples, progress) {
  const points = new Map();
  if (required !== undefined) {
    if (!Array.isArray(required) || !required.length) throw new Unverified(`${id} 未指定必要检查点`);
    for (const point of required) {
      const token = key(point);
      if (points.has(token)) throw new Unverified(`${id} 重复检查点 ${token}`);
      points.set(token, { route: point.route, stage: point.stage, status: 'unverified' });
    }
    group.checkpoints = [...points.values()];
  }
  const positions = new Map();
  let lastPassed;
  const persist = () => progress({ id, lastPassed, checkpoints: group.checkpoints, diagnosis: group.diagnosis });
  if (required) persist();
  return {
    observe(label, actual, expected, checkpoint) {
      const point = checkpoint && points.get(key(checkpoint));
      try { assert.deepEqual(actual, expected, label); }
      catch (error) {
        if (point) point.status = 'failed';
        group.diagnosis ??= { kind: 'observation', label, lastPassed, sample: samples.length };
        persist();
        throw error;
      }
      if (!point) return;
      point.status = 'passed';
      point.sample = samples.length;
      lastPassed = { route: point.route, stage: point.stage };
      persist();
    },
    compareInputs(point, expected, actual) {
      const token = key(point);
      if (!Array.isArray(expected) || !Array.isArray(actual) || !expected.length) {
        throw new Unverified(`${id} ${token} 缺少可比输入`);
      }
      const { route, stage } = point;
      const prior = positions.get(route);
      const offset = prior?.count ?? 0;
      const match = difference(expected, actual);
      samples.push({ route, stage, offset, inputs: actual, first: match.first });
      if (!match.same) {
        const at = match.common;
        const last = at ? actual[at - 1] : prior?.last;
        group.diagnosis = { kind: 'input', route, stage, lastPassed,
          lastMatch: last ? { position: offset + at, value: last } : null,
          firstDifference: { position: offset + at + 1, expected: expected[at] ?? null, actual: actual[at] ?? null },
          lengths: match.lengths };
        persist();
        throw new Error(`${id} ${route} / ${stage} 第 ${offset + at + 1} 次输入出现偏差`);
      }
      positions.set(route, { count: offset + actual.length, last: actual.at(-1) });
    },
    complete() {
      const missing = group.checkpoints?.filter(point => point.status !== 'passed');
      if (missing?.length) throw new Unverified(`${id} 缺少必要观测 ${missing.map(key).join('、')}`);
    },
  };
}
