import { action, directions, dx, dy, limit, opened, ray, rules } from './core/game';
import type { Direction, Leg, State } from './core/game';
import { sprites } from './art';
import { sky } from './sky';
import { style } from './style';

const x = (cell: number) => 126 + (cell % 5) * 137;
const y = (cell: number) => 104 + Math.floor(cell / 5) * 95;
const angle = { right: 0, down: 90, left: 180, up: -90 };
const names = { right: '右', down: '下', left: '左', up: '上' };
const face: Record<Direction, string> = { right: 'rotate(0)', down: 'rotate(90)', left: 'scale(-1 1)', up: 'rotate(-90)' };

function island(state: State, cell: number, arrival: number | undefined): string {
  let subject = '<use href="#px94-flower"/>';
  if (arrival !== undefined || !(state.open & (1 << cell))) {
    const tip = state.tips[cell];
    const bud = `<use href="#px94-bud"/>${tip ? `<use href="#px94-curl" transform="rotate(${angle[tip]})"/>` : ''}`;
    subject = arrival === undefined ? bud : `<g style="--arrival:${arrival}ms"><g class="px94-close">${bud}</g>
      <g class="px94-pop"><use href="#px94-flower"/></g>
      <g class="px94-splash"><use href="#px94-splash"/></g></g>`;
  }
  return `<g transform="translate(${x(cell)} ${y(cell)})">
    <use href="#px94-isle"/>
    ${state.at === cell ? `<g class="px94-press">${subject}</g>` : subject}
  </g>`;
}

function flight(leg: Leg, launch: number, arrival: number): string {
  const tx = x(leg.to) - x(leg.from);
  const ty = y(leg.to) - y(leg.from);
  return `<g transform="translate(${x(leg.from)} ${y(leg.from)})" style="--launch:${launch}ms;--arrival:${arrival}ms;--duration:${arrival - launch}ms;--tx:${tx}px;--ty:${ty}px">
    <g stroke-linecap="round" fill="none">
      <path class="px94-line" d="M0 0L${tx} ${ty}" pathLength="1" stroke="#ffbe46" stroke-width="10" stroke-opacity=".42"/>
      <path class="px94-line" d="M0 0L${tx} ${ty}" pathLength="1" stroke="#fff5a4" stroke-width="3"/>
    </g>
    <g class="px94-travel"><g transform="${face[leg.direction]}">
      <circle r="30" fill="url(#px94-glow)"/><use href="#px94-bee"/><use href="#px94-ball" x="14" y="7"/>
    </g></g>
  </g>`;
}

function preview(leg: Leg, teach: boolean): string {
  const length = leg.distance * (dx[leg.direction] === 0 ? 95 : 137);
  const line = `M50 0H${length}`;
  return `<g class="px94-preview px94-path-${leg.direction}${teach ? ' px94-tip' : ''}" transform="translate(${x(leg.from)} ${y(leg.from)}) rotate(${angle[leg.direction]})" fill="none" stroke="#94e3ae">
    <circle cx="${length}" r="32" stroke="#235754" stroke-width="6"/>
    <circle cx="${length}" r="32" stroke-width="3"/>
    <path d="${line}" stroke="#135850" stroke-width="8" stroke-linecap="round"/>
    <path d="${line}" stroke-width="4" stroke-dasharray="11 7" stroke-linecap="round"/>
    <polyline points="${length - 10},-6 ${length},0 ${length - 10},6" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  </g>`;
}

function bee(state: State, leg: Leg): string {
  const d = leg.direction;
  const lead = state.hits === 0 && d === state.guide;
  const left = x(state.at) + dx[d] * 38 - 22;
  const top = y(state.at) + dy[d] * 38 - 22;
  const tip = state.tips[leg.to];
  const destination = !leg.bloom ? '滑到园边，本击不开花' : tip ? `开花后向${names[tip]}接力` : '开花停下';
  return `<button class="px94-bee px94-wait px94-go-${d}${lead ? ' px94-lead' : ''}" type="button" data-play="${action(state, leg)}" aria-label="向${names[d]}飞${leg.distance}格，${destination}" style="left:${left}px;top:${top}px;--press-x:${-dx[d] * 4}px;--press-y:${-dy[d] * 4}px">
    <svg width="44" height="44" viewBox="-22 -22 44 44" aria-hidden="true">
      <g class="px94-lift"><g transform="${face[d]}"><use href="#px94-bee"/>
      ${lead ? '<g transform="translate(13 9)"><g class="px94-pollen"><use href="#px94-ball"/></g></g>' : ''}
      </g></g>
    </svg>
  </button>`;
}

const hover = `<style>${directions.map(d =>
  `.px94:has(.px94-go-${d}:is(:hover,:active,:focus-visible)) .px94-path-${d}{opacity:1}`
).join('')}</style>`;

function legend(state: State, amount: number, taught: boolean): string {
  const left = limit - state.hits;
  const text = state.count === 25 ? '整座花园都开花了！'
    : left === 0 ? `击数耗尽，还有 ${25 - state.count} 朵花苞`
    : state.hits === 0 ? '点圈里的蜂，卷瓣会接力'
    : taught ? '开过的花会滑穿'
    : amount === 0 ? '滑到了园边，这一击没开花'
    : amount > 1 ? `一击连开 ${amount} 朵！`
    : state.flight.length > 1 ? '卷瓣接力，滑到了园边'
    : left <= 5 ? `还有 ${25 - state.count} 朵花苞`
    : state.flight[0]!.distance > 1 ? '滑穿旧花，落在新花上'
    : '沿金卷尖的方向接力';
  const note = state.hits === 0 ? '每击直飞到第一朵花苞，试着让全园盛开' : '金卷尖会自动转向  ·  飞到园边也耗一击';
  return `<g fill="#fff8de" text-anchor="middle">
    <path d="M41 7H759Q781 7 781 27Q781 46 759 46H41Q19 46 19 27Q19 7 41 7Z" fill="#221e46" fill-opacity=".92" stroke="#625484" stroke-width="1.3"/>
    <use href="#px94-flower" transform="translate(53 27) scale(.54)"/>
    <text x="129" y="33" font-size="18">已开 <tspan fill="#ffabb8" font-size="21" font-weight="800">${state.count}</tspan><tspan fill="#efe0f1"> / 25</tspan></text>
    <g fill="#9c81a5"><path d="M216 20L220 27L216 34L212 27ZM584 20L588 27L584 34L580 27Z"/></g>
    <text x="400" y="33" font-size="18" letter-spacing=".45">${text}</text>
    <use href="#px94-bee" transform="translate(637 27) scale(.87)"/>
    <text x="706" y="33" font-size="18">余 <tspan font-size="22" font-weight="800" fill="${left <= 4 ? '#ff839b' : '#ffdf68'}">${left}</tspan> 击</text>
    <path d="M160 544H222M578 544H640" stroke="#8374ac"/>
    <use href="#px94-star" x="222" y="544"/><use href="#px94-star" x="578" y="544"/>
    <text x="400" y="549" font-size="15" font-weight="500" fill="#fff8de" stroke="#302958" stroke-width="4" paint-order="stroke">${note}</text>
  </g>`;
}

export function render(state: State): string {
  const amount = opened(state.flight);
  let ms = 0;
  let moving = '';
  const arrivals: (number | undefined)[] = [];
  for (const leg of state.flight) {
    const arrival = ms + leg.distance * 100;
    moving += flight(leg, ms, arrival);
    if (leg.bloom) arrivals[leg.to] = arrival;
    ms = arrival + (leg.bloom ? 70 : 0);
  }
  let flowers = '';
  for (let i = 0; i < 25; i++) flowers += island(state, i, arrivals[i]);
  let controls = '';
  let paths = '';
  const teach = state.hits === 1 && state.flight[0]?.direction === state.guide;
  const previous = state.flight[state.flight.length - 1];
  const back = previous ? directions[(directions.indexOf(previous.direction) + 2) % 4] : undefined;
  if (!rules.end(state)) {
    for (const d of directions) {
      const leg = ray(state.open, state.at, d);
      if (!leg.distance) continue;
      paths += preview(leg, teach && d === back);
      controls += bee(state, leg);
    }
  }
  const halo = `<g class="px94-wait" transform="translate(${x(state.at)} ${y(state.at)})">
    <circle r="68" fill="url(#px94-glow)" opacity=".75"/>
    <circle r="35" fill="none" stroke="#ffdf68" stroke-opacity=".64" stroke-width="2"/>
  </g>`;
  return `<div class="px94" data-rings="${amount}" data-flight="${ms}" style="--total:${ms}ms">
    ${style}${hover}
    <svg class="px94-scene" width="800" height="560" viewBox="0 0 800 560" aria-hidden="true">
      ${sprites}${sky}${legend(state, amount, teach)}${halo}${flowers}${moving}${paths}
    </svg>${controls}
  </div>`;
}
