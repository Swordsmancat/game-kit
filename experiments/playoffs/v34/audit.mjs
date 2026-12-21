import assert from 'node:assert/strict';
import { bundle } from '../modules.mjs';
import { buildId, catalog, context, protocol } from './catalog.mjs';

const { api } = await bundle(`
  export {fresh,record} from './v33/core/tape';
  export {idle,Left,Right,Action,Pointer} from './v33/core/types';
  export {pilot as swarm} from './v33/swarm/core/pilot';
  export {pilot as duel} from './v33/duel/core/pilot';
  export {pilots as survival} from './v34/survival/core/pilots';
  export {pilots as rhythm} from './v34/rhythm/core/pilots';
`);
const { idle, Left, Right, Action, Pointer } = api;
const pilots = { swarm: api.swarm, duel: api.duel, ...api.survival, ...api.rhythm };
const key = mask => ({ ...idle, mask });
function run(id, seed, policy, source) {
  const { rules } = catalog.get(id);
  const tape = api.fresh(seed);
  let state = rules.init(seed);
  while (!state.end) {
    const input = policy(state);
    source?.push(input);
    state = rules.step(state, input);
    api.record(tape, input, false);
    assert.equal(state.frame, tape.frames, `${id} did not advance`);
    assert.ok(state.frame <= 3600, `${id} exceeded a minute`);
  }
  assert.deepEqual(rules.step(state, key(Action)), state, `${id} changed after settlement`);
  const replay = context.replay(rules, tape, false);
  assert.deepEqual(replay?.state, state, `${id} replay diverged`);
  return replay.stats;
}
const common = { idle: () => idle, hold: () => key(Left) };
const shortcuts = {
  survival: {
    ...common,
    orbit: s => ({ mask: Pointer, x: Math.round(400 + 360 * Math.cos(s.frame / 80)), y: Math.round(250 + 160 * Math.sin(s.frame / 80)) }),
    spam: s => s.frame % 4 === 0 ? key(Action) : idle,
  },
  rhythm: {
    ...common,
    alternate: s => s.frame % 30 === 0 ? key(s.frame % 60 ? Right : Left) : idle,
    spam: s => s.frame % 4 === 0 ? key(Left | Right) : idle,
    attack: s => s.frame % 15 === 0 ? key(Right) : idle,
  },
};
const rows = [];
for (const group of protocol.groups) {
  for (const seed of [0, 1]) {
    const original = [];
    const baseline = run(group.baseline, seed, pilots[group.baseline], original);
    for (const { id, signature } of group.games) {
      const reference = id === group.baseline;
      const path = reference ? baseline : run(id, seed, pilots[id]);
      assert.ok(path.end.won && path.presses && path.hits && path.special, `${id} ${seed} missed goal or ${signature} ${JSON.stringify(path)}`);
      const comparisons = {};
      const policies = { ...shortcuts[group.id] };
      if (!reference) policies.baseline = state => original[state.frame] ?? idle;
      for (const [key, policy] of Object.entries(policies)) {
        const result = run(id, seed, policy);
        comparisons[key] = { won: result.end.won, hits: result.hits, special: result.special };
      }
      assert.ok(!comparisons.idle.won, `${id} wins with no input`);
      rows.push({ id, seed, signature, path, comparisons });
    }
  }
}
console.log(JSON.stringify({ build: buildId, scope: '每款两种开局。baseline 只复用原版的输入，耗尽后停手。固定输入能赢的情形单列，不给乐趣评分。', rows }, null, 2));
