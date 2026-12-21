import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { verifyEntry } from '../../verify.mjs';
import { catalog, buildId, learning } from './catalog.mjs';

function follow({ rules, lesson, render, gesture }, moves, verify) {
  const trace = [rules.start(0)], inputs = [];
  for (const [index, prior] of moves.entries()) {
    const state = trace.at(-1);
    const end = rules.end(state);
    const legal = rules.moves(state);
    const move = !verify && gesture ? legal.find(id => gesture(id) === gesture(prior)) : prior;
    if (end || !legal.includes(move)) {
      return { status: end?.won ? 'won' : 'blocked', at: index + 1, attempted: gesture?.(prior) ?? prior, end,
        ...learning.api.describeAttempt(trace, inputs, end, lesson) };
    }
    inputs.push(move);
    if (verify) {
      const choices = new Set([...render(state).matchAll(/\bdata-play=["']([\w-]+)["']/g)].map(m => m[1]));
      assert.ok(choices.has(move), `Missing control ${move}`);
    }
    trace.push(rules.apply(state, move));
  }
  const end = rules.end(trace.at(-1));
  return { status: end?.won ? 'won' : end ? 'lost' : 'unfinished', end,
    ...learning.api.describeAttempt(trace, inputs, end, lesson) };
}

const directory = resolve(import.meta.dirname, '../../../../test-results/playoffs/v32/courses');
mkdirSync(directory, { recursive: true });
const output = mkdtempSync(join(directory, 'run-'));
const games = catalog.map(({ id, stages }) => ({ id, levels: stages.map((stage, i) => {
  const { title, goal, change, solution, rules, lesson } = stage;
  verifyEntry(`${id}-${i + 1}`, stage);
  assert.ok(title && goal && change && solution.length && solution.length <= 40);
  const proof = follow(stage, solution, true);
  assert.equal(proof.status, 'won', `${id}/${title} ${JSON.stringify(proof)}`);
  const transfer = i ? follow(stage, stages[i - 1].solution, false) : null;
  assert.notEqual(transfer?.status, 'won', `${id}/${title} previous route still clears the next stage`);
  const knowledge = learning.api.measure(rules, lesson, [0]);
  console.log(id, i + 1, title, 'proof', solution.length, 'prior', transfer?.status ?? '-',
    ['basic','local','plan'].map(key => knowledge[key].wins));
  return { title, goal, change, proof, transfer, knowledge };
}) }));
const summary = { source: 'sim', build: buildId, instrumentation: learning.digest,
  ...learning.api.evidence, transferNote: '照搬上关的方向或落窝位置，住客和挤尾效果随本关变化。只验证这条具体解法，不能判断玩家是否掌握。', games };
writeFileSync(join(output, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(buildId, output);
