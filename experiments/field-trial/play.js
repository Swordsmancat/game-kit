const el = id => document.getElementById(id);
const frame = document.querySelector('iframe');
const dialog = document.querySelector('dialog');
const form = document.querySelector('form');
const questions = {
  novelty: '玩法有新意吗？', play: '玩起来有趣吗？', presentation: '视听吸引你吗？',
  polish: '体验完整吗？', again: '还想再玩吗？', continue: '值得继续开发吗？',
};
const ratings = { yes: '是', unsure: '说不准', no: '否' };
const picks = { tie: '并列', none: '都不选' };
const label = i => String(i + 1).padStart(2, '0');
let state, selected, groupIndex, index, timer;
let dirty = false, busy = false;
const groups = () => state.answer.groups;
const comparison = () => ({ overall: '总体偏好', ...state.answer.metrics });
const preference = (group, key) => key === 'overall' ? group.overall : group.picks[key];
const firstUnplayed = group => Math.max(0, group.games.findIndex(game => !game.played));

new ResizeObserver(([entry]) => {
  frame.parentElement.style.transform = `scale(${entry.contentRect.width / 800})`;
}).observe(document.querySelector('.stage'));

function text(tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}
function button(value, active, click, disabled = false) {
  const node = text('button', value);
  node.type = 'button';
  node.setAttribute('aria-pressed', String(active));
  node.disabled = disabled;
  node.onclick = click;
  return node;
}
function notify(message) {
  clearTimeout(timer);
  el('status').textContent = message;
  timer = setTimeout(() => { el('status').textContent = ''; }, 3000);
}
function switchTo(g, i) {
  if (busy || (dirty && !confirm('这版的评价还没保存，放弃修改吗？'))) return;
  groupIndex = g;
  index = i;
  frame.src = '/game/' + groups()[g].games[i].code;
  render();
}
function showQuestions(game) {
  selected = { ...game.ratings };
  el('questions').replaceChildren(...Object.keys(selected).map(key => {
    const field = document.createElement('fieldset');
    field.id = key;
    field.append(text('legend', questions[key]));
    for (const [value, title] of Object.entries(ratings)) {
      const option = button(title, selected[key] === value, () => {
        selected[key] = selected[key] === value ? null : value;
        dirty = true;
        for (const item of field.elements) item.setAttribute('aria-pressed', String(item.value === selected[key]));
      }, state.locked);
      option.value = value;
      field.append(option);
    }
    return field;
  }));
}
function showChoices(group, complete) {
  el('prompt').textContent = `${group.title} · 两版比较`;
  el('hint').textContent = state.locked ? '已锁票' : complete ? '每项可选，点选即保存' : '两版都保存后，就能选择更喜欢的一版。';
  const container = el('choices');
  container.replaceChildren();
  if (!complete) return;
  const options = [...group.games.map((g, i) => [g.code, label(i)]), ...Object.entries(picks), [null, '留空']];
  for (const [metric, title] of Object.entries(comparison())) {
    const row = document.createElement('div');
    row.dataset.metric = metric;
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', title);
    row.append(text('span', title));
    const current = preference(group, metric);
    for (const [key, name] of options) {
      const option = button(name, current === key, () => {
        if (dirty) return notify('请先保存当前评价。');
        if (current !== key) send({ action: 'pick', metric, pick: key });
      }, state.locked);
      option.value = key === null ? 'unset' : picks[key] ? key : name;
      row.append(option);
    }
    container.append(row);
  }
}
function render() {
  const group = groups()[groupIndex];
  const game = group.games[index];
  const all = groups().flatMap(g => g.games);
  const played = all.filter(g => g.played).length;
  const count = group.games.filter(g => g.played).length;
  el('count').textContent = state.locked ? '已锁票' : `已玩 ${played} / ${all.length}`;
  const progress = document.querySelector('progress');
  progress.max = all.length;
  progress.value = played;
  el('topics').replaceChildren(...groups().map((g, i) => button(g.title, i === groupIndex, () => switchTo(i, firstUnplayed(g)))));
  el('items').replaceChildren(...group.games.map((entry, i) => {
    const item = button(label(i), index === i, () => switchTo(groupIndex, i));
    item.classList.toggle('played', entry.played);
    item.title = entry.played ? '已记录' : '未记录';
    return item;
  }));
  el('title').textContent = group.title;
  el('version').textContent = `版本 ${label(index)}　${game.played ? '已记录' : '未记录'}`;
  el('brief').textContent = group.prompt;
  el('progress').textContent = `本题 ${count} / 2`;
  el('next').textContent = !index ? '下一版' : groupIndex + 1 < groups().length ? '下一题' : '查看答卷';
  el('reason').value = game.reason;
  el('reason').readOnly = state.locked;
  showQuestions(game);
  el('save').disabled = state.locked;
  el('save').textContent = state.locked ? '已锁票' : game.played ? '更新评价' : '玩过了，保存记录';
  showChoices(group, count === 2);
  el('summary').disabled = false;
  dirty = false;
}
async function send(op) {
  if (busy || state.locked) return;
  busy = form.inert = el('choices').inert = true;
  try {
    const response = await fetch('/answer', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...op, group: groupIndex, revision: state.revision }) });
    const data = await response.json();
    if (!response.ok) throw Error(data.error);
    state = data;
    dialog.close();
    render();
    notify(state.locked ? '答卷已锁定，可以继续试玩。' : '已保存到本机');
    if (op.action === 'rate' && groups()[groupIndex].games.every(g => g.played)) {
      el('prefer').scrollIntoView({ block: 'nearest' });
    }
  } catch (e) {
    if (dialog.open) el('warning').textContent = e.message;
    else notify(e.message);
  } finally {
    busy = form.inert = el('choices').inert = false;
  }
}
function recap(group) {
  const section = document.createElement('section');
  section.append(text('h3', `${group.title}　${group.games.filter(g => g.played).length} / 2`));
  for (const [metric, title] of Object.entries(comparison())) {
    const pick = preference(group, metric);
    const i = group.games.findIndex(g => g.code === pick);
    section.append(text('p', `${title}　${i >= 0 ? label(i) : picks[pick] ?? '未选'}`));
  }
  group.games.forEach((game, i) => {
    if (!game.played) return;
    const details = document.createElement('details');
    details.append(text('summary', `查看 ${label(i)} 的记录`), text('p', game.reason || '未留评语'));
    for (const [metric, rating] of Object.entries(game.ratings)) {
      if (rating) details.append(text('p', `${state.answer.metrics[metric]}　${ratings[rating]}`));
    }
    section.append(details);
  });
  return section;
}
el('reason').oninput = () => { dirty = true; };
form.onsubmit = event => {
  event.preventDefault();
  const reason = el('reason').value.trim();
  if (!reason && Object.values(selected).some(Boolean)) {
    notify('请留一句印象，或再次点选取消评价。');
    el('reason').focus();
    return;
  }
  send({ action: 'rate', index, code: groups()[groupIndex].games[index].code, ratings: selected, reason });
};
el('reload').onclick = () => { frame.src = frame.src; };
el('expand').hidden = !document.fullscreenEnabled;
el('expand').onclick = () => document.fullscreenElement ? document.exitFullscreen() : el('board').requestFullscreen();
document.addEventListener('fullscreenchange', () => { el('expand').textContent = document.fullscreenElement ? '退出放大' : '放大试玩'; });
el('next').onclick = async () => {
  if (!state) return;
  if (index === 0) return switchTo(groupIndex, 1);
  if (groupIndex + 1 < groups().length) return switchTo(groupIndex + 1, 0);
  if (document.fullscreenElement) await document.exitFullscreen();
  el('summary').click();
};
el('summary').onclick = () => {
  if (busy) return;
  if (dirty) return notify('请先保存当前评价。');
  el('recap').replaceChildren(...groups().map(recap));
  const games = groups().flatMap(g => g.games);
  const remaining = games.filter(g => !g.played).length;
  const empty = remaining === games.length;
  el('lock').hidden = state.locked || empty;
  el('warning').textContent = state.locked ? '答卷已锁定。' : empty ? '至少实际玩过并保存一版才能锁票。' :
    `${remaining ? `还有 ${remaining} 版未记录。` : ''}锁票后无法再修改，未答项会保留为空。`;
  dialog.showModal();
};
el('back').onclick = () => dialog.close();
el('lock').onclick = () => send({ action: 'lock' });
window.addEventListener('beforeunload', event => { if (dirty) event.preventDefault(); });
try {
  const response = await fetch('/answer');
  if (!response.ok) throw Error('答卷载入失败');
  state = await response.json();
  const first = Math.max(0, groups().findIndex(g => g.games.some(game => !game.played)));
  switchTo(first, firstUnplayed(groups()[first]));
} catch {
  el('status').textContent = '未能载入本机答卷，请重新打开试玩链接。';
}
