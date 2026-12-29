import { act, start, strikes } from './core/combat.mjs';

const at = id => document.getElementById(id);
const timeline = strikes.map(power => {
  const item = document.createElement('li');
  item.textContent = power;
  at('skyline').append(item);
  return item;
});
let state;
function paint(next, action) {
  const previous = state;
  state = next;
  const over = next.status !== '战斗';
  const power = over ? 0 : strikes[next.turn];
  for (const [key, value] of Object.entries({ ...next, power })) at(key).textContent = value;
  document.querySelector('main').className = !over ? '' : next.boss ? 'lost' : 'won';
  timeline.forEach((item, i) => {
    item.className = i < next.turn ? 'spent' : !over && i === next.turn ? 'current' : '';
  });
  [...at('mirror').children].forEach((shard, i) => shard.classList.toggle('filled', i < next.charge));
  at('catch').disabled = over;
  at('reflect').disabled = over || !next.charge;
  const excess = next.charge + power - 4;
  const damage = next.charge * power;
  const risk = damage >= next.boss ? '免伤' : `扣命 ${power}`;
  at('catch').querySelector('small').textContent = over ? '已收镜' : excess > 0 ? `满镜 · 扣命 ${excess}` : `储光 +${power}`;
  at('reflect').querySelector('small').textContent = over ? '已收镜' : next.charge ? `伤害 ${damage} · ${risk}` : '先纳光';
  let report = '七击之内，借光击落金乌';
  if (action) {
    const loss = previous.hp - next.hp;
    if (!next.boss) report = `金乌陨落 · 破晓尚余 ${next.hp} 命`;
    else if (!next.hp) report = '命火熄灭 · 试着在满镜前回照';
    else if (over) report = `日已沉没 · 金乌还剩 ${next.boss} 命`;
    else if (action === 'catch') report = loss ? `镜满溢光 · 扣命 ${loss}` : `纳入 ${next.charge - previous.charge} 点光，静候强击`;
    else report = `回照 ${previous.boss - next.boss} 点 · 扣命 ${loss}`;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const returning = action === 'reflect';
      at('ray').animate([{ opacity: 0, transform: 'scaleY(.1)' }, { opacity: 1, offset: .3 }, { opacity: 0 }],
        { duration: 370, easing: 'ease-out' });
      at(returning ? 'bird' : 'mirror').animate([{ translate: '0' }, { translate: returning ? '0 -18px' : '0 6px' }, { translate: '0' }], 300);
    }
  }
  at('report').textContent = report;
}
for (const action of ['catch', 'reflect']) at(action).onclick = () => paint(act(state, action), action);
at('reset').onclick = () => paint(start());
paint(start());
