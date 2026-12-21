import { button, label as sideName, rail, showResults } from './ballot.js';
import { bindControls } from './controls.js';

const $ = id => document.getElementById(id);
const field = document.querySelector('.playfield');
const icon = paths => `<svg aria-hidden="true" viewBox="0 0 24 24">${paths}</svg>`;
const drafts = new Map();
let game;
let busy = false;
let release;
let audio;
let sound = true;
try { sound = localStorage.getItem('arcade-sound') !== 'off'; } catch { /* A session can still play without local preferences. */ }

function updateSound() {
  $('sound').setAttribute('aria-pressed', String(sound));
  $('sound').innerHTML = icon('<path d="M3 9h4l5-4v14l-5-4H3z"/>' + (sound
    ? '<path d="M15 8q4 4 0 8m3-11q7 7 0 14"/>' : '<path d="m16 9 6 6m0-6-6 6"/>')) + (sound ? '声音开' : '声音关');
}
function tone(hz, offset = 0, duration = 0.09) {
  if (!sound || !window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') void audio.resume();
  const start = audio.currentTime + offset;
  const source = audio.createOscillator(), gain = audio.createGain();
  source.frequency.value = hz;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.065, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(gain).connect(audio.destination);
  source.start(start);
  source.stop(start + duration);
}
function modal(title, text, controls) {
  $('sheet').innerHTML = `<h2>${title}</h2><p>${text}</p>${controls}`;
  $('info').showModal();
}
function fit() {
  field.style.setProperty('--scale', String($('glass').getBoundingClientRect().width / 800));
}
new ResizeObserver(fit).observe($('glass'));

const refreshControls = bindControls(field, (move, keyboard) => {
  if (busy || field.inert || game.end || game.revealed) return;
  if (field.querySelector('[data-clock]')) {
    tone(164, 0, 0.08);
    tone(328, 0.012, 0.06);
  } else tone(415 + game.inputs % 5 * 49);
  void request({ type: 'play', move, keyboard });
});

function paint(reset, moved) {
  clearTimeout(release);
  const { revealed, results, end, inputs, side } = game;
  $('progress').innerHTML = results.map(p => `<span class="${p.answered ? 'filled' : ''}"></span>`).join('') + `<b>已选 ${results.filter(p => p.answered).length}/5</b>`;
  $('desk').hidden = revealed;
  $('results').hidden = !revealed;
  if (revealed) {
    field.replaceChildren();
    refreshControls(true);
    return showResults(game);
  }
  $('title').textContent = game.name;
  $('sides').innerHTML = ['a','b'].map(s => `<button data-intent="side-${s}" aria-pressed="${side === s}" ${s === 'b' && !game.played.a ? 'disabled' : ''}>${sideName[s]}版</button>`).join('');
  $('restart').disabled = !inputs;
  ['bg','main','hot','alt','ink'].forEach((key,i) => $('glass').style.setProperty(`--${key}`, game.palette[i]));
  field.innerHTML = game.html;
  const flight = moved && !matchMedia('(prefers-reduced-motion: reduce)').matches
    ? Number(field.querySelector('[data-flight]')?.dataset.flight ?? 0) : 0;
  field.inert = Boolean(end) || flight > 0;
  $('ending').hidden = !end || flight > 0;
  if (flight > 0) release = setTimeout(() => {
    field.inert = Boolean(end);
    $('ending').hidden = !end;
  }, flight);
  $('reopen').hidden = true;
  if (end) {
    const chain = game.bestChain;
    const scores = [game.best == null ? '' : `个人最佳 ${game.best}`, chain ? `${chain.label} ${chain.value} ${chain.unit}` : ''].filter(Boolean);
    $('ending').innerHTML = `<div class="end-card"><h2>${end.title}</h2><p>${end.detail}</p>${scores.length ? `<small>${scores.join('　')}</small>` : ''}
      <div class="end-controls">${button('原局重试','retry','pick')}${button('换一局','new','pick')}</div>
      ${game.played.b ? button('去投票', 'ballot') : button('试试乙版　→', 'side-b')}
      ${button('看看最后的画面', 'inspect', 'quiet')}</div>`;
  } else $('ending').replaceChildren();
  rail(game, drafts.get(game.index));
  const confirm = $('ballot').querySelector('[data-intent="confirm"]');
  if (confirm && drafts.size) {
    confirm.disabled = true;
    confirm.textContent = `请先保存第 ${[...drafts.keys()].map(i => i + 1).join('、')} 组`;
  }
  fit();
  refreshControls(reset);
  if (reset && !end && field.querySelector('[data-clock],[data-swipe]')) field.focus({ preventScroll: true });
}

async function request(command) {
  if (busy) return;
  busy = true;
  $('notice').hidden = true;
  let loaded = false;
  try {
    const { keyboard, ...action } = command ?? {};
    const response = await fetch('/api', command ? { method: 'POST', headers: { 'Content-Type':'application/json' },
      body:JSON.stringify({ ...action, revision: game.revision }) } : {});
    if (!response.ok && response.status !== 409) throw new Error('Request rejected');
    const previous = game;
    game = await response.json();
    loaded = true;
    if (response.ok && command?.type === 'return') drafts.delete(previous.index);
    paint(!previous || previous.index !== game.index || previous.side !== game.side || ['retry', 'new'].includes(action.type),
      response.ok && action.type === 'play');
    if (keyboard && !game.revealed) {
      const next = game.end ? $('ending').querySelector('button') :
        field.querySelector('[data-strike],[data-drag]') ?? field.querySelector(`[data-play="${action.move}"]`) ?? field.querySelector('[data-play]');
      next?.focus({ preventScroll:true });
    }
    if (response.status === 409) {
      $('notice').textContent = '已同步最新进度，请重新选择。';
      $('notice').hidden = false;
    } else if (command?.type === 'play') {
      const rings = Math.min(8, Number(field.querySelector('[data-rings]')?.dataset.rings ?? 0));
      for (let i = 0; i < rings; i++) tone(660 * 2 ** (i / 6), i * 0.1, 0.22);
      if (field.querySelector('[data-chime]')) {
        tone(784, 0.08, 0.38);
        tone(1175, 0.12, 0.48);
      }
      if (game.end) (game.end.won ? [440,554,659,880] : [392,294]).forEach((f,i) => tone(f, i * 0.09, 0.25));
    }
    if (previous && (previous.index !== game.index || previous.side !== game.side || game.revealed)) window.scrollTo(0,0);
    else if (action.type === 'vote' && game.version === 2) $('ballot').scrollIntoView({ block: 'nearest' });
  } catch (error) {
    console.error(error);
    $('notice').innerHTML = (loaded ? '画面加载失败。' : '连接中断，进度保留在本机。') + ' <button data-intent="sync">重新加载</button>';
    $('notice').hidden = false;
  } finally { busy = false; }
}

$('sound').onclick = () => {
  sound = !sound;
  try { localStorage.setItem('arcade-sound', sound ? 'on' : 'off'); } catch { /* In-memory preference. */ }
  updateSound(); tone(550);
};
$('help').innerHTML = icon('<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 3q-1 .5-1 2M12 17h.01"/>') + '怎么玩';
$('help').onclick = () => modal('五组游戏，凭感觉选', '先玩甲版，再切到乙版。可以反复试，也可以选平局。' + (game?.version === 2 ? '每组再选一次你愿意重玩的版本，点保存回答。' : '') + '横屏体验更好。<br><br>选择和操作记录只保存在本机。请用同一个浏览器继续，五组都选好再揭晓来源。', button('继续玩','close'));
$('restart').innerHTML = icon('<path d="M4 5v6h6M4 11a8 8 0 1 1 1 6"/>') + '重开';
$('restart').onclick = () => modal('重新开始这版？', '当前这局会结束，另一版保留原进度。', button('原局重试','retry')+button('换一局','new','pick'));
$('ballot').addEventListener('input', () => {
  const choice = $('ballot').querySelector('input:checked')?.value;
  drafts.set(game.index, { choice, reason: $('reason').value });
  $('ballot').querySelector('[data-intent="return"]').disabled = !choice;
  const confirm = $('ballot').querySelector('[data-intent="confirm"]');
  if (confirm) {
    confirm.disabled = true;
    confirm.textContent = '请先保存修改';
  }
});
document.addEventListener('click', event => {
  if (busy) return;
  const intent = event.target.closest('[data-intent]')?.dataset.intent;
  if (!intent) return;
  if ($('info').open) $('info').close();
  const [type, value] = intent.split('-');
  if (type === 'close') return;
  if (type === 'sync') return void request();
  if (type === 'inspect' || type === 'reopen') {
    $('ending').hidden = type === 'inspect';
    $('reopen').hidden = type === 'reopen';
    (type === 'inspect' ? $('reopen') : $('ending').querySelector('button')).focus();
    return;
  }
  if (type === 'export') {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(game,null,2)],{type:'application/json'}));
    link.download = '五组盲玩结果.json'; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    return;
  }
  if (type === 'confirm') return modal('现在揭晓？','揭晓后将锁定五组选择。还想多玩一会儿，可以先关闭这个窗口。', button('锁定选择并揭晓','reveal'));
  if (type === 'ballot') {
    $('ballot').scrollIntoView({ block:'nearest' });
    return $('ballot').querySelector('button').focus();
  }
  tone(type === 'vote' ? 740 : 523);
  if (type === 'resume') return void request({type:'visit', index:game.results.findIndex(r => !r.answered)});
  if (type === 'return') return void request({type, choice: $('ballot').querySelector('input:checked').value, reason: $('reason').value});
  if (type === 'visit') return void request({type,index:Number(value)});
  if (type === 'side' || type === 'vote') return void request({type,[type]:value});
  void request({type});
});
updateSound();
void request();
