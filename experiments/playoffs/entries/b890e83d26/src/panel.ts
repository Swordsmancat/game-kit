import { steps, waveIndex, type State } from './core/game.js';

const ink = '#fff4de';
const gold = '#ffd76c';

function row(s: State, i: number, current: number): string {
  const active = i === current;
  const done = i < current || (s.step === steps && !s.stolen);
  const wave = s.waves[i]!;
  const color = done ? '#c3aeae' : ink;
  return `<g transform="translate(0 ${195 + i * 32})">
    ${active && !done ? `<rect x="11" y="-21" width="218" height="30" rx="9" fill="#843e39" stroke="#f79849" stroke-width="1.5"/>
    <path d="M14 -11L20 -6L14 -1Z" fill="${gold}"/>` : `<path d="M17 10H223" stroke="#684152"/>`}
    <circle cx="32" cy="-6" r="10" fill="${done ? '#365447' : active ? gold : '#6d495e'}"/>
    ${done ? '<path d="M27 -6L31 -2L37 -10" stroke="#bafa8a" stroke-width="2.4" fill="none" stroke-linecap="round"/>' : `<text x="32" fill="${active ? '#392437' : ink}">${i + 1}</text>`}
    ${[1, 2, 3].map((ring, j) => {
      const group = wave.filter(bird => bird.ring === ring);
      const spacing = group.length === 3 ? 25 : 28;
      return group.map((bird, k) => {
        const cleared = active && !s.stolen && !s.birds.some(other => other.lane === bird.lane);
        const x = [69, 121, 187][j]! + (k - (group.length - 1) / 2) * spacing;
        return `<text x="${x}" fill="${cleared ? '#d8a292' : active ? '#fff7c3' : color}">${bird.lane}</text>
          ${cleared ? `<path d="M${x - 9} -4l18 -5" stroke="#ffbf84" stroke-width="1.8"/>` : ''}`;
      }).join('');
    }).join('')}
  </g>`;
}

export function panel(s: State): string {
  const index = waveIndex(s);
  const left = s.stolen || s.step === steps ? 0 : 3 - s.step % 3;
  const threat = s.birds.filter(b => b.ring === 1).map(b => b.lane).join('、');
  const note = s.stolen ? `${s.stolen} 号乌鸦叼走了蛋！` : s.step === steps ? '守巢成功，龙蛋孵化！'
    : threat ? `${threat} 号要叼蛋，快拦截！` : s.birds.length ? '乌鸦每跳向内飞一圈' : '本波已清，跳向下波';
  return `<g transform="translate(560)" fill="${ink}" font-size="15" font-weight="700">
    <rect width="240" height="560" fill="#281b32"/>
    <path d="M0 0H240V42L182 55H58L0 42Z" fill="#623047"/>
    <path d="M0 39L58 52H182L240 39V0L219 17L181 8L69 14L37 8Z" fill="#753346"/>
    <path d="M6 42L58 54H182L234 42" fill="none" stroke="#d97847" stroke-width="2"/>
    <path d="M2 0V560" stroke="#ad5743" stroke-width="4"/>
    <g transform="translate(41 28) scale(1.32)"><use href="#dk-fire"/></g>
    <text x="67" y="38" font-size="26" font-weight="900" letter-spacing="2" stroke="#422338" stroke-width="4" paint-order="stroke">幼龙守巢</text>
    <use href="#dk-spark" transform="translate(201 22) scale(.9)"/>
    <text x="17" y="84" font-size="18">第 <tspan font-size="25" fill="${gold}">${index + 1}</tspan><tspan fill="#e3bba4"> / 6</tspan> 波</text>
    <text x="221" text-anchor="end" y="84" font-size="15">还剩 <tspan fill="${gold}" font-size="22">${steps - s.step}</tspan> 步</text>
    <text x="17" y="111" fill="#f2c7ae" font-size="14">本波剩余</text>
    ${[0, 1, 2].map(i => `<g transform="translate(${84 + 47 * i} 99)"><rect width="42" height="12" rx="6" fill="${i < left ? '#ff934a' : '#503248'}" stroke="${i < left ? '#ffe084' : '#845464'}"/><path d="M6 3H34" stroke="${i < left ? '#ffdb75' : '#644356'}" stroke-width="3" stroke-linecap="round"/></g>`).join('')}
    <rect x="11" y="125" width="218" height="242" rx="14" fill="#3c253c"/>
    <g text-anchor="middle">
      <text x="120" y="147" fill="${gold}" font-size="15" letter-spacing="1">每波来袭航道</text>
      <path d="M23 141H53M187 141H217" stroke="#ac7458" stroke-width="2"/>
      <g font-size="13"><text x="32" y="169" fill="#d3afbd">波</text><text x="69" y="169" fill="#ff8f74">内圈</text><text x="121" y="169" fill="#ffc484">中圈</text><text x="187" y="169" fill="#dcb3e5">外圈</text></g>
      ${s.waves.map((_, i) => row(s, i, index)).join('')}
    </g>
    <g transform="translate(120 391)">
      <rect x="-109" y="-17" width="218" height="34" rx="11" fill="${threat || s.stolen ? '#812f37' : '#414436'}"/>
      ${threat || s.stolen ? '<use href="#dk-alert" x="-89"/>' : '<use href="#dk-spark" x="-89"/>'}
      <text x="12" y="5" text-anchor="middle" fill="#fff3ce" font-size="14">${note}</text>
    </g>
    <text x="120" y="435" text-anchor="middle" font-size="17" fill="${gold}">点亮起的石台喷火</text>
    <text x="120" y="458" text-anchor="middle" font-size="15">短跳烧两列，长跳烧一列</text>
    <g transform="translate(29 481)">
      <path d="M0 15L-12 -7L0 -13L12 -7Z" fill="url(#dk-ember)"/><path d="M0 12L-4 -5M0 12L6 -5" stroke="#fff5ab" stroke-width="3"/>
      <text x="20" y="6" font-size="14">跳一格</text>
      <path d="M92 3H106" fill="none" stroke="#86536a"/>
      <path d="M133 14L127 -6L133 -15L139 -6Z" fill="url(#dk-ember)"/><path d="M133 11V-7" stroke="#fff5ab" stroke-width="3"/>
      <text x="149" y="6" font-size="14">跳两格</text>
    </g>
    <path d="M21 506H219" stroke="#75465a"/>
    <g transform="translate(41 530) scale(.74)"><use href="#dk-crow"/></g>
    <text x="67" y="535" fill="#edc3ae">已赶走 <tspan font-size="23" fill="${gold}">${s.saved}</tspan> 只乌鸦</text>
  </g>`;
}
