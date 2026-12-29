import { start, catchWave, waves } from './core/tide.js';

const byId = (id) => document.getElementById(id);
let state = start;
function render() {
  const done = state.status !== '蓄潮';
  byId('status').textContent = state.status;
  const echo = !state.previous ? '' : state.previous === 'left' ? ' · 西闸 +1' : ' · 东闸 +1';
  byId('wave').textContent = done ? (state.status === '成功' ? '两池蓄满，水位正好' :
    Math.max(state.left, state.right) > 6 ? '水漫过了堤岸' : '潮已退，水位未达标') :
    `来潮 ${waves.slice(state.turn).join(' → ')}${echo}`;
  for (const gate of ['left', 'right']) {
    byId(gate).disabled = done;
    byId(gate).style.setProperty('--level', `${Math.min(state[gate] / 6, 1) * 100}%`);
    byId(gate === 'left' ? 'west' : 'east').textContent = state[gate];
  }
}
for (const gate of ['left', 'right']) {
  byId(gate).onclick = () => { state = catchWave(state, gate); render(); };
}
byId('reset').onclick = () => { state = start; render(); };
render();
