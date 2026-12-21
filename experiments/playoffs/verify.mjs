import assert from 'node:assert/strict';
import { accept, begin, present } from './session.mjs';

function controls(html) {
  // A CSS selector such as [data-play="left"] may outlive the button it styles.
  const markup = html.replace(/<style\b[^>]*>[\s\S]*?<\/style>/giu, '');
  return new Set([...markup.matchAll(/\bdata-play\s*=\s*["']([\w-]+)["']/gu)].map(match => match[1]));
}

/** Check public inputs through entire runs including the fixed opening and both uint32 extremes. */
export function verifyEntry(key, { rules, render }, tools) {
  const examples = new Map();
  for (const seed of [0, 1, 0xffff_ffff, 7345]) {
    const log = [];
    let state = rules.start(seed);
    let roll = 613;
    for (;;) {
      const at = `${key} seed=${seed} step=${log.length}`;
      const snapshot = structuredClone(state);
      const moves = rules.moves(state);
      const html = render(state);
      const end = rules.end(state);
      assert.deepEqual(controls(html), new Set(moves), `${at}: playable controls`);
      assert.equal(moves.length, new Set(moves).size, `${at}: duplicate choices`);
      assert.equal(moves.length === 0, end !== null, `${at}: dead end`);
      assert.doesNotMatch(html, /<script\b|\bon(?:click|pointerdown|load)\s*=|\b(?:NaN|undefined|Infinity)\b/i, at);
      if (tools) {
        const { analysis, family } = tools;
        for (const move of moves) examples.set(family(move), move);
        const { pressure, output } = analysis.pacing(state);
        assert.ok(pressure >= 0 && pressure <= 1 && Number.isFinite(output) && Number.isFinite(analysis.progress(state)), at);
        assert.equal(analysis.anomaly(state), null, at);
        if (!end) {
          const copy = analysis.redraw(state, 743 + log.length);
          assert.deepEqual(rules.moves(copy), moves, `${at}: redraw changed legal actions`);
          assert.equal(render(copy) === html, true, `${at}: redraw changed visible information`);
          assert.deepEqual(analysis.redraw(analysis.redraw(state, 391), 743 + log.length), copy, `${at}: inconsistent hidden information`);
        }
      }
      if (end) {
        assert.ok(log.length && end.title && end.detail && typeof end.won === 'boolean', at);
        assert.deepEqual(log.reduce(rules.apply, rules.start(seed)), state, `${at}: replay`);
        break;
      }
      assert.ok(log.length < 40, `${at}: exceeded action limit`);
      roll = (Math.imul(1664525, roll) + 1013904223) >>> 0;
      const move = moves[seed === 0 ? 0 : seed === 1 ? moves.length - 1 : roll % moves.length];
      const next = rules.apply(state, move);
      assert.deepEqual(state, snapshot, `${at}: mutated previous state`);
      assert.notDeepEqual(next, state, `${at}: no change after ${move}`);
      state = next;
      log.push(move);
    }
  }
  return examples;
}

/** Try to skip, replay a stale move, disclose early, change a ballot and write after finalization. */
export function verifyBallot(briefs, slots, catalog, version) {
  const s = begin(briefs, slots, 'isolated', 'e2e', version);
  const send = (type, params, expected = true) => {
    const previous = structuredClone(s);
    assert.equal(accept(s, { type, revision: s.revision, ...params }, catalog), expected, type);
    if (!expected) assert.deepEqual(s, previous, `Rejected ${type} changed progress`);
  };
  const view = () => present(s, catalog, briefs);
  const blind = () => {
    const json = JSON.stringify(view());
    assert.doesNotMatch(json, /"(?:kit|entries|condition|build|source|seed|history|runs)":/);
    for (const key of Object.keys(slots)) assert.equal(json.includes(key), false);
  };
  assert.ok([2, 3].includes(s.pairs.filter(p => p.kit === 'a').length));
  assert.deepEqual(new Set(s.pairs.map(p => p.id)), new Set(briefs.map(b => b.id)));
  send('visit', { index: 1 }, false);
  send('play', { move: 'forged' }, false);
  for (const [i, pair] of s.pairs.entries()) {
    assert.equal(s.index, i);
    send('side', { side: 'b' }, false);
    send('reveal', {}, false);
    const initial = view().html;
    for (const side of ['a', 'b']) {
      blind();
      send('vote', { vote: 'a' }, false);
      const move = [...controls(view().html)][0];
      send('play', { move });
      send('play', { move, revision: s.revision - 1 }, false);
      if (side === 'a') send('side', { side: 'b' });
    }
    const b = view().html;
    send('side', { side: 'a' });
    send('retry', {});
    assert.equal(view().html === initial, true, 'Retry changed initial board');
    send('play', { move: [...controls(initial)][0] });
    send('new', {});
    assert.ok(pair.runs.a.seed > 0 && pair.runs.a.seed <= 0xffff_ffff);
    const period = catalog[pair.entries.a].rules.openingPeriod;
    if (period) {
      assert.notEqual(view().html, initial, 'New game repeated the same cyclic opening');
      send('play', { move: [...controls(view().html)][0] });
      const prior = pair.runs.a.seed;
      send('new', {});
      assert.notEqual(pair.runs.a.seed % period, prior % period);
    }
    send('side', { side: 'b' });
    assert.equal(view().html === b, true, 'Switching boards reset progress');
    send('return', { choice: 'a' }, false);
    send('vote', { vote: 'tie' });
    if (version === 2) {
      send('reveal', {}, false);
      send('visit', { index: i + 1 }, false);
      send('return', { choice: 'tie' }, false);
      send('return', { choice: 'both', reason: '想'.repeat(161) }, false);
      send('return', { choice: ['a', 'b', 'both', 'neither', 'unsure'][i] });
    }
  }
  blind();
  send('visit', { index: 0 });
  send('vote', { vote: 'b' });
  if (version === 2) send('return', { choice: 'neither', reason: '更喜欢乙，但不想重玩' });
  blind();
  send('reveal', {});
  send('vote', { vote: 'a' }, false);
  send('return', { choice: 'both' }, false);
  if (version === 2) {
    assert.deepEqual(view().results.map(p => p.returnChoice), ['neither', 'b', 'both', 'neither', 'unsure']);
    assert.equal(view().results[0].reason, '更喜欢乙，但不想重玩');
  }
  assert.deepEqual(view().results.map(p => p.vote), ['b', 'tie', 'tie', 'tie', 'tie']);
  for (const [i, { kit }] of view().results.entries()) assert.equal(slots[s.pairs[i].entries[kit]].condition, 'kit');
}
