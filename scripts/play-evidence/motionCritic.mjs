import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readJson, readRun, saveJson } from './evidence.mjs';

export const BANNED_LEAKAGE_KEYS = new Set([
  'sourceCode',
  'designDoc',
  'mechanicIntent',
  'ruleNames',
  'actionLabels',
  'gameTitle',
  'expectedBehavior',
  'internalRules',
  'replaySteps',
  'facts',
  'events',
  'groundTruth',
  'aliases',
]);

export const BLIND_MOTION_QUESTIONS = [
  {
    id: 'whatHappened',
    prompt: '仅凭画面和声音，描述发生了什么（谁对谁做了什么、场上什么发生了变化）。',
    type: 'text',
  },
  {
    id: 'playerCauseVisible',
    prompt: '你能看出刚才的操作具体引起了画面中的哪一项变化吗？',
    options: ['yes', 'partial', 'no'],
  },
  {
    id: 'mysterySymbols',
    prompt: '画面中是否出现让你看不懂含义的图标、连线、数字或符号？',
    options: ['none', 'minor', 'blocking'],
  },
  {
    id: 'motionClarity',
    prompt: '实体动作、受击与状态切换是否连贯清晰（无僵硬、穿模或不知何时消失）？',
    options: ['pass', 'warn', 'fail'],
  },
  {
    id: 'audioAlignment',
    prompt: '可选：如有声音，声效是否与画面关键事件同步？',
    options: ['yes', 'partial', 'no', 'muted'],
  },
];

const VALID_CAUSE = new Set(['yes', 'partial', 'no']);
const VALID_MYSTERY = new Set(['none', 'minor', 'blocking']);
const VALID_CLARITY = new Set(['pass', 'warn', 'fail']);
const VALID_AUDIO_ALIGN = new Set(['yes', 'partial', 'no', 'muted']);

function sha256(data) {
  return createHash('sha256').update(data).digest('hex');
}

function leakageKey(obj) {
  if (!obj || typeof obj !== 'object') return;
  for (const key of Object.keys(obj)) {
    if (BANNED_LEAKAGE_KEYS.has(key)) return key;
    const nested = leakageKey(obj[key]);
    if (nested) return nested;
  }
}

function assertNoLeakage(obj, context) {
  const key = leakageKey(obj);
  if (key) throw new Error(`ISOLATION_LEAKAGE ${context} 含禁传内部设计/源码字段: ${key}`);
}

// 封样清单同时绑定起点版本、回放、时间线和原片，盲包只带摘要。
function runDigest(runDir) {
  return sha256(readFileSync(join(runDir, 'manifest.json')));
}

function classifyNeutralInput(input) {
  const type = String(input.type ?? '');
  if (type === 'pointerdown' || type === 'mousedown') return 'pointer-down';
  if (type === 'pointerup' || type === 'mouseup') return 'pointer-up';
  if (type === 'click') return 'click';
  if (type === 'keydown') return 'key-down';
  if (type === 'keyup') return 'key-up';
  if (type === 'touchstart') return 'touch-start';
  if (type === 'touchend') return 'touch-end';
  if (type === 'touchcancel') return 'touch-cancel';
  return null;
}

function sampleFrameTimestamps(frames, startMs, endMs, count) {
  const inWindow = frames.filter(ms => ms >= startMs && ms <= endMs);
  const pool = inWindow.length ? inWindow : frames;
  if (!pool.length) return { timestamps: [], lowFrameDensity: true };
  if (count === 1) return { timestamps: [pool[0]], lowFrameDensity: true };

  const effectiveStart = Math.max(startMs, pool[0]);
  const effectiveEnd = Math.min(endMs, pool[pool.length - 1]);
  const span = Math.max(0, effectiveEnd - effectiveStart);
  const targets = [];
  for (let i = 0; i < count; i++) {
    targets.push(Math.round(effectiveStart + (span * i) / (count - 1)));
  }

  const usedIndices = new Set();
  const chosen = targets.map(target => {
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let idx = 0; idx < pool.length; idx++) {
      if (pool.length >= count && usedIndices.has(idx)) continue;
      const dist = Math.abs(pool[idx] - target);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    }
    if (bestIdx < 0) bestIdx = 0;
    usedIndices.add(bestIdx);
    return pool[bestIdx];
  }).sort((a, b) => a - b);

  const uniqueCount = new Set(chosen).size;
  return { timestamps: chosen, lowFrameDensity: uniqueCount < Math.min(count, 4) };
}

function summarizeAudioBursts(audioPeaks, startMs, endMs) {
  if (!Array.isArray(audioPeaks) || !audioPeaks.length) return [];
  const bursts = [];
  for (let i = 0; i < audioPeaks.length; i++) {
    const ms = i * 20;
    const peak = audioPeaks[i];
    if (ms < startMs || ms > endMs) continue;
    if (typeof peak === 'number' && peak >= 0.05) {
      const prev = bursts[bursts.length - 1];
      if (prev && ms - prev.endMs <= 60) {
        prev.endMs = ms;
        if (peak > prev.peak) {
          prev.peak = Number(peak.toFixed(4));
          prev.peakMs = ms;
        }
      } else {
        bursts.push({ startMs: ms, endMs: ms, peakMs: ms, peak: Number(peak.toFixed(4)) });
      }
    }
  }
  return bursts;
}

function relativeMediaHref(outDir, mediaPath) {
  const rel = relative(outDir, mediaPath);
  return isAbsolute(rel) ? pathToFileURL(mediaPath).href : rel.split(sep).map(encodeURIComponent).join('/');
}

/**
 * Build a strictly isolated blind motion-strip packet from a verified play-evidence run.
 * Never includes game ID, design docs, source code, rule action names, or DOM test IDs.
 */
export function buildBlindMotionPacket(options) {
  assertNoLeakage(options, 'options');
  const { runDir, outDir, clipLabel = 'clip', frameCount = 6, startMs, endMs, frameImages } = options;
  if (!Number.isInteger(frameCount) || frameCount < 6 || frameCount > 8) {
    throw new Error('frameCount 必须为 6 至 8 的整数');
  }
  if (!runDir || !outDir) throw new Error('必须提供 runDir 与 outDir');

  const run = readRun(runDir);
  if (run.failure) throw new Error(run.failure);
  const durationMs = run.timeline.durationMs;
  const winStart = startMs === undefined ? 0 : Number(startMs);
  const winEnd = endMs === undefined ? durationMs : Number(endMs);
  if (!Number.isFinite(winStart) || !Number.isFinite(winEnd) || winStart < 0 || winEnd <= winStart || winEnd > durationMs) {
    throw new Error(`无效的裁剪时间窗 [${winStart}, ${winEnd}] (总长 ${durationMs}ms)`);
  }

  const { timestamps, lowFrameDensity } = sampleFrameTimestamps(run.frames, winStart, winEnd, frameCount);
  const viewport = run.timeline.device?.viewport ?? null;
  const neutralInputs = [];
  for (const input of run.timeline.inputs) {
    if (input.ms < winStart || input.ms > winEnd) continue;
    const kind = classifyNeutralInput(input);
    if (!kind) continue;
    const entry = { ms: input.ms, kind };
    if (viewport && typeof input.x === 'number' && typeof input.y === 'number' && viewport.width > 0 && viewport.height > 0) {
      entry.normX = Number((input.x / viewport.width).toFixed(3));
      entry.normY = Number((input.y / viewport.height).toFixed(3));
    }
    neutralInputs.push(entry);
  }

  const audioPeaks = Array.isArray(run.timeline.audioPeaks) ? run.timeline.audioPeaks : [];
  const startBucket = Math.floor(winStart / 20);
  const endBucket = Math.min(audioPeaks.length, Math.ceil(winEnd / 20) + 1);
  const windowPeaks = audioPeaks.slice(startBucket, endBucket).map(p => Number(Number(p).toFixed(4)));
  const bursts = summarizeAudioBursts(audioPeaks, winStart, winEnd);

  let frameImageHashes = [];
  if (frameImages !== undefined) {
    if (!Array.isArray(frameImages) || frameImages.length !== frameCount) {
      throw new Error(`frameImages 必须包含恰好 ${frameCount} 张帧图`);
    }
    frameImageHashes = frameImages.map(imagePath => {
      if (!existsSync(imagePath)) throw new Error(`帧图不存在: ${imagePath}`);
      return sha256(readFileSync(imagePath));
    });
  }

  const warnings = [];
  if (lowFrameDensity) warnings.push('LOW_FRAME_DENSITY');
  if (run.audio !== 'signal') warnings.push(`AUDIO_${run.audio.toUpperCase().replaceAll('-', '_')}`);
  if (!neutralInputs.length) warnings.push('NO_NEUTRAL_INPUTS_IN_WINDOW');

  const payload = {
    format: 1,
    isolated: true,
    clipLabel: String(clipLabel).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'clip',
    durationMs,
    windowMs: { start: winStart, end: winEnd },
    frameCount,
    sampleTimestampsMs: timestamps,
    sourceWebmSha256: run.checksums['play.webm'],
    sourceRunSha256: runDigest(runDir),
    frameImageHashes,
    audio: {
      status: run.audio,
      peak: run.timeline.peak ?? null,
      windowStartBucketMs: startBucket * 20,
      peaks20ms: windowPeaks,
      bursts,
    },
    neutralInputs,
    warnings,
    questions: BLIND_MOTION_QUESTIONS,
  };

  const packetSha256 = sha256(JSON.stringify(payload));
  const packet = { ...payload, packetSha256 };

  mkdirSync(outDir, { recursive: true });
  const packetPath = join(outDir, 'blind-motion-packet.json');
  saveJson(packetPath, packet);

  const webmPath = join(runDir, 'play.webm');
  const htmlTemplate = readFileSync(join(import.meta.dirname, 'motion-strip.html'), 'utf8');
  const viewerData = {
    packetSha256,
    clipLabel: packet.clipLabel,
    windowMs: packet.windowMs,
    sampleTimestampsMs: packet.sampleTimestampsMs,
    audio: packet.audio,
    neutralInputs: packet.neutralInputs,
    questions: packet.questions,
    videoSrc: relativeMediaHref(outDir, webmPath),
    frameImageSrcs: Array.isArray(frameImages) ? frameImages.map(p => relativeMediaHref(outDir, p)) : [],
  };
  const htmlPath = join(outDir, 'motion-strip.html');
  writeFileSync(
    htmlPath,
    htmlTemplate.replace('/*MOTION_PACKET*/', () => JSON.stringify(viewerData).replaceAll('<', '\\u003c')),
    { flag: 'wx' },
  );

  return { packet, packetPath, htmlPath };
}

const eventFields = ['source', 'target', 'outcome'];
const label = value => typeof value === 'string' && value.trim().length > 0;
const names = value => Array.isArray(value) ? value : [value];
const uncovered = reason => ({ status: 'uncovered', reason });

// 先按同一画面里的可见后果找归属。只认项目明确列出的等价说法，未收录的词留给复核。
function locateObservation(observation, events) {
  const atFrame = events.filter(event => event.frameMs === observation.frameMs);
  const agrees = (event, field) => event[field].includes(observation[field]?.trim());
  const known = eventFields.filter(field => observation[field] !== null);
  const matches = atFrame.filter(event => known.every(field => agrees(event, field)));
  if (matches.length) return { candidates: matches, status: known.length === 3 ? 'matched' : 'unknown' };

  if (known.length === 3) {
    const sameOutcome = atFrame.filter(event => agrees(event, 'outcome') && (agrees(event, 'source') || agrees(event, 'target')));
    const candidates = sameOutcome.length ? sameOutcome : atFrame.filter(event => agrees(event, 'source') && agrees(event, 'target'));
    if (candidates.length === 1) {
      const field = eventFields.find(key => !agrees(candidates[0], key));
      if (atFrame.some(event => agrees(event, field))) {
        return { candidates, status: field === 'source' ? 'misattributed' : `wrong-${field}` };
      }
    }
    if (candidates.length) return { candidates, status: 'review' };
  }
  return { candidates: atFrame, status: 'review' };
}

function compareObservations(events, observations) {
  const readings = observations.map(observation => locateObservation(observation, events));
  const unmatched = [];
  const identified = new Set();
  for (const { candidates, status } of readings) {
    if (status === 'matched' && candidates.length === 1) identified.add(candidates[0]);
  }
  for (const [index, reading] of readings.entries()) {
    // 明确看清一项、另一项填未知时，保留已经辨认出的结果。
    if (reading.status === 'unknown') reading.candidates = reading.candidates.filter(event => !identified.has(event));
    if (!reading.candidates.length) unmatched.push(index);
    for (const event of reading.candidates) event.observationIndexes.push(index);
  }
  let status = unmatched.length ? 'review' : 'matched';
  const results = events.map(event => {
    const { frameMs, role, evidence, observationIndexes } = event;
    const reading = readings[observationIndexes[0]];
    // 一条描述不能抵两件事。同刻出现多个可能对应或互相矛盾的描述时，不靠数组先后裁决。
    let result = 'missed';
    if (reading) {
      const unambiguous = observationIndexes.length === 1 && (reading.candidates.length === 1 || reading.status === 'unknown');
      result = unambiguous ? reading.status : 'review';
    }
    if (result === 'review' || result === 'unknown') status = 'review';
    else if (result !== 'matched' && status === 'matched') status = 'mismatch';
    return { frameMs, role, evidence, source: event.source[0], target: event.target[0], outcome: event.outcome[0],
      status: result, observationIndexes };
  });
  return { status, events: results, unmatched };
}

function checkRecognition(packet, observations, facts, runDir) {
  if (!facts || facts.packetSha256 !== packet.packetSha256) return uncovered('FACTS_PACKET_MISMATCH');
  if (!runDir || !packet.sourceRunSha256 || facts.sourceRunSha256 !== packet.sourceRunSha256 ||
      facts.sourceWebmSha256 !== packet.sourceWebmSha256) return uncovered('FACTS_SOURCE_MISMATCH');
  const { start, end } = packet.windowMs;
  if (facts.windowMs?.start !== start || facts.windowMs?.end !== end ||
      !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end > packet.durationMs) {
    return uncovered('FACTS_WINDOW_MISMATCH');
  }
  if (!Array.isArray(observations) || !observations.length) return uncovered('OBSERVATIONS_MISSING');
  const inStrip = ms => ms >= start && ms <= end && packet.sampleTimestampsMs.includes(ms);
  if (observations.some(row => !row || !inStrip(row.frameMs) ||
      Object.keys(row).some(key => key !== 'frameMs' && !eventFields.includes(key)) ||
      eventFields.some(field => row[field] !== null && !label(row[field])))) return uncovered('INVALID_OBSERVATION');
  if (!Array.isArray(facts.events) || facts.events.some(event => typeof event?.observable !== 'boolean')) {
    return uncovered('INVALID_FACTS');
  }
  const events = [];
  for (const event of facts.events) {
    if (!event.observable) continue;
    const { role, frameMs, evidence } = event;
    if (!['primary', 'secondary'].includes(role) || !inStrip(frameMs) || !label(evidence)) return uncovered('INVALID_EVENT_EVIDENCE');
    const item = { role, frameMs, evidence, observationIndexes: [] };
    for (const field of eventFields) {
      const aliases = names(event[field]);
      if (!aliases.length || !aliases.every(label)) return uncovered('INVALID_EVENT_LABEL');
      item[field] = aliases.map(name => name.trim());
    }
    events.push(item);
  }
  if (!events.some(event => event.role === 'primary')) return uncovered('PRIMARY_EVENT_MISSING');

  // 只读命令行指定的原件。外部替代帧图没有与原片同帧的凭证，仍可做旧版感知盲评。
  if (!existsSync(join(runDir, 'manifest.json')) || !existsSync(join(runDir, 'play.webm'))) return uncovered('RECORDING_MISSING');
  if (runDigest(runDir) !== packet.sourceRunSha256) return uncovered('FACTS_SOURCE_MISMATCH');
  const run = readRun(runDir);
  if (run.failure || run.checksums['play.webm'] !== packet.sourceWebmSha256 || run.timeline.durationMs !== packet.durationMs ||
      packet.frameImageHashes.length || !packet.sampleTimestampsMs.every(ms => inStrip(ms) && run.frames.includes(ms))) {
    return uncovered('UNVERIFIED_STRIP');
  }
  return compareObservations(events, observations);
}

/**
 * Validate an isolated blind motion-strip review against its sealed packet.
 * Only a separate private key and the original sealed run enable event comparison.
 */
export function validateBlindMotionReview(packet, review, facts, runDir) {
  if (!packet || typeof packet !== 'object' || typeof packet.packetSha256 !== 'string') {
    throw new Error('无效的盲审动作条带包');
  }
  assertNoLeakage(packet, 'packet');
  const requested = facts !== undefined || runDir !== undefined;
  let recognition = requested ? uncovered('REVIEW_NOT_BOUND') : { status: 'not-checked' };

  if (review === null || review === undefined) {
    return {
      status: 'uncovered',
      ok: false,
      packetSha256: packet.packetSha256,
      recognition,
      blockers: ['BLIND_MOTION_REVIEW_MISSING'],
      warnings: [...(packet.warnings ?? [])],
      summary: '尚未提交隔离视听体验官的盲审作答；缺失盲审不可放行。',
    };
  }

  if (typeof review !== 'object') {
    return {
      status: 'fail',
      ok: false,
      packetSha256: packet.packetSha256,
      recognition,
      blockers: ['INVALID_REVIEW_FORMAT'],
      warnings: [],
      summary: '盲审作答格式非法。',
    };
  }

  const blockers = [];
  const warnings = [...(packet.warnings ?? [])];

  const leak = leakageKey(review);
  if (leak) blockers.push(`ISOLATION_LEAKAGE:${leak}`);
  const { packetSha256, ...payload } = packet;
  if (review.packetSha256 !== packetSha256 || sha256(JSON.stringify(payload)) !== packetSha256) {
    blockers.push('PACKET_SHA_MISMATCH');
  }
  if (packet.isolated !== true || review.isolated !== true) {
    blockers.push('ISOLATION_NOT_CONFIRMED');
  }
  if (typeof review.reviewer !== 'string' || !review.reviewer.trim()) {
    blockers.push('MISSING_REVIEWER');
  }

  const whatHappened = typeof review.whatHappened === 'string' ? review.whatHappened.trim() : '';
  if (whatHappened.length < 6) {
    blockers.push('EMPTY_OBSERVATION');
  }

  const perceptionFailures = [];
  if (!VALID_CAUSE.has(review.playerCauseVisible)) {
    blockers.push('INVALID_PLAYER_CAUSE_ANSWER');
  } else if (review.playerCauseVisible === 'no') {
    perceptionFailures.push('PLAYER_CAUSE_INVISIBLE');
  } else if (review.playerCauseVisible === 'partial') {
    warnings.push('PLAYER_CAUSE_PARTIAL');
  }

  if (!VALID_MYSTERY.has(review.mysterySymbols)) {
    blockers.push('INVALID_MYSTERY_SYMBOLS_ANSWER');
  } else if (review.mysterySymbols === 'blocking') {
    perceptionFailures.push('BLOCKING_MYSTERY_SYMBOLS');
  } else if (review.mysterySymbols === 'minor') {
    warnings.push('MINOR_MYSTERY_SYMBOLS');
  }

  if (!VALID_CLARITY.has(review.motionClarity)) {
    blockers.push('INVALID_MOTION_CLARITY_ANSWER');
  } else if (review.motionClarity === 'fail') {
    perceptionFailures.push('MOTION_CLARITY_FAIL');
  } else if (review.motionClarity === 'warn') {
    warnings.push('MOTION_CLARITY_WARN');
  }

  if (review.audioAlignment !== undefined) {
    if (!VALID_AUDIO_ALIGN.has(review.audioAlignment)) {
      blockers.push('INVALID_AUDIO_ALIGNMENT_ANSWER');
    } else if (review.audioAlignment === 'no' && packet.audio?.status === 'signal') {
      perceptionFailures.push('AUDIO_VISUAL_DESYNC');
    } else if (review.audioAlignment === 'partial') {
      warnings.push('AUDIO_ALIGNMENT_PARTIAL');
    }
  }

  // 答卷缺项或未隔离时不揭示答案。感知自报不通过仍可独立核对归因。
  if (requested && !blockers.length) {
    recognition = checkRecognition(packet, review.observations, facts, runDir);
    if (recognition.status !== 'matched') blockers.push(recognition.reason ?? `RECOGNITION_${recognition.status.toUpperCase()}`);
  }
  const uniqueBlockers = [...blockers, ...perceptionFailures];
  const uniqueWarnings = [...new Set(warnings)];

  const note = {
    'not-checked': '未核对事件事实。',
    uncovered: '事件核对缺证。',
    review: '事件对应不明确，需复核。',
    mismatch: '观察与事件事实不符。',
    matched: '结构化观察与该条带的可见事件相符。',
  }[recognition.status];
  if (uniqueBlockers.length > 0) {
    return {
      status: 'fail',
      recognition,
      ok: false,
      packetSha256: packet.packetSha256,
      reviewer: review.reviewer ?? null,
      blockers: uniqueBlockers,
      warnings: uniqueWarnings,
      summary: `盲视动态体检未通过 (${uniqueBlockers.join(', ')})。${note}`,
    };
  }

  if (uniqueWarnings.length > 0) {
    return {
      status: 'warn',
      ok: true,
      recognition,
      packetSha256: packet.packetSha256,
      reviewer: review.reviewer,
      blockers: [],
      warnings: uniqueWarnings,
      summary: `盲审自报通过但存在感知警示 (${uniqueWarnings.join(', ')})。${note}`,
    };
  }

  return {
    status: 'pass',
    ok: true,
    recognition,
    packetSha256: packet.packetSha256,
    reviewer: review.reviewer,
    blockers: [],
    warnings: [],
    summary: `盲审自报通过。${note}`,
  };
}

export function loadAndVerifyBlindMotion(packetPath, reviewPath, factsPath, runDir) {
  const packet = readJson(packetPath);
  const review = reviewPath ? readJson(reviewPath) : null;
  const facts = factsPath === undefined ? undefined : readJson(factsPath);
  return validateBlindMotionReview(packet, review, facts, runDir);
}
