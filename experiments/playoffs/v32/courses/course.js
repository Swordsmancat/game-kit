import { bindControls } from './controls.js';
import { cover } from './covers.js';
import { tone, feedback } from './sound.js';

const $ = id => document.getElementById(id);
const field = document.querySelector('.playfield');
const instructions = {
  kite: '在海面划动，或按方向键牵线。按住画面里的箭头试飞，滑开可取消。',
  inn: '拖动右侧的客人到窝里。也可以先点客人，再点落脚的窝。',
  bloom: '点花心四周的蜜蜂，沿它朝向的方向飞。',
};
const button = (text, intent, kind = 'pick') => `<button class="${kind}" data-do="${intent}">${text}</button>`;
const target = (game, stage) => `data-do="enter" data-game="${game}" data-stage="${stage}"`;
let page, release, busy = false;

function entry({ name, levels, palette, id, comment }, i) {
  const count = levels.filter(l => l.cleared).length;
  const next = levels.findIndex(l => l.unlocked && !l.cleared);
  const rows = levels.map(({ title, started, inputs, ended, unlocked, cleared }, k) => {
    const text = !unlocked ? '未解锁' : inputs && !ended ? '继续玩' : cleared ? '已通过' : ended ? '查看结算' : started ? '重新挑战' : '开始';
    return `<button class="level" ${target(i,k)} ${unlocked ? '' : 'disabled'}>
      <b>0${k + 1}</b>${title}<small class="${unlocked && !cleared ? 'open' : ''}">${text}</small></button>`;
  });
  const note = levels.some(l => l.started) ? `<button class="feedback" data-do="note" data-game="${i}">${comment ? '修改感想' : '写下感想（选填）'}</button>` : '';
  return `<article class="entry" style="--bg:${palette[0]};--main:${palette[1]}">
    <button class="cover" aria-label="进入${name}" ${target(i,Math.max(0,next))}>${cover(id)}</button>
    <div class="detail"><div class="heading"><h2>${name}</h2><span>通过 ${count} / ${levels.length}</span></div>${rows.join('')}${note}</div></article>`;
}

function result({ game, stage }, end, levels) {
  const advance = end.won && stage + 1 < levels.length;
  return `<div class="end-card"><h2>${end.title}</h2><p>${end.detail}</p>
    ${end.won && !advance ? '<small>四关全部通过</small>' : ''}
    <div class="end-controls">${button('再试一次','retry')}${button('返回游园','home')}</div>
    ${advance ? `<button class="action" ${target(game,stage+1)}>下一关 · ${levels[stage + 1].title}</button>` : ''}
    ${button('看看最后的画面','inspect','quiet')}</div>`;
}

function fit() { field.style.setProperty('--scale', $('glass').getBoundingClientRect().width / 800); }
new ResizeObserver(fit).observe($('glass'));
const refresh = bindControls(field, (move, keyboard) => {
  if (busy || field.inert || !page?.current || page.end) return;
  tone(415 + page.inputs % 5 * 49);
  void send({ type: 'play', move }, keyboard);
});

function show(move, keyboard) {
  clearTimeout(release);
  const { games, current, end, inputs, attempts } = page;
  $('arena').hidden = $('leave').hidden = !current;
  $('lobby').hidden = !!current;
  if (!current) {
    field.replaceChildren();
    refresh(true);
    $('games').innerHTML = games.map(entry).join('');
    return;
  }
  const { name, levels, id, palette } = games[current.game];
  ['bg','main','hot','alt','ink'].forEach((key, i) => $('arena').style.setProperty(`--${key}`, palette[i]));
  $('title').textContent = `${name} · ${levels[current.stage].title}`;
  $('restart').disabled = !inputs;
  $('path').innerHTML = levels.map((l,i) => `<span class="${l.cleared ? 'passed' : ''}" aria-current="${current.stage === i}"><b>${i+1}</b>${l.title}</span>`).join('');
  $('goal').textContent = page.goal;
  $('controls').textContent = instructions[id];
  $('count').textContent = `第 ${attempts + Number(!inputs)} 次尝试　·　已走 ${inputs} 步`;
  field.innerHTML = page.html;
  fit();
  refresh(!move);
  $('ending').hidden = $('reopen').hidden = true;
  $('ending').innerHTML = end ? result(current, end, levels) : '';
  const duration = move && !matchMedia('(prefers-reduced-motion: reduce)').matches
    ? Number(field.querySelector('[data-flight]')?.dataset.flight ?? 0) : 0;
  field.inert = Boolean(duration || end);
  function ready() {
    field.inert = !!end;
    $('ending').hidden = !end;
    if (end) $('ending').querySelector('button').focus({ preventScroll:true });
    else if (keyboard || !move) {
      const focus = field.querySelector('[data-drag]') ?? field.querySelector(`[data-play="${move}"]`) ?? field;
      focus.focus({ preventScroll:true });
    }
  }
  if (duration) release = setTimeout(ready, duration);
  else ready();
}

async function send(command, keyboard = false) {
  if (busy) return;
  busy = true;
  $('notice').hidden = true;
  try {
    const res = await fetch('/api', command ? { method: 'POST', headers: { 'Content-Type':'application/json' },
      body: JSON.stringify({ ...command, revision: page.revision }) } : {});
    if (!res.ok && res.status !== 409) throw Error(`HTTP ${res.status}`);
    page = await res.json();
    const moved = res.ok && command?.type === 'play';
    show(moved ? command.move : null, keyboard);
    if (moved) feedback(field, page.end);
    if (command?.type === 'enter' || command?.type === 'home') window.scrollTo(0,0);
    if (!res.ok) {
      $('notice').textContent = '已同步本机的最新进度，请重新选择。';
      $('notice').hidden = false;
    } else if (command?.type === 'comment') $('info').close();
  } catch (error) {
    console.error(error);
    if ($('info').open) $('info').close();
    $('notice').innerHTML = '未能同步进度。' + button('重新连接','sync','quiet');
    $('notice').hidden = false;
  } finally { busy = false; }
}

document.addEventListener('click', event => {
  const data = event.target.closest('[data-do]')?.dataset;
  if (!data || busy) return;
  const type = data.do, game = Number(data.game);
  if (type === 'sync') return void send();
  if (type === 'note') {
    const { name, comment } = page.games[game];
    $('sheet').innerHTML = `<h2>${name}</h2><p>为什么想继续玩，或停在这里？换关后，有什么经验还能用？</p>
      <textarea id="thoughts" aria-label="试玩感想" rows="4" maxlength="160"></textarea>
      <button class="action" data-do="comment" data-game="${game}">保存到本机</button>`;
    $('thoughts').value = comment;
    $('info').showModal();
    $('thoughts').focus();
    return;
  }
  if (type === 'inspect' || type === 'reopen') {
    $('ending').hidden = type === 'inspect';
    $('reopen').hidden = type === 'reopen';
    (type === 'inspect' ? $('reopen') : $('ending').querySelector('button')).focus();
    return;
  }
  tone(523);
  if (type === 'comment') return void send({ type, game, text: $('thoughts').value });
  if (type === 'enter') return void send({ type, game, stage: Number(data.stage) });
  void send({ type });
});
void send();
