import { collision, distance, drift, interval, passed, taps, type State } from './core/game';
import { repeat, use } from './painting';

export const leftBank = 92;
export const span = 154;
const gap = 46;
const pace = 19;
const level = (row: number) => 95 + pace * row;
const center = (i: number) => leftBank + (i + .5) * span;
const spot = (i: number, lamps: string) => center(i) + gap * (Number(lamps[i]) - 2);

const stream = `<rect x="92" y="71" width="616" height="387" fill="url(#wc-river)"/>
  <rect x="92" y="71" width="616" height="386" fill="url(#wc-current)"/>
  ${repeat(4, i => `<g transform="translate(${center(i)} 0)">
    <path d="M0 76V456" stroke="#51e1da" stroke-width="151" opacity=".03"/>
    ${repeat(3, n => `<path d="M${(n-1)*gap} 82v364" stroke="#61d5cd" opacity=".22" stroke-width="1.2" stroke-dasharray="4 5.5"/>`)}
    ${repeat(distance+1, r => r && r%interval === 0 ? '' : `<g transform="translate(0 ${level(r)})" fill="#7ae8df" opacity=".48">
      ${repeat(3,n=>`<ellipse cx="${(n-1)*gap}" rx="2.8" ry="1.5"/>`)}
    </g>`)}
  </g>`)}
  ${repeat(3,i=>`<g transform="translate(${leftBank+(i+1)*span} 0)">
    <path d="M0 71V456" stroke="#092c41" stroke-width="8"/><path d="M-3 71V456M3 71V456" stroke="#65b19f" stroke-width="1.4"/>
    ${repeat(7,j=>`<path d="M-5 ${80+j*57}h10l-5 5Z" fill="#7bf5da"/>`)}
  </g>`)}`;

function arch(x: number, next: boolean): string {
  return `<g transform="translate(${x} 0)">
    <path d="M-23 11C-22-14 22-14 23 11Z" fill="#071f34"/>
    <path d="M-22 12Q0 2 22 12V16H-22Z" fill="#0c4856"/>
    <path d="M-24 10C-24-17 24-17 24 10" stroke="${next ? '#ad6124' : '#416969'}" stroke-width="6" fill="none"/>
    <path d="M-24 10C-24-17 24-17 24 10" stroke="${next ? '#ffe89b' : '#fff6dc'}" stroke-width="3" fill="none"/>
    <path d="M-5-13H5L3-6H-3Z" fill="${next ? '#ffbd38' : '#dfceb4'}"/>
    ${next ? `<ellipse class="wc-radiance" rx="40" ry="23" fill="url(#wc-fire)"/>
      <path d="M-19 11h38m-31 3h15m6 0h6" stroke="#ffcf6c" stroke-linecap="round" stroke-width="1.8"/>
      ${use('star',-23,3,.7)}${use('star',22,5,.95)}
      <path d="M-7 0L0 5L7 0" stroke="#fff9c9" stroke-width="2.6" fill="none"/>` :
      '<path d="M-14 11H3m4 1h7" stroke="#84ccc0" stroke-width="1.6"/>'}
  </g>`;
}

const masonry = `<path d="M-77-7H77V10H-77Z" fill="url(#wc-stone)"/>
  <path d="M-77-6H77M-77 1H77M-77 9H77M-62 1V9M-32 1V9M0 1V9M32 1V9M62 1V9M-48-7V1M-16-7V1M16-7V1M48-7V1" stroke="#597979" stroke-opacity=".54" fill="none"/>
  <path d="M-77-10H77V-6H-77Z" fill="url(#wc-stone)"/>
  <path d="M-77-10H77" stroke="#fff6dc" stroke-width="1.4"/>
  ${repeat(2,n=>`<g transform="translate(${n===0?-73:73} 0)"><rect x="-4" y="-13" width="8" height="25" rx="1.5" fill="url(#wc-foot)"/>
   <path d="M-5-12Q0-19 5-12V-10H-5Z" fill="#fff6dc"/><path d="M-4 7H4" stroke="#b3b99e"/></g>`)}`;

function cross(x: number, y=0, size=1): string {
  return `<g transform="translate(${x} ${y}) scale(${size})"><circle r="10" fill="#8f202e" stroke="#ff7162" stroke-width="2"/><path d="M-4-4L4 4M-4 4L4-4" stroke="#fff6dc" stroke-width="2.5" stroke-linecap="round"/></g>`;
}

function bridge(state: State, j: number, count: number): string {
  const row = (j+1)*interval;
  const goal = state.canal.bridges[j]!;
  const next = count === j;
  const done = count > j;
  const close = row === state.row + 1;
  const lit = done && row === state.row;
  return `<g transform="translate(0 ${level(row)})">
    <rect x="84" y="-4" width="632" height="19" fill="#03192b" opacity=".56" rx="4"/>
    <g opacity="${next || lit ? 1 : done ? .55 : .82}">
      ${repeat(4,i=>`<g transform="translate(${center(i)} 0)">${masonry}
        ${arch(spot(i,goal)-center(i), next)}
        ${close ? repeat(3,n => n+1 === Number(goal[i]) ? '' : cross((n-1)*gap,0,.7)) : ''}
        ${done ? repeat(2,n=>`<g transform="translate(${n ? 64 : -64} 1)"><g class="${lit?'wc-ring':''}">
          <circle r="18" fill="url(#wc-fire)"/>${use('bell',0,0,.92)}
        </g></g>`) : ''}
      </g>`)}
    </g>
    ${repeat(2,n=>`<g transform="translate(${n ? 728 : 72} 0)">
      <rect x="-14" y="-15" width="28" height="30" rx="9" stroke="${next?'#fff1b9':'#6c9892'}" stroke-width="1.5" fill="${next?'#a4472d':'#102c3e'}"/>
      <text text-anchor="middle" y="6" font-size="17" font-weight="700" fill="${next || done ? '#ffda72':'#d2ebe3'}">${'一二三四五六'[j]}</text>
    </g>`)}
  </g>`;
}

function lamp(state: State, i: number, lost: boolean, won: boolean): string {
  const x = spot(i, state.lamps);
  const dx = spot(i, state.from) - x;
  const struck = lost && state.canal.bridges[state.row / interval - 1]![i] !== state.lamps[i];
  const blocked = !dx && (state.tap === i || (state.tap >= 0 && (state.tap+1)%4 === i));
  const bump = state.tap === i ? 6 : -6;
  return `<g transform="translate(${x} ${level(state.row)})">
    <g ${state.row ? `class="wc-drift" style="--dx:${dx}px;--bump:${blocked ? bump : 0}px"` : ''}>
      <ellipse cy="7" rx="30" ry="7" fill="#051924" opacity=".41"/>
      <ellipse cy="7" rx="28" ry="6" fill="none" stroke="#7ce5da" stroke-width="1.4"/>
      <ellipse class="wc-ripple" cy="7" rx="25" ry="5" fill="none" stroke="#9effe7"/>
      <g class="wc-shimmer" fill="none" stroke-linecap="round" stroke-width="2">
        <path d="M-12 14h14m2 0h6m-16 5h4m4-1h9m-16 5h7" stroke="#ff7162"/><path d="M-8 16H6m-7 5h5m-7 5h3" stroke="#ffcf6c"/>
      </g>
      <ellipse rx="43" ry="33" fill="url(#wc-coral)"/>
      <g class="${struck ? 'wc-crash' : won ? 'wc-bloom' : 'wc-float'}" style="--phase:-${i*.52}s">${use('lotus',0,0,1.15)}</g>
      ${blocked ? `<path d="M${bump*4} -6l${bump} -7m${-bump} 11h${bump*1.5}" stroke="#defff1" stroke-width="2.5" stroke-linecap="round"/>` : ''}
      ${struck ? `<g class="wc-hit">${cross(16,-9)}</g>` : ''}
    </g>
  </g>`;
}

function preview(state: State, tap: number): string {
  const lamps = drift(state.lamps,tap);
  const row = state.row+1;
  const goal = row%interval === 0 ? state.canal.bridges[row / interval - 1] : null;
  return `<g class="wc-preview wc-p${tap}" transform="translate(0 ${level(row)})">
    ${repeat(4,i=>{
      const x = spot(i,lamps);
      const dx = spot(i,state.lamps)-x;
      const linked = i === tap || i === (tap+1)%4;
      const unsafe = goal && goal[i] !== lamps[i];
      const color = unsafe ? '#ff7162' : '#a0fff3';
      return `<g transform="translate(${x} 0)">
        ${linked && dx ? `<path d="M${dx} -12Q0-18 0 0" stroke="#072c40" stroke-width="5" fill="none"/><path d="M${dx} -12Q0-18 0 0" stroke="${color}" stroke-width="3" stroke-dasharray="4 3" fill="none"/>` : ''}
        <ellipse rx="21" ry="11" fill="#0d2840" fill-opacity=".52" stroke="${color}" stroke-width="2"/>
        <g opacity="${linked ? .76 : .54}">${use('lotus',0,0,.83)}</g>
        ${unsafe ? cross(0) : ''}
      </g>`;
    })}
  </g>`;
}

export function river(state: State): string {
  const count = passed(state);
  const lost = collision(state);
  const won = count === state.canal.bridges.length;
  const petals = won ? repeat(56,i=>`<g transform="translate(${110+(i*179)%581} ${99+(i*77)%344}) rotate(${i*131%360})">
    <path class="wc-petal" style="animation-delay:${.22+(i%9)*.04}s" d="M0 0Q-7-8 2-13Q9-4 0 0" fill="url(#wc-gold)"/>
  </g>`) : '';
  return `${stream}
    <path d="M94 ${level(state.row)}H706" stroke="#6fe8dc" opacity=".21" stroke-width="17"/>
    ${repeat(state.canal.bridges.length,j=>bridge(state,j,count))}
    ${petals}
    ${repeat(4,i=>lamp(state,i,lost,won))}
    ${won || lost ? '' : repeat(taps.length,i=>preview(state,i))}`;
}
