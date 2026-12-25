import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { runPlaytestCommand } from '@game-kit/game-cli';
import { runLivePanel } from '../scripts/play-evidence/persona-live.mjs';

function workspace() {
  const root = resolve('test-results');
  mkdirSync(root, { recursive: true });
  const dir = mkdtempSync(join(root, '.synthetic-live-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// Deterministic test driver. Ambient motion advances both pixels and rule ticks independently of hits.
async function syntheticSession() {
  let tick = 0;
  const driver = {
    async getViewport() { return { width: 640, height: 360 }; },
    async performInput(action) { if (action.kind !== 'press') tick++; },
    async screenshot(path) { writeFileSync(path, `synthetic frame ${tick}`); },
    async probeBackgroundProgress() { return { ruleSteps: tick, hasDevBridge: true }; },
  };
  const factory = async () => driver;
  const start = await runPlaytestCommand({ op: 'start', artifactDir: workspace() }, factory);
  return (request) => runPlaytestCommand({ ...request, sessionDir: start.data.sessionDir }, factory);
}

function syntheticPanel() {
  const panelDir = workspace();
  const roster = ['first-time-novice', 'time-filler-casual', 'puzzle-purist'].map(personaId => ({ personaId }));
  const conditions = { build: 'synthetic', platform: 'browser', scenario: 'square', seed: '42', model: 'fixture', prompt: 'v1' };
  writeFileSync(join(panelDir, 'panel.json'), JSON.stringify({ formatVersion: 2, panelId: 'synthetic', conditions, roster }));
  mkdirSync(join(panelDir, 'explore'));
  for (const { personaId } of roster) {
    writeFileSync(join(panelDir, 'explore', `${personaId}.json`), JSON.stringify({
      personaId, primaryMotivations: ['discovery'], vetoTriggers: ['never-send'],
      behavior: { reactionDelayMs: 30, minActionIntervalMs: 10, maxPointerSpeedPxPerSec: 2000, playstyleFlags: ['never-send'] },
    }));
  }
  const guide = join(panelDir, 'guide.json');
  writeFileSync(guide, JSON.stringify({ reward: 'inspect color' }));
  const controller = join(panelDir, 'controller.mjs');
  return { panelDir, guide, controller };
}

describe('Synthetic playtest attribution', () => {
  it('leaves changing and stationary frames unknown until a deliberate input has an explicit result', async () => {
    const play = await syntheticSession();
    await play({ op: 'input', action: { kind: 'wait', ms: 2000 }, matchedExpectation: true });
    await play({ op: 'input', action: { kind: 'move', x: 15, y: 5 }, matchedExpectation: false });
    await play({ op: 'input', action: { kind: 'click', x: 10, y: 20 } });
    await play({ op: 'input', action: { kind: 'press', key: 'Space' } });
    const final = await play({ op: 'finish' });
    const record = JSON.parse(readFileSync(final.artifacts.playtestRecord, 'utf8'));
    expect(record.steps.map(step => step.effective)).toEqual([null, null, null, null]);
    expect(record.metrics).toMatchObject({ totalInputs: 4, waitCount: 1, moveCount: 1, deliberateInputCount: 2,
      pixelChangedCount: 3, unknownInputCount: 2, ineffectiveInputCount: 0, ineffectiveInputRatio: null,
      firstEffectiveInputIndex: null });
  });

  it('keeps the original step index, excludes unknowns from the ratio and prevents retroactive changes', async () => {
    const play = await syntheticSession();
    await play({ op: 'input', action: { kind: 'wait', ms: 50 } });
    await play({ op: 'input', action: { kind: 'click', x: 1, y: 2 }, expectation: 'opens' });
    await play({ op: 'input', action: { kind: 'move', x: 5, y: 6 } });
    await play({ op: 'input', action: { kind: 'press', key: 'Space' }, expectation: 'stays still' });
    await play({ op: 'input', action: { kind: 'click', x: 2, y: 3 } });
    const miss = { stepIndex: 2, observation: 'ambient only', matchedExpectation: false };
    const hit = { stepIndex: 4, observation: 'motion stopped', matchedExpectation: true };
    const duplicate = await play({ op: 'finish', observations: [miss, { ...hit, stepIndex: 2 }] });
    expect(duplicate.error.code).toBe('INVALID_PLAN');
    const final = await play({ op: 'finish', observations: [miss, hit] });
    expect(final.data.metrics).toMatchObject({ firstEffectiveInputIndex: 4, ineffectiveInputCount: 1,
      effectiveInputCount: 1, unknownInputCount: 1, ineffectiveInputRatio: 0.5 });
    expect((await play({ op: 'finish', observations: [{ ...miss, matchedExpectation: true }] })).ok).toBe(false);
    const record = JSON.parse(readFileSync(final.artifacts.playtestRecord, 'utf8'));
    expect(record.steps.map(step => step.effective)).toEqual([null, false, null, true, null]);
    expect(record.steps[1]).toMatchObject({ pixelChanged: true, ruleStepDelta: 1, ...miss });
  });
});

describe('Live runner on synthetic fixtures', () => {
  it('rejects duplicate trials, path traversal and malformed guidance before launching a browser', async () => {
    const options = { ...syntheticPanel(), url: 'http://localhost:3210' };
    writeFileSync(options.controller, 'throw new Error("must not start")');
    await expect(runLivePanel({ ...options, personas: ['first-time-novice', 'first-time-novice'] })).rejects.toThrow(/distinct/);
    await expect(runLivePanel({ ...options, personas: ['../reviews'] })).rejects.toThrow(/distinct/);
    await expect(runLivePanel({ ...options, url: 'https://example.org' })).rejects.toThrow(/local/);
    writeFileSync(options.guide, JSON.stringify({ system: { target: 'anything' } }));
    await expect(runLivePanel(options)).rejects.toThrow(/Guide/);
  });

  it.runIf(process.platform === 'win32' || process.env.E2E_CHANNEL)('isolates controllers, binds observations to pixels, preserves the guided page and quarantines invalid replies', async () => {
    const options = syntheticPanel();
    const server = createServer((_req, res) => {
      res.setHeader('Content-Type', 'text/html');
      res.end(`<body><script>
        document.body.style.background = localStorage.color || 'blue';
        onclick = () => document.body.style.background = localStorage.color = 'red';
      </script></body>`);
    });
    await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
    onTestFinished(() => new Promise(resolveClose => server.close(resolveClose)));
    writeFileSync(options.controller, `
      import { createInterface } from 'node:readline';
      let persona, opening, changed;
      for await (const line of createInterface({ input: process.stdin })) {
        const { requestId, personaId, pngBase64, phase, guide, remainingBudget } = JSON.parse(line);
        persona ??= personaId;
        if (persona !== personaId || line.includes('never-send') || line.includes('prompt') ||
            (phase === 'blind' && guide)) throw Error('leaked another trial or scoring data');
        const send = decision => console.log(JSON.stringify({ requestId, ...decision }));
        if (persona === 'puzzle-purist') send({ requestId: 'stale', stopReason: 'voluntary', reason: 'stale' });
        else if (phase === 'guided') {
          if (guide.reward !== 'inspect color' || changed !== pngBase64) throw Error('page or controller reset');
          send({ stopReason: 'satisfied', reason: 'saw color' });
        } else if (!opening) {
          opening = pngBase64;
          send({ action: { kind: 'click', x: 40, y: 40 }, stage: 'opening', target: 'field', expectation: 'color changes' });
        } else if (pngBase64 !== opening) {
          changed = pngBase64;
          const previous = { observation: 'color changed', matchedExpectation: true };
          if (persona === 'first-time-novice') send({ previous, stopReason: 'voluntary', reason: 'no more choices' });
          else if (remainingBudget) send({ previous, action: { kind: 'wait', ms: 15 }, target: 'field', expectation: 'stable', stage: 'unknown' });
          else send({ previous: { observation: 'unchanged' } });
        } else throw Error('no visible change');
      }
    `);
    const runs = await runLivePanel({ ...options, url: `http://127.0.0.1:${server.address().port}/`,
      channel: process.env.E2E_CHANNEL, round: 2, budget: 2, controllerTimeoutMs: 3000 });
    expect(runs.map(run => [run.phase, run.stopReason])).toEqual([
      ['blind', 'voluntary'], ['guided', 'satisfied'], ['blind', 'budget'], ['guided', 'satisfied'], ['blind', 'interrupted'],
    ]);
    expect(runs[4].error).toMatch(/requestId/);
    const [first, guided, second] = runs.map(run => JSON.parse(readFileSync(run.playtestRecordPath, 'utf8')));
    expect(first).toMatchObject({ panelId: 'synthetic', phase: 'blind', round: 2, stopDetail: 'no more choices' });
    expect(first.guide).toBeUndefined();
    expect(first.guideDigest).toBeUndefined();
    expect(guided.guideDigest).toBe(createHash('sha256').update(readFileSync(options.guide)).digest('hex'));
    expect(first.controllerDigest).toBe(createHash('sha256').update(readFileSync(options.controller)).digest('hex'));
    expect(first.steps[0]).toMatchObject({ stage: 'opening', target: 'field', expectation: 'color changes',
      observation: 'color changed', effective: true, beforeFrame: 'frame-000.png', frame: 'frame-001.png' });
    expect(first.steps[0].inputStartedMs).toBeGreaterThanOrEqual(30);
    expect(guided.trialId).toBe(first.trialId);
    expect(guided.sessionId).not.toBe(first.sessionId);
    expect(second.trialId).not.toBe(first.trialId);
    expect(second.metrics.durationMs).toBe(second.steps[1].elapsedMs);
    const opening = run => readFileSync(join(dirname(run.playtestRecordPath), 'frame-000.png'));
    expect(opening(runs[0]).equals(opening(runs[2]))).toBe(true);
    expect(opening(runs[0]).equals(opening(runs[1]))).toBe(false);
  }, 15_000);
});
