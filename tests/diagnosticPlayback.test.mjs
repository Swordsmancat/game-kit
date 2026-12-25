import { expect, it } from 'vitest';
import { FloatingTextLayout } from '@game-kit/plugin-pixel-stage/pure';
import { createEventPlaybackQueue } from '@game-kit/plugin-runtime/pure';
import { move, start } from '../.agents/skills/game-design/examples/snowline-patrol.ts';
import { analyzeReadability } from '../scripts/play-evidence/readability.mjs';
import { createProjectionSampler } from '../scripts/play-evidence/projection.mjs';
import { analyzeDecision } from '../scripts/play-evidence/decision.mjs';

// Projected labels from the existing queue and layout, not pixels or a second rule implementation.
function patrol(mode, speed, pauseMs, { skipAt, reducedMotion = false } = {}) {
  const viewport = { width: 320, height: 180 };
  const layout = new FloatingTextLayout(viewport);
  const queue = createEventPlaybackQueue();
  const observer = createProjectionSampler({ viewport });
  const expected = [];
  let elapsed = 0, state = start(7);
  for (const [id, duration] of [['scout', 120], ['take', 40], ['right', 120]]) {
    state = move(state, id);
    const due = elapsed / speed + (elapsed ? pauseMs : 0);
    expected.push({ id, target: 'party', ms: Math.min(skipAt ?? Infinity, due) });
    queue.enqueue(id, duration);
    elapsed += duration;
  }
  queue.setSpeed(speed);
  for (let ms = 0; ms <= elapsed / speed + pauseMs + 40; ms += 40) {
    if (ms < pauseMs) queue.pause();
    else queue.resume();
    const skipped = ms === skipAt ? queue.skipAll() : undefined;
    const active = queue.active;
    const targets = [{ id: 'party', x: reducedMotion ? 160 : 160 - Math.max(0, ms - pauseMs) / 10, y: 96 }];
    const labels = [];
    if (active) {
      layout.reset();
      const anchor = layout.place(targets[0].x, targets[0].y, 28, 12);
      if (anchor) labels.push({ id: 'slot', generation: expected.findIndex(item => item.id === active.event),
        freezeOnPause: true, events: [active.event], target: 'party',
        x: anchor.x - 14, y: anchor.y - 12, width: 28, height: 12 });
      else observer.layout(ms, { event: active.event, kind: 'refused', reason: 'no-space' });
    }
    observer.sample(ms, () => ({ targets, labels, cursor: { event: active?.event ?? null,
      elapsedMs: active?.elapsedMs ?? 0, speed: queue.speed, paused: queue.paused, reducedMotion, skipped } }));
    queue.tick(40);
  }
  return { id: mode, mode, scene: 'patrol-7', outcome: state, expected, ...observer.stop({ complete: !queue.pendingCount }) };
}

it('keeps the intermediate claim in the denominator even if 4× playback skips over it without changing the battle', () => {
  const report = analyzeReadability({ build: 'winter-5', tracks: [patrol('normal', 1, 0), patrol('paused', 1, 80), patrol('fast', 4, 0)] });
  expect(report.scenes[0]).toMatchObject({ outcome: 'same', expected: 'same' });
  const [normal, paused, fast] = report.tracks;
  expect(normal.outcome).toMatchObject({ carried: true, stamina: 1 });
  expect(normal.summary).toMatchObject({ expected: 3, sampled: 3, missed: 0 });
  expect(paused.events[1]).toMatchObject({ firstMs: 200, delayMs: 0 });
  expect(paused.motion.maxScreen).toMatchObject({ screenPx: 4, relativePx: 0 });
  expect(paused.cursors.slice(0, 4)).toMatchObject([
    { ms: 0, paused: true, event: 'scout', elapsedMs: 0 }, { ms: 40, paused: true, elapsedMs: 0 },
    { ms: 80, paused: false, elapsedMs: 0 }, { ms: 120, paused: false, elapsedMs: 40 },
  ]);
  expect(paused.risks).toMatchObject({ pausedMotion: [], pausedExit: [] });
  expect(fast.cursors[1]).toMatchObject({ ms: 40, event: 'right', speed: 4 });
  expect(fast.summary).toMatchObject({ expected: 3, sampled: 2, missed: 1 });
  expect(fast.events[1]).toMatchObject({ id: 'take', status: 'missed' });
});

it('preserves the rule result when a paused queue is skipped or the camera is held still', () => {
  const report = analyzeReadability({ build: 'winter-5', tracks: [patrol('normal', 1, 0),
    patrol('skip', 1, 80, { skipAt: 40 }), patrol('still', 1, 0, { reducedMotion: true })] });
  expect(report.scenes[0]).toMatchObject({ outcome: 'same', expected: 'same' });
  const [, skip, still] = report.tracks;
  expect(skip.cursors[1]).toMatchObject({ ms: 40, event: null, paused: true, skipped: ['scout', 'take', 'right'] });
  expect(skip.risks.pausedExit).toEqual([]);
  expect(skip.summary).toMatchObject({ sampled: 1, missed: 2, refused: 0 });
  expect(still.cursors[2].reducedMotion).toBe(true);
  expect(still.motion.maxScreen).toMatchObject({ screenPx: 0, relativePx: 0 });
  expect(still.summary).toMatchObject({ sampled: 3, missed: 0 });
});

it('does not grant knowledge of the patrol formation before scouting even though the same two exits are replayable', () => {
  const actions = ['left', 'right'];
  const situations = [7, 8].map(seed => {
    const state = move(move(start(seed), 'scout'), 'take');
    const prefix = JSON.stringify(state);
    return { id: `pass-${seed}`, visible: state.formation, start: prefix,
      results: actions.map(action => ({ start: prefix, action, cost: 1, value: move(state, action).stamina })) };
  });
  const { samples: [after, blind] } = analyzeDecision({ build: 'winter-5', actions, budget: 1,
    objective: { metric: 'stamina', direction: 'max', threshold: 1 },
    samples: [{ id: 'scout', cohort: 'exercise', situations }, { id: 'precommit', cohort: 'control',
      situations: situations.map(s => ({ ...s, visible: 'mountain pass' })) }] });
  expect(after.common).toEqual([]);
  expect(after.visible.choices.map(c => c.action)).toEqual(['right', 'left']);
  expect(after.visible.gain.met).toBe(1);
  expect(blind.visible.gain.met).toBe(0);
  expect(blind.oracle.gain.met).toBe(1);
});
