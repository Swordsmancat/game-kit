import { createExercise, opening } from './exercise.ts';

const byId = id => document.getElementById(id);
const form = byId('config');
const field = key => form.elements.namedItem(key);
const format = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });
function percent(p, complement = 1 - p) {
  if (p > 0 && p < 0.00005) return '不足 0.01%';
  if (p >= 0.99995 && complement > 0) return '超过 99.99%';
  return `${format.format(100 * p)}%`;
}

function weapon(id, label, r) {
  byId(id).innerHTML = `<div class="line"><b>${label}</b><strong>${percent(r.kill, r.alive)} 击杀</strong></div>
    <div class="bar" aria-hidden="true"><i class="kill" style="width:${100*r.kill}%"></i><i class="stop" style="width:${100*r.interruptedAlive}%"></i><i class="risk" style="width:${100*r.counter}%"></i></div>
    <div class="line"><span>敌人存活 ${percent(r.alive, r.kill)}</span><span>未杀但打断 ${percent(r.interruptedAlive)}</span><span class="danger">反击 ${percent(r.counter, r.kill + r.interruptedAlive)}</span></div>`;
}

function display(c) {
  const { fixed: a, variable: b, plan, chance, longRun, mean } = createExercise(c);
  const n = a.hits.length;
  // The fixed blade is deterministic. Test whether the opposite outcome exists, even in a tiny tail.
  const winner = a.kill ? '甲' : '乙';
  const tie = a.kill ? b.alive === 0 : b.kill === 0;
  const tiedResult = b.interruptedAlive === 0 ? '两刀抢先击杀的机会相同' : '击杀机会相同，乙刀更能防反击';
  byId('verdict').textContent = !n ? '来不及出手' : tie ? tiedResult : `${winner}刀更有把握抢先击杀`;
  const first = `首击均伤分别为 ${c.fixed} 和 ${format.format(mean)}`;
  const high = b.damage.at(-1).damage;
  const low = b.damage[0].damage;
  const range = low === high ? `${low}` : `${low} 至 ${high}`;
  const explanation = n === 1 ? `只赶得上第一击。甲刀${c.fixed >= c.hp ? '能' : '不能'}击杀，乙刀${c.low >= c.hp ? '低伤也够' : c.high < c.hp ? '高伤也不够' : '要出高伤才够'}。`
    : n ? `最多打 ${n} 击，击杀即停。甲刀累计 ${a.damage[0].damage} 点，乙刀累计 ${range} 点，需打掉 ${c.hp} 点生命。` : '反击排在第一次命中之前，换伤害也无济于事。';
  byId('reason').textContent = `${first}。${explanation}` + (b.interruptedAlive > 0 ? `乙刀有 ${percent(b.interruptedAlive)} 的机会留下活口又避开反击。` : '');
  weapon('fixed', `甲刀 · 固定 ${c.fixed}`, a);
  weapon('variable', `乙刀 · ${c.low} 或 ${c.high}`, b);
  const info = { independent: '每击独立，不记连空。', prd: `此前连空 ${c.misses} 次，触发后清零。`,
    pity: `基础 ${c.percent}%，前 ${c.soft} 抽维持基础概率，第 ${c.cap} 抽必出。已有 ${c.misses} 次连空，触发后清零。`, bag: '高低各一，抽完两签再装满。' };
  byId('chance').textContent = `乙刀下一击高伤 ${percent(chance)}，${c.mode === 'prd' ? '长期目标' : '长期频率'} ${percent(longRun)}。${info[c.mode]}`;
  const rows = plan.hitTicks.map((tick, i) => i < n
    ? `<tr><td>${tick} 拍 · ${i+1} 击</td><td>${percent(a.hits[i].firstKill)}</td><td>${percent(b.hits[i].firstKill)}</td><td>${percent(b.hits[i].alive)}</td></tr>`
    : `<tr class="after"><td>${tick} 拍 · ${i+1} 击</td><td colspan="3">已过截止点</td></tr>`);
  rows.splice(n, 0, `<tr class="deadline"><td>${c.counterTick} 拍 · 反击</td><td>甲受击 ${percent(a.counter)}</td><td>乙受击 ${percent(b.counter)}</td><td>${percent(b.alive)}</td></tr>`);
  byId('events').tBodies[0].innerHTML = rows.join('');
  const time = r => r.meanKillTick === null ? '未达成' : `平均第 ${format.format(r.meanKillTick)} 拍`;
  byId('timing').textContent = `每击首次击杀率按所有路径计算。击杀用时仅统计成功路径。甲刀${time(a)}，乙刀${time(b)}。`;
  byId('totals').innerHTML = [a, b].map((r, i) => `<div class="distribution">${i ? '乙' : '甲'}刀 ${r.damage.map(d => `<span>${d.damage} 点 <b>${percent(d.probability)}</b></span>`).join('')}</div>`).join('');
}

function render() {
  const mode = field('mode').value;
  for (const [id, show] of Object.entries({ rate: mode !== 'bag', misses: mode === 'prd' || mode === 'pity',
    guarantee: mode === 'pity', remaining: mode === 'bag' })) {
    byId(id).hidden = !show;
    for (const input of byId(id).querySelectorAll('input,select')) input.disabled = !show;
  }
  byId('rate').querySelector('span').textContent = mode === 'prd' ? '长期目标（%）' : mode === 'pity' ? '基础概率（%）' : '高伤概率（%）';
  byId('report').hidden = true;
  const invalid = form.querySelector(':invalid');
  if (invalid) {
    byId('error').textContent = `${invalid.parentNode.textContent.trim()}请填 ${invalid.min} 至 ${invalid.max} 的整数。`;
    return;
  }
  const c = { ...opening };
  for (const key of Object.keys(c)) {
    const node = field(key);
    if (!node.disabled) c[key] = node.type === 'checkbox' ? node.checked : node.type === 'number' ? node.valueAsNumber : node.value;
  }
  try {
    display(c);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    byId('error').textContent = error.message;
    return;
  }
  byId('error').textContent = '';
  byId('report').hidden = false;
  const params = new URLSearchParams();
  for (const key of Object.keys(c)) if (c[key] !== opening[key]) params.set(key, c[key]);
  history.replaceState(null, '', `#${params}`);
}

function load(config) {
  for (const [key, value] of Object.entries(opening)) {
    const node = field(key);
    const v = Object.hasOwn(config, key) ? config[key] : value;
    if (node.type === 'checkbox') node.checked = String(v) === 'true';
    else {
      node.value = v;
      if (node.tagName === 'SELECT' && node.selectedIndex < 0) node.value = value;
    }
  }
  render();
}

form.addEventListener('input', render);
form.addEventListener('submit', event => event.preventDefault());
byId('reset').onclick = () => load({});
byId('threshold').onclick = () => load({ hp: 15 });
byId('tie').onclick = () => load({ hp: 20, counterTick: 6 });
byId('stun').onclick = () => load({ hp: 20, interrupt: true });
byId('pity').onclick = () => load({ hp: 15, mode: 'pity', misses: 2 });
function fromHash() {
  load(Object.fromEntries(new URLSearchParams(location.hash.slice(1))));
}
window.addEventListener('hashchange', fromHash);
fromHash();
