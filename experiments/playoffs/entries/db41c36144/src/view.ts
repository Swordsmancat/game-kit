import { airCost, hull, landing, loot, rules, type State, type Treasure } from './core/game';
import { definitions, icon } from './artwork';
import { foreground, sea, ship, wreckage } from './scene';
import { instruments } from './instruments';

const styles = `<style>
.db41-ocean,.db41-ocean *{box-sizing:border-box}
.db41-ocean{display:block;width:800px;height:560px;isolation:isolate;background:var(--bg);color:var(--ink);font:700 16px/1.2 system-ui,"Microsoft YaHei",sans-serif;user-select:none}
.db41-ocean text{pointer-events:none;font-variant-numeric:tabular-nums}
.db41-action{cursor:pointer;outline:none;touch-action:manipulation}
.db41-action .db41-hit{pointer-events:all;stroke:var(--main);stroke-width:2.4;fill:#38edcc;fill-opacity:.1;transition:fill-opacity .14s,stroke .14s}
.db41-action.db41-gold .db41-hit{stroke:var(--alt);fill:#fff288;fill-opacity:.16}
.db41-action.db41-break .db41-hit{stroke:var(--hot);fill:#cf614a;fill-opacity:.24}
.db41-action:hover .db41-hit,.db41-action:focus-visible .db41-hit{fill-opacity:.39;stroke:#fffbd9;stroke-width:3.6}
.db41-action:active .db41-hit{fill-opacity:.65}
.db41-glint{animation:db41-shine 2.6s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
.db41-bubbles{animation:db41-drift 3.6s linear infinite;pointer-events:none}
.db41-jet{animation:db41-drift 1.25s linear infinite}
.db41-warn{animation:db41-alert 1.1s ease-in-out infinite}
.db41-line{stroke-dasharray:6 6;animation:db41-flow .75s linear infinite}
.db41-diver{animation:db41-swim .46s ease-out both;pointer-events:none}
.db41-float{animation:db41-bob 3s ease-in-out infinite}
.db41-falling{animation:db41-sink .67s ease-in both}
.db41-feedback{animation:db41-in .32s ease-out both}
@keyframes db41-drift{0%{transform:translate(0,13px);opacity:0}18%,72%{opacity:.92}55%{transform:translate(3px,-16px)}100%{transform:translate(-1px,-38px);opacity:0}}
@keyframes db41-flow{to{stroke-dashoffset:-24}}
@keyframes db41-bob{50%{transform:translateY(-3px)}}
@keyframes db41-alert{0%,100%{opacity:.53}50%{opacity:1}}
@keyframes db41-shine{0%,70%,100%{transform:scale(.2);opacity:.16}86%{transform:scale(1.1);opacity:1}}
@keyframes db41-swim{0%{transform:translate(var(--db41-from-x),var(--db41-from-y)) rotate(-9deg)}38%{transform:translate(var(--db41-mid-x),var(--db41-mid-y)) rotate(7deg)}100%{transform:translate(0,0)}}
@keyframes db41-sink{0%{transform:translateY(var(--db41-drop))}100%{transform:translateY(0)}}
@keyframes db41-in{from{transform:translateY(6px);opacity:.3}}
@media(prefers-reduced-motion:reduce){.db41-ocean *{animation:none!important;transition:none!important}}
</style>`;

const column = (index: number) => (index + 3) % 3;
const centerX = (index: number) => (column(index) - 1) * 160;
const centerY = (index: number) => Math.floor(index / 3) * 88;
const surfaceY = -79;

function control(action: string, label: string, body: string, theme = '') {
  return `<g class="db41-action ${theme}" role="button" tabindex="0" data-play="${action}" aria-label="${label}"><title>${label}</title>${body}</g>`;
}

function costBadge(x: number, y: number, amount: number) {
  return `<g transform="translate(${x} ${y})" pointer-events="none">
    <rect x="-20" y="-10" width="40" height="20" rx="9" fill="#031b29" stroke="#7aeedf"/>
    ${icon('bubble', -12, 0, .84)}<text x="5" y="5" text-anchor="middle" font-size="14" fill="#d9fffb">−${amount}</text>
  </g>`;
}

function treasure(item: Treasure, index: number, size: number) {
  return `<g transform="scale(${size})" pointer-events="none">
    <ellipse rx="47" ry="35" fill="url(#db41-light)" opacity=".43"/>
    <ellipse cy="24" rx="30" ry="6" fill="url(#db41-shade)"/>
    ${icon(item, 0, 1, 1.06)}
    <g transform="translate(${index % 2 === 0 ? 23 : -24} -17)"><g class="db41-glint" style="animation-delay:-${index * .71}s">${icon('spark', 0, 0)}</g></g>
  </g>`;
}

function jet(index: number) {
  return `<g pointer-events="none"><path d="M-20 24Q-29-6-18-33-11-6-7-34 5-16 25-38 17-2 20 24Z" fill="#74ffe2" opacity=".13"/>
    <ellipse cy="26" rx="23" ry="4" fill="#76fff1" opacity=".82"/>
    ${Array.from({ length: 11 }, (_, i) => `<g class="db41-jet" style="animation-delay:-${(i + index) * .114}s">${icon('bubble', (i * 19 % 35) - 17, 16 - i % 4 * 4, .45 + i % 4 * .27)}</g>`).join('')}
    <path d="M-10 6 0-2 10 6M-10-6 0-14 10-6" fill="none" stroke="#b0ffef" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>
  </g>`;
}

function localActions(item: Treasure, moves: readonly string[]) {
  const canTake = moves.includes('take');
  const pickup = `<g transform="translate(0 -10)" opacity="${canTake ? 1 : .58}">${treasure(item, 0, .77)}</g>`;
  const take = canTake ? control('take', `拿取${loot[item].name}，耗氧1，触发喷流`,
    `<rect class="db41-hit" x="-26" y="-33" width="52" height="66" rx="10"/>${pickup}${costBadge(0, 21, 1)}`, 'db41-gold')
    : `${pickup}<text y="26" font-size="13" text-anchor="middle" fill="var(--hot)">超重</text>`;
  const smash = control('smash', `砸碎${loot[item].name}，耗氧1，触发喷流`,
    `<rect class="db41-hit" x="30" y="-33" width="42" height="66" rx="10"/>${icon('hammer', 51, -11, .96)}${costBadge(51, 21, 1)}`, 'db41-break');
  return `<rect x="-74" y="-37" width="148" height="74" rx="10" fill="#053441" stroke="#ffc857" stroke-width="2"/>${take}${smash}`;
}

function room(state: State, index: number, moves: readonly string[]) {
  const item = state.rooms[index];
  const action = `swim-${index}`;
  const visible = item ? treasure(item, index, 1) : jet(index);
  let body = visible;
  if (index === state.position && moves.length && item) {
    body = localActions(item, moves);
  } else if (moves.includes(action)) {
    const cost = airCost(state, index);
    const name = `游至第${Math.floor(index / 3) + 1}层${['左', '中', '右'][column(index)]}舱，${item ? loot[item].name : '喷流'}，耗氧${cost}`;
    body = control(action, name, `<rect class="db41-hit" x="-72" y="-35" width="144" height="70" rx="10"/>
      <path d="M-64-15V-27H-52M52 27H64V15" fill="none" stroke="#abfff2" stroke-width="2.5"/>
      ${visible}${costBadge(48, -22, cost)}`);
  }
  return `<g transform="translate(${centerX(index)} ${centerY(index)})">${body}</g>`;
}

function arrows(state: State, moves: readonly string[]) {
  return moves.map(move => {
    if (move === 'take' || move === 'rise') return '';
    const current = move === 'smash';
    const target = current ? state.position : Number(move.slice(5));
    const stop = landing(state, target);
    if (stop === target) return '';
    const start = centerY(target) - (current ? 27 : 9);
    const end = stop < 0 ? surfaceY + 19 : centerY(stop) + 15;
    const path = `M0 ${start}V${end}`;
    return `<g pointer-events="none" transform="translate(${centerX(target) - 49} 0)" fill="none" stroke-linecap="round">
      <path d="${path}" stroke="#002533" stroke-width="6"/>
      <path class="db41-line" d="${path}" stroke="#e7fff7" stroke-width="3"/>
      <path d="M-7 ${end + 7} 0 ${end - 6} 7 ${end + 7} 0 ${end + 4}Z" fill="#ebfff9" stroke="#15333d" stroke-width="1.4"/>
    </g>`;
  }).join('');
}

function actor(state: State) {
  const { position, last } = state;
  const x = position < 0 ? (last ? centerX(position) : -67) : centerX(position) - 48;
  const y = position < 0 ? surfaceY : centerY(position) + 3;
  const startX = last && last.from >= 0 ? centerX(last.from) - 48 : -67;
  const startY = last && last.from >= 0 ? centerY(last.from) + 3 : surfaceY;
  const lifted = last && last.target !== position;
  const midX = lifted ? centerX(last.target) - 48 : (startX + x) / 2;
  const midY = lifted ? centerY(last.target) + 4 : (startY + y) / 2;
  return `<g transform="translate(${x} ${y})" pointer-events="none">
    <g class="db41-diver" style="--db41-from-x:${startX - x}px;--db41-from-y:${startY - y}px;--db41-mid-x:${midX - x}px;--db41-mid-y:${midY - y}px">
      <g class="db41-float">${icon('diver', 0, 0, position < 0 ? .92 : .75)}${icon('bubble', 14, -21, .65)}${icon('bubble', 17, -28, .39)}</g>
    </g>
  </g>`;
}

function surface(state: State, moves: readonly string[]) {
  if (!moves.length) return '';
  const { position, last } = state;
  let rise = '';
  if (position >= 0 && position < 3) {
    const cost = airCost(state, position - 3);
    const body = `<rect class="db41-hit" x="-67" y="-17" width="134" height="34" rx="16"/>
      <path d="M-49 8V-8M-57 0-49-8-41 0" fill="none" stroke="#e1fff6" stroke-width="3" stroke-linecap="round"/>
      <text x="-33" y="6" fill="#eefffc" font-size="17">出水</text>${costBadge(38, 0, cost)}`;
    rise = `<g transform="translate(${centerX(position) + 270} 40)"><rect x="-67" y="-17" width="134" height="34" rx="16" fill="#032636"/>
      ${moves.includes('rise') ? control('rise', `上浮出水，耗氧${cost}`, body) : '<text text-anchor="middle" y="5" fill="var(--hot)" font-size="14">氧气不足以上游</text>'}</g>`;
  }
  let message = '任选亮舱潜入';
  if (last) {
    const lift = (last.target - position) / 3;
    const gone = last.move === 'take' ? `拿到${loot[state.bag[state.bag.length - 1]!].name}` : last.move === 'smash' ? '已砸碎' : '进入喷流';
    const here = state.rooms[position]!;
    message = lift ? `${gone} · 冲升 ${lift} 层` : `第 ${Math.floor(position / 3) + 1} 层 · ${loot[here].name}舱`;
  }
  const x = position === 1 || position === 2 ? 115 : position < 1 ? 342 : 270;
  return `${rise}<g transform="translate(${x} 40)"><g class="db41-feedback">
    <rect x="-102" y="-16" width="204" height="32" rx="16" fill="#042939" fill-opacity=".92" stroke="#8ae6da"/>
    <text y="6" text-anchor="middle" fill="#effff2" font-size="16">${message}</text></g></g>`;
}

function decks(state: State, moves: readonly string[]) {
  const { floors, remaining } = hull(state.steps);
  return Array.from({ length: floors }, (_, row) => {
    const urgent = row === floors - 1 && remaining <= 2;
    return `<g transform="translate(-253 ${row * 88})">
      <rect x="-13" y="-14" width="26" height="28" rx="9" stroke="${urgent ? '#ffd2aa' : '#689da3'}" fill="${urgent ? '#bf4233' : '#082a3b'}"/>
      <text y="6" font-size="16" text-anchor="middle" fill="#eff9fb">${row + 1}</text>
      ${urgent ? `<g class="db41-warn"><rect x="11" y="-43" width="484" height="86" rx="9" fill="#f03927" fill-opacity=".29" stroke="#ff7765" stroke-width="4"/>
        <path d="M143-40 128-25 138-18 130-9M321 42 333 27 327 19 339 7" stroke="#ff8a70" fill="none" stroke-width="3"/></g>` : ''}
    </g>${[0, 1, 2].map(col => room(state, row * 3 + col, moves)).join('')}`;
  }).join('');
}

export function render(state: State): string {
  const moves = rules.moves(state);
  const { floors } = hull(state.steps);
  const fresh = state.steps > 0 && floors !== hull(state.steps - 1).floors;
  return `${styles}<svg class="db41-ocean" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 560" width="800" height="560" fill="var(--ink)" aria-label="沉船剖面与潜水装备">
    ${definitions}${sea}${wreckage(floors, fresh)}
    <g transform="translate(270 120) skewY(2)">${ship(floors)}${decks(state, moves)}${arrows(state, moves)}${actor(state)}</g>
    ${foreground}${surface(state, moves)}${instruments(state)}
  </svg>`;
}
