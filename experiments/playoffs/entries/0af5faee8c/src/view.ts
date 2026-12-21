import { directions, fly, outside, push, required } from './core/game';
import type { Direction, State } from './core/game';
import { coast } from './coast';
import { kite, lighthouse, pennant, pilot, X, Y } from './pieces';
import { style } from './style';

const labels = { left: '左', right: '右', up: '上', down: '下' };
const rotation = { left: -90, up: 0, down: 180, right: 90 };

function heading(s: State): string {
  return `<g fill="#14304b" font-weight="800">
    <path d="M0 18Q125 8 295 20L278 42L297 66Q113 57 0 69Z" fill="#286b82" opacity=".4"/>
    <path d="M0 14Q125 4 295 16L278 38L297 62Q113 53 0 65Z"/>
    <path d="M0 19Q118 10 284 21M0 60Q132 49 284 57" stroke="#5ed5dc" stroke-width="1" stroke-dasharray="4 4" fill="none"/>
    <g transform="translate(20 34)">
      <path d="M0 -1Q10 -10 19 -5L31 -6L23 0L29 5Q14 2 6 8Z" fill="#ff875d"/>
      <path d="M18 -6L13 4L10 5L15 -6Z" fill="#fff6df"/>
      <circle cy="5" r="6" fill="#ffd766"/><circle cy="5" r="2.7"/>
    </g>
    <text x="62" y="44" font-size="21" letter-spacing="1" fill="#fff6df">穿过七旗，再穿塔灯</text>
    <g fill="none" stroke="#d8fff1" stroke-width="2.5" stroke-linecap="round" opacity=".77">
      <path d="M315 35Q364 40 411 28C439 21 418 9 412 19M334 44Q393 40 445 36C468 34 461 57 447 49M406 48L423 47"/>
    </g>
    <path d="M497 12H767Q783 12 783 28V46Q783 61 767 61H497Q481 61 481 46V28Q481 12 497 12Z" fill="#fff6df" opacity=".9"/>
    <path d="M646 23V50" stroke="#246580" opacity=".4" stroke-width="2"/>
    <g font-size="17"><text x="500" y="43">已收</text><text x="661" y="43">余划</text><text x="604" y="43">/ 7</text></g>
    <g font-size="31" text-anchor="middle"><text x="571" y="47">${s.tail.length}</text>
      <text x="735" y="47" fill="${s.left < 5 ? '#c8402d' : '#14304b'}">${s.left}</text></g>
  </g>`;
}

function message(s: State): [string, string] {
  if (!s.last) return [`${s.vy < 0 ? '上' : '下'}划试风，松手飞`, '虚线是惯飞路线，按住方向钮可试飞'];
  if (s.result) return [s.result === 'won' ? '塔灯点亮！' : s.result === 'outside' ? '飞出边界' : '余划用尽', `长尾挂上了 ${s.tail.length} 面彩旗`];
  if (s.last.missedLight) return [`尚缺 ${required - s.tail.length} 旗，塔灯未亮`, '收足七旗后再穿过灯心'];
  const wind = s.vy - s.last.dy;
  const catchText = s.last.caught === 2 ? '一划双响' : '彩旗挂尾';
  if (wind) return [`${catchText}，${wind > 0 ? '风往下压' : '风往上托'}`, '箭头改变了飞速，白虚线指向新落点'];
  if (s.tail.length >= required) return ['旗已齐，穿过塔灯！', '瞄准右侧发光的灯心，别飞出边界'];
  if (outside(s.x + s.vx, s.y + s.vy)) return ['小心越界，快转向', '按住试飞，红叉表示飞出边界'];
  if (s.last.caught) return [catchText, `再穿过 ${required - s.tail.length} 个金色旗扣，就能点亮塔灯`];
  if (!s.vx && !s.vy) return ['纸鸢悬停了', '划动重新起飞，穿过金色旗扣'];
  return ['划动调速，穿过金扣', '白虚线是惯飞路线，箭头旗会改变飞速'];
}

function cross(x: number, y: number): string {
  return `<g transform="translate(${Math.max(16, Math.min(784, x))} ${y})">
    <circle r="13" fill="#b7372a" stroke="#fff6df" stroke-width="2.5"/>
    <path d="M-5 -5L5 5M5 -5L-5 5" stroke="#fff6df" stroke-width="4" stroke-linecap="round"/>
  </g>`;
}

function inertia(s: State): string {
  const x = X(s.x), y = Y(s.y), tx = X(s.x + s.vx), ty = Y(s.y + s.vy);
  const trace = s.vx || s.vy ? `<path d="M${x} ${y}L${tx} ${ty}"/><circle cx="${tx}" cy="${ty}" r="5.5"/>` : `<circle cx="${x}" cy="${y}" r="27"/>`;
  const guide = s.last ? '' : `<g transform="translate(${tx} ${ty}) scale(1 ${s.vy < 0 ? 1 : -1})"><g class="kt-push">
    <path d="M-2 1H2V-7H6L0 -14L-6 -7H-2Z" fill="#ffd766" stroke="#14304b" stroke-width="1.8" stroke-linejoin="round"/>
  </g></g>`;
  return `<g class="kt-inertia" fill="none" stroke-linecap="round">
    <g stroke="#15415d" stroke-width="5" opacity=".55">${trace}</g>
    <g stroke="#fff6df" stroke-width="3" stroke-dasharray="4 5">${trace}</g>${guide}
  </g>`;
}

function feedback(s: State): string {
  if (!s.last) return '';
  const x = X(s.x), y = Y(s.y), { from, caught, dy } = s.last;
  let fx = `<path class="kt-slip" d="M${X(from.x)} ${Y(from.y)}L${x} ${y}" stroke="#fff6df" stroke-width="5" stroke-linecap="round"/>`;
  for (let i = s.tail.length - caught; i < s.tail.length; i++) {
    const flag = s.flags[s.tail[i]!]!;
    const delay = (flag.x === s.x && flag.y === s.y) ? 225 : 85;
    fx += `<g style="--kt-delay:${delay}ms">
      <g class="kt-caught">${pennant(flag)}</g>
      <g transform="translate(${X(flag.x)} ${Y(flag.y)})">
      <g class="kt-burst" stroke="#fff6df" stroke-width="2" fill="none">
        <circle r="17"/><circle r="20" stroke="#ffd766" stroke-width="4"/>
        <path d="M0 -31V-24M0 31V24M-31 0H-24M31 0H24M-22 -22L-18 -18M22 22L18 18M-22 22L-18 18M22 -22L18 -18"/>
      </g></g>
    </g>`;
  }
  if (dy !== s.vy) {
    fx += `<g transform="translate(${x} ${y})" class="kt-wind">
      <path d="M0 0l${s.vx * 24} ${dy * 24}" stroke="#1a6279" stroke-width="2" stroke-dasharray="3 4"/>
      <path transform="translate(22 0) scale(1 ${s.vy - dy})" d="M-3 -11H3V1H9L0 12L-9 1H-3Z" stroke="#14304b" stroke-width="2" fill="#ffd766"/>
    </g>`;
  }
  if (s.result === 'outside' || s.result === 'spent') fx += cross(x, y);
  return fx;
}

function trial(s: State, move: Direction, next: State): string {
  const x = X(s.x), y = Y(s.y), tx = X(next.x), ty = Y(next.y);
  const color = next.result === 'outside' ? '#ff6039' : '#fff6df';
  const ray = x === tx && y === ty ? `<circle cx="${x}" cy="${y}" r="27"/>` : `<path d="M${x} ${y}L${tx} ${ty}"/><circle cx="${tx}" cy="${ty}" r="9"/>`;
  let lights = '';
  for (let i = s.tail.length; i < next.tail.length; i++) {
    const ring = s.flags[next.tail[i]!]!;
    lights += `<g transform="translate(${X(ring.x)} ${Y(ring.y)})"><circle r="20" fill="#ffd766" opacity=".48"/>
      <circle r="14" fill="none" stroke="#fff6df" stroke-width="3"/><circle r="5.5" fill="#ffd766"/></g>`;
  }
  return `<g class="kt-preview kt-show-${move}">
    <g transform="translate(${x} ${y}) rotate(${rotation[move]})">
      <path d="M-17 -9Q0 -31 17 -9Q0 -17 -17 -9" fill="#ffd766" stroke="#fff6df" stroke-width="2"/>
    </g>
    <g fill="none" stroke-linecap="round"><g stroke="#14304b" stroke-width="6" opacity=".81">${ray}</g>
    <g stroke="${color}" stroke-width="3">${ray}</g></g>${lights}
    ${next.result === 'outside' ? cross(tx, ty) : ''}
  </g>`;
}

function controls(s: State) {
  let buttons = '', previews = '', hints = '';
  const [main, sub] = message(s);
  for (const d of directions) {
    const first = !s.last && s.vy === push[d].y;
    if (!s.result) {
      const next = fly(s, d);
      previews += trial(s, d, next);
      const count = next.tail.length - s.tail.length;
      const hint = next.result === 'outside' ? '将越界' : next.result === 'won' ? '能穿过塔灯' : next.result === 'spent' ? '将用尽余划'
        : count ? `可收 ${count} 旗` : next.last?.missedLight ? `还缺 ${required - s.tail.length} 旗` : next.vx || next.vy ? '松手飞' : '原地悬停';
      hints += `<span class="kt-preview kt-show-${d}">向${labels[d]}牵 · ${hint}</span>`;
    }
    buttons += `<button class="kt-key kt-${d}${first ? ' kt-first' : ''}" type="button" aria-label="向${labels[d]}牵线" ${s.result ? 'disabled' : `data-play="${d}" data-swipe="${d}"`}>
      <svg width="45" height="45" viewBox="-24 -24 48 48" aria-hidden="true"><g transform="rotate(${rotation[d]})">
        <path d="M-6 16V0H-17L0 -18L17 0H6V16Z" stroke="#14304b" stroke-width="3" stroke-linejoin="round" fill="#14304b"/>
      </g></svg>
    </button>`;
  }
  return {
    previews,
    dock: `<div class="kt-caption"><span class="kt-main">${main}</span>${hints}<small>${sub}</small></div><div class="kt-keys">${buttons}</div>`,
  };
}

export function render(s: State): string {
  const { previews, dock } = controls(s);
  let flags = '';
  for (let i = 0; i < s.flags.length; i++) if (!s.tail.includes(i)) flags += pennant(s.flags[i]!);
  const events = s.last ? ` data-flight="350"${s.last.caught ? ` data-rings="${s.last.caught}"` : ''}` : '';
  return `<style>${style}</style><div class="kt-game"${events}>
    <svg class="kt-world" viewBox="0 0 800 560" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      ${coast}${lighthouse(s)}${pilot(s)}${heading(s)}${flags}${s.result ? '' : inertia(s)}${kite(s)}${feedback(s)}
      ${previews}
    </svg>${dock}
  </div>`;
}
