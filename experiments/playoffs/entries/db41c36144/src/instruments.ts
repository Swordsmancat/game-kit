import { icon } from './artwork';
import { contents, hull, landing, loot, type Contents, type State, type Treasure } from './core/game';

function oxygen(air: number) {
  const low = air <= 5;
  return `<g transform="translate(0 2)">
    <g transform="translate(27 34) rotate(19)">
      <rect x="-6" y="-20" width="12" height="9" rx="2" fill="url(#db41-brass)"/>
      <rect x="-10" y="-14" width="20" height="32" rx="8" fill="url(#db41-aqua)" stroke="#041a25" stroke-width="2"/>
      <path d="M-9-5H9M-9 10H9" stroke="#12607b" stroke-width="4"/><path d="M-5-9V9" stroke="#fff" opacity=".5" stroke-width="3"/>
    </g>
    <text x="48" y="42" font-size="19">氧气</text>
    <text x="172" y="45" font-size="34" text-anchor="end" fill="${low ? 'var(--hot)' : 'var(--main)'}">${air}</text>
    <text x="175" y="43" font-size="16" fill="#9dcacf">/ 20</text>
    <rect x="11" y="56" width="210" height="25" rx="8" fill="#041926" stroke="#327585" stroke-width="2"/>
    <g ${low ? 'class="db41-warn"' : ''}>${Array.from({ length: 20 }, (_, i) =>
      `<rect x="${16 + i * 10}" y="61" width="8" height="15" rx="2" fill="${i < air ? `url(#db41-${low ? 'danger' : 'aqua'})` : '#1a3946'}"/>`).join('')}</g>
  </g>`;
}

function scoreGauge({ score, pairs }: Contents) {
  return `<g transform="translate(0 100)">
    <g transform="translate(26 14)"><circle r="13" fill="url(#db41-gold)" stroke="#402521" stroke-width="2"/><circle r="9.5" fill="#cb7521" stroke="#fff4a0"/>
      <path d="M0-8 2-3 8-2 4 2 5 8 0 5-5 8-4 2-8-2-2-3Z" fill="#fff296"/></g>
    <text x="48" y="21" font-size="19">得分</text>
    <text x="172" y="25" text-anchor="end" font-size="33" fill="var(--alt)">${score}</text>
    <text x="175" y="23" font-size="16" fill="#b9dedd">/ 20</text>
    <text x="15" y="49" fill="${score >= 20 ? 'var(--alt)' : '#beeced'}" font-size="14">${score >= 38 ? '已达金章' : score >= 30 ? '已达银章' : score >= 20 ? '出水即胜' : '20 分出水'}</text>
    <text x="217" y="49" text-anchor="end" font-size="14" fill="#d8eeee">银章 30　<tspan fill="#ffda77">金章 38</tspan></text>
    <text x="15" y="73" font-size="14" fill="#8fe7db">同色宝石每对 +8</text><text x="217" y="73" text-anchor="end" font-size="14" fill="var(--alt)">已加 ${pairs * 8}</text>
  </g>`;
}

function storage(bag: State['bag'], weight: number) {
  let offset = 0;
  const items = bag.map(item => {
    const w = loot[item].weight;
    const x = 14 + offset * 34;
    offset += w;
    return `<g transform="translate(${x} 38)"><rect width="${w * 34 - 3}" height="36" rx="6" fill="#28535a" stroke="#bbe6c4"/>
      ${icon(item, w * 17 - 1.5, 18, w === 2 ? .61 : .48)}</g>`;
  }).join('');
  const key: Treasure[] = ['cup', 'crown', 'ruby', 'sapphire'];
  return `<g transform="translate(0 190)">
    <g transform="translate(27 16)"><path d="M-6-8Q-6-20 6-8" fill="none" stroke="#ffd685" stroke-width="3"/>
      <rect x="-13" y="-10" width="26" height="23" rx="6" fill="url(#db41-leather)" stroke="#051d2a" stroke-width="2"/>
      <path d="M-12-7H12V-1Q0 6-12-1Z" fill="#f0ac5c"/><rect x="-3" y="-1" width="6" height="7" rx="1" fill="#ffdf93"/></g>
    <text x="48" y="23" font-size="19">背包</text>
    <text x="216" y="22" text-anchor="end" fill="${weight === 6 ? 'var(--hot)' : '#d5efed'}" font-size="16">${weight === 6 ? '已满' : '负重'}　${weight} / 6</text>
    ${Array.from({ length: 6 }, (_, i) => `<rect x="${14 + i * 34}" y="38" width="31" height="36" rx="6" fill="#051b28" stroke="#437080"/>`).join('')}${items}
    ${key.map((item, index) => `<g transform="translate(${index % 2 * 102 + 30} ${96 + Math.floor(index / 2) * 28})">
      ${icon(item, 0, 0, .45)}<text x="17" y="5" font-size="14" fill="#e3faf5">${loot[item].points}分 · 重${loot[item].weight}</text></g>`).join('')}
  </g>`;
}

function collapse(state: State) {
  const { floors, remaining } = hull(state.steps);
  const urgent = remaining <= 2;
  const color = urgent ? '#ff9b81' : '#ffd67f';
  return `<g transform="translate(12 337)">
    <rect width="208" height="67" rx="10" fill="${urgent ? '#502731' : '#0b202e'}" stroke="${urgent ? '#ff7966' : '#47717b'}" stroke-width="1.6"/>
    <g transform="translate(23 23)" fill="${color}"><path d="M-13 10 0-13 13 10Z" stroke="${color}" stroke-linejoin="round" stroke-width="3"/>
      <path d="M0-5V1M0 6V6.3" stroke="#522f29" stroke-width="3" stroke-linecap="round"/></g>
    <text x="46" y="29" font-size="17" fill="${color}">${floors === 1 ? '坍塌已停止' : `第 ${floors} 层即将坍塌`}</text>
    <text x="14" y="54" font-size="14" fill="#d7ecee">已走 ${state.steps} 步</text>
    <text x="194" y="54" font-size="16" text-anchor="end" fill="${color}">${floors === 1 ? '快出水' : `还剩 ${remaining} 步`}</text>
  </g>`;
}

function hint(state: State, pack: Contents) {
  const item = state.rooms[state.position];
  let primary = '拔走宝物，会被冲上一层！';
  let secondary = '点亮舱潜入，气泡标耗氧';
  if (item) {
    const { name, weight, points } = loot[item];
    const bonus = (item === 'ruby' || item === 'sapphire') && pack.counts[item] % 2 === 1;
    const dest = landing(state, state.position);
    primary = weight + pack.weight > 6 ? `装不下${name}，可砸碎` : `拿${name} +${points}${bonus ? '，配对 +8' : ` 分，重 ${weight}`}`;
    secondary = `拿或砸 → ${dest < 0 ? '直接冲出水面' : `冲至第 ${Math.floor(dest / 3) + 1} 层`}`;
  }
  return `<g transform="translate(116 433)" text-anchor="middle">
    <text fill="var(--alt)" font-size="16">${primary}</text>
    <text y="27" fill="#d6fbf6" font-size="15">${secondary}</text>
    <text y="51" fill="#a8e1e1" font-size="14">上游耗氧 1 + 负重，喷流免费</text>
    <text y="75" fill="#a8e1e1" font-size="14">点宝物拿取，点锤子砸碎</text>
  </g>`;
}

export function instruments(state: State) {
  const pack = contents(state.bag);
  return `<g transform="translate(555 13)">
    <rect x="-5" y="-4" width="242" height="543" rx="23" fill="#031a29" stroke="#062132" stroke-width="3"/>
    <rect width="232" height="534" rx="19" fill="url(#db41-pack)" stroke="#5c989d" stroke-width="2"/>
    <path d="M11 93H221M11 185H221M11 412H221" stroke="#498292" opacity=".6"/>
    ${icon('screw', 12, 12)}${icon('screw', 220, 12)}${icon('screw', 12, 522)}${icon('screw', 220, 522)}
    ${oxygen(state.air)}${scoreGauge(pack)}${storage(state.bag, pack.weight)}${collapse(state)}${hint(state, pack)}
  </g>`;
}
