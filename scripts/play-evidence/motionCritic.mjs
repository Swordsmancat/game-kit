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

function assertNoLeakage(obj, context) {
  if (!obj || typeof obj !== 'object') return;
  for (const key of Object.keys(obj)) {
    if (BANNED_LEAKAGE_KEYS.has(key)) {
      throw new Error(`ISOLATION_LEAKAGE ${context} 含禁传内部设计/源码字段: ${key}`);
    }
  }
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

/**
 * Validate an isolated blind motion-strip review against its sealed packet.
 * Never silently passes when review is missing or unverified.
 */
export function validateBlindMotionReview(packet, review) {
  if (!packet || typeof packet !== 'object' || typeof packet.packetSha256 !== 'string') {
    throw new Error('无效的盲审动作条带包');
  }
  assertNoLeakage(packet, 'packet');

  if (review === null || review === undefined) {
    return {
      status: 'uncovered',
      ok: false,
      packetSha256: packet.packetSha256,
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
      blockers: ['INVALID_REVIEW_FORMAT'],
      warnings: [],
      summary: '盲审作答格式非法。',
    };
  }

  const blockers = [];
  const warnings = [...(packet.warnings ?? [])];

  for (const key of Object.keys(review)) {
    if (BANNED_LEAKAGE_KEYS.has(key)) {
      blockers.push(`ISOLATION_LEAKAGE:${key}`);
    }
  }
  if (review.packetSha256 !== packet.packetSha256) {
    blockers.push('PACKET_SHA_MISMATCH');
  }
  if (review.isolated !== true) {
    blockers.push('ISOLATION_NOT_CONFIRMED');
  }
  if (typeof review.reviewer !== 'string' || !review.reviewer.trim()) {
    blockers.push('MISSING_REVIEWER');
  }

  const whatHappened = typeof review.whatHappened === 'string' ? review.whatHappened.trim() : '';
  if (whatHappened.length < 6) {
    blockers.push('EMPTY_OBSERVATION');
  }

  if (!VALID_CAUSE.has(review.playerCauseVisible)) {
    blockers.push('INVALID_PLAYER_CAUSE_ANSWER');
  } else if (review.playerCauseVisible === 'no') {
    blockers.push('PLAYER_CAUSE_INVISIBLE');
  } else if (review.playerCauseVisible === 'partial') {
    warnings.push('PLAYER_CAUSE_PARTIAL');
  }

  if (!VALID_MYSTERY.has(review.mysterySymbols)) {
    blockers.push('INVALID_MYSTERY_SYMBOLS_ANSWER');
  } else if (review.mysterySymbols === 'blocking') {
    blockers.push('BLOCKING_MYSTERY_SYMBOLS');
  } else if (review.mysterySymbols === 'minor') {
    warnings.push('MINOR_MYSTERY_SYMBOLS');
  }

  if (!VALID_CLARITY.has(review.motionClarity)) {
    blockers.push('INVALID_MOTION_CLARITY_ANSWER');
  } else if (review.motionClarity === 'fail') {
    blockers.push('MOTION_CLARITY_FAIL');
  } else if (review.motionClarity === 'warn') {
    warnings.push('MOTION_CLARITY_WARN');
  }

  if (review.audioAlignment !== undefined) {
    if (!VALID_AUDIO_ALIGN.has(review.audioAlignment)) {
      blockers.push('INVALID_AUDIO_ALIGNMENT_ANSWER');
    } else if (review.audioAlignment === 'no' && packet.audio?.status === 'signal') {
      blockers.push('AUDIO_VISUAL_DESYNC');
    } else if (review.audioAlignment === 'partial') {
      warnings.push('AUDIO_ALIGNMENT_PARTIAL');
    }
  }

  const uniqueBlockers = [...new Set(blockers)];
  const uniqueWarnings = [...new Set(warnings)];

  if (uniqueBlockers.length > 0) {
    return {
      status: 'fail',
      ok: false,
      packetSha256: packet.packetSha256,
      reviewer: review.reviewer ?? null,
      blockers: uniqueBlockers,
      warnings: uniqueWarnings,
      summary: `盲视动态体检未通过 (${uniqueBlockers.join(', ')})。`,
    };
  }

  if (uniqueWarnings.length > 0) {
    return {
      status: 'warn',
      ok: true,
      packetSha256: packet.packetSha256,
      reviewer: review.reviewer,
      blockers: [],
      warnings: uniqueWarnings,
      summary: `盲视动态体检通过但存在感知警示 (${uniqueWarnings.join(', ')})。`,
    };
  }

  return {
    status: 'pass',
    ok: true,
    packetSha256: packet.packetSha256,
    reviewer: review.reviewer,
    blockers: [],
    warnings: [],
    summary: '盲视动态体检通过：操作因果可见、动作连贯且无阻塞性神秘符号。',
  };
}

export function loadAndVerifyBlindMotion(packetPath, reviewPath) {
  const packet = readJson(packetPath);
  const review = reviewPath ? readJson(reviewPath) : null;
  return validateBlindMotionReview(packet, review);
}
