import { delivered, landed, result, type State } from '../core/game';
import { channel, count, entering, farthest, gate, gates, lanes, many, stops } from '../core/river';
import { centers, row } from './water';

const arrows = `<g stroke="#0d2840" stroke-width="5" stroke-linejoin="round" fill="none" stroke-linecap="round">
  <g class="wh-advance"><path d="M0 15V27M-6 21L0 27L6 21"/><path d="M0 15V27M-6 21L0 27L6 21" stroke="#fff6dc" stroke-width="3"/></g>
  <g class="wh-wait"><path d="M-10 17H10M-10 23H10"/><path d="M-10 17H10M-10 23H10" stroke="#ffcf6c" stroke-width="3"/></g>
</g>`;

const wake = `<g fill="none" stroke="#61d5cd" stroke-width="2.2" opacity=".46" class="wh-trail">
  <ellipse rx="26" ry="7" cy="10"/><path d="M-17 4Q0 0 17 4M-15 20L-12 27M15 20L12 27"/>
</g>`;

const ring = `<ellipse class="wh-ring" rx="34" ry="23.5" fill="none" stroke="#ffcf6c" stroke-width="3.5"/>`;

export function floating(s: State): string {
  const reason = result(s);
  const furthest = reason === 'short' ? farthest(s.water) : 0;
  let art = '';
  if (furthest) {
    art += `<g fill="none" stroke="#ffcf6c" stroke-width="3">
      <circle cx="122" cy="${row(furthest)}" r="16"/><circle cx="678" cy="${row(furthest)}" r="16"/></g>`;
  }
  for (const lane of lanes) {
    const lights = channel(s.water, lane);
    const moved = s.last !== null && s.last !== stops[lane];
    const aligned = channel(s.water, (lane + 1) % 3) | channel(s.water, (lane + 2) % 3);
    art += `<g transform="translate(${centers[lane]} 0)" class="wh-lane-${lane}">`;
    if (s.incoming & gate(lane)) art += `<g transform="translate(0 342)">${wake}</g>`;
    for (let mark = 1; mark <= 5; mark++) {
      const flag = 1 << (mark - 1);
      if (!(lights & flag)) continue;
      art += `<g transform="translate(0 ${row(mark)})">`;
      if (mark > 1 && (aligned & flag)) {
        art += '<path d="M-70 0H-49M49 0H70" stroke="#ffcf6c" stroke-width="5" stroke-linecap="round"/>';
      }
      if (moved) art += `<g transform="translate(0 -51)">${wake}</g>`;
      if (reason === 'blocked' || reason === 'short' || (reason === 'jam' && mark === 1)) art += ring;
      art += `<g${moved ? ' class="wh-moved"' : ''}><use href="#wh-lotus"/></g>${reason ? '' : arrows}</g>`;
    }
    art += '</g>';
  }
  return art;
}

function traces(bits: number, crash: boolean): string {
  if (!bits) return '';
  const danger = many(bits);
  const tint = danger ? '#ff7162' : '#61d5cd';
  let order = 0;
  let art = '';
  for (const lane of lanes) {
    if (!(bits & gate(lane))) continue;
    const x = centers[lane];
    const dest = 400 + (order++ - (count(bits) - 1) / 2) * (crash ? 40 : 22);
    const path = `M${x} 358C${x} 387 ${dest} 364 ${dest} 428`;
    art += `<g fill="none" stroke-linecap="round">
      <path d="${path}" stroke="#0d2840" stroke-width="5" opacity=".75"/>
      <path class="wh-hint" d="${path}" stroke="${tint}" stroke-width="${crash ? 5 : 3}" stroke-dasharray="${crash ? '15 7' : '6 5'}"/>
    </g>`;
    if (!crash) {
      art += `<use href="#wh-petals" x="${dest}" y="437" fill="none" stroke="${tint}" stroke-width="2.5" opacity=".74"/>`;
    }
  }
  if (danger) art += '<use href="#wh-cross" x="400" y="405"/>';
  return art;
}

export function shadows(s: State): string {
  if (many(s.incoming)) return `<g class="wh-after">${traces(s.incoming, true)}</g>`;
  if (result(s)) return '';
  const all = traces(s.water & gates, false);
  let art = `<g class="wh-default-shadow">${all}</g>`;
  for (const lane of lanes) {
    if (!channel(s.water, lane)) continue;
    const next = entering(s.water, stops[lane]);
    if (next) art += `<g class="wh-stop-shadow wh-shadow-${lane}">${next === (s.water & gates) ? all : traces(next, false)}</g>`;
  }
  return s.last ? `<g class="wh-after">${art}</g>` : art;
}

export function moorings(s: State): string {
  const total = landed(s);
  const old = total - Number(delivered(s));
  let art = '';
  for (let i = 0; i < 6; i++) {
    art += `<g transform="translate(${235 + 66 * i} 510)">
      <g fill="none" stroke="#61d5cd" stroke-width="2" opacity=".65">
        <ellipse cy="10" rx="28" ry="8"/><path d="M-19 9q16-7 33-2M-11 22h22"/>
      </g>`;
    if (total === 6) art += `<ellipse class="wh-final" cy="9" rx="31" ry="38" fill="url(#wh-glow)"/>
      <path d="M-10 26H11M-4 31H5" stroke="#ffcf6c" stroke-width="3" stroke-linecap="round"/>`;
    if (i < old) art += '<use href="#wh-lotus"/>';
    if (i === old && total > old) art += `<ellipse class="wh-flash" rx="29" ry="21" opacity="0" stroke="#fff6dc" fill="none" stroke-width="3"/>`;
    art += '</g>';
  }
  let index = 0;
  for (const lane of lanes) {
    if (!(s.incoming & gate(lane))) continue;
    const from = centers[lane];
    const crash = many(s.incoming);
    const side = index++ ? 1 : -1;
    const dest = crash ? 400 + side * 20 : 235 + 66 * old;
    art += `<g class="${crash ? 'wh-crashed' : 'wh-crossing'}" style="--from:${from}px;--bend:${400 + (from - 400) / 2}px;--dest:${dest}px;--tilt:${side * 16}deg">
      <use href="#wh-lotus"/>
    </g>`;
  }
  if (many(s.incoming)) art += '<g class="wh-after"><use href="#wh-cross" x="400" y="452"/></g>';
  return `${art}<text x="711" y="518" fill="#fff6dc" font-size="22">到岸 <tspan fill="#ffcf6c" font-size="28">${total}</tspan>/6</text>`;
}
