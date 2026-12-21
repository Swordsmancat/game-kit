import assert from 'node:assert/strict';
import { bundle } from '../modules.mjs';
import { buildId, catalog, context } from './catalog.mjs';

const { api } = await bundle(`export {fresh,record} from './v33/core/tape';
export {idle,Left,Right,Action,Pointer} from './v33/core/types';
${[...catalog.keys()].map(id => `export {pilot as ${id}} from './v33/${id}/core/pilot';`).join('\n')}`);
const { idle, Left, Right, Action, Pointer } = api;
const held = { ...idle, mask: Action };
const key = mask => ({ ...idle, mask });
const shortcuts = {
  glide: s => s.frame % 12 < 6 ? held : idle,
  crane: s => s.frame % 6 ? idle : held,
  diner: s => s.frame % 32 < 28 ? { mask: Pointer, x: 140, y: 340 } : idle,
  drums: s => s.frame % 30 === 0 ? key(s.frame % 60 ? Right : Left) : idle,
  duel: s => s.frame % 30 === 0 ? key(s.frame % 60 ? Right : Left) : idle,
  swarm: s => ({ mask: Pointer, x: Math.round(400 + Math.cos(s.tick / 80) * 360), y: Math.round(250 + Math.sin(s.tick / 80) * 160) }),
};
function simulate(game, seed, policy) {
  const { rules, turns, id } = game;
  const tape = api.fresh(seed);
  let state = rules.init(seed);
  while (!state.end) {
    const input = policy(state);
    const next = rules.step(state, input);
    api.record(tape, input, turns);
    assert.equal(next.frame, tape.frames, `${id} did not advance`);
    assert.ok(next.frame <= (turns ? 40 : 3600), `${id} ran past its time limit`);
    state = next;
  }
  assert.deepEqual(rules.step(state, held), state, `${id} changed after settlement`);
  const result = context.replay(rules, tape, turns);
  assert.deepEqual(result?.state, state, `${id} replay mismatch`);
  return result.stats;
}

const rows = [];
for (const game of catalog.values()) {
  for (const seed of [0, 1]) {
    const { id, turns } = game;
    const path = simulate(game, seed, api[id]);
    assert.ok(path.end.won && path.special > 0 && path.hits > 0, `${id} ${seed} missed goal or signature`);
    const shortcutsWon = [];
    if (!turns) {
      for (const [kind, strategy] of Object.entries({ idle: () => idle, hold: () => id === 'duel' ? key(Left) : held, repeat: shortcuts[id] })) {
        if (simulate(game, seed, strategy).end.won) shortcutsWon.push(kind);
      }
      assert.ok(!shortcutsWon.includes('idle'), `${id} wins without input`);
    }
    rows.push({ id, seed, path, shortcutsWon: turns ? null : shortcutsWon });
  }
}
console.log(JSON.stringify({ build: buildId, scope: '两种起点的可行路线和固定操作反例，不预测玩家偏好。', rows }, null, 2));
