export const label = { a: '甲', b: '乙', tie: '平局' };
const willingness = { a: '只想玩甲', b: '只想玩乙', both: '两版都想', neither: '都不想', unsure: '还不确定' };
export const button = (text, intent, style = 'action') => `<button class="${style}" data-intent="${intent}">${text}</button>`;
const pick = (text, intent, selected) => button(text, intent, selected ? 'pick selected' : 'pick');
const $ = id => document.getElementById(id);

export function showResults(game) {
  const wins = game.results.filter(p => p.vote === p.kit).length;
  const ties = game.results.filter(p => p.vote === 'tie').length;
  const withReturn = game.version === 2;
  const results = game.results.map(p => `<tr><td>${p.name}</td><td>${label[p.vote]}</td><td>${label[p.kit]}</td>
    <td>${p.vote === 'tie' ? '平局' : p.kit === p.vote ? '<strong>框架版</strong>' : '独立版'}</td>
    ${withReturn ? `<td>${willingness[p.returnChoice]}</td>` : ''}</tr>`).join('');
  $('results').innerHTML = `<h1>你选中了 <strong>${wins} 款框架版</strong></h1>
    <p class="result-note">独立版胜出 ${game.results.length - wins - ties} 组，平局 ${ties} 组。${wins >= 4 ? '达到' : '未达到'}本次 4 组的偏好目标。结果只代表这五组的个人选择。</p>
    <table><thead><tr><th>题目</th><th>你选了</th><th>框架版</th><th>结果</th>${withReturn ? '<th>愿意再玩</th>' : ''}</tr></thead><tbody>${results}</tbody></table>
    <p class="result-note">两版使用同一模型。框架版使用设计库、独立审稿和模拟审计。独立版从同一句题目直接设计。${withReturn ? '复玩意愿单独记录，不改变投票。' : ''}结果已保存在本机。</p>${button('导出我的选择', 'export')}`;
}

export function rail(game, draft) {
  const { results, index, side, played } = game;
  const complete = results.every(p => p.answered);
  const current = results[index];
  $('ticket').innerHTML = `<div class="ticket-row">第 ${String(index + 1).padStart(2, '0')} 组　/　05</div>`;
  let title = '先玩甲版', note = '直接在画面里玩。两版都试过后，选你觉得更好玩的那一个。';
  let buttons = '';
  if (played.a && played.b) {
    title = complete ? '五组都选好了' : '哪版更好玩？';
    note = complete ? '揭晓前仍可回看或改选。' : '也可以选平局。想再比一次，随时切换。';
    const votes = ['a', 'b', 'tie'].map(s => pick(s === 'tie' ? '平局' : `${label[s]}版`, `vote-${s}`, current.vote === s)).join('');
    buttons = `<div class="votes">${votes}</div>`;
    if (game.version === 2 && current.vote) {
      note = '两道题分别记录。';
      buttons += `<fieldset><legend>如果内容更丰富，你会主动再打开哪一版？</legend>
        <div class="returns">${Object.entries(willingness).map(([id,text]) => `<label><input type="radio" name="again" value="${id}" ${(draft?.choice ?? current.returnChoice) === id ? 'checked' : ''}>${text}</label>`).join('')}</div>
        <input id="reason" type="text" maxlength="160" placeholder="说说原因（选填）" aria-label="原因，选填">
        </fieldset>${button(current.answered ? '保存修改' : '保存回答', 'return')}`;
    }
    if (complete) buttons += button('确认并揭晓', 'confirm');
    else if (current.answered) buttons += button('继续下一组', 'resume');
  } else if (played.a) {
    title = side === 'a' ? '随时可以换版' : '再玩乙版';
    note = '切换会保留当前局面。两版都试过后就能投票。';
    if (side === 'a') buttons = button('试试乙版　→', 'side-b');
  }
  $('prompt').innerHTML = `<h2>${title}</h2><p>${note}</p>`;
  $('ballot').innerHTML = buttons;
  if ($('reason')) {
    $('reason').value = draft?.reason ?? current.reason;
    $('ballot').querySelector('[data-intent="return"]').disabled = !draft?.choice && !current.returnChoice;
  }
  $('pairs').innerHTML = results.map((p,i) => `<button data-intent="visit-${i}" aria-current="${index === i}" ${results.slice(0,i).every(r => r.answered) ? '' : 'disabled'}>
    <b>${String(i+1).padStart(2,'0')}</b>${p.name}<small>${p.answered ? p.vote === 'tie' ? '平局' : '已选' : p.vote ? '待答' : ''}</small></button>`).join('');
}
