import type { Bread } from './core/game';

const shapes = { 星: 'star', 卷: 'roll', 兔: 'bun' };
export function pastry(bread: Bread, x: number, y: number, radius: number, warmth = 0) {
  return `<g transform="translate(${x} ${y}) scale(${radius / 40})" color="${['#fff2d7', '#ffe3aa', '#ffd485', '#ffc868'][warmth]}"><use href="#mb-${shapes[bread]}"/></g>`;
}

export function label(x: number, y: number, text: string | number, size = 17, fill = '#fff2d7') {
  return `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" stroke="none" text-anchor="middle">${text}</text>`;
}

function gradient(id: string, a: string, b: string, c: string, horizontal = false) {
  return `<linearGradient id="mb-${id}" x2="${horizontal ? 1 : 0}" y2="${horizontal ? 0 : 1}"><stop stop-color="${a}"/><stop offset=".52" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
}

const breadSymbols = `
<g id="mb-star" stroke-linejoin="round" stroke-linecap="round">
  <path fill="url(#mb-honey)" stroke="#592738" stroke-width="4" d="M-10-24Q0-48 11-24L15-17 29-15Q49-12 34 5L24 14 26 26Q27 44 9 35L0 30-12 36Q-30 43-26 24L-24 13-36 1Q-47-14-28-15L-15-17Z"/>
  <path fill="currentColor" stroke="#e78c38" stroke-width="3" d="M-7-23Q0-38 8-23L14-12 30-10Q38-9 30-1L19 9 21 24Q23 33 13 28L0 21-14 28Q-24 32-21 21L-19 9-31-3Q-36-10-26-11L-12-13Z"/>
  <path d="M-4-21Q0-31 4-21M-27-6l8-1" stroke="white" stroke-width="4" fill="none"/>
  <g fill="#ed9139"><circle cx="-13" cy="18" r="2.4"/><circle cx="15" cy="15" r="2"/><circle cx="3" cy="-12" r="2.3"/></g>
  <use href="#mb-smile"/>
</g>
<g id="mb-roll" stroke-linejoin="round" stroke-linecap="round">
  <path fill="url(#mb-honey)" stroke="#592738" stroke-width="4" d="M-38 0Q-38-34-3-35Q32-37 38-10Q46 30 9 36Q-26 42-36 17Z"/>
  <ellipse rx="36" ry="31" cy="-4" fill="currentColor" stroke="#c96832" stroke-width="3"/>
  <path d="M-25 16C-41-19-10-34 12-25C39-14 28 17 10 18C-14 24-25 4-13-8C0-22 19-7 9 2Q6 6 0 2" stroke="#9c4432" stroke-width="8" fill="none"/>
  <path d="M-26 13C-37-16-10-32 12-23Q32-14 24 3M-11-7Q-1-16 8-7" stroke="#ed903f" stroke-width="3.5" fill="none"/>
  <path d="M-31-16Q-22-29-9-30" stroke="white" stroke-width="4" fill="none"/>
  <g transform="translate(21 -18) scale(.87)"><use href="#mb-flower"/></g>
</g>
<g id="mb-bun" stroke-linejoin="round" stroke-linecap="round">
  <path fill="currentColor" stroke="#592738" stroke-width="4" d="M-24-11C-47-48-10-51-6-17L6-17C13-54 46-42 24-11Q41-5 37 17Q32 38 0 37Q-35 38-38 15Q-41-3-24-11Z"/>
  <path fill="#ed9a4e" opacity=".7" d="M-36 12Q-29 26 0 27Q30 27 36 12Q33 35 0 35Q-33 35-36 12Z"/>
  <path stroke="#fa7972" stroke-width="7" d="M-22-29l5 11M22-29l-5 11"/>
  <path stroke="white" stroke-width="5" fill="none" d="M-29 2Q-24-7-13-8"/>
  <use href="#mb-smile" transform="translate(0 5) scale(1.23)"/>
</g>
<g id="mb-smile" fill="#4d2631">
  <ellipse cx="-12" rx="3.2" ry="4.4"/><ellipse cx="12" rx="3.2" ry="4.4"/>
  <path d="M-4 4q4 6 8 0" stroke="#4d2631" stroke-width="2.8" fill="none"/>
  <g fill="#fa7972"><ellipse cx="-16" cy="6" rx="5" ry="2.7"/><ellipse cx="16" cy="6" rx="5" ry="2.7"/></g>
</g>`;

const guests = [
  `<path d="M-15-8Q-22-30-15-29Q-8-29-6-12M6-12Q12-30 17-28Q22-25 15-7"/><path stroke="#fa9588" stroke-width="3" d="M-14-23l3 9M15-22l-3 8"/>`,
  `<circle cx="-14" cy="-11" r="8"/><circle cx="14" cy="-11" r="8"/>`,
  `<path d="M-19-3L-19-21Q-16-25-5-12L9-12Q21-25 21-17L18-1Z"/>`,
  `<path fill="#91d9cc" d="M-1-12Q-18-12-13-22Q-2-23-1-12Q0-25 12-24Q13-14-1-12Z"/>`,
];
const coats = ['#fff2d7', '#ecaa7b', '#ffd17a', '#cbb5ec', '#fbb797', '#99d9cc', '#fff2d7', '#f6b1b4', '#d4b8ef', '#ffdb98', '#abcbef', '#fff2d7'];

export function guest(index: number, x: number, y: number, scale = 1) {
  return `<g transform="translate(${x} ${y}) scale(${scale})" fill="${coats[index]}" stroke="#311b36" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">
    <g class="mb-bob" style="animation-delay:-${(index * 7) % 13 / 5}s">${guests[(index + Math.floor(index / 4)) % 4]}
    <path d="M-22 4Q-22-14 0-14T22 4Q25 20 0 20T-22 4Z"/>
    <ellipse cx="-9" cy="2" rx="1.1" ry="1.9"/><ellipse cx="9" cy="2" rx="1.1" ry="1.9"/>
    <path d="M-2.5 5q2.5 4 5 0" fill="none" stroke-width="2"/>
    <path stroke="#eb736d" stroke-width="4" d="M-15 7h4m22 0h4"/>
    ${index % 3 === 0 ? '<use href="#mb-flower" transform="translate(16 -10) scale(.56)"/>' : ''}</g>
    <ellipse cx="-13" cy="18" rx="5" ry="4"/><ellipse cx="13" cy="18" rx="5" ry="4"/>
  </g>`;
}

export const definitions = `<defs>
  ${gradient('sky', '#311b36', '#4a305c', '#986077')}
  ${gradient('honey', '#fff5aa', '#ffc868', '#dc7334')}
  ${gradient('copper', '#ffda89', '#df784a', '#843844')}
  ${gradient('lip', '#a94e40', '#ffdc90', '#ba563e', true)}
  ${gradient('wood', '#613047', '#893f48', '#421e35')}
  ${gradient('tea', '#326078', '#407c82', '#91d9cc')}
  ${gradient('pinafore', '#ffad82', '#fa7972', '#ba3e56')}
  ${gradient('twine', '#d68b47', '#f6b65b', '#bf6337', true)}
  <radialGradient id="mb-light"><stop stop-color="#ffc868" stop-opacity=".72"/><stop offset="1" stop-color="#ffc868" stop-opacity="0"/></radialGradient>
  <pattern id="mb-weave" width="27" height="16" patternUnits="userSpaceOnUse">
    <rect width="27" height="16" fill="#913e39"/>
    <path d="M-1 4h11m5 0h13M2 12h22" stroke="#ffc868" stroke-width="6"/>
    <path d="M12-3v12M0 7v12m27-12v12" stroke="#dc803f" stroke-width="5"/>
  </pattern>
  <g id="mb-flower" fill="#ffce52" stroke="#b45837" stroke-width="1.8">
    <path d="M-4-4C-8-15 9-15 5-4C16-6 14 10 4 5C7 16-8 16-5 5C-15 9-16-7-4-4Z"/>
    <circle fill="#fff2d7" r="3"/>
  </g>
  <path id="mb-spark" fill="#ffdf90" d="M0-9Q1-1 7 0Q1 1 0 9Q-1 1-7 0Q-1-1 0-9Z"/>
  <g id="mb-paw" fill="#fff2d7" stroke="#54263a" stroke-width="3">
    <path d="M-13 10C-30-4-18-14-12-8C-13-22 1-23 1-10C8-23 20-16 13-5C26-6 24 5 15 10Q0 24-13 10Z"/>
    <path stroke="none" fill="#fa7972" d="M-8 6Q-1-9 8 6Q10 13 0 10Q-10 13-8 6Z"/>
    <path stroke="#fa7972" stroke-width="5" stroke-linecap="round" d="M-6-12v1M8-10v1M-15-3v1M16-1v1"/>
  </g>
  ${breadSymbols}
</defs>`;

const stars = Array.from({ length: 46 }, (_, i) => {
  const x = (i * 107 + 13) % 793, y = (i * 61 + 8) % 293;
  return i % 3 ? `<circle cx="${x}" cy="${y}" r="1.5" fill="#ffc868" opacity=".7"/>` : `<use href="#mb-spark" x="${x}" y="${y}" class="mb-glint" style="animation-delay:-${i % 7 / 3}s"/>`;
}).join('');

export const background = `
  <path fill="url(#mb-sky)" d="M0 0H800V355H0Z"/>
  <circle cx="111" cy="218" r="167" fill="url(#mb-light)"/>
  <circle cx="111" cy="218" r="82" fill="#ffdc89" stroke="#fff2d7" stroke-width="4"/>
  <path d="M0 229Q22 224 36 247T79 259Q150 237 171 280Q218 259 247 242T327 282H800V364H0Z" fill="#724264"/>
  <path d="M0 292Q44 276 47 297L220 280Q273 242 322 303H800V357H0Z" fill="#472549"/>
  <path d="M0 217H51q12 0 9-8t-18 0H9M158 184h58q24 0 20 9t-19 1h-31m-20 12h38" stroke="#fff2d7" opacity=".6" stroke-width="4" fill="none" stroke-linecap="round"/>
  ${stars}
  <path d="M0 310H800V560H0Z" fill="url(#mb-wood)"/>
  <path d="M0 401H800M0 479H800M0 546H800" stroke="#311b36" stroke-width="4" opacity=".6"/>
  <path d="M0 405H800M0 483H800M0 550H800" stroke="#dc804d" stroke-width="2" opacity=".45"/>
  <path fill="url(#mb-copper)" stroke="#311b36" stroke-width="4" d="M-4 101H804V119H-4Z"/>
  <path d="M0 106H800" stroke="#ffe29f" stroke-width="3"/>
  <path d="M0 116H800" stroke="#742e39" stroke-width="4" stroke-dasharray="4 11"/>`;

export const baker = `
  <g transform="translate(115 239)" stroke="#311b36" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
    <ellipse cy="73" rx="97" ry="10" fill="#311b36" stroke="none" opacity=".6"/>
    <path d="M-46 68Q-50 25-28 12H31Q47 28 45 68Z" fill="#fff2d7"/>
    <path d="M-39 68L-30 17H-17L-16 35H17L19 17H32L40 68Z" fill="url(#mb-pinafore)"/>
    <use href="#mb-flower" y="51"/>
    <g class="mb-bob" fill="#fff2d7">
      <path d="M-38-37C-58-53-55-110-38-111C-24-114-19-83-16-69C8-144 48-116 19-47Z"/>
      <path d="M-40-93Q-37-78-34-66M17-94Q10-83 7-65" stroke="#fa9782" stroke-width="10"/>
      <path d="M-57-14C-57-70 11-81 42-47C52-38 49-25 57-15C75 15 36 26 1 26Q-63 26-57-14Z"/>
      <path d="M-50 1Q-15 25 38 12Q52 10 55 3Q47 22 2 23Q-45 22-50 1Z" fill="#f3c69b" stroke="none"/>
      <path d="M-55-36L-68-44Q-88-37-92-56Q-96-66-85-73Q-90-88-75-92Q-62-106-51-94Q-31-98-33-79L-21-65Z"/>
      <path d="M-66-47L-35-76L-22-63L-55-33Z" fill="url(#mb-pinafore)"/>
      <use href="#mb-flower" transform="translate(-45 -54) scale(.9)"/>
      <g fill="#402036" stroke="none"><ellipse cx="-10" cy="-18" rx="5.5" ry="8"/><ellipse cx="35" cy="-18" rx="5.5" ry="8"/></g>
      <path stroke="white" d="M-11-21h1m43 0h1"/>
      <path d="M7-9Q13 16 21-9Z" fill="#fa7972" stroke-width="2.6"/>
      <path d="M7-13Q13-9 17-13" stroke-width="3" fill="none"/>
      <path stroke="#fa9588" stroke-width="8" d="M-31-5h11m60 0h8"/>
    </g>
    <g transform="translate(-56 29) rotate(-26)"><use href="#mb-paw" transform="scale(1.08)"/></g>
    <path d="M40 46Q56 18 68 36Q84 51 49 58Z" fill="#fff2d7"/>
    <path d="M71 45L108-21" stroke-width="11"/><path d="M71 45L108-21" stroke="#ffb765" stroke-width="5"/>
    <path d="M35 39Q39 20 57 24Q70 12 88 26Q100 25 103 40Z" fill="#fff2d7"/>
    <path d="M27 38H111Q103 75 67 75Q37 74 27 38Z" fill="url(#mb-tea)"/>
    <rect x="24" y="34" width="90" height="9" rx="4" fill="#91d9cc"/>
    <path d="M42 51Q47 61 55 62" fill="none" stroke="#fff2d7"/>
  </g>`;
