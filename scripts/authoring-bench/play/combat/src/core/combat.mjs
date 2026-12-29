export const strikes = [2, 3, 1, 2, 3, 1, 3];

export function start() {
  return { hp: 6, boss: 15, charge: 0, turn: 0, status: '战斗' };
}

/** @param {ReturnType<typeof start>} state @param {'catch' | 'reflect'} action */
export function act(state, action) {
  if (state.status !== '战斗' || (action === 'reflect' && !state.charge)) return state;
  const power = strikes[state.turn];
  const next = { ...state, turn: state.turn + 1 };
  if (action === 'catch') {
    const total = state.charge + power;
    next.charge = Math.min(4, total);
    next.hp = Math.max(0, state.hp - (total - next.charge));
  } else {
    next.charge = 0;
    next.boss = Math.max(0, state.boss - state.charge * power);
    if (next.boss > 0) next.hp = Math.max(0, state.hp - power);
  }
  if (next.boss === 0) next.status = '胜利';
  else if (!next.hp || next.turn === strikes.length) next.status = '失败';
  return next;
}
