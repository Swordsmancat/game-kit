import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { appendFileSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { prepareGameKitBundle } from '../gameKitBuild.mjs';
import { readJson } from './evidence.mjs';
import { conditionKeys, digest } from './persona-evidence.mjs';
import { receipt } from './persona-protocol.mjs';
import { clockObserver } from './persona-timing.mjs';
import { resumeWorkbench } from './persona-workbench.mjs';
import { pixelView } from './persona-view.mjs';

const REPO_ROOT = resolve(import.meta.dirname, '../..');
const STAGES = ['opening', 'reward', 'choice', 'growth', 'repetition', 'return', 'unknown'];
const STOPS = ['voluntary', 'satisfied', 'prompted', 'unknown'];
const MOTIVATIONS = ['destruction', 'excitement', 'competition', 'community', 'challenge', 'strategy',
  'completion', 'power', 'fantasy', 'story', 'design', 'discovery'];

function text(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function readObject(path) {
  const value = readJson(path);
  if (!object(value)) throw new Error(`Expected a JSON object in ${path}`);
  return value;
}

// Never forward the original brief. In particular, omit playstyleFlags, patience, vetoes and scoring.
function blindBrief(panelDir, personaId) {
  const brief = readObject(join(panelDir, 'explore', `${personaId}.json`));
  if (brief.personaId !== personaId || !Array.isArray(brief.primaryMotivations) ||
      !brief.primaryMotivations.every((id) => MOTIVATIONS.includes(id)) || !object(brief.behavior)) {
    throw new Error(`Invalid blind exploration brief for ${personaId}`);
  }
  const behavior = {};
  for (const key of ['reactionDelayMs', 'minActionIntervalMs', 'maxPointerSpeedPxPerSec',
    'aimErrorRadiusPx', 'mistakeRate', 'readingBudgetChars']) {
    const value = brief.behavior[key];
    if (value === undefined && ['aimErrorRadiusPx', 'mistakeRate', 'readingBudgetChars'].includes(key)) continue;
    if (!Number.isFinite(value) || value < 0 || (key === 'mistakeRate' && value > 1) ||
        (key === 'maxPointerSpeedPxPerSec' && value < 1) || (key.endsWith('Ms') && value > 60_000)) {
      throw new Error(`Invalid ${key} for ${personaId}`);
    }
    behavior[key] = value;
  }
  return { personaId, primaryMotivations: brief.primaryMotivations, behavior };
}

// The controller is a trusted local Node program. It gets no browser connection, URLs or file paths
// over the protocol. A fresh unpredictable id binds each reply to just the frame already shown.
export function startController([script, ...args], timeoutMs) {
  const child = spawn(process.execPath, [script, ...args], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true });
  let failure, pending;
  let buffer = '';
  function fail(error) {
    failure ??= error;
    pending?.reject(failure);
    pending = undefined;
  }
  child.on('error', fail);
  child.stdin.on('error', fail);
  child.stdout.on('error', fail);
  const closed = new Promise((resolveClose) => child.once('close', (code, signal) => {
    fail(new Error(`Controller exited (${signal ?? code})`));
    resolveClose();
  }));
  child.stdout.setEncoding('utf8').on('data', (chunk) => {
    if (!pending) return fail(new Error('Unsolicited controller output'));
    buffer += chunk;
    if (buffer.length > 65_536) return fail(new Error('Controller reply too long'));
    const end = buffer.indexOf('\n');
    if (end < 0) return;
    if (end !== buffer.length - 1) return fail(new Error('Expected one controller reply per frame'));
    pending.resolve(buffer);
    buffer = '';
    pending = undefined;
  });
  return {
    async ask(request) {
      if (failure) throw failure;
      const timer = setTimeout(() => fail(new Error('Controller timed out')), timeoutMs);
      try {
        const line = await new Promise((resolveReply, reject) => {
          pending = { resolve: resolveReply, reject };
          child.stdin.write(`${JSON.stringify(request)}\n`);
        });
        const reply = JSON.parse(line);
        if (!object(reply) || reply.requestId !== request.requestId) throw new Error('Controller requestId mismatch');
        return reply;
      } finally {
        clearTimeout(timer);
      }
    },
    async close() {
      child.stdin.end();
      const timer = setTimeout(() => child.kill('SIGKILL'), 1000);
      await closed;
      clearTimeout(timer);
    },
  };
}

function validateReply(reply, frame, viewport, api) {
  const { previous, stopReason, action, target, expectation, stage } = reply;
  if (previous !== undefined && (!frame.stepIndex || !object(previous) || !text(previous.observation) ||
      (previous.matchedExpectation != null && typeof previous.matchedExpectation !== 'boolean') ||
      Object.keys(previous).some((key) => !['observation', 'matchedExpectation'].includes(key)))) {
    throw new Error('Expected an observation about the previous input in this phase');
  }
  const fields = ['requestId', 'previous', 'runtime', 'usage'];
  if (frame.remainingBudget > 0) {
    if (stopReason !== undefined) {
      if (!STOPS.includes(stopReason) || !text(reply.reason)) throw new Error('Expected a stopReason and reason');
      fields.push('stopReason', 'reason');
    } else {
      const error = api.validatePlaytestAction(action);
      if (error) throw new Error(error);
      if (action.x >= viewport.width || action.y >= viewport.height) throw new Error('Pointer outside viewport');
      if (!text(target) || !text(expectation) || !STAGES.includes(stage)) {
        throw new Error('Each action requires a target, expectation and observed stage');
      }
      fields.push('action', 'target', 'expectation', 'stage');
    }
  }
  if (Object.keys(reply).some((key) => !fields.includes(key))) throw new Error('Unexpected field in controller reply');
}

// Enforce lower bounds on real elapsed time, crediting time already spent deciding. Pointer travel
// uses CSS pixels from Playwright's initial (0, 0) position. Waiting never spends a deliberate input.
function motorClock({ reactionDelayMs, minActionIntervalMs, maxPointerSpeedPxPerSec }) {
  let lastInput = -Infinity, x = 0, y = 0;
  return async (action, shownAt) => {
    if (action.kind === 'wait') return;
    const travelMs = action.x === undefined ? 0 : Math.hypot(action.x - x, action.y - y) * 1000 / maxPointerSpeedPxPerSec;
    const due = Math.max(shownAt + reactionDelayMs + travelMs, lastInput + minActionIntervalMs);
    const remaining = due - performance.now();
    if (remaining > 0) await delay(Math.ceil(remaining));
    if (action.x !== undefined) ({ x, y } = action);
    lastInput = performance.now();
  };
}

async function runPhase({ api, driver, agent, trial, brief, pace, artifactDir, budget, observe, requested, view, renderer }) {
  async function play(request) {
    const result = await api.runPlaytestCommand(request, async () => driver);
    if (!result.ok) throw new Error(result.error.message);
    return result;
  }
  const { personaId } = brief;
  const { phase, round, guide } = trial;
  let result = await play({ op: 'start', artifactDir, personaId, budget });
  const { sessionDir, sessionId, viewport } = result.data;
  const log = join(sessionDir, 'decisions.jsonl');
  const observations = [], samples = [];
  let stopReason, stopDetail, error, runtime;
  try {
    while (true) {
      const frame = result.data;
      const requestId = randomUUID();
      const pngBase64 = await renderer.render(readFileSync(result.artifacts.screenshot, 'base64'));
      const finalFrame = !frame.remainingBudget;
      const before = finalFrame ? null : await observe();
      const shownAt = performance.now();
      const sample = { frame: frame.frame, finalFrame, before };
      samples.push(sample);
      let reply;
      try {
        reply = await agent.ask({
          requestId, ...brief, round, phase, viewport, pngBase64,
          ...(requested && { role: 'play', requested, view }),
          remainingBudget: frame.remainingBudget, elapsedMs: frame.elapsedMs ?? 0, guide,
        });
      } finally {
        sample.controllerMs = Math.round(performance.now() - shownAt);
      }
      sample.after = finalFrame ? null : await observe();
      const actual = receipt(reply, requested ?? runtime);
      runtime = actual.runtime;
      sample.usage = actual.usage;
      validateReply(reply, frame, viewport, api);
      // Commit intent and expectation before timing, dispatch or access to the next frame.
      appendFileSync(log, `${JSON.stringify({ frame: frame.frame, receivedAt: new Date().toISOString(), reply })}\n`);
      const { previous, action, target, expectation, stage } = reply;
      if (previous) observations.push({
        stepIndex: frame.stepIndex, observation: previous.observation,
        matchedExpectation: previous.matchedExpectation ?? undefined,
      });
      if (!frame.remainingBudget || reply.stopReason) {
        stopReason = frame.remainingBudget ? reply.stopReason : 'budget';
        stopDetail = frame.remainingBudget ? reply.reason : 'Input budget exhausted';
        break;
      }
      await pace(action, shownAt);
      result = await play({ op: 'input', sessionDir, action, target, expectation, stage });
    }
  } catch (cause) {
    // No fabricated input or quit point when a decision, capture or controller fails.
    error = cause.message;
    stopReason = result.data.remainingBudget ? 'interrupted' : 'budget';
    stopDetail = error;
  }
  const finished = await play({ op: 'finish', sessionDir, observations,
    trial: { ...trial, runtime, samples, stopReason, stopDetail, captureError: error } });
  return { personaId, phase, round, sessionId, trialId: trial.trialId, stopReason, stopDetail,
    playtestRecordPath: finished.artifacts.playtestRecord, ...(error && { error }) };
}

/** One fresh browser context and controller process per persona and round, shared only across its phases. */
export async function runLivePanel({ panelDir, url, controller, personas, budget, channel = 'msedge', guide,
  round = 1, controllerTimeoutMs = 300_000, onSession, concurrency }) {
  const panel = readObject(join(panelDir, 'panel.json'));
  if (panel.formatVersion !== 2 || !text(panel.panelId) || !Array.isArray(panel.roster) || !panel.roster.length ||
      !conditionKeys.every((key) => text(panel.conditions?.[key]))) throw new Error('Invalid live panel roster or conditions');
  const ids = panel.roster.map((entry) => entry?.personaId);
  const selected = personas === undefined ? ids : personas;
  const { protocol } = panel;
  budget ??= protocol?.budget ?? 40;
  concurrency ??= protocol?.concurrency ?? 1;
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > ids.length) throw new Error('Invalid concurrency');
  if (protocol && (budget !== protocol.budget || concurrency !== protocol.concurrency || selected?.length !== ids.length ||
      (guide !== undefined && protocol.mode === 'quick'))) throw new Error('运行参数与封存模式不一致，极速只跑初见；请在 init 时选择画像、并发和预算');
  if (ids.some((id) => !text(id) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) || new Set(ids).size !== ids.length ||
      !Array.isArray(selected) || !selected.length || new Set(selected).size !== selected.length ||
      selected.some((id) => !ids.includes(id))) throw new Error('Expected distinct persona IDs from the panel roster');
  if (!Number.isSafeInteger(round) || round < 1 || !Number.isInteger(budget) || budget < 1 || budget > 500 ||
      !Number.isInteger(controllerTimeoutMs) || controllerTimeoutMs < 1 || controllerTimeoutMs > 2_147_483_647) {
    throw new Error('Invalid live round, input budget or controller timeout');
  }
  const target = new URL(url);
  if (!['http:', 'https:'].includes(target.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(target.hostname) ||
      target.username || target.password || !text(channel)) {
    throw new Error('Expected a local HTTP(S) game URL and browser channel');
  }
  const command = Array.isArray(controller) ? [...controller] : [controller];
  if (!text(command[0]) || command.some((arg) => typeof arg !== 'string' || arg.includes('\0')) ||
      !/\.[cm]?js$/i.test(command[0]) || !statSync(command[0]).isFile()) throw new Error('Expected a Node controller file');
  command[0] = resolve(command[0]);
  let guidance;
  if (guide !== undefined) {
    const bytes = readFileSync(guide);
    const instructions = JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
    if (!object(instructions) || !Object.keys(instructions).length ||
        Object.entries(instructions).some(([system, instruction]) => !text(system) || !text(instruction))) {
      throw new Error('Guide must map each system name to a non-empty instruction');
    }
    guidance = { guide: instructions, guideDigest: digest(bytes) };
  }
  const briefs = selected.map((id) => blindBrief(panelDir, id));
  const api = await import(pathToFileURL(await prepareGameKitBundle(REPO_ROOT, 'api')).href);
  const { chromium } = await import('@playwright/test');
  const controllerDigest = digest(readFileSync(command[0]));
  const browser = await chromium.launch(channel === 'bundled' ? {} : { channel });
  const limit = Math.min(concurrency, briefs.length);
  const results = new Array(briefs.length);
  let cursor = 0;
  async function worker() {
    const renderer = await pixelView(browser, protocol?.view);
    while (cursor < briefs.length) {
      const index = cursor++;
      const brief = briefs[index];
      const runs = results[index] = [];
      const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, acceptDownloads: false });
      try {
        const page = await context.newPage();
        const response = await page.goto(target.href, { waitUntil: 'load' });
        if (!response?.ok()) throw new Error(`Game failed to load (HTTP ${response?.status()})`);
        if (new URL(page.url()).origin !== target.origin) throw new Error('Game redirected outside the local origin');
        await resumeWorkbench(page, target);
        const driver = await api.createCdpPlaytestDriver(page);
        const agent = startController(command, controllerTimeoutMs);
        try {
          const trial = { panelId: panel.panelId, conditions: panel.conditions, round, trialId: randomUUID(),
            evidenceSource: 'synthetic-persona', primaryMotivations: brief.primaryMotivations, behavior: brief.behavior,
            driver: 'playwright-chromium', channel, browserVersion: browser.version(), controllerDigest, concurrency: limit,
            workbench: target.searchParams.get('gameKitDev') === '1' };
          const setup = { api, driver, agent, brief, pace: motorClock(brief.behavior), artifactDir: join(panelDir, 'live'), budget,
            observe: clockObserver(page, protocol?.clock), requested: protocol?.roles.play, renderer, view: protocol?.view };
          const blind = await runPhase({ ...setup, trial: { ...trial, phase: 'blind' } });
          runs.push(blind);
          await onSession?.(blind);
          if (guidance && !blind.error) {
            const guided = await runPhase({ ...setup, trial: { ...trial, phase: 'guided', ...guidance } });
            runs.push(guided);
            await onSession?.(guided);
          }
        } finally {
          await agent.close();
        }
      } finally {
        await context.close();
      }
    }
    await renderer.close?.();
  }
  try {
    // Wait for in-flight sessions to seal their evidence even if another worker fails to load.
    const workers = await Promise.allSettled(Array.from({ length: limit }, worker));
    const failed = workers.find(w => w.status === 'rejected');
    if (failed) throw failed.reason;
    return results.flat();
  } finally {
    await browser.close();
  }
}
