import { coast } from '../../../entries/0af5faee8c/src/coast';
import { kite, lighthouse, pennant, pilot, X, Y } from '../../../entries/0af5faee8c/src/pieces';
import { style } from '../../../entries/0af5faee8c/src/style';
import { directions, fly, outside, required } from './core/flight';
import type { Direction, State } from './core/flight';

const rotation = { left: -90, up: 0, down: 180, right: 90 };
const label = { left: '左', up: '上', down: '下', right: '右' };
type Leg = 'shallows' | 'swell' | 'fork' | 'headland';

function velocity(s: State, vy = s.vy): string {
  const x = s.vx ? `${s.vx < 0 ? '左' : '右'}${Math.abs(s.vx)}` : '';
  const y = vy ? `${vy < 0 ? '上' : '下'}${Math.abs(vy)}` : '';
  return x || y ? `${x} ${y}`.trim() : '悬停';
}

function heading(s: State): string {
  const ready = s.tail.length >= required;
  return `<g fill="#14304b" font-weight="800">
    <path d="M0 19Q118 8 295 20L278 43L297 67Q132 57 0 70Z" fill="#286b82" opacity=".42"/>
    <path d="M0 14Q125 4 295 16L278 38L297 62Q113 53 0 65Z"/>
    <path d="M0 19Q118 10 284 21M0 60Q132 49 284 57" stroke="#5ed5dc" stroke-dasharray="4 4" fill="none"/>
    <g transform="translate(20 34)">
      <path d="M0 -1Q10 -10 19 -5L31 -6L23 0L29 5Q14 2 6 8Z" fill="#ff875d"/>
      <path d="M18 -6L13 4L10 5L15 -6Z" fill="#fff6df"/>
      <circle cy="5" r="6" fill="#ffd766"/><circle cy="5" r="2.7"/>
    </g>
    <text x="62" y="44" font-size="21" letter-spacing="1" fill="${ready ? '#ffd766' : '#fff6df'}">${ready ? '旗已齐，穿过塔灯' : '收满七旗，穿过塔灯'}</text>
    <path d="M311 23Q345 9 368 16M391 57Q423 62 457 49" stroke="#d8fff1" fill="none" stroke-linecap="round" stroke-width="3"/>
    <text x="327" y="43" font-size="17">惯飞</text><text x="378" y="44" font-size="20">${velocity(s)}</text>
    <rect x="481" y="12" width="302" height="49" rx="16" fill="#fff6df" opacity=".94"/>
    <path d="M646 23V50" stroke="#246580" opacity=".4" stroke-width="2"/>
    <g font-size="17"><text x="500" y="43">已收</text><text x="661" y="43">余划</text><text x="604" y="43">/ ${required}</text></g>
    <g font-size="31" text-anchor="middle"><text x="571" y="47">${s.tail.length}</text>
      <text x="735" y="47" fill="${s.left < 5 ? '#c8402d' : '#14304b'}">${s.left}</text></g>
  </g>`;
}

function message(s: State, leg: Leg): [string, string] {
  if (s.result) return [s.result === 'won' ? '塔灯点亮了！' : s.result === 'outside' ? '纸鸢越界' : '风停了', `长尾挂上了 ${s.tail.length} 面彩旗`];
  if (!s.last) {
    switch (leg) {
      case 'shallows': return ['向右划，穿过金扣', '按住方向钮试飞，松手飞出'];
      case 'swell': return ['第一面旗会往上托', '穿过带箭头的旗，下次惯飞就会变'];
      case 'fork': return ['两路旗，收七面就够', '上路和下路都通往灯塔'];
      case 'headland': return ['风筝巡游', '按住试飞，松手飞出'];
    }
  }
  const wind = s.vy - s.last.dy;
  const next = `下一划惯飞${velocity(s)}`;
  const caught = s.last.caught === 2 ? '一划双响' : s.last.caught ? '彩旗挂尾' : `向${label[s.last.direction]}牵线`;
  if (s.last.missedLight) return ['塔灯还没亮', `还缺 ${required - s.tail.length} 旗`];
  if (wind) return [`${caught}，风往${wind < 0 ? '上托' : '下压'}`, `本划飞${velocity(s, s.last.dy)}，${next}`];
  if (leg === 'headland') return [caught, next];
  if (outside(s.x + s.vx, s.y + s.vy)) return ['惯飞将越界', '按住方向钮试飞，红叉处会越界'];
  if (s.tail.length >= required) return ['七旗已齐', leg === 'fork' && s.x < 28 ? '再追高处的旗，留得住回塔的距离吗？' : '穿过灯心即可，途中经过也算'];
  if (leg === 'shallows') {
    if (s.vy) return [caught, `向${s.vy < 0 ? '下' : '上'}牵会减慢${s.vy < 0 ? '上升' : '下降'}，横向速度不变`];
    if (s.x <= 10) return [caught, '白虚线是惯飞，向上牵会多升一格'];
  }
  return [caught, `${next}，还差 ${required - s.tail.length} 旗`];
}

function cross(x: number, y: number): string {
  return `<g transform="translate(${Math.max(16, Math.min(784, x))} ${y})">
    <circle r="13" fill="#b7372a" stroke="#fff6df" stroke-width="2.5"/>
    <path d="M-5 -5L5 5M5 -5L-5 5" stroke="#fff6df" stroke-width="4" stroke-linecap="round"/>
  </g>`;
}

function ray(s: State, tx: number, ty: number, trial?: Direction): string {
  const x = X(s.x), y = Y(s.y);
  const danger = outside(tx, ty);
  const line = x === X(tx) && y === Y(ty) ? `<circle cx="${x}" cy="${y}" r="28"/>`
    : `<path d="M${x} ${y}L${X(tx)} ${Y(ty)}"/><circle cx="${X(tx)}" cy="${Y(ty)}" r="${trial ? 10 : 6}"/>`;
  return `<g class="${trial ? `kt-preview kt-show-${trial}` : 'kt-inertia'}" fill="none" stroke-linecap="round">
    <g stroke="#15415d" stroke-width="6" opacity=".68">${line}</g>
    <g stroke="${danger ? '#ff6039' : '#fff6df'}" stroke-width="3" ${trial ? '' : 'stroke-dasharray="4 5"'}>${line}</g>
    ${danger ? cross(X(tx), Y(ty)) : ''}
  </g>`;
}

function feedback(s: State): string {
  if (!s.last) return '';
  const x = X(s.x), y = Y(s.y), { from, caught, dy } = s.last;
  let fx = `<path class="kt-slip" d="M${X(from.x)} ${Y(from.y)}L${x} ${y}" stroke="#fff6df" stroke-width="5" stroke-linecap="round"/>`;
  for (let i = s.tail.length - caught; i < s.tail.length; i++) {
    const f = s.flags[s.tail[i]!]!;
    fx += `<g style="--kt-delay:${f.x === s.x && f.y === s.y ? 225 : 85}ms">
      <g class="kt-caught">${pennant(f)}</g>
      <g transform="translate(${X(f.x)} ${Y(f.y)})">
        <g class="kt-burst" stroke="#fff6df" stroke-width="2" fill="none">
          <circle r="17"/><circle r="20" stroke="#ffd766" stroke-width="4"/>
          <path d="M0 -31V-24M0 31V24M-31 0H-24M31 0H24M-22 -22L-18 -18M22 22L18 18M-22 22L-18 18M22 -22L18 -18"/>
        </g>
      </g>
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
  let lights = '';
  for (let i = s.tail.length; i < next.tail.length; i++) {
    const ring = s.flags[next.tail[i]!]!;
    lights += `<g transform="translate(${X(ring.x)} ${Y(ring.y)})"><circle r="20" fill="#ffd766" opacity=".48"/>
      <circle r="14" fill="none" stroke="#fff6df" stroke-width="3"/><circle r="5.5" fill="#ffd766"/></g>`;
  }
  return `${ray(s, next.x, next.y, move)}<g class="kt-preview kt-show-${move}">
    <g transform="translate(${X(s.x)} ${Y(s.y)}) rotate(${rotation[move]})">
      <path d="M-17 -9Q0 -31 17 -9Q0 -17 -17 -9" fill="#ffd766" stroke="#fff6df" stroke-width="2"/>
    </g>${lights}</g>`;
}

export function render(s: State, leg: Leg): string {
  const [main, sub] = message(s, leg);
  let flags = '', buttons = '', previews = '', hints = '';
  for (let i = 0; i < s.flags.length; i++) if (!s.tail.includes(i)) flags += pennant(s.flags[i]!);
  for (const d of directions) {
    if (!s.result) {
      const next = fly(s, d);
      previews += trial(s, d, next);
      const count = next.tail.length - s.tail.length;
      const hint = next.result === 'outside' ? '将越界' : next.result === 'won' ? '穿过塔灯' : next.result === 'spent' ? '余划用尽'
        : count ? `可收 ${count} 旗` : next.last?.missedLight ? `还缺 ${required - s.tail.length} 旗` : '松手飞';
      const after = next.result ? `本划飞${velocity(next)}` : `飞到后惯飞${velocity(next)}`;
      hints += `<span class="kt-preview kt-show-${d}">向${label[d]}牵，${hint}<small>${after}</small></span>`;
    }
    const first = leg === 'shallows' && !s.last && d === 'right';
    buttons += `<button class="kt-key kt-${d}${first ? ' kt-first' : ''}" type="button" aria-label="向${label[d]}牵线" ${s.result ? 'disabled' : `data-play="${d}" data-swipe="${d}"`}>
      <svg width="45" height="45" viewBox="-24 -24 48 48" aria-hidden="true"><g transform="rotate(${rotation[d]})">
        <path d="M-6 16V0H-17L0 -18L17 0H6V16Z" stroke="#14304b" stroke-width="3" stroke-linejoin="round" fill="#14304b"/>
      </g></svg>
    </button>`;
  }
  const events = s.last ? ` data-flight="350"${s.last.caught ? ` data-rings="${s.last.caught}"` : ''}` : '';
  return `<style>${style}</style><div class="kt-game" tabindex="-1"${events}>
    <svg class="kt-world" viewBox="0 0 800 560" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      ${coast}${lighthouse(s)}${pilot(s)}${heading(s)}${flags}${s.result ? '' : ray(s, s.x + s.vx, s.y + s.vy)}${kite(s)}${feedback(s)}${previews}
    </svg>
    <div class="kt-caption"><span class="kt-main">${main}<small>${sub}</small></span>${hints}</div>
    <div class="kt-keys">${buttons}</div>
  </div>`;
}
