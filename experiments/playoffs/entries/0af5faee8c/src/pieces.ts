import { goal, required } from './core/game';
import type { Flag, State } from './core/game';

export const X = (x: number) => 40 + 24 * x;
export const Y = (y: number) => 90 + 24 * y;

export function lighthouse(s: State): string {
  const ready = s.tail.length >= required;
  const light = ready ? '#fffbc1' : '#f3ae57';
  return `<g transform="translate(${X(goal.x)} ${Y(goal.y)})">
    ${ready ? `<path d="M-9 -4L-258 -73L-246 56L-8 5Z" fill="#fff8a6" opacity=".42"/><circle r="39" fill="url(#kt-sun)"/>` : ''}
    <g stroke="#143a55" stroke-linejoin="round" stroke-width="2">
      <path d="M-11 16L-23 93H22L11 16Z" fill="#ffefcc"/>
      <path d="M-12 21L11 16L14 35L-15 46ZM-18 66L17 54L20 72L-21 86Z" fill="#e8543e" stroke="none"/>
      <path d="M5 16L11 16L22 93H6Z" fill="#16405d" opacity=".28" stroke="none"/>
      <path d="M-3 54V48Q0 42 3 48V54ZM-5 90V79Q0 70 5 79V90Z" fill="#1b4357"/>
      <path d="M-14 -12H14V13H-14Z" fill="#193d56"/>
      <path d="M-18 -11Q-16 -18 0 -23Q16 -18 18 -11ZM-20 13H20L14 20H-14Z" fill="#f75e43"/>
      <path d="M0 -22V-30M-21 13V6H21V13M-16 -10H16" fill="none"/>
      <circle cy="-30" r="2" fill="#ffd766"/>
      <circle r="13" fill="#19445c"/><circle r="10.7" fill="${light}" stroke="#fff6df"/>
      <circle r="5.6" fill="${ready ? '#fff' : '#315b70'}" stroke="none"/>
      <path d="M-63 106L-50 95L-39 96L-25 84L12 88L22 82L45 90V106Z" fill="#216378"/>
      <path d="M-38 95L-25 85L11 89L22 83L38 89L24 91L14 99L-9 93L-20 100Z" fill="#4f9f7e" stroke="none"/>
      <path d="M-68 109H-29M-22 112H31M-42 116H-13" stroke="#e3ffdf" fill="none"/>
    </g>
    <circle r="16" fill="none" stroke="#fff6df" stroke-width="2.5" stroke-dasharray="3 6" class="kt-beacon"/>
  </g>`;
}

export function pennant(flag: Flag): string {
  const flip = flag.x === 11 || flag.x === 12;
  return `<g transform="translate(${X(flag.x)} ${Y(flag.y)})">
    <g transform="scale(${flip ? -1 : 1} ${flag.y > 6 ? -1 : 1})" stroke="#14304b" stroke-linejoin="round">
      <path d="M-4 2Q-13 4 -16 -2Q-19 -6 -30 -2L-24 -10L-29 -17Q-18 -20 -13 -14Q-8 -9 -3 -12Z" fill="#ff7551" stroke-width="1.7"/>
      <path d="M-12 -13L-15 -4L-19 -6L-16 -16Z" fill="#fff6df" stroke="none"/>
      <path d="M-7 -9Q-11 -9 -15 -14L-18 -15" fill="none" stroke="#ffbb74" stroke-width="2"/>
      <path d="M-5 -11L-8 -1L-3 1Z" fill="#b33c39" stroke="none"/>
    </g>
    <circle cy="2" r="10" fill="#19516a" opacity=".48"/>
    <circle r="9.8" fill="#ffd766" stroke="#14304b" stroke-width="2.2"/>
    <path d="M-7 0A7 7 0 0 1 5 -5" stroke="#fffce5" stroke-width="2" stroke-linecap="round" fill="none"/>
    <circle r="4.5" fill="#194860"/><circle r="2.5" fill="#fff6df"/>
    ${flag.wind ? `<g transform="translate(19 0) scale(1 ${flag.wind})">
      <path d="M-3 -10H3V0H8L0 10L-8 0H-3Z" fill="#ffd766" stroke="#14304b" stroke-width="2" stroke-linejoin="round"/>
    </g>` : ''}
  </g>`;
}

const wing = `<path d="M19 0Q12 -8 8 -15L-11 -30L-9 -20L-21 -19L-12 -10L-18 -4L-11 0Z" fill="#ff734e"/>
  <path d="M-11 -30L-9 -20L-21 -19L-12 -10L-18 -4L-11 0L-7 -4L-1 -12Z" fill="#164665" stroke="none"/>
  <path d="M-13 -17L-5 -16L-6 -13Z M-9 -24L-5 -20L-4 -17Z M-12 -6L-4 -10L-7 -6Z" fill="#5ed5dc" stroke="none"/>
  <path d="M-8 -25L-1 -12L12 -5L4 -14Z" fill="#ffd766" stroke="none"/>
  <path d="M-6 -2L6 -9L-1 -12L-8 -6Z" fill="#fff6df" stroke="none"/>
  <path d="M-10 -29L-1 -12L17 0M-1 -12L-10 0" fill="none" stroke-width="1.3"/>`;

const bird = `<g stroke="#102f48" stroke-width="2" stroke-linejoin="round">
  <path d="M-6 0L-25 -10L-19 0L-25 10Z" fill="#f85d45"/>
  ${wing}<g transform="scale(1 -1)">${wing}</g>
  <path d="M-15 0Q-6 -8 4 -6L11 -6L22 0L11 6L4 6Q-6 8 -15 0Z" fill="#fff6df"/>
  <path d="M12 -5L22 0L12 5Z" fill="#ffb643"/>
  <path d="M-13 0L0 -4L4 0L0 4Z" fill="#ff7653"/>
  <circle cx="8" cy="-2.5" r="1.6" fill="#14304b" stroke="none"/>
  <circle cx="8" cy="2.5" r="1.6" fill="#14304b" stroke="none"/>
  <circle r="3.6" fill="#ffd766" stroke-width="1.6"/>
</g>`;

function ribbon(s: State, angle: number): string {
  const turn = s.x < 5 ? .58 : s.x > 25 ? -.7 : Math.cos(angle) >= 0 ? 1 : -1;
  const length = 101 + s.tail.length * 11;
  const points: string[] = [];
  let ties = '';
  for (let i = 0; i <= length; i++) {
    const t = i / length;
    const curl = 1 - Math.exp(-i / 28);
    const along = 24 * curl;
    const x = Math.round(-Math.cos(angle) * along - turn * (i * (.56 + .21 * t) + 18 * Math.sin(i / 18)) * curl);
    const y = Math.round(-Math.sin(angle) * along + (s.y < 9 ? 1 : -1) * (i * .65 - 12 * Math.sin(i / 22)) * curl);
    if (i % 4 === 0 || i === length) points.push(`${x},${y}`);
    const index = (i - 30) / 17;
    if (Number.isInteger(index) && index >= 0 && index < s.tail.length) {
      const fresh = index < (s.last?.caught ?? 0);
      ties += `<g transform="translate(${x} ${y}) scale(${turn > 0 ? 1 : -1} 1)">
        <path class="${fresh ? 'kt-new' : ''}" d="M0 0Q7 4 15 3L11 9L16 15Q6 15 -2 8Z" fill="${s.result === 'won' ? '#ffd766' : '#ff7350'}" stroke="#14304b" stroke-width="1.7"/>
        <circle r="3.5" fill="#ffd766" stroke="#14304b" stroke-width="1.5"/>
      </g>`;
    }
  }
  const d = 'M' + points.join('L');
  return `<g class="kt-ribbon"><path d="${d}" stroke="#14304b" stroke-width="6"/>
    <path d="${d}" stroke="#ff734c" stroke-width="4"/><path d="${d}" stroke="#ffd766" stroke-width="1.5" stroke-dasharray="12 16"/>${ties}</g>`;
}

export function kite(s: State): string {
  const x = X(s.x), y = Y(s.y);
  const dx = s.last?.dx ?? s.vx, dy = s.last?.dy ?? s.vy;
  const angle = Math.atan2(dy, dx);
  const ax = s.last ? X(s.last.from.x) - x : 0, ay = s.last ? Y(s.last.from.y) - y : 0;
  return `<g transform="translate(${x} ${y})">
    <g class="${s.last ? 'kt-glide' : ''}" style="--kt-x:${ax}px;--kt-y:${ay}px">
      <g fill="none" stroke-linecap="round" stroke-linejoin="round">${ribbon(s, angle)}</g>
      <g class="kt-wings">
        <g transform="rotate(${angle * 180 / Math.PI})"><g class="kt-bird">${bird}</g></g>
      </g>
    </g>
  </g>`;
}

export function pilot(s: State): string {
  const x = X(s.x), y = Y(s.y);
  return `<path d="M321 407Q${(x + 321) / 2 + 35} ${y + (407 - y) * .8} ${x} ${y}" fill="none" stroke="#245069" stroke-opacity=".52" stroke-width="1.25"/>
    <g transform="translate(327 438)">
      <ellipse cx="-6" rx="24" ry="3" fill="#ab5a44" opacity=".45"/>
      <path d="M-5 -15L-8 -2H-13M5 -16L9 -2H14" fill="none" stroke="#14304b" stroke-width="5" stroke-linecap="round"/>
      <path d="M-4 -23L-12 -20L-9 -30M3 -24L11 -20L14 -25" fill="none" stroke="#16334b" stroke-width="5" stroke-linecap="round"/>
      <path d="M-5 -25L-10 -11Q0 -7 9 -12L5 -25Z" fill="#ff7649" stroke="#14304b" stroke-width="2"/>
      <path d="M-8 -15L7 -16" stroke="#ffdc7e" stroke-width="3"/>
      <circle cx="-3" cy="-30" r="7" fill="#173450"/>
      <path d="M-11 -33Q-8 -45 3 -38L5 -32L9 -31Q1 -28 -17 -31Z" fill="#ffcf50" stroke="#14304b" stroke-width="1.7"/>
      <path d="M-10 -32L5 -32" stroke="#ec5c40" stroke-width="2.5"/>
      <path d="M-4 -25Q12 -30 23 -24L33 -26L30 -20Q12 -27 2 -21Z" fill="#fb5c3b" stroke="#14304b" stroke-width="1.4"/>
    </g>`;
}
