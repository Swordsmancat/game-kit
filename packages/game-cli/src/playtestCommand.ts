/**
 * Strictly isolated pixel-only playtest driver (`playtest start | input | capture | finish`).
 *
 * Isolation guarantees:
 * - Exposes ONLY screenshots, viewport dimensions, remaining input budget, and elapsed time.
 * - Accepts ONLY physical pointer/keyboard/wheel/wait actions (forbids DOM selectors, testIds,
 *   rule action dispatch, source code, or state inspection).
 * - Privately tracks background pixel hashes and optional rule-step progress inside
 *   `playtest-record.json` (`source: 'agent-playtest'`), NEVER leaking revisions or internal state
 *   back into agent-facing responses.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Page } from '@playwright/test';
import {
  CONSOLE_PROTOCOL_VERSION,
  type ConsoleResponse,
} from '@game-kit/plugin-dev-console/pure';
import { createUniqueRequestId } from './artifactStore';

export type PlaytestMouseButton = 'left' | 'right' | 'middle';

export type PlaytestInputAction =
  | { readonly kind: 'click'; readonly x: number; readonly y: number; readonly button?: PlaytestMouseButton }
  | { readonly kind: 'move'; readonly x: number; readonly y: number }
  | { readonly kind: 'mouseDown'; readonly x?: number; readonly y?: number; readonly button?: PlaytestMouseButton }
  | { readonly kind: 'mouseUp'; readonly x?: number; readonly y?: number; readonly button?: PlaytestMouseButton }
  | { readonly kind: 'press'; readonly key: string }
  | { readonly kind: 'keyDown'; readonly key: string }
  | { readonly kind: 'keyUp'; readonly key: string }
  | { readonly kind: 'wheel'; readonly dx: number; readonly dy: number }
  | { readonly kind: 'wait'; readonly ms: number };

export interface PlaytestViewport {
  readonly width: number;
  readonly height: number;
}

export interface PlaytestBackgroundProbe {
  readonly ruleSteps: number | null;
  readonly hasDevBridge: boolean;
}

export interface PlaytestBrowserDriver {
  getViewport(): Promise<PlaytestViewport>;
  screenshot(targetPath: string): Promise<void>;
  performInput(action: PlaytestInputAction): Promise<void>;
  probeBackgroundProgress?(): Promise<PlaytestBackgroundProbe>;
  close?(): Promise<void>;
}

export type PlaytestDriverFactory = (cdp: string) => Promise<PlaytestBrowserDriver>;

export interface PlaytestComprehension {
  readonly goal: string;
  readonly howToLose: string;
  readonly bestMove: string;
  readonly quitReason?: string;
}

interface PlaytestTrial {
  readonly evidenceSource: 'synthetic-persona';
  readonly primaryMotivations: readonly string[];
  readonly behavior: Readonly<Record<string, number>>;
  readonly driver: string;
  readonly channel: string;
  readonly browserVersion: string;
  readonly controllerDigest: string;
  readonly guideDigest?: string;
  readonly panelId: string;
  readonly conditions: Readonly<Record<string, string>>;
  readonly trialId: string;
  readonly round: number;
  readonly phase: 'blind' | 'guided';
  readonly stopReason: string;
  readonly stopDetail?: string;
  readonly captureError?: string;
  readonly guide?: Readonly<Record<string, string>>;
}

interface PlaytestObservation {
  readonly stepIndex: number;
  readonly observation: string;
  readonly matchedExpectation?: boolean;
}

export interface PlaytestCommandRequest {
  readonly op: 'start' | 'input' | 'capture' | 'finish';
  readonly requestId?: string;
  readonly cdp?: string;
  readonly sessionDir?: string;
  readonly artifactDir?: string;
  readonly personaId?: string;
  readonly budget?: number;
  readonly action?: PlaytestInputAction;
  readonly target?: string;
  readonly stage?: string;
  readonly expectation?: string;
  /** Post-frame observations are supplied separately from the pre-action decision. */
  readonly observations?: readonly PlaytestObservation[];
  readonly trial?: PlaytestTrial;
  readonly observation?: string;
  readonly matchedExpectation?: boolean;
  readonly comprehension?: PlaytestComprehension;
}

interface PrivatePlaytestStep {
  readonly stepIndex: number;
  readonly elapsedMs: number;
  readonly action: PlaytestInputAction;
  readonly inputStartedMs: number;
  readonly beforeFrame: string;
  readonly target?: string;
  readonly stage?: string;
  readonly expectation?: string;
  readonly observation?: string;
  readonly matchedExpectation?: boolean;
  readonly frame: string;
  readonly frameSha256: string;
  readonly pixelChanged: boolean;
  readonly ruleStepDelta: number | null;
  /** Explicitly matched deliberate inputs only. Ambient changes cannot establish attribution. */
  readonly effective: boolean | null;
}

interface PrivatePlaytestSession {
  readonly formatVersion: 1;
  readonly sessionId: string;
  readonly personaId: string | null;
  readonly cdp: string | null;
  readonly startedAt: string;
  readonly startedMs: number;
  readonly budget: number;
  readonly viewport: PlaytestViewport;
  readonly baselineRuleSteps: number | null;
  lastRuleSteps: number | null;
  lastFrameSha256: string;
  frameCounter: number;
  finished: boolean;
  readonly frames: string[];
  readonly steps: PrivatePlaytestStep[];
}

export interface PlaytestDerivedMetrics {
  readonly totalInputs: number;
  readonly remainingBudget: number;
  readonly waitCount: number;
  readonly moveCount: number;
  readonly deliberateInputCount: number;
  readonly unknownInputCount: number;
  readonly effectiveInputCount: number;
  readonly firstEffectiveInputIndex: number | null;
  readonly ineffectiveInputCount: number;
  /** Explicit misses / deliberate inputs with a known outcome. */
  readonly ineffectiveInputRatio: number | null;
  readonly expectationMismatchCount: number;
  readonly pixelChangedCount: number;
  readonly durationMs: number;
}

export interface PlaytestRecord extends Partial<PlaytestTrial> {
  readonly formatVersion: 1;
  readonly source: 'agent-playtest';
  readonly isolated: true;
  readonly sessionId: string;
  readonly personaId: string | null;
  readonly startedAt: string;
  readonly finishedAt: string;
  readonly viewport: PlaytestViewport;
  readonly budget: number;
  readonly frames: readonly string[];
  readonly steps: readonly PrivatePlaytestStep[];
  readonly metrics: PlaytestDerivedMetrics;
  readonly comprehension: PlaytestComprehension | null;
}

export const BANNED_PLAYTEST_ACTION_KEYS = new Set([
  'selector',
  'testId',
  'dataTestId',
  'css',
  'xpath',
  'ruleAction',
  'state',
  'inspect',
  'sourceCode',
  'designDoc',
]);

const DEFAULT_PLAYTEST_BUDGET = 40;
const OPENING_PROMPT = '这是一个游戏，玩到你想停为止。请仅凭画面、声音与物理操作自行探索，不要查阅源码或规则文档。';

function isLocalCdp(raw: string): boolean {
  if (!URL.canParse(raw)) return false;
  const url = new URL(raw);
  return (
    url.protocol === 'http:' &&
    ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) &&
    !url.username &&
    !url.password
  );
}

function sha256File(filePath: string): string {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

function makePlaytestError(
  requestId: string,
  code: NonNullable<ConsoleResponse['error']>['code'],
  message: string,
): ConsoleResponse {
  return {
    protocolVersion: CONSOLE_PROTOCOL_VERSION,
    requestId,
    ok: false,
    error: { code, message },
  };
}

function isFiniteCoord(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isValidButton(button: unknown): button is PlaytestMouseButton {
  return button === undefined || button === 'left' || button === 'right' || button === 'middle';
}

const ACTION_FIELDS: Record<string, readonly string[]> = {
  click: ['x', 'y', 'button'], move: ['x', 'y'],
  mouseDown: ['x', 'y', 'button'], mouseUp: ['x', 'y', 'button'],
  press: ['key'], keyDown: ['key'], keyUp: ['key'],
  wheel: ['dx', 'dy'], wait: ['ms'],
};

export function validatePlaytestAction(action: unknown): string | null {
  if (!action || typeof action !== 'object' || Array.isArray(action)) {
    return 'action must be a physical input object';
  }
  const obj = action as Record<string, unknown>;
  const allowedFields = typeof obj.kind === 'string' && Object.hasOwn(ACTION_FIELDS, obj.kind) ? ACTION_FIELDS[obj.kind] : undefined;
  for (const key of Object.keys(obj)) {
    if (BANNED_PLAYTEST_ACTION_KEYS.has(key) || (key !== 'kind' && !allowedFields?.includes(key))) {
      return `Forbidden non-physical field "${key}" in playtest input (pixel-only isolation)`;
    }
  }

  switch (obj.kind) {
    case 'click':
      if (!isFiniteCoord(obj.x) || !isFiniteCoord(obj.y) || !isValidButton(obj.button)) {
        return 'click requires non-negative finite x, y and optional button (left|right|middle)';
      }
      return null;
    case 'move':
      if (!isFiniteCoord(obj.x) || !isFiniteCoord(obj.y)) {
        return 'move requires non-negative finite x, y';
      }
      return null;
    case 'mouseDown':
    case 'mouseUp':
      if (((obj.x !== undefined || obj.y !== undefined) && (!isFiniteCoord(obj.x) || !isFiniteCoord(obj.y))) || !isValidButton(obj.button)) {
        return `${obj.kind} requires optional finite x, y and valid button`;
      }
      return null;
    case 'press':
    case 'keyDown':
    case 'keyUp':
      if (typeof obj.key !== 'string' || obj.key.trim().length === 0) {
        return `${obj.kind} requires a non-empty key name`;
      }
      return null;
    case 'wheel':
      if (typeof obj.dx !== 'number' || !Number.isFinite(obj.dx) || typeof obj.dy !== 'number' || !Number.isFinite(obj.dy)) {
        return 'wheel requires finite dx and dy';
      }
      return null;
    case 'wait':
      if (typeof obj.ms !== 'number' || !Number.isFinite(obj.ms) || obj.ms < 0 || obj.ms > 15_000) {
        return 'wait requires ms in [0, 15000]';
      }
      return null;
    default:
      return `Unsupported physical input kind "${String(obj.kind)}"`;
  }
}

/** Attach to CDP or borrow an existing Playwright page without probing or closing it. */
export async function createCdpPlaytestDriver(cdp: string | Page): Promise<PlaytestBrowserDriver> {
  if (typeof cdp !== 'string') {
    const viewport = cdp.viewportSize();
    if (!viewport) throw new Error('A borrowed playtest page requires a fixed viewport');
    return { ...physicalControls(cdp), async getViewport() { return viewport; } };
  }
  if (!isLocalCdp(cdp)) {
    throw new Error('Specify a local http://127.0.0.1:<port> CDP endpoint');
  }
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.connectOverCDP(cdp, { timeout: 5000 });
  const pages = browser
    .contexts()
    .flatMap((ctx) => ctx.pages())
    .filter((p) => isLocalCdp(p.url()));
  const page = pages[0];
  if (!page || pages.length !== 1) {
    await browser.close();
    throw new Error(`Expected exactly one local game tab on ${cdp}, found ${pages.length}`);
  }

  return {
    async getViewport() {
      return page.evaluate(() => {
        const win = globalThis as { innerWidth?: number; innerHeight?: number };
        return {
          width: win.innerWidth ?? 0,
          height: win.innerHeight ?? 0,
        };
      });
    },
    ...physicalControls(page),
    async probeBackgroundProgress() {
      return page.evaluate(() => {
        const bridge = (
          globalThis as {
            __GAME_KIT_DEV__?: { replayProgress?: () => { steps?: number } };
          }
        ).__GAME_KIT_DEV__;
        if (typeof bridge?.replayProgress === 'function') {
          const progress = bridge.replayProgress();
          return {
            hasDevBridge: true,
            ruleSteps: typeof progress?.steps === 'number' ? progress.steps : null,
          };
        }
        return { hasDevBridge: false, ruleSteps: null };
      });
    },
    async close() {
      await browser.close();
    },
  };
}

function physicalControls(page: Page) {
  return {
    async screenshot(targetPath: string) {
      await page.screenshot({ path: targetPath, timeout: 5000 });
    },
    async performInput(action: PlaytestInputAction) {
      switch (action.kind) {
        case 'click':
          await page.mouse.click(action.x, action.y, { button: action.button ?? 'left' });
          break;
        case 'move':
          await page.mouse.move(action.x, action.y);
          break;
        case 'mouseDown':
          if (action.x !== undefined && action.y !== undefined) {
            await page.mouse.move(action.x, action.y);
          }
          await page.mouse.down({ button: action.button ?? 'left' });
          break;
        case 'mouseUp':
          if (action.x !== undefined && action.y !== undefined) {
            await page.mouse.move(action.x, action.y);
          }
          await page.mouse.up({ button: action.button ?? 'left' });
          break;
        case 'press':
          await page.keyboard.press(action.key);
          break;
        case 'keyDown':
          await page.keyboard.down(action.key);
          break;
        case 'keyUp':
          await page.keyboard.up(action.key);
          break;
        case 'wheel':
          await page.mouse.wheel(action.dx, action.dy);
          break;
        case 'wait':
          await page.waitForTimeout(action.ms);
          break;
      }
    },
  };
}

function sessionFilePath(sessionDir: string): string {
  return join(sessionDir, 'session.json');
}

function loadPrivateSession(sessionDir: string): PrivatePlaytestSession {
  const path = sessionFilePath(sessionDir);
  if (!existsSync(path)) {
    throw new Error(`Playtest session not found at ${sessionDir}`);
  }
  const session: PrivatePlaytestSession = JSON.parse(readFileSync(path, 'utf8'));
  if (session?.formatVersion !== 1 || typeof session.sessionId !== 'string' || typeof session.finished !== 'boolean' ||
      !Number.isSafeInteger(session.startedMs) || !Number.isFinite(Date.parse(session.startedAt)) ||
      !Number.isInteger(session.budget) || session.budget < 1 || session.budget > 500 ||
      !Array.isArray(session.frames) || !session.frames.length || session.frameCounter !== session.frames.length - 1 ||
      session.frames.some((frame, i) => frame !== formatFrameName(i)) ||
      !Array.isArray(session.steps) || session.steps.length > session.budget || session.steps.length > session.frameCounter) {
    throw new Error(`Invalid playtest session at ${sessionDir}`);
  }
  let frame = 0;
  for (const [i, step] of session.steps.entries()) {
    frame = session.frames.indexOf(step?.frame, frame + 1);
    if (frame < 0 || step.stepIndex !== i + 1 || !Number.isSafeInteger(step.elapsedMs) ||
        step.elapsedMs < (session.steps[i - 1]?.elapsedMs ?? 0) || validatePlaytestAction(step.action)) {
      throw new Error(`Invalid playtest step ${i + 1}`);
    }
  }
  return session;
}

function savePrivateSession(sessionDir: string, session: PrivatePlaytestSession): void {
  writeFileSync(sessionFilePath(sessionDir), `${JSON.stringify(session, null, 2)}\n`, 'utf8');
}

function formatFrameName(index: number): string {
  return `frame-${String(index).padStart(3, '0')}.png`;
}

function effectiveInput(action: PlaytestInputAction, matched?: boolean): boolean | null {
  return action.kind === 'wait' || action.kind === 'move' || typeof matched !== 'boolean' ? null : matched;
}

function computeDerivedMetrics(session: PrivatePlaytestSession, durationMs: number): PlaytestDerivedMetrics {
  const totalInputs = session.steps.length;
  let waitCount = 0, moveCount = 0, pixelChangedCount = 0;
  let effectiveInputCount = 0, ineffectiveInputCount = 0, expectationMismatchCount = 0;
  let firstEffectiveInputIndex: number | null = null;
  for (const step of session.steps) {
    if (step.pixelChanged) pixelChangedCount++;
    if (step.matchedExpectation === false) expectationMismatchCount++;
    if (step.action.kind === 'wait') waitCount++;
    else if (step.action.kind === 'move') moveCount++;
    else if (step.effective === true) {
      effectiveInputCount++;
      firstEffectiveInputIndex ??= step.stepIndex;
    } else if (step.effective === false) ineffectiveInputCount++;
  }
  const deliberateInputCount = totalInputs - waitCount - moveCount;
  const confirmed = effectiveInputCount + ineffectiveInputCount;
  return {
    totalInputs,
    remainingBudget: Math.max(0, session.budget - totalInputs),
    waitCount,
    moveCount,
    deliberateInputCount,
    unknownInputCount: deliberateInputCount - confirmed,
    effectiveInputCount,
    firstEffectiveInputIndex,
    ineffectiveInputCount,
    ineffectiveInputRatio: confirmed ? Math.round(ineffectiveInputCount / confirmed * 1000) / 1000 : null,
    expectationMismatchCount,
    pixelChangedCount,
    durationMs,
  };
}

/**
 * Executes an isolated pixel-only playtest command (`start | input | capture | finish`).
 * Agent-facing responses strictly omit internal rule revisions, game state, and DOM metadata.
 */
export async function runPlaytestCommand(
  req: PlaytestCommandRequest,
  driverFactory: PlaytestDriverFactory = createCdpPlaytestDriver,
): Promise<ConsoleResponse> {
  const requestId = req.requestId ?? createUniqueRequestId('playtest');

  try {
    if (req.op === 'start') {
      const budget = req.budget ?? DEFAULT_PLAYTEST_BUDGET;
      if (!Number.isInteger(budget) || budget < 1 || budget > 500) {
        return makePlaytestError(requestId, 'INVALID_PLAN', 'budget must be an integer in [1, 500]');
      }
      if (!req.cdp && driverFactory === createCdpPlaytestDriver) {
        return makePlaytestError(requestId, 'INVALID_PLAN', 'playtest start requires a local --cdp endpoint');
      }
      const artifactRoot = resolve(req.artifactDir ?? 'test-results/playtest');
      mkdirSync(artifactRoot, { recursive: true });
      const sessionDir = mkdtempSync(join(artifactRoot, 'playtest-'));
      const sessionId = createUniqueRequestId('pt');

      const driver = await driverFactory(req.cdp ?? 'mock://local');
      try {
        const viewport = await driver.getViewport();
        const probe = driver.probeBackgroundProgress
          ? await driver.probeBackgroundProgress()
          : { hasDevBridge: false, ruleSteps: null };
        const firstFrame = formatFrameName(0);
        const firstFramePath = join(sessionDir, firstFrame);
        const startedMs = Date.now();
        await driver.screenshot(firstFramePath);
        const frameSha = sha256File(firstFramePath);

        const session: PrivatePlaytestSession = {
          formatVersion: 1,
          sessionId,
          personaId: req.personaId ?? null,
          cdp: req.cdp ?? null,
          startedAt: new Date(startedMs).toISOString(),
          startedMs,
          budget,
          viewport,
          baselineRuleSteps: probe.ruleSteps,
          lastRuleSteps: probe.ruleSteps,
          lastFrameSha256: frameSha,
          frameCounter: 0,
          finished: false,
          frames: [firstFrame],
          steps: [],
        };
        savePrivateSession(sessionDir, session);

        return {
          protocolVersion: CONSOLE_PROTOCOL_VERSION,
          requestId,
          ok: true,
          data: {
            sessionId,
            sessionDir: sessionDir.replace(/\\/g, '/'),
            personaId: session.personaId,
            viewport,
            budget,
            remainingBudget: budget,
            frame: firstFrame,
            prompt: OPENING_PROMPT,
          },
          artifacts: {
            screenshot: firstFramePath.replace(/\\/g, '/'),
          },
        };
      } finally {
        await driver.close?.();
      }
    }

    if (!req.sessionDir) {
      return makePlaytestError(requestId, 'INVALID_PLAN', `playtest ${req.op} requires --session-dir`);
    }
    const sessionDir = resolve(req.sessionDir);
    const session = loadPrivateSession(sessionDir);

    if (session.finished) {
      return makePlaytestError(requestId, 'INVALID_PLAN', 'Playtest session is already finished');
    }

    if (req.op === 'finish') {
      for (const result of req.observations ?? []) {
        const step = session.steps[result?.stepIndex - 1];
        if (!step || result.stepIndex !== step.stepIndex || step.observation !== undefined || step.matchedExpectation !== undefined ||
            typeof result.observation !== 'string' || !result.observation.trim() ||
            (result.matchedExpectation !== undefined && typeof result.matchedExpectation !== 'boolean')) {
          return makePlaytestError(requestId, 'INVALID_PLAN', 'Expected one post-frame observation per existing, unassessed input');
        }
        session.steps[result.stepIndex - 1] = {
          ...step, observation: result.observation, matchedExpectation: result.matchedExpectation,
        };
      }
      // Recompute when resuming a session started with the old pixel-based heuristic.
      for (const step of session.steps) {
        const effective = effectiveInput(step.action, step.matchedExpectation);
        if (step.effective !== effective) session.steps[step.stepIndex - 1] = { ...step, effective };
      }
      // Reviewing the last frame after exhaustion is not extra play time.
      const durationMs = req.trial && session.steps.length === session.budget
        ? session.steps[session.steps.length - 1]!.elapsedMs
        : Math.max(0, Date.now() - session.startedMs);
      const metrics = computeDerivedMetrics(session, durationMs);
      const record: PlaytestRecord = {
        ...req.trial,
        formatVersion: 1,
        source: 'agent-playtest',
        isolated: true,
        sessionId: session.sessionId,
        personaId: session.personaId,
        startedAt: session.startedAt,
        finishedAt: new Date(session.startedMs + durationMs).toISOString(),
        viewport: session.viewport,
        budget: session.budget,
        frames: session.frames,
        steps: session.steps,
        metrics,
        comprehension: req.comprehension ?? null,
      };
      const recordPath = join(sessionDir, 'playtest-record.json');
      writeFileSync(recordPath, `${JSON.stringify(record, null, 2)}\n`, { flag: 'wx' });
      session.finished = true;
      savePrivateSession(sessionDir, session);

      return {
        protocolVersion: CONSOLE_PROTOCOL_VERSION,
        requestId,
        ok: true,
        data: {
          sessionId: session.sessionId,
          source: 'agent-playtest',
          completed: true,
          metrics,
          comprehension: record.comprehension,
        },
        artifacts: {
          playtestRecord: recordPath.replace(/\\/g, '/'),
        },
      };
    }

    const cdpTarget = req.cdp ?? session.cdp;
    if (!cdpTarget && driverFactory === createCdpPlaytestDriver) {
      return makePlaytestError(requestId, 'INVALID_PLAN', 'No CDP endpoint associated with this playtest session');
    }

    if (req.op === 'capture') {
      const driver = await driverFactory(cdpTarget ?? 'mock://local');
      try {
        session.frameCounter += 1;
        const frame = formatFrameName(session.frameCounter);
        const framePath = join(sessionDir, frame);
        await driver.screenshot(framePath);
        session.lastFrameSha256 = sha256File(framePath);
        session.frames.push(frame);
        savePrivateSession(sessionDir, session);
        const elapsedMs = Math.max(0, Date.now() - session.startedMs);
        return {
          protocolVersion: CONSOLE_PROTOCOL_VERSION,
          requestId,
          ok: true,
          data: {
            sessionId: session.sessionId,
            frame,
            elapsedMs,
            remainingBudget: Math.max(0, session.budget - session.steps.length),
          },
          artifacts: {
            screenshot: framePath.replace(/\\/g, '/'),
          },
        };
      } finally {
        await driver.close?.();
      }
    }

    if (req.op === 'input') {
      if (session.steps.length >= session.budget) {
        return makePlaytestError(requestId, 'STEP_LIMIT_EXCEEDED', `Playtest input budget (${session.budget}) exhausted`);
      }
      const actionError = validatePlaytestAction(req.action);
      if (actionError) {
        return makePlaytestError(requestId, 'INVALID_ACTION', actionError);
      }

      if (req.matchedExpectation !== undefined && typeof req.matchedExpectation !== 'boolean') {
        return makePlaytestError(requestId, 'INVALID_PLAN', 'matchedExpectation must be boolean');
      }
      const driver = await driverFactory(cdpTarget ?? 'mock://local');
      try {
        const inputStartedMs = Math.max(0, Date.now() - session.startedMs);
        await driver.performInput(req.action!);
        session.frameCounter += 1;
        const frame = formatFrameName(session.frameCounter);
        const framePath = join(sessionDir, frame);
        await driver.screenshot(framePath);
        const nextSha = sha256File(framePath);
        const pixelChanged = nextSha !== session.lastFrameSha256;

        const probe = driver.probeBackgroundProgress
          ? await driver.probeBackgroundProgress()
          : { hasDevBridge: false, ruleSteps: null };
        const ruleStepDelta =
          probe.ruleSteps !== null && session.lastRuleSteps !== null
            ? probe.ruleSteps - session.lastRuleSteps
            : null;
        const effective = effectiveInput(req.action!, req.matchedExpectation);

        const stepIndex = session.steps.length + 1;
        const elapsedMs = Math.max(0, Date.now() - session.startedMs);
        session.steps.push({
          stepIndex,
          elapsedMs,
          inputStartedMs,
          beforeFrame: session.frames[session.frames.length - 1]!,
          action: req.action!,
          ...(req.target !== undefined ? { target: req.target } : {}),
          ...(req.stage !== undefined ? { stage: req.stage } : {}),
          ...(req.expectation !== undefined ? { expectation: req.expectation } : {}),
          ...(req.observation !== undefined ? { observation: req.observation } : {}),
          ...(req.matchedExpectation !== undefined ? { matchedExpectation: req.matchedExpectation } : {}),
          frame,
          frameSha256: nextSha,
          pixelChanged,
          ruleStepDelta,
          effective,
        });
        session.lastFrameSha256 = nextSha;
        if (probe.ruleSteps !== null) session.lastRuleSteps = probe.ruleSteps;
        session.frames.push(frame);
        savePrivateSession(sessionDir, session);

        // Agent-facing payload: strictly pixels, budget, and timing. Never exposes ruleStepDelta or internal state.
        return {
          protocolVersion: CONSOLE_PROTOCOL_VERSION,
          requestId,
          ok: true,
          data: {
            sessionId: session.sessionId,
            stepIndex,
            remainingBudget: Math.max(0, session.budget - session.steps.length),
            frame,
            elapsedMs,
          },
          artifacts: {
            screenshot: framePath.replace(/\\/g, '/'),
          },
        };
      } finally {
        await driver.close?.();
      }
    }

    return makePlaytestError(requestId, 'UNSUPPORTED_CAPABILITY', `Unknown playtest op "${String(req.op)}"`);
  } catch (err) {
    return makePlaytestError(
      requestId,
      'INTERNAL_ERROR',
      err instanceof Error ? err.message : String(err),
    );
  }
}
