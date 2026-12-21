import type { Guest } from './core/game';

export const names = { fox: '狐狸', rabbit: '小兔', squirrel: '松鼠', marten: '小貂' } as const;
const coats = {
  fox: ['#ffc05b', '#f37b35', '#bd4425', '#662f25'],
  rabbit: ['#fffbee', '#fff2d5', '#e5bd8c', '#80503a'],
  squirrel: ['#ffd988', '#cd7537', '#974224', '#5e3526'],
  marten: ['#b98461', '#824f40', '#532f2d', '#37252a'],
} as const;
const fur = (guest: Guest) => `url(#th61-${guest}-fur)`;
const dark = '#352328';
const cream = '#fff2d5';

function ears(g: Guest, asleep: boolean): string {
  const outline = coats[g][3];
  let ear: string;
  switch (g) {
    case 'rabbit':
      ear = `<g transform="rotate(${asleep ? -63 : -10} -15 -17)">
        <path fill="${fur(g)}" d="M-25-15C-37-40-28-63-16-58Q-5-54-9-19Z"/>
        <path fill="#f39b96" stroke="none" d="M-21-21Q-29-46-19-50Q-13-51-14-22Z"/>
        <path d="M-23-37q0-8 4-10" stroke="#ffcdc2" stroke-width="2"/></g>`;
      break;
    case 'fox':
      ear = `<path fill="${fur(g)}" d="M-36 0Q-45-35-38-46Q-33-52-8-24Z"/>
        <path fill="#55292a" d="M-40-30Q-42-47-36-47L-24-40Q-35-40-40-30"/>
        <path fill="#8f4638" stroke="none" d="M-32-9Q-37-33-33-34L-15-19Z"/>
        <path fill="#ffd1a1" stroke="none" d="M-34-12L-32-26L-27-21L-26-25L-19-15Z"/>`;
      break;
    case 'squirrel':
      ear = `<path fill="${fur(g)}" d="M-36-9Q-43-29-34-34L-35-44L-28-39L-27-46Q-10-35-13-17Z"/>
        <path stroke="none" fill="#733625" d="M-30-13Q-37-33-29-33Q-20-33-19-20Z"/>`;
      break;
    case 'marten':
      ear = `<ellipse fill="${fur(g)}" cx="-28" cy="-20" rx="14" ry="15"/>
        <circle stroke="none" fill="#f3b07d" cx="-28" cy="-20" r="8"/>`;
  }
  return `<g stroke="${outline}" stroke-width="3">${ear}<g transform="scale(-1 1)">${ear}</g></g>`;
}

function mask(g: Guest): string {
  switch (g) {
    case 'rabbit':
      return `<path d="M-10-21l7-4-1 5 9-4" stroke="#edc998" fill="none" stroke-width="2.4"/>
        <ellipse cy="14" rx="19" ry="12" fill="#fffaed"/>`;
    case 'fox':
      return `<path fill="${cream}" d="M-41 5Q-33 2-28 9L-29 5Q-12 9 0 16Q12 9 29 5L28 9Q33 2 41 5Q34 25 0 31Q-34 25-41 5"/>
        <path fill="#ffb865" d="M-14-23Q-5-29 10-26L5-21L14-22L2-12L3-19L-7-13L-5-22Z"/>
        <path stroke="${cream}" stroke-width="3.7" d="M-20-10l6-1m28 0 6 1"/>`;
    case 'squirrel':
      return `<path fill="#ffe5ad" d="M-37 6Q-22-1-11 10Q0 4 11 10Q22-1 37 6Q37 28 0 29Q-37 28-37 6"/>
        <path fill="#773b26" d="M-6-29Q0-31 6-29L2-12H-2ZM-22-24L-15-27L-10-14Q-17-16-22-24M22-24L15-27L10-14Q17-16 22-24"/>
        <path fill="#ffdf92" d="M-12-28L-8-30L-5-14ZM12-28L8-30L5-14Z"/>`;
    case 'marten':
      return `<path fill="#f2bd81" d="M-36-1Q-26-24 0-11Q26-24 36-1Q39 24 0 29Q-39 24-36-1"/>
        <path fill="${cream}" d="M-22 13Q-11 11 0 3Q11 11 22 13Q22 25 0 29Q-22 25-22 13"/>
        <path d="M-7-23Q1-27 8-23L3-22L5-18L-1-21L-5-18Z" fill="#db9766"/>`;
  }
}

function face(g: Guest, asleep: boolean): string {
  const eye = asleep
    ? `<path fill="none" stroke="${dark}" stroke-width="3.4" d="M-25 0Q-19 9-11 2M-22 3l-4 2"/>`
    : `<ellipse cx="-17" cy="1" rx="5" ry="6.5" fill="${dark}"/>
       <circle cx="-18.5" cy="-1.5" r="2" fill="white"/>
       <path d="M-18 5l2-1" stroke="#b36c45" stroke-width="1.5"/>`;
  const cheek = `<ellipse cx="-25" cy="11" rx="7.5" ry="4" fill="#f28d84" opacity=".78"/>
    <path d="M-27 9l-2 3m7-3-2 3" stroke="#ffd5bd" stroke-width="1.5"/>`;
  const sides = eye + cheek;
  return `${sides}<g transform="scale(-1 1)">${sides}</g>
    <path fill="${g === 'rabbit' ? '#ac5d50' : dark}" d="M-5 9Q-6 5 0 6Q6 5 5 9Q0 16-5 9"/>
    <path fill="none" stroke="${dark}" stroke-width="1.9" d="M0 12v2q-3 5-7 1m7-1q3 5 7 1"/>
    ${g === 'squirrel' && !asleep ? `<path fill="white" stroke="#9e5438" d="M-3 17v5h6v-5l-3-2Z"/>` : ''}`;
}

function animal(g: Guest, asleep: boolean): string {
  const [light, , shadow, edge] = coats[g];
  const shape = g === 'fox'
    ? 'M-37-4Q-28-33 0-29Q28-33 37-4L44-5L40 4L45 6Q35 27 0 33Q-35 27-45 6L-40 4L-44-5Z'
    : 'M-37-1C-30-41 29-41 37-1C50 42-51 42-37-1Z';
  const paw = `<g transform="rotate(10 -21 33)"><ellipse cx="-21" cy="33" rx="12" ry="8.5" fill="${fur(g)}" stroke="${edge}" stroke-width="2.5"/>
    <path d="M-25 40l1-5m5 5v-4" stroke="${edge}" stroke-width="1.6" opacity=".7"/></g>`;
  return `<g id="th61-${g}-${asleep ? 'sleep' : 'awake'}" stroke-linejoin="round" stroke-linecap="round">
    <ellipse cy="34" rx="42" ry="12" fill="#0f1d20" opacity=".56"/>
    <ellipse cy="21" rx="36" ry="22" fill="${shadow}" stroke="${edge}" stroke-width="3"/>
    <ellipse cy="28" rx="23" ry="14" fill="${cream}"/>
    <g transform="${asleep ? 'translate(0 6) rotate(-6)' : 'translate(0 -3)'}">
      ${ears(g, asleep)}
      <path fill="${fur(g)}" stroke="${edge}" stroke-width="6" d="${shape}"/>
      <path d="M-30-13Q-17-33 8-28" stroke="${light}" opacity=".75" stroke-width="3" fill="none"/>
      ${mask(g)}${face(g, asleep)}
    </g>${paw}<g transform="scale(-1 1)">${paw}</g></g>`;
}

const tailShapes = {
  fox: 'M25-1Q65 1 88-20Q128-51 158-23L155-29Q180-19 181 7L172 3Q173 26 145 32L149 37Q111 42 87 23L88 28Q64 14 25 14Z',
  squirrel: 'M20-2Q55 11 85-20C114-58 175-45 175-3C175 39 121 51 107 21Q86 17 73 18L78 14Q45 18 20 10Z',
  marten: 'M25-1Q58 5 82-14C131-47 157-10 176-13L172-6L181-7Q172 29 132 30Q107 32 83 16L85 20Q48 9 25 13Z',
};
function tail(g: keyof typeof tailShapes): string {
  const d = tailShapes[g];
  const detail = {
    fox: `<path fill="${cream}" d="M137-33Q149-31 158-23L155-29Q180-19 181 7L172 3Q173 26 145 32L149 37L134 37L122 20L135 22L119 4L131 3L119-14L134-11Z"/>
      <path d="M85-7q16-18 30-18l-7 6 10 2q-21 1-33 10" fill="#ffbe64"/>`,
    squirrel: `<path d="M79-7C120-52 169-30 164 3C159 37 105 30 116 5Q125-12 143 1" stroke="#803927" stroke-width="10" fill="none"/>
      <path d="M80 0C109-30 149-36 155-5Q157 8 141 12" stroke="#ffe1a0" stroke-width="7" fill="none"/>`,
    marten: `<path fill="#40262b" d="M133-22Q156-13 176-13L172-6L181-7Q172 29 132 30L136 20L125 21L136 5L125 7L135-9L126-10Z"/>
      <path fill="#cf936b" d="M83-5Q100-24 121-20L114-17L121-14Q100-14 83-5"/>`,
  }[g];
  return `<g id="th61-tail-${g}" stroke-linejoin="round" stroke-linecap="round">
    <path d="${d}" transform="translate(0 4)" fill="#0c2122" stroke="#0c2122" stroke-width="6" opacity=".6"/>
    <path d="${d}" fill="${fur(g)}" stroke="${coats[g][3]}" stroke-width="5"/>${detail}
    <path d="M48 0l1 11m11-12 2 13" stroke="#ffdf9f" stroke-width="2.2" fill="none" stroke-dasharray="2 3"/>
    <path d="M92 12q13 9 23 9" stroke="#ffecbc" stroke-dasharray="3 4" stroke-width="2" opacity=".78" fill="none"/>
  </g><path id="th61-print-${g}" d="${d}" fill="none" stroke="#ffedbe" stroke-dasharray="6 5" stroke-width="3"/>`;
}

export const sprites = (Object.keys(coats) as Guest[]).map(g => {
  const [top, mid, base] = coats[g];
  return `<linearGradient id="th61-${g}-fur" x2=".15" y2="1">
    <stop stop-color="${top}"/><stop offset=".55" stop-color="${mid}"/><stop offset="1" stop-color="${base}"/>
  </linearGradient>${animal(g, false)}${animal(g, true)}${g === 'rabbit' ? '' : tail(g)}`;
}).join('') + `<path id="th61-heart" d="M0 9C-4 6-14-1-9-7Q-5-12 0-6Q6-12 10-6C14 0 4 7 0 9Z" fill="#ed86a6" stroke="#7d3d4e" stroke-width="2"/><path id="th61-arrow" d="M-9 0H9L2-7M9 0L2 7" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="4"/>`;
