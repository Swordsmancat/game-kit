const { ticket, applied } = manifest;
const { period, color, rule } = ticket.recipe;
theme.value = period;
const panel = document.createElement('section');
panel.innerHTML = `<h2>灯光选区 · ${applied ? '已应用' : '待确认'}</h2>
  <p id="scope" class="hint"></p>
  <div class="pair"><button id="markers">标记灯位</button><button id="proposal">试改色</button></div>
  <div id="targets" class="hint"></div>
  <details class="hint"><summary>规则与全部记录</summary><p id="rule"></p><div id="records"></div></details>`;
$('solo').before(panel);
$('rule').textContent = JSON.stringify(rule.where);
let overlay = applied ? '' : 'selection';
$('proposal').hidden = applied;
for (const [id, name] of [['markers', 'selection'], ['proposal', 'proposal']]) {
  $(id).onclick = () => { overlay = overlay === name ? '' : name; render(); };
}
function markedImage(frame) {
  if (overlay && frame.theme === period && comparison !== 'diff') return `frames/${period}/${frame.variant}/${overlay}.png`;
}
function showTargets(frame, solo, mode) {
  const view = ticket.views.find(item => item.theme === frame.theme && item.variant === frame.variant);
  const disabled = !view || solo || mode !== 'lit' || comparison === 'diff';
  $('markers').disabled = $('proposal').disabled = disabled;
  pressed('markers', overlay === 'selection' && !disabled);
  pressed('proposal', overlay === 'proposal' && !disabled);
  const label = disabled || !overlay ? 'PNG' : overlay === 'selection' ? '标记图' : '试色图';
  $('download').lastChild.textContent = '下载' + label;
  $('scope').textContent = view
    ? `${period} · 全部 ${ticket.views.length} 个变体共用 ${view.count} 条命中记录 · 目标 RGB(${color.join(', ')}) · 本图改动 ${view.changed} 像素`
    : `当前主题不改色。切到 ${period} 查看范围。`;
  $('targets').replaceChildren();
  $('records').replaceChildren();
  if (!view) return;
  for (const row of view.rows) {
    const { index, selected, point, power, reflect, anchoredTo, supportedBy, radius } = row;
    const text = `#${index} · (${point.join(', ')}) · 功率 ${power} · 半径 ${radius.join('×')}`;
    if (selected) {
      const hit = document.createElement('p');
      hit.textContent = text;
      hit.style.color = 'var(--key)';
      $('targets').append(hit);
    }
    const item = document.createElement('p');
    item.style.marginTop = '8px';
    item.textContent = `${selected ? '命中' : row.protected ? '保护' : '未命中'} ${text} · 倒影 ${reflect} · 锚点 ${anchoredTo ?? '无'} · 支撑 ${supportedBy ?? '无'}`;
    if (row.clauses.length) item.textContent += ' · 按规则顺序 ' + row.clauses.map(ok => ok ? '通过' : '不符').join(' / ');
    $('records').append(item);
  }
}
