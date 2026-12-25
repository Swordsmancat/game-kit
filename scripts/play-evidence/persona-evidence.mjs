import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, isAbsolute, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { readRun, readJson } from './evidence.mjs';

export const digest = data => createHash('sha256').update(data).digest('hex');
export const conditionKeys = ['build', 'platform', 'scenario', 'model', 'prompt', 'seed'];
const text = value => typeof value === 'string' && value.trim().length > 0;
const deliberate = step => !['move', 'wait'].includes(step.action.kind);

export function mediaHref(root, file) {
  const path = relative(root, file);
  return isAbsolute(path) ? pathToFileURL(file).href : path.split(sep).map(encodeURIComponent).join('/');
}

export function trialDirectory(panelDir, phase = 'shared', round = 1) {
  if (!['blind', 'guided', 'shared'].includes(phase) || !Number.isSafeInteger(round) || round < 1) {
    throw new Error('Expected phase blind/guided/shared and positive round number');
  }
  return phase === 'shared' && round === 1 ? panelDir : join(panelDir, 'trials', `${round}-${phase}`);
}

// The capture ID identifies a piece of evidence. The trajectory ID deliberately ignores
// paths and session names so that copying the same capture cannot create another trial.
export function inspectCapture(attachment, trial) {
  const { playtestRecordPath, runDir } = attachment;
  const { dir, panel, phase, round, personaId } = trial;
  const media = { frames: {}, steps: [], videoSrc: null };
  let recording;
  if (runDir && existsSync(join(runDir, 'manifest.json'))) {
    recording = readRun(runDir);
    if (recording.failure) throw new Error(recording.failure);
    if (panel.conditions && ['build', 'scenario', 'seed'].some(key => {
      const actual = { build: recording.start.gameVersion, scenario: recording.start.sceneId, seed: recording.start.seed }[key];
      return panel.conditions[key] !== 'unknown' && panel.conditions[key] !== String(actual);
    })) throw new Error('RECORDING_CONDITIONS_MISMATCH');
  }
  if (runDir && existsSync(join(runDir, 'play.webm'))) media.videoSrc = mediaHref(dir, join(runDir, 'play.webm'));
  if (!playtestRecordPath) {
    if (!recording || phase !== 'shared') throw new Error('MISSING_SEALED_CAPTURE');
    const id = recording.checksums['play.webm'];
    return { media, recording, sessionId: id, durationMs: recording.timeline.durationMs,
      trajectoryId: id, seal: digest(JSON.stringify(recording.checksums)), stopReason: 'unknown' };
  }
  const record = readJson(playtestRecordPath);
  const { sessionId, frames, steps, metrics, startedAt, finishedAt } = record;
  if (record.source !== 'agent-playtest' || !text(sessionId) || !Array.isArray(steps) ||
      !Array.isArray(frames) || !frames.length || new Set(frames).size !== frames.length ||
      !Number.isFinite(metrics?.durationMs) || metrics.durationMs <= 0 ||
      !(Math.abs(Date.parse(finishedAt) - Date.parse(startedAt) - metrics.durationMs) <= 10)) {
    throw new Error('INVALID_CAPTURE_TIMELINE');
  }
  if (phase !== 'shared' && (record.personaId !== personaId || record.panelId !== panel.panelId ||
      !record.isolated || record.phase !== phase || record.round !== round || !text(record.stopReason) ||
      !isDeepStrictEqual(record.conditions, panel.conditions))) throw new Error('TRIAL_IDENTITY_MISMATCH');
  if (record.conditions && panel.conditions && !isDeepStrictEqual(record.conditions, panel.conditions)) {
    throw new Error('CAPTURE_CONDITIONS_MISMATCH');
  }
  const hashes = new Map();
  for (const name of frames) {
    if (!/^frame-\d+\.png$/.test(name)) throw new Error(`INVALID_FRAME ${name}`);
    const file = join(dirname(playtestRecordPath), name);
    if (!existsSync(file)) throw new Error(`MISSING_FRAME ${name}`);
    const bytes = readFileSync(file);
    if (!bytes.length) throw new Error(`EMPTY_FRAME ${name}`);
    hashes.set(name, digest(bytes));
    media.frames[name] = mediaHref(dir, file);
  }
  const indices = new Map(frames.map((name, i) => [name, i]));
  let previous = 0;
  for (const [i, step] of steps.entries()) {
    const index = indices.get(step.frame);
    if (index === undefined || index <= previous || step.stepIndex !== i + 1 || !text(step.action?.kind) ||
        !Number.isFinite(step.elapsedMs) || step.elapsedMs < (steps[i - 1]?.elapsedMs ?? 0) || step.elapsedMs > metrics.durationMs ||
        hashes.get(step.frame) !== step.frameSha256) throw new Error(`INVALID_STEP_OR_FRAME ${i + 1}`);
    if (step.beforeFrame !== undefined && step.beforeFrame !== frames[index - 1]) throw new Error(`WRONG_BEFORE_FRAME ${i + 1}`);
    media.steps.push({ stepIndex: i + 1, elapsedMs: step.elapsedMs, action: step.action,
      before: frames[index - 1], frame: step.frame, after: frames[index + 1] });
    previous = index;
  }
  const trajectoryId = digest(JSON.stringify([...hashes.values()]));
  // An independently attached video and a frame trace have no proven common clock.
  // Only a capture that explicitly identifies the sealed video can use timestamps.
  if (!recording || record.videoSha256 !== recording.checksums['play.webm']) {
    recording = undefined;
    media.videoSrc = null;
  }
  return { record, media, sessionId, durationMs: metrics.durationMs, trajectoryId,
    seal: digest(JSON.stringify([record, trajectoryId, recording?.checksums])), recording,
    stopReason: phase === 'shared' ? 'unknown' : record.stopReason };
}

export function describeRun(capture, trial) {
  const { record, durationMs, sessionId, trajectoryId, stopReason } = capture;
  const { phase, round, personaId } = trial;
  const steps = record?.steps ?? [];
  const decisions = steps.filter(deliberate).map(({ stepIndex, elapsedMs, frame, action, stage, target, expectation, observation, matchedExpectation }) =>
    ({ stepIndex, elapsedMs, frame, action, stage, target, expectation, observation, matchedExpectation }));
  return { personaId, sessionId, trajectoryId, phase, round, durationMs, stopReason,
    startedAt: record?.startedAt, finishedAt: record?.finishedAt, viewport: record?.viewport,
    samples: record?.samples, runtime: record?.runtime, concurrency: record?.concurrency, workbench: record?.workbench,
    waitsMs: record ? steps.reduce((ms, s) => ms + (s.action.kind === 'wait' ? s.action.ms : 0), 0) : null,
    budget: record?.budget, guideDigest: record?.guideDigest, stopDetail: record?.stopDetail,
    controllerDigest: record?.controllerDigest, channel: record?.channel, browserVersion: record?.browserVersion,
    captureError: record?.captureError,
    profileDigest: record?.behavior && digest(JSON.stringify([record.primaryMotivations, record.behavior])),
    independent: phase !== 'shared' && decisions.length > 0 && stopReason !== 'interrupted' && !record.captureError,
    stages: [...new Set(steps.map(s => s.stage).filter(Boolean))], actions: decisions.length,
    waits: steps.filter(s => s.action.kind === 'wait').length,
    moves: steps.filter(s => s.action.kind === 'move').length, decisions };
}

function checkReference(ref, capture, fork) {
  const { record, media, sessionId, recording, durationMs } = capture;
  if (!ref || !text(ref.ref) || ref.sessionId !== sessionId) return 'WRONG_EVIDENCE_SESSION';
  const step = record?.steps[ref.stepIndex - 1];
  if (ref.stepIndex !== undefined && (!Number.isInteger(ref.stepIndex) || !step)) return 'INVALID_EVIDENCE_STEP';
  switch (ref.kind) {
    case 'frame':
      if (!Object.hasOwn(media.frames, ref.ref)) return 'MISSING_FRAME';
      if (step && step.frame !== ref.ref) return 'STEP_FRAME_MISMATCH';
      return;
    case 'step':
      if (!step || ref.ref !== `step:${step.stepIndex}`) return 'INVALID_EVIDENCE_STEP';
      return;
    case 'metric':
      if (ref.ref === 'fork' && fork) return;
      if (!record || !Object.hasOwn(record.metrics, ref.ref) || !Number.isFinite(record.metrics[ref.ref])) return 'UNKNOWN_METRIC';
      return;
    case 'replay':
      if (!recording || ref.ref !== recording.checksums['replay.json']) return 'WRONG_REPLAY';
      return;
    case 'timestamp':
    case 'audio-envelope': {
      const match = /^t:(\d+)ms$/.exec(ref.ref);
      if (!recording || !match || +match[1] > Math.min(durationMs, recording.timeline.durationMs)) return 'UNVERIFIED_TIMESTAMP';
      if (ref.kind === 'audio-envelope' && recording.audio !== 'signal') return 'MISSING_AUDIO_SIGNAL';
      return;
    }
    case 'blind-motion':
      if (!step || ref.ref !== `${media.steps[step.stepIndex - 1].before}..${step.frame}`) return 'INVALID_MOTION_PAIR';
      return;
    default: return 'UNKNOWN_EVIDENCE_KIND';
  }
}

export function reviewSession(trial, capture) {
  return trial.phase === 'shared'
    ? `${trial.panel.panelId}-${trial.personaId}-${trial.round}` : capture.sessionId;
}

// Do not let the self-reported flags in a review upgrade the provenance of a recording.
export function auditReview(review, capture, trial, fork, personas) {
  const { personaId, panel, phase, round } = trial;
  const issues = [];
  const error = (code, message, domain) => issues.push({ code, severity: 'error', personaId, domain, message });
  if (review.evidenceSource !== 'synthetic-persona') error('WRONG_SOURCE', '真人记录须通过单独封存的预测对照收集');
  if (review.panelId !== panel.panelId || review.phase !== phase || review.round !== round ||
      review.sessionId !== reviewSession(trial, capture) || review.captureSessionId !== capture.sessionId ||
      review.captureSeal !== capture.seal) error('WRONG_SESSION', '评语与本批次、阶段或封存采集不匹配');
  if (!Number.isFinite(review.playDurationSec) || Math.abs(review.playDurationSec * 1000 - capture.durationMs) > 1) {
    error('DURATION_MISMATCH', `记录 ${capture.durationMs} ms，填报 ${review.playDurationSec} s`);
  }
  const stopped = capture.stopReason === 'voluntary';
  if (review.completed !== !stopped || Boolean(review.quitPoint) !== stopped) error('UNOBSERVED_QUIT', '没有对应的自主停止记录，不能推断弃玩');
  if (review.quitPoint) {
    const problem = checkReference(review.quitPoint.evidence, capture);
    if (problem || Math.abs(review.quitPoint.atSec * 1000 - capture.durationMs) > 1 ||
        review.quitPoint.reason !== capture.record?.stopDetail || review.quitPoint.evidence?.ref !== capture.record?.frames.at(-1)) {
      error('QUIT_EVIDENCE_MISMATCH', '停止时刻、原因或末帧与采集不符');
    }
  }
  if (!personas.EVALUATION_DOMAIN_IDS.some(id => typeof review.domains?.[id]?.score === 'number')) {
    error('NO_RATED_DOMAIN', '没有可计分的系统，不能填写推荐结论');
  }
  for (const id of personas.EVALUATION_DOMAIN_IDS) {
    const entry = review.domains?.[id];
    if (!entry) continue;
    if (entry.score === 'not-applicable' && !Object.hasOwn(panel.notApplicable ?? {}, id)) {
      error('UNDECLARED_NA', '未看到系统应填未覆盖，项目未排除此项', id);
    }
    if (panel.notApplicable?.[id] && entry.score !== 'not-applicable') error('SCOPE_CONFLICT', '与项目已锁定的适用项冲突', id);
    const refs = Array.isArray(entry.evidence) ? entry.evidence : [];
    const actions = refs.filter(ref => ['frame', 'step', 'blind-motion'].includes(ref?.kind))
      .map(ref => capture.record?.steps[ref.stepIndex - 1]).filter(step => step && deliberate(step));
    const hasAction = actions.length > 0;
    for (const ref of refs) {
      const problem = checkReference(ref, capture, fork);
      if (problem) error(problem, `${id} 引用无法核对 ${ref?.ref ?? ''}`, id);
    }
    if (typeof entry.score !== 'number') {
      if (entry.reach === 'verified' || (entry.reach === 'operated' && !hasAction) ||
          (entry.reach === 'observed' && !refs.length) || (entry.score === 'not-applicable' && entry.reach && entry.reach !== 'unreached')) {
        error('UNVERIFIED_REACH', '缺证时不能声明已核实后果，观察和操作须有对应引用', id);
      }
      continue;
    }
    if (!text(entry.fact) || !text(entry.summary) || !['observed', 'operated', 'verified'].includes(entry.reach)) {
      error('MISSING_OBSERVATION', '请分开记录实际发生的事实、体验判断与证据层级', id);
    }
    if (entry.reach === 'operated' && !hasAction) error('NO_TARGET_ACTION', '操作级评语须引用具体主动输入', id);
    if (id === 'balance-economy') {
      const purchased = actions.some(step => step.stage === 'choice' && text(step.target) && text(step.expectation) &&
        text(step.observation) && step.matchedExpectation === true);
      if (!fork || entry.reach !== 'verified' || !purchased || !refs.some(e => e?.kind === 'metric' && e.ref === 'fork') ||
          entry.forkDigest !== fork.sha256 || !fork.choices.includes(entry.choice)) {
        error('UNVERIFIED_OUTCOME', '经济评分需要观察到成交的选择操作和同条件分叉，只有标价时可评界面并将经济留空', id);
      }
    } else if (entry.reach === 'verified' && !actions.some(step => text(step.expectation) && text(step.observation) &&
        typeof step.matchedExpectation === 'boolean')) {
      error('UNVERIFIED_OUTCOME', '核实后果须记录同一操作的预期、观察及是否吻合', id);
    }
    if (entry.score === 1 && (!hasAction || entry.reach === 'observed')) error('UNVERIFIED_BLOCKER', '阻断判断缺少对应操作', id);
  }
  const profile = personas.getPersonaProfile(personaId);
  for (const trigger of Array.isArray(review.vetoTriggered) ? review.vetoTriggered : []) {
    const domain = profile.vetoTriggers.find(t => t.id === trigger)?.domain;
    const check = review.vetoChecks?.[trigger];
    if (!domain || !text(check?.counterexample) || !text(check?.reason) || check?.confirmed !== true ||
        review.domains?.[domain]?.reach === 'observed' ||
        checkReference(check?.evidence, capture) || !check.evidence.stepIndex ||
        !deliberate(capture.record.steps[check.evidence.stepIndex - 1]) ||
        !['frame', 'step', 'blind-motion'].includes(check.evidence.kind)) {
      error('VETO_NEEDS_RECHECK', `否决 ${trigger} 缺少对应操作和反例复核`, domain);
    }
  }
  return issues;
}
