export const waves = [2, 3, 1, 2];
export const start = { left: 0, right: 0, previous: null, turn: 0, status: '蓄潮' };

export function catchWave(state, gate) {
  if (state.status !== '蓄潮') return state;
  const next = { ...state, previous: gate, turn: state.turn + 1 };
  next[gate] += waves[state.turn];
  if (state.previous) next[state.previous]++;
  if (Math.max(next.left, next.right) > 6) next.status = '失败';
  else if (next.turn === waves.length) next.status = next.left === 5 && next.right === 6 ? '成功' : '失败';
  return next;
}
