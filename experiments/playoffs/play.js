const $ = id => document.getElementById(id);
const field = document.querySelector('.playfield');
const sideName = { a: '甲', b: '乙', tie: '平局' };
const pad = n => String(n).padStart(2, '0');
const icon = paths => `<svg aria-hidden="true" viewBox="0 0 24 24">${paths}</svg>`;
const button = (text, intent, style = 'action') => `<button class="${style}" data-intent="${intent}">${text}</button>`;
let game;
let busy = false;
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

function showResults() {
  const wins = game.results.filter(p => p.vote === p.kit).length;
  const ties = game.results.filter(p => p.vote === 'tie').length;
  const results = game.results.map(p => `<tr><td>${p.name}</td><td>${sideName[p.vote]}</td><td>${sideName[p.kit]}</td>
    <td>${p.vote === 'tie' ? '平局' : p.kit === p.vote ? '<strong>框架版</strong>' : '独立版'}</td></tr>`).join('');
  $('results').innerHTML = `<h1>你选中了 <strong>${wins} 款框架版</strong></h1>
    <p class="result-note">独立版胜出 ${5 - wins - ties} 组，平局 ${ties} 组。${wins >= 4 ? '达到' : '未达到'}本次 4 组的偏好目标。结果只代表这五组的个人选择。</p>
    <table><thead><tr><th>题目</th><th>你选了</th><th>框架版</th><th>结果</th></tr></thead><tbody>${results}</tbody></table>
    <p class="result-note">两版使用同一模型。框架版使用设计库、独立审稿和模拟审计。独立版从同一句题目直接设计。结果已保存在本机。</p>${button('导出我的选择', 'export')}`;
}
function rail() {
  const { results, index, side, played } = game;
  const complete = results.every(p => p.vote);
  const both = played.a && played.b;
  const current = results[index].vote;
  $('ticket').innerHTML = `<div class="ticket-row">第 ${pad(index + 1)} 组　/　05</div>`;
  let title = '先玩甲版', note = '直接点画面开始。玩过两版后，选你觉得更好玩的那一个。';
  let buttons = '';
  if (both) {
    title = complete ? '五组都选好了' : '哪版更好玩？';
    note = complete ? '揭晓前仍可回看或改选。确认后才会显示来源。' : '凭你的感受选就好。想再比一次，可以切回另一版。';
    buttons = ['a','b','tie'].map(s => button(s === 'tie' ? '平局' : `${sideName[s]}版更好玩`, `vote-${s}`, 'pick' + (current === s ? ' selected' : ''))).join('');
    if (complete) buttons += button('确认并揭晓', 'confirm');
    else if (current) buttons += button('继续下一组', 'resume');
  } else if (played.a) {
    title = side === 'a' ? '随时可以换版' : '再玩乙版';
    note = '切换会保留当前局面。两版都试过后就能投票。';
    if (side === 'a') buttons = button('试试乙版　→', 'side-b');
  }
  $('prompt').innerHTML = `<h2>${title}</h2><p>${note}</p>`;
  $('ballot').innerHTML = buttons;
  $('pairs').innerHTML = results.map((p, i) => `<button data-intent="visit-${i}" aria-current="${index === i}" ${results.slice(0, i).some(r => !r.vote) ? 'disabled' : ''}>
    <b>${pad(i + 1)}</b>${p.name}<small>${p.vote ? p.vote === 'tie' ? '平局' : '已选' : ''}</small></button>`).join('');
}
function paint() {
  const { revealed, results, end, inputs, side } = game;
  $('progress').innerHTML = results.map(p => `<span class="${p.vote ? 'filled' : ''}"></span>`).join('') + `<b>已选 ${results.filter(p => p.vote).length}/5</b>`;
  $('desk').hidden = revealed;
  $('results').hidden = !revealed;
  if (revealed) return showResults();
  $('title').textContent = game.name;
  $('sides').innerHTML = ['a','b'].map(s => `<button data-intent="side-${s}" aria-pressed="${side === s}" ${s === 'b' && !game.played.a ? 'disabled' : ''}>${sideName[s]}版</button>`).join('');
  $('restart').disabled = !inputs;
  ['bg','main','hot','alt','ink'].forEach((key,i) => $('glass').style.setProperty(`--${key}`, game.palette[i]));
  field.innerHTML = game.html;
  field.inert = Boolean(end);
  $('ending').hidden = !end;
  if (end) {
    const chain = game.bestChain;
    const scores = [game.best == null ? '' : `个人最佳 ${game.best}`, chain ? `${chain.label} ${chain.value} ${chain.unit}` : ''].filter(Boolean);
    $('ending').innerHTML = `<div class="end-card"><h2>${end.title}</h2><p>${end.detail}</p>${scores.length ? `<small>${scores.join('　')}</small>` : ''}
      <div class="end-controls">${button('原局重试','retry','pick')}${button('换一局','new','pick')}</div>
      ${game.played.b ? button('去投票', 'ballot') : button('试试乙版　→', 'side-b')}</div>`;
  } else $('ending').replaceChildren();
  rail();
  fit();
}

async function request(command) {
  if (busy) return;
  busy = true;
  $('notice').hidden = true;
  try {
    const { keyboard, ...action } = command ?? {};
    const response = await fetch('/api', command ? { method: 'POST', headers: { 'Content-Type':'application/json' },
      body:JSON.stringify({ ...action, revision: game.revision }) } : {});
    if (!response.ok && response.status !== 409) throw new Error('Request rejected');
    const previous = game;
    game = await response.json();
    paint();
    if (keyboard && !game.revealed) {
      const next = game.end ? $('ending').querySelector('button') :
        field.querySelector(`[data-play="${action.move}"]`) ?? field.querySelector('[data-play]');
      next?.focus({ preventScroll:true });
    }
    if (response.status === 409) {
      $('notice').textContent = '已同步最新进度，请重新选择。';
      $('notice').hidden = false;
    } else if (command?.type === 'play' && game.end) {
      (game.end.won ? [440,554,659,880] : [392,294]).forEach((f,i) => tone(f, i * 0.09, 0.25));
    }
    if (previous && (previous.index !== game.index || previous.side !== game.side || game.revealed)) window.scrollTo(0,0);
  } catch {
    $('notice').innerHTML = '连接中断，进度保留在本机。 <button data-intent="sync">重新连接</button>';
    $('notice').hidden = false;
  } finally { busy = false; }
}

$('sound').onclick = () => {
  sound = !sound;
  try { localStorage.setItem('arcade-sound', sound ? 'on' : 'off'); } catch { /* In-memory preference. */ }
  updateSound(); tone(550);
};
$('help').innerHTML = icon('<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 3q-1 .5-1 2M12 17h.01"/>') + '怎么玩';
$('help').onclick = () => modal('五组游戏，凭感觉选', '每组有甲乙两版。先点画面玩甲版，再切到乙版，选你更喜欢的那版或平局。不必打通，也可以反复玩。横屏体验更好。<br><br>选择和操作记录只保存在本机。请用同一个浏览器继续，五组都选好再揭晓来源。', button('继续玩','close'));
$('restart').innerHTML = icon('<path d="M4 5v6h6M4 11a8 8 0 1 1 1 6"/>') + '重开';
$('restart').onclick = () => modal('重新开始这版？', '当前这局会结束，另一版保留原进度。', button('原局重试','retry')+button('换一局','new','pick'));
document.addEventListener('keydown',event => {
  const target = event.target.closest('[data-play]');
  if (target && target.tagName !== 'BUTTON' && ['Enter',' '].includes(event.key)) {
    event.preventDefault();
    if (!event.repeat && !busy) {
      tone(415 + game.inputs % 5 * 49);
      void request({type:'play', move:target.dataset.play, keyboard:true});
    }
  }
});
document.addEventListener('click', event => {
  if (busy) return;
  const move = event.target.closest('[data-play]');
  if (move && field.contains(move)) {
    tone(415 + game.inputs % 5 * 49);
    return void request({ type: 'play', move: move.dataset.play, keyboard:event.detail === 0 });
  }
  const intent = event.target.closest('[data-intent]')?.dataset.intent;
  if (!intent) return;
  if ($('info').open) $('info').close();
  const [type, value] = intent.split('-');
  if (type === 'close') return;
  if (type === 'sync') return void request();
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
  if (type === 'resume') return void request({type:'visit', index:game.results.findIndex(r => !r.vote)});
  if (type === 'visit') return void request({type,index:Number(value)});
  if (type === 'side' || type === 'vote') return void request({type,[type]:value});
  void request({type});
});
updateSound();
void request();
