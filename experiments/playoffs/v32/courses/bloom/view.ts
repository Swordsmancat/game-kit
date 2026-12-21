import { sprites } from '../../../entries/e4b7df94c1/src/art';
import { sky } from '../../../entries/e4b7df94c1/src/sky';
import { style } from '../../../entries/e4b7df94c1/src/style';
import { directions, dx, dy, opened, ray } from '../../../entries/e4b7df94c1/src/core/game';
import type { Direction, Leg } from '../../../entries/e4b7df94c1/src/core/game';
import { moves } from './core/game';
import type { State } from './core/game';

export type Cue = 'launch' | 'stop' | 'pair' | 'solo';

// The original sheet shares two IDs between paint servers and drawable groups.
const art = sprites.replace(/(<linearGradient id="|url\(#)px94-(leaf|bud)(?=[")])/g, '$1px94-$2-paint');
const hover = directions.map(d =>
  `.px94:has(.px94-go-${d}:is(:hover,:active,:focus-visible)) .px94-path-${d}{opacity:1}`
).join('');
const css = style.replace('</style>', `${hover}
.px94 .px94-rest{opacity:.57}
.px94 .px94-stop{animation:px94-pulse 1.1s ease-in-out infinite alternate}
</style>`);

const x = (cell: number) => 126 + (cell % 5) * 137;
const y = (cell: number) => 104 + Math.floor(cell / 5) * 95;
const angle = { right: 0, down: 90, left: 180, up: -90 };
const face = { right: 'rotate(0)', down: 'rotate(90)', left: 'scale(-1 1)', up: 'rotate(-90)' };
const name = { right: '右', down: '下', left: '左', up: '上' };
const flower = '<use href="#px94-flower"/>';

function island(state: State, cell: number, arrival: number | undefined, mark: boolean): string {
  const here = state.at === cell;
  const resting = !here && (state.initialOpen & (1 << cell));
  let subject = flower;
  if (arrival !== undefined || !(state.open & (1 << cell))) {
    const tip = state.tips[cell];
    const bud = `<use href="#px94-bud"/>${tip ? `<use href="#px94-curl" transform="rotate(${angle[tip]})"/>` : ''}`;
    subject = arrival === undefined ? bud : `<g style="--arrival:${arrival}ms">
      <g class="px94-close">${bud}</g><g class="px94-pop">${flower}</g>
      <g class="px94-splash"><use href="#px94-splash"/></g></g>`;
  }
  return `<g transform="translate(${x(cell)} ${y(cell)})${resting ? ' scale(.78)' : ''}"${resting ? ' class="px94-rest"' : ''}>
    ${mark ? '<g class="px94-stop"><circle r="32" fill="url(#px94-glow)" stroke="#ffdf68" stroke-width="2" stroke-dasharray="5 6"/></g>' : ''}
    <use href="#px94-isle"/>${here ? `<g class="px94-press">${subject}</g>` : subject}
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

function preview(leg: Leg, lead: boolean): string {
  const d = leg.direction;
  const length = leg.distance * (dx[d] ? 137 : 95);
  const color = leg.bloom ? '#94e3ae' : '#ffbc88';
  return `<g class="px94-preview px94-path-${d}${lead ? ' px94-tip' : ''}" transform="translate(${x(leg.from)} ${y(leg.from)}) rotate(${angle[d]})" fill="none" stroke="${color}">
    <circle cx="${length}" r="33" stroke="#203857" stroke-width="6"/><circle cx="${length}" r="33" stroke-width="3"/>
    <path d="M55 0H${length - 30}" stroke="#203857" stroke-width="8" stroke-linecap="round"/>
    <path d="M55 0H${length - 30}" stroke-width="4" stroke-dasharray="11 7" stroke-linecap="round"/>
  </g>`;
}

function bee(leg: Leg, lead: boolean): string {
  const d: Direction = leg.direction;
  const left = x(leg.from) + dx[d] * 38 - 22;
  const top = y(leg.from) + dy[d] * 38 - 22;
  return `<button class="px94-bee px94-wait px94-go-${d}${lead ? ' px94-lead' : ''}" type="button" data-play="${d}" aria-label="向${name[d]}飞" style="left:${left}px;top:${top}px;--press-x:${-dx[d] * 4}px;--press-y:${-dy[d] * 4}px">
    <svg width="44" height="44" viewBox="-22 -22 44 44" aria-hidden="true">
      <g class="px94-lift"><g transform="${face[d]}"><use href="#px94-bee"/>
      ${lead ? '<g transform="translate(13 9)"><g class="px94-pollen"><use href="#px94-ball"/></g></g>' : ''}
      </g></g>
    </svg>
  </button>`;
}

const opening = {
  launch: '点蜜蜂，让花苞全开',
  stop: '给卷瓣留一朵花苞',
  pair: '试试让两枚卷瓣接力',
  solo: '让整座花园盛开',
};
const instruction = {
  launch: '穿过开过的花，碰到金卷瓣就顺着卷尖再飞',
  stop: '正中的花苞能接住从左边飞来的蜜蜂',
  pair: '先让两枚卷瓣之间的花苞盛开，接力就能飞得更远',
  solo: '点蜜蜂起飞，开完所有花苞',
};

function legend(state: State, cue: Cue, amount: number): string {
  const left = state.limit - state.hits;
  const remaining = 25 - state.count;
  const coast = state.flight.at(-1)?.bloom === false;
  const text = !remaining ? '整座花园盛开了！'
    : !left ? `还差 ${remaining} 朵花苞`
    : !state.hits ? opening[cue]
    : !amount ? '滑到园边，这一击没开花'
    : coast ? `开了 ${amount} 朵，卷尖后没有花苞`
    : amount > 1 ? `卷瓣接力，一击连开 ${amount} 朵！`
    : state.flight[0]!.distance > 1 ? '穿过旧花，落在新花上'
    : '花开了，蜜蜂停在花心';
  const note = !state.hits ? instruction[cue]
    : !remaining || !left ? `用去 ${state.hits} 击，单击最多开 ${state.best} 朵`
    : cue === 'launch' && state.hits === 1 ? '花苞能让蜜蜂停下，盛开的花只能穿过'
    : `还有 ${remaining} 朵花苞，单击最多开了 ${state.best} 朵`;
  return `<g fill="#fff8de" text-anchor="middle">
    <rect x="19" y="7" width="762" height="40" rx="20" fill="#221e46" fill-opacity=".92" stroke="#625484" stroke-width="1.3"/>
    <use href="#px94-flower" transform="translate(53 27) scale(.54)"/>
    <text x="129" y="33" font-size="18">新开 <tspan fill="#ffabb8" font-size="21" font-weight="800">${state.count - state.initialCount}</tspan><tspan fill="#efe0f1"> / ${25 - state.initialCount}</tspan></text>
    <path d="M216 20L220 27L216 34L212 27ZM584 20L588 27L584 34L580 27Z" fill="#9c81a5"/>
    <text x="400" y="33" font-size="18" letter-spacing=".45">${text}</text>
    <use href="#px94-bee" transform="translate(637 27) scale(.87)"/>
    <text x="706" y="33" font-size="18">余 <tspan font-size="22" font-weight="800" fill="${left <= 3 ? '#ff839b' : '#ffdf68'}">${left}</tspan> 击</text>
    <use href="#px94-star" x="172" y="544"/><use href="#px94-star" x="628" y="544"/>
    <text x="400" y="549" font-size="16" font-weight="500" stroke="#302958" stroke-width="4" paint-order="stroke">${note}</text>
  </g>`;
}

export function render(state: State, cue: Cue): string {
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
  for (let i = 0; i < 25; i++) flowers += island(state, i, arrivals[i], cue === 'stop' && !state.hits && i === 12);
  let controls = '';
  let paths = '';
  for (const d of moves(state)) {
    const leg = ray(state.open, state.at, d);
    const lead = cue === 'launch' && !state.hits && d === 'right';
    if (cue !== 'solo') paths += preview(leg, lead);
    controls += bee(leg, lead);
  }
  const halo = `<g class="px94-wait" transform="translate(${x(state.at)} ${y(state.at)})">
    <circle r="68" fill="url(#px94-glow)" opacity=".75"/>
    <circle r="35" fill="none" stroke="#ffdf68" stroke-opacity=".64" stroke-width="2"/>
  </g>`;
  return `<div class="px94" data-rings="${amount}" data-flight="${ms}"${amount >= 3 ? ' data-chime' : ''} style="--total:${ms}ms">
    ${css}<svg class="px94-scene" width="800" height="560" viewBox="0 0 800 560" aria-hidden="true">
      ${art}${sky}${legend(state, cue, amount)}${halo}${flowers}${moving}${paths}
    </svg>${controls}
  </div>`;
}
