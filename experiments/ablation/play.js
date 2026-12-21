const el = id => document.getElementById(id);
const frame = document.querySelector('iframe');
const dialog = document.querySelector('dialog');
const form = document.querySelector('form');
const topics = { sand: '潮痕沙画', bell: '山谷钟声' };
const questions = {
  novelty: '玩法有新意吗？',
  play: '操作起来好玩吗？',
  presentation: '画面和声音吸引你吗？',
  polish: '整体体验完整吗？',
  continue: '值得继续开发吗？',
};
const legacyQuestions = { continue: '值得继续做下去吗？', fit: '符合你的审美吗？' };
const ratings = [['yes', '是'], ['unsure', '说不准'], ['no', '否']];
const picks = [['tie', '并列'], ['none', '都不选']];
let state;
let groupIndex = 0, index = 0;
let dirty = false, busy = false;
let answers;
new ResizeObserver(([entry]) => {
  frame.parentElement.style.transform = `scale(${entry.contentRect.width / 800})`;
}).observe(document.querySelector('.stage'));

function button(label, selected, click, disabled = false) {
  const item = document.createElement('button');
  item.type = 'button';
  item.textContent = label;
  item.setAttribute('aria-pressed', String(selected));
  item.disabled = disabled;
  item.onclick = click;
  return item;
}
function switchTo(g, i) {
  if (busy || (dirty && !confirm('这款的评价还没保存，放弃修改吗？'))) return;
  groupIndex = g;
  index = i;
  const game = state.answer.groups[g].games[i];
  frame.src = '/game/' + game.code;
  render();
}
function title(group) {
  return state.answer.metrics ? group.title : topics[group.brief];
}
function renderRatings(selected) {
  const metrics = state.answer.metrics;
  answers = metrics ? { ...selected.ratings } : { continue: selected.continue, fit: selected.fit };
  el('questions').replaceChildren(...Object.keys(metrics ?? legacyQuestions).map(type => {
    const field = document.createElement('fieldset');
    field.id = type;
    const legend = document.createElement('legend');
    legend.textContent = (metrics ? questions : legacyQuestions)[type];
    field.append(legend);
    for (const [key, label] of ratings) {
      const option = button(label, answers[type] === key, () => {
        answers[type] = answers[type] === key ? null : key;
        dirty = true;
        for (const node of field.elements) node.setAttribute('aria-pressed', String(node.value === answers[type]));
      }, state.locked);
      option.value = key;
      field.append(option);
    }
    return field;
  }));
}
function renderChoices(group, played) {
  const games = group.games;
  const container = el('choices');
  const metrics = state.answer.metrics;
  el('prefer').querySelector('h2').textContent = metrics
    ? state.locked ? '本题各项选择（已锁票）' : '本题每项更喜欢哪款？（选填，点选即保存）'
    : '这一题最喜欢哪款？';
  container.replaceChildren();
  if (played < games.length || played < 2) {
    const hint = document.createElement('p');
    hint.className = 'hint';
    hint.textContent = metrics && state.locked ? '未选择。' : games.length < 2 ? '可比较的作品不足。' : `再记录 ${games.length - played} 款后可以选，也可留空。`;
    container.append(hint);
    return;
  }
  const choices = [...games.map((g, i) => [g.code, String(i + 1).padStart(2, '0')]), ...picks];
  if (metrics) choices.push([null, '留空']);
  function options(metric, selected) {
    return choices.map(([key, label]) => {
      const option = button(label, selected === key, () => {
        if (dirty) { el('status').textContent = '请先保存当前作品的评价。'; return; }
        if (metrics && selected === key) return;
        send({ action: 'pick', metric, pick: selected === key ? null : key });
      }, state.locked);
      option.value = key === null ? 'unset' : key === 'tie' || key === 'none' ? key : label;
      return option;
    });
  }
  if (!metrics) return container.append(...options(undefined, group.pick));
  for (const [metric, label] of Object.entries(metrics)) {
    const row = document.createElement('div');
    row.dataset.metric = metric;
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', label);
    const name = document.createElement('span');
    name.textContent = label;
    row.append(name, ...options(metric, group.picks[metric]));
    container.append(row);
  }
}
function render(message = '') {
  const groups = state.answer.groups;
  const group = groups[groupIndex];
  const games = group.games;
  const selected = games[index];
  const all = groups.flatMap(g => g.games);
  const played = games.filter(g => g.played).length;
  el('count').textContent = state.locked ? '已锁票' : `已玩 ${all.filter(g => g.played).length} / ${all.length}`;
  el('topics').replaceChildren(...groups.map((g, i) => button(title(g), i === groupIndex,
    () => switchTo(i, Math.max(0, g.games.findIndex(v => !v.played))), !g.games.length)));
  el('items').replaceChildren(...games.map((game, i) => {
    const node = button(String(i + 1).padStart(2, '0'), i === index, () => switchTo(groupIndex, i));
    if (game.played) node.classList.add('played');
    node.title = game.played ? '玩过' : '未记录';
    return node;
  }));
  el('progress').textContent = `本题已玩 ${played} / ${games.length}`;
  el('eyebrow').textContent = `第 ${groupIndex + 1} 题　/　作品 ${String(index + 1).padStart(2, '0')}`;
  el('title').textContent = title(group);
  el('brief').textContent = group.prompt;
  el('reason').value = selected.reason;
  el('reason').readOnly = state.locked;
  renderRatings(selected);
  el('save').disabled = state.locked;
  el('save').textContent = state.locked ? '已锁票' : selected.played ? '更新评价' : '玩过了，保存记录';
  renderChoices(group, played);
  el('status').textContent = message;
  dirty = false;
}
async function send(op) {
  if (busy || state.locked) return;
  busy = true;
  form.inert = true;
  el('choices').inert = true;
  try {
    const result = await fetch('/answer', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...op, group: groupIndex, revision: state.revision }) });
    const data = await result.json();
    if (!result.ok) throw new Error(data.error);
    state = data;
    dialog.close();
    render(state.locked ? '答卷已锁定，可继续自由试玩。' : '已保存到本机');
  } catch (e) {
    if (dialog.open) el('warning').textContent = e.message;
    else el('status').textContent = e.message;
  } finally {
    form.inert = false;
    el('choices').inert = false;
    busy = false;
  }
}
el('reason').oninput = () => { dirty = true; };
form.onsubmit = event => {
  event.preventDefault();
  const reason = el('reason').value.trim();
  if (!reason && Object.values(answers).some(Boolean)) {
    el('status').textContent = '请留一句具体印象，或再点一次取消评价。';
    el('reason').focus();
    return;
  }
  const feedback = state.answer.metrics ? { ratings: answers } : answers;
  send({ action: 'rate', index, code: state.answer.groups[groupIndex].games[index].code, ...feedback, reason });
};
el('next').onclick = () => {
  const groups = state.answer.groups;
  if (index + 1 < groups[groupIndex].games.length) return switchTo(groupIndex, index + 1);
  const next = groups.findIndex((g, i) => i > groupIndex && g.games.length);
  if (next < 0) el('summary').click();
  else switchTo(next, 0);
};
el('reload').onclick = () => { frame.src = frame.src; };
el('summary').onclick = () => {
  if (!state || busy) return;
  if (dirty) { el('status').textContent = '请先保存当前作品的评价。'; return; }
  let played = 0;
  el('recap').replaceChildren(...state.answer.groups.map(group => {
    const p = document.createElement('p');
    const count = group.games.filter(g => g.played).length;
    played += count;
    const preference = pick => {
      const choice = group.games.findIndex(g => g.code === pick);
      return choice >= 0 ? `作品 ${choice + 1}` : picks.find(([key]) => key === pick)?.[1] ?? '未选择';
    };
    p.textContent = `${title(group)}　已玩 ${count} / ${group.games.length}`;
    if (state.answer.metrics) {
      for (const [metric, label] of Object.entries(state.answer.metrics)) {
        p.textContent += `\n${label}　${preference(group.picks[metric])}`;
      }
    } else p.textContent += `　偏好 ${preference(group.pick)}`;
    return p;
  }));
  el('lock').hidden = state.locked || !played;
  el('warning').textContent = state.locked ? '答卷已锁定。' : played ? '锁票后无法再修改。未玩、未答的项目将保留为空。' : '至少实际玩过并保存一款才能锁票。';
  dialog.showModal();
};
el('back').onclick = () => dialog.close();
el('lock').onclick = () => send({ action: 'lock' });
window.addEventListener('beforeunload', event => { if (dirty) event.preventDefault(); });
try {
  state = await (await fetch('/answer')).json();
  const groups = state.answer.groups;
  if (state.answer.metrics) {
    document.body.classList.add('v2');
    document.querySelector('main').append(el('prefer'));
    el('reason').rows = 2;
  }
  let first = groups.findIndex(g => g.games.some(game => !game.played));
  if (first < 0) first = groups.findIndex(g => g.games.length);
  switchTo(first, Math.max(0, groups[first].games.findIndex(game => !game.played)));
} catch {
  el('status').textContent = '未能载入本机答卷，请重新打开试玩链接。';
}
