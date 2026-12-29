import { describe, expect, it } from 'vitest';
import { assessObservation, recipes } from '../scripts/play-evidence/observation.mjs';

// Independent measurements for the first two steps of the normal shop route.
const route = recipes['outpost-compass'];
const recipe = { ...route, samples: route.samples.slice(0, 3) };
const pixels = [
  { frame: { changed: 0 }, motion: [null, null] },
  { frame: { changed: 20, inRegion: 20 }, motion: [{ changed: 560, inRegion: 40 }, { changed: 580, inRegion: 45 }] },
  { frame: { changed: 40, inRegion: 15 }, motion: [{ changed: 240, inRegion: 75 }, { changed: 255, inRegion: 75 }] },
];
const visible = (text, enabled = true) => ({ status: 'visible', enabled, text });
const merchant = 'btn-open-merchant';
const compass = 'btn-buy-relic-compass';
function timeline(price, balance) {
  const point = { x: 100, y: 220 };
  const input = number => ({ point, number, target: visible('') });
  const shot = (name, at, state, events, targets, input) => ({ name, origin: 30, ms: 30 + at, state, events, targets, input });
  const start = { phase: 'opening', gold: 20, bag: [], score: 0, pendingAnimCount: 0 };
  const offers = sold => ({
    [compass]: visible(`遗物罗盘 (${price}g)${sold ? ' [SOLD]' : ''}`, !sold),
    'btn-buy-ember-flask': visible('余烬烧瓶 (20g)', sold),
  });
  const bag = visible('Bag (0): -');
  return {
    device: { viewport: { width: 1280, height: 720 } }, errors: [],
    inputs: [merchant, compass].map((target, i) => ({ type: 'click', step: i + 1, button: 0, ms: 530 + 750 * i, ...point, target })),
    shots: [
      shot('opening', 0, start, [], { 'stat-gold': visible('Gold 20'), 'stat-bag': bag, [merchant]: visible('Merchant') }, input(1)),
      shot('shop', 750, { ...start, phase: 'playing', gold: 40 }, [{ kind: 'opening_selected', doctrine: 'merchant' }],
        { 'stat-gold': visible('Gold 40'), 'stat-bag': bag, ...offers(false) }, input(2)),
      shot('purchase', 1400, { phase: 'playing', gold: balance, score: 40, bag: ['relic-compass'], pendingAnimCount: 1 },
        [{ kind: 'item_bagged', itemId: 'relic-compass', cost: price, bagCount: 1 }],
        { 'stat-gold': visible(`Gold ${balance}`), 'stat-bag': visible('Bag (1): relic-compass'), ...offers(true),
          'playback-toast': visible('Animating bag: relic-compass (pending=1)') }),
    ],
  };
}
const assess = (after, frames = pixels) => assessObservation(recipe, [timeline(15, 25), after], frames);

describe('normal-entry project observations', () => {
  it('separates the intended first price difference from a stale debit and duplicate delivery', () => {
    const changed = timeline(12, 28);
    const valid = assess(changed);
    expect(valid).toMatchObject({ ok: true, firstDifference: 'shop', firstAnomaly: null });
    expect(valid.samples[2].differences).toContainEqual({ path: 'events.0.cost', before: 15, after: 12 });
    expect(assess(timeline(12, 25)).firstAnomaly).toMatchObject({ name: 'purchase', field: 'state.gold', actual: 25, expected: 28 });
    changed.shots[2].state.bag.push('relic-compass');
    expect(assess(changed).firstAnomaly.field).toBe('state.bag');
  });
  it('requires both a single real purchase event and a current player-facing balance', () => {
    const after = timeline(12, 28);
    const { events, targets } = after.shots[2];
    events.push(events[0]);
    expect(assess(after).firstAnomaly).toMatchObject({ field: 'events', side: 'after' });
    events.pop();
    targets['stat-gold'].text = 'Gold 25';
    expect(assess(after).firstAnomaly).toMatchObject({ field: 'feedback.stat-gold', expected: 'Gold 28' });
  });
  it('finds an obscured offer before downstream missing clicks and does not count hidden text', () => {
    const after = timeline(12, 28);
    after.shots[1].targets[compass].status = 'occluded';
    after.inputs.pop(); after.shots.pop();
    const report = assess(after);
    expect(report.firstAnomaly).toMatchObject({ name: 'shop', side: 'after', field: `controls.${compass}.status`, actual: 'occluded' });
    expect(report.samples[1].observations[1].feedback).not.toHaveProperty(compass);
  });
  it('rejects a misdirected, duplicated or late physical click even with matching game results', () => {
    const after = timeline(12, 28);
    after.inputs[1].target = 'dialog';
    expect(assess(after).firstAnomaly.field).toBe('input.click');
    after.inputs.push(after.inputs[1]);
    expect(assess(after).firstAnomaly.field).toBe('input.count');
    const late = timeline(12, 28);
    late.inputs[1].ms += 200;
    expect(assess(late).firstAnomaly.field).toBe('input.at');
  });
  it('does not use unrelated animation as proof of a changed label or frozen purchase', () => {
    const frames = structuredClone(pixels);
    frames[1].frame.inRegion = 0;
    frames[2].motion[1].inRegion = 0;
    const report = assess(timeline(12, 28), frames);
    expect(report.firstAnomaly.field).toBe(`pixels.${compass}`);
    expect(report.issues).toContainEqual(expect.objectContaining({ field: 'motion.playback-toast', side: 'after' }));
  });
});
