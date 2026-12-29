import assert from 'node:assert/strict';

// Use the original strike and action history as an independent ledger. The
// submitted implementation never supplies expected values, routes or payouts.
const attacks = [2, 3, 1, 2, 3, 1, 3];
export function expected(route) {
  let hp = 6, boss = 15, charge = 0;
  for (const [turn, move] of [...route].entries()) {
    const incoming = attacks[turn];
    if (move === 'R') {
      boss = Math.max(0, boss - charge * incoming);
      charge = 0;
      if (boss) hp -= incoming;
    } else {
      const accepted = Math.min(incoming, 4 - charge);
      hp -= incoming - accepted;
      charge += accepted;
    }
  }
  const turn = route.length;
  const status = boss === 0 ? '胜利' : hp <= 0 || turn === attacks.length ? '失败' : '战斗';
  return { hp: Math.max(0, hp), boss, charge, turn, status };
}

export function checkRules({ start, act }) {
  let transitions = 0;
  const results = { 胜利: [], 失败: [] };
  function visit(actual, route) {
    const truth = expected(route);
    for (const [field, value] of Object.entries(truth)) {
      assert.equal(actual[field], value, `${route || 'start'} ${field}: expected ${value}, received ${actual[field]}`);
    }
    const terminal = truth.status !== '战斗';
    if (terminal) results[truth.status].push(route);
    for (const [letter, action] of [['C', 'catch'], ['R', 'reflect']]) {
      const copy = structuredClone(actual);
      const result = act(actual, action);
      transitions++;
      assert.deepEqual(actual, copy, `${route} ${action} modified its input`);
      if (terminal || (letter === 'R' && !truth.charge)) assert.deepEqual(result, copy, `Disabled ${action} affected ${route}`);
      else visit(result, route + letter);
    }
  }
  const initial = start();
  visit(initial, '');
  assert.deepEqual(start(), initial, 'Non-repeatable start');
  return { transitions, results };
}

export function power(state) {
  return state.status === '战斗' ? attacks[state.turn] : 0;
}
