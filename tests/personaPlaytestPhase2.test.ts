import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  parseCliArgs,
  runPlaytestCommand,
  validatePlaytestAction,
  type PlaytestBrowserDriver,
  type PlaytestInputAction,
  type PlaytestRecord,
} from '@game-kit/game-cli';
import {
  aggregateAndRenderPersonaPanel,
  attachPersonaRun,
  initPersonaPanel,
  validatePanelReviews,
} from '../scripts/play-evidence/persona-panel.mjs';

function makeWorkspaceTempDir(prefix: string): string {
  const base = resolve('test-results');
  mkdirSync(base, { recursive: true });
  return mkdtempSync(join(base, prefix));
}

function createMockDriverFactory() {
  let ruleSteps = 0;
  let frameToken = 'initial-frame-pixels';
  const executed: PlaytestInputAction[] = [];

  const factory = async (): Promise<PlaytestBrowserDriver> => ({
    async getViewport() {
      return { width: 1280, height: 720 };
    },
    async screenshot(targetPath: string) {
      writeFileSync(targetPath, Buffer.from(`PNG:${frameToken}`, 'utf8'));
    },
    async performInput(action: PlaytestInputAction) {
      executed.push(action);
      // Clicking at (100, 100) misses everything (no pixel/rule change); clicking at (640, 360) succeeds.
      if (action.kind === 'click' && action.x === 640 && action.y === 360) {
        ruleSteps += 1;
        frameToken = `after-click-step-${ruleSteps}`;
      } else if (action.kind === 'press' && action.key === 'Space') {
        ruleSteps += 1;
        frameToken = `after-space-step-${ruleSteps}`;
      }
    },
    async probeBackgroundProgress() {
      return { hasDevBridge: true, ruleSteps };
    },
    async close() {},
  });

  return { factory, executed };
}

describe('Phase 2A: Pixel-only isolated playtest command', () => {
  it('rejects DOM selectors, testIds, and internal rule fields in physical input validation', () => {
    expect(validatePlaytestAction({ kind: 'click', x: 100, y: 200 })).toBeNull();
    expect(validatePlaytestAction({ kind: 'press', key: 'Space' })).toBeNull();
    expect(validatePlaytestAction({ kind: 'click', x: 100, y: 200, selector: '#btn' })).toMatch(/Forbidden/);
    expect(validatePlaytestAction({ kind: 'click', x: 100, y: 200, testId: 'btn-buy' })).toMatch(/Forbidden/);
    expect(validatePlaytestAction({ kind: 'dispatch', ruleAction: { kind: 'buy' } })).toMatch(/Forbidden/);
    expect(validatePlaytestAction({ kind: 'wait', ms: 999999 })).toMatch(/wait requires/);
  });

  it('parses CLI arguments for playtest start/input/capture/finish cleanly', () => {
    const parsedStart = parseCliArgs([
      'playtest',
      'start',
      '--cdp',
      'http://127.0.0.1:9222',
      '--persona',
      'first-time-novice',
      '--budget',
      '25',
    ]);
    expect(parsedStart.parseError).toBeUndefined();
    expect(parsedStart.playtestRequest).toMatchObject({
      op: 'start',
      cdp: 'http://127.0.0.1:9222',
      personaId: 'first-time-novice',
      budget: 25,
    });

    const parsedInput = parseCliArgs([
      'playtest',
      'input',
      '--session-dir',
      'test-results/pt-1',
      '--action',
      '{"kind":"click","x":640,"y":360}',
      '--expectation',
      'Button highlights',
      '--matched-expectation',
    ]);
    expect(parsedInput.parseError).toBeUndefined();
    expect(parsedInput.playtestRequest).toMatchObject({
      op: 'input',
      sessionDir: 'test-results/pt-1',
      action: { kind: 'click', x: 640, y: 360 },
      expectation: 'Button highlights',
      matchedExpectation: true,
    });
  });

  it('runs a full isolated playtest lifecycle without leaking internal state or revisions to the agent', async () => {
    const tmpRoot = makeWorkspaceTempDir('.tmp-playtest-phase2-');
    onTestFinished(() => rmSync(tmpRoot, { recursive: true, force: true }));
    const { factory, executed } = createMockDriverFactory();

    const startRes = await runPlaytestCommand(
      {
        op: 'start',
        artifactDir: tmpRoot,
        personaId: 'first-time-novice',
        budget: 2,
      },
      factory,
    );
    expect(startRes.ok).toBe(true);
    const startData = startRes.data as Record<string, unknown>;
    expect(startData.remainingBudget).toBe(2);
    expect(startData.frame).toBe('frame-000.png');
    // Must never leak rule revision, state, or dev bridge info.
    expect(startData).not.toHaveProperty('ruleSteps');
    expect(startData).not.toHaveProperty('baselineRuleSteps');
    expect(startData).not.toHaveProperty('hasDevBridge');
    expect(startData).not.toHaveProperty('state');

    const sessionDir = startData.sessionDir as string;

    // Input 1: ineffective click (pixels and rules unchanged) + mismatched expectation.
    const step1 = await runPlaytestCommand(
      {
        op: 'input',
        sessionDir,
        action: { kind: 'click', x: 100, y: 100 },
        expectation: 'Should start run',
        observation: 'Nothing happened',
        matchedExpectation: false,
      },
      factory,
    );
    expect(step1.ok).toBe(true);
    const step1Data = step1.data as Record<string, unknown>;
    expect(step1Data).toMatchObject({ stepIndex: 1, remainingBudget: 1, frame: 'frame-001.png' });
    expect(step1Data).not.toHaveProperty('ruleStepDelta');
    expect(step1Data).not.toHaveProperty('effective');

    // Input 2: effective click at center.
    const step2 = await runPlaytestCommand(
      {
        op: 'input',
        sessionDir,
        action: { kind: 'click', x: 640, y: 360 },
        expectation: 'Starts game',
        observation: 'Screen transitioned',
        matchedExpectation: true,
      },
      factory,
    );
    expect(step2.ok).toBe(true);
    expect((step2.data as Record<string, unknown>).remainingBudget).toBe(0);

    // Input 3: budget exhausted -> STEP_LIMIT_EXCEEDED.
    const step3 = await runPlaytestCommand(
      {
        op: 'input',
        sessionDir,
        action: { kind: 'press', key: 'Space' },
      },
      factory,
    );
    expect(step3.ok).toBe(false);
    expect(step3.error?.code).toBe('STEP_LIMIT_EXCEEDED');

    // Capture without consuming budget still succeeds before finish.
    const capRes = await runPlaytestCommand({ op: 'capture', sessionDir }, factory);
    expect(capRes.ok).toBe(true);
    expect((capRes.data as Record<string, unknown>).frame).toBe('frame-003.png');

    // Finish writes agent-playtest record with private derived clarity metrics.
    const finRes = await runPlaytestCommand(
      {
        op: 'finish',
        sessionDir,
        comprehension: {
          goal: 'Survive incoming waves',
          howToLose: 'Core HP hits zero',
          bestMove: 'Clicking center start button',
        },
      },
      factory,
    );
    expect(finRes.ok).toBe(true);
    const recordPath = finRes.artifacts!.playtestRecord!;
    expect(existsSync(recordPath)).toBe(true);
    const record = JSON.parse(readFileSync(recordPath, 'utf8')) as PlaytestRecord;
    expect(record.source).toBe('agent-playtest');
    expect(record.isolated).toBe(true);
    expect(record.metrics.totalInputs).toBe(2);
    expect(record.metrics.firstEffectiveInputIndex).toBe(2);
    expect(record.metrics.ineffectiveInputCount).toBe(1);
    expect(record.metrics.ineffectiveInputRatio).toBe(0.5);
    expect(record.metrics.expectationMismatchCount).toBe(1);
    expect(record.metrics.pixelChangedCount).toBe(1);
    expect(record.comprehension?.goal).toBe('Survive incoming waves');
    expect(executed).toHaveLength(2);
  });
});

describe('Phase 2B: Multi-persona panel orchestrator & offline HTML heatmap report', () => {
  it('separates shared footage from independent runs and binds each veto to counterevidence', async () => {
    const root = makeWorkspaceTempDir('.tmp-persona-report-');
    onTestFinished(() => rmSync(root, { recursive: true, force: true }));
    const init = await initPersonaPanel({ genreId: 'anime-collector-rpg', preset: 'fast', outRoot: root });
    const { panelDir } = init;
    const { factory } = createMockDriverFactory();
    vi.useFakeTimers({ toFake: ['Date'] });
    onTestFinished(() => { vi.useRealTimers(); });
    const start = await runPlaytestCommand({ op: 'start', artifactDir: root }, factory);
    const { sessionDir } = start.data as {sessionDir: string};
    vi.advanceTimersByTime(1000);
    await runPlaytestCommand({ op: 'input', sessionDir, action: { kind: 'click', x: 100, y: 100 } }, factory);
    vi.advanceTimersByTime(1000);
    await runPlaytestCommand({ op: 'input', sessionDir, action: { kind: 'click', x: 640, y: 360, button: 'right' } }, factory);
    const finish = await runPlaytestCommand({ op: 'finish', sessionDir }, factory);
    for (const { personaId } of init.roster) {
      const packet = attachPersonaRun({ panelDir, personaId, playtestRecordPath: finish.artifacts!.playtestRecord! });
      const { reviewTemplate: review, steps } = JSON.parse(readFileSync(packet.packet, 'utf8'));
      const novice = personaId === 'first-time-novice';
      review.domains['ux-feel'] = { score: novice ? 1 : 4, reach: 'operated', fact: 'Right click opened a panel',
        summary: novice ? 'The unexplained icons block progression' : 'The panel made progression clear',
        evidence: [steps[1].evidence] };
      review.verdict = novice ? 'not-recommended' : 'recommended';
      if (novice) {
        review.vetoTriggered = ['jargon-wall'];
        review.vetoChecks['jargon-wall'] = { confirmed: true, evidence: steps[1].evidence,
          counterexample: 'Check whether right-click explains the icons', reason: 'Menu appeared but did not explain them' };
      }
      review.facts = { bestMoment: 'Panel opens', worstOrBoringMoment: 'First miss', exploitOrConfusion: 'Icons' };
      writeFileSync(join(packet.reviewsDir, `${personaId}.json`), JSON.stringify(review));
    }
    const { report, htmlPath } = await aggregateAndRenderPersonaPanel({ panelDir });
    expect(report.valid).toBe(true);
    expect(report.counts).toEqual({ reviews: 4, captures: 1, independent: 0, humans: 0 });
    expect(report.divergenceAlerts.map(a => a.domain)).toContain('ux-feel');
    expect(report.vetoAlerts[0]?.triggers).toEqual(['jargon-wall']);
    expect(existsSync(htmlPath)).toBe(true);
    const filename = join(init.reviewsDir, 'first-time-novice.json');
    const bad = JSON.parse(readFileSync(filename, 'utf8'));
    bad.playDurationSec = 180;
    bad.domains['ux-feel'].evidence[0].ref = 'frame-001.png';
    bad.vetoChecks = {};
    bad.domains['audio-soundscape'] = { score: 4, reach: 'observed', fact: 'Noise', summary: 'clear',
      evidence: [{ sessionId: bad.captureSessionId, kind: 'audio-envelope', ref: 't:100ms' }] };
    bad.domains['balance-economy'].score = 'not-applicable';
    bad.domains['systems-content'].reach = 'verified';
    writeFileSync(filename, JSON.stringify(bad));
    const audit = await validatePanelReviews({ panelDir });
    expect(audit.issues.map(i => i.code)).toEqual(expect.arrayContaining([
      'DURATION_MISMATCH', 'STEP_FRAME_MISMATCH', 'VETO_NEEDS_RECHECK', 'UNVERIFIED_TIMESTAMP', 'UNDECLARED_NA', 'UNVERIFIED_REACH',
    ]));
    const invalid = (await aggregateAndRenderPersonaPanel({ panelDir })).report;
    expect(invalid.valid).toBe(false);
    expect(invalid.vetoAlerts).toEqual([]);
    expect(invalid.rosterMissing).toContain('first-time-novice');
    expect(invalid.domains.find(d => d.domain === 'ux-feel')?.weightedBars).toBe(4);
    writeFileSync(join(sessionDir, 'frame-002.png'), 'replaced');
    const changed = (await aggregateAndRenderPersonaPanel({ panelDir })).report;
    expect(changed.counts.reviews).toBe(0);
    expect(changed.weightedRecommendation.recommendedShare).toBeNull();
  });

  it('supports list-genres and list-personas via the CLI entrypoint', () => {
    const genres = spawnSync(
      process.execPath,
      ['scripts/play-evidence/persona-panel.mjs', 'list-genres'],
      { encoding: 'utf8', timeout: 15_000 },
    );
    expect(genres.status).toBe(0);
    const parsedGenres = JSON.parse(genres.stdout) as Array<{ id: string }>;
    expect(parsedGenres).toHaveLength(15);
    expect(parsedGenres.some((g) => g.id === 'douyin-minigame')).toBe(true);

    const personas = spawnSync(
      process.execPath,
      ['scripts/play-evidence/persona-panel.mjs', 'list-personas', '--multiplayer'],
      { encoding: 'utf8', timeout: 15_000 },
    );
    expect(personas.status).toBe(0);
    const parsedPersonas = JSON.parse(personas.stdout) as Array<{ id: string }>;
    expect(parsedPersonas).toHaveLength(16);
  });
});
