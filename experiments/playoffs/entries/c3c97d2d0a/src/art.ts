export const names = ['蜜桃星', '蓝莓星', '西瓜星', '柠檬星', '薄荷星', '芝麻星', '滑行']
export const colors = ['#ffacaa', '#9abfff', '#77edb7', '#ffe780', '#80e6f5', '#d1b3ff', '#fbf6df']

const paint = [
  ['#ffdda1', '#ff9084', '#c04e79'], ['#b2e8ff', '#749cff', '#5246a4'],
  ['#d3f99a', '#52d99e', '#217b8b'], ['#fff9ba', '#ffd759', '#ec883e'],
  ['#cbfff2', '#5bdad6', '#297aa4'], ['#baabd5', '#73678f', '#403960'],
]

const leaf = `<path d="M0-30Q-5-52-32-45Q-21-24 0-30Z" fill="#6bdea3" stroke="#234753" stroke-width="3"/>
  <path d="M-23-41L-2-32" stroke="#2b916c" stroke-width="3"/>`

const fruits = [
  `<path d="M-2-28C-33-48-53-15-41 11Q-32 34 0 43Q38 35 43 5C48-19 30-48-2-28Z" fill="url(#cc-fruit0)"/>
   <path d="M-5-29Q11-18 4-4M-30 20Q-19 34-1 35" fill="none" stroke="#e37574" stroke-width="4"/>
   <path d="M-3-28Q0-41 8-46" fill="none" stroke="#854351" stroke-width="5"/>${leaf}
   <path d="M3-32Q18-52 36-41Q20-27 3-32" fill="#a5eb88" stroke-width="2"/>`,
  `<circle r="42" fill="url(#cc-fruit1)"/>
   <path d="M-22-31L-7-34L0-45L8-35L24-34L16-23L21-14L4-17L-8-11L-12-21Z" fill="#6361b6" stroke="#49468c" stroke-width="3"/>
   <ellipse cy="-28" rx="10" ry="5" fill="#313972" stroke="none"/>
   <g fill="#bfdfff" stroke="none" opacity=".7"><circle cx="-33" cy="6" r="3"/><circle cx="26" cy="-12" r="3"/><circle cx="32" cy="-5" r="2"/></g>`,
  `<circle r="43" fill="url(#cc-fruit2)"/>
   <path d="M-7-42Q-32-33-34-6L-25-11Q-25-30-7-42M6-42Q29-31 31-12L24-8Q21-28 6-42M-1-43L-7-28L-2-12L5-24L2-42" fill="#269874" stroke="none"/>
   <path d="M-39-4Q0-17 39-4A39 39 0 0 1-39-4" fill="#fff0bb" stroke="none"/>
   <path d="M-35-3Q0-14 35-3A35 35 0 0 1-35-3" fill="#ff7b81" stroke="none"/>
   <path d="M-25 0L-27 3M22-1L24 2M-5 24L-5 26M9 22L10 25" stroke="#713e61" stroke-width="4"/>`,
  `<path d="M-42 19C-42-13-26-38 13-38Q20-38 25-43Q32-48 34-34C57-4 31 37-13 38Q-19 35-29 42Q-39 45-37 33Z" fill="url(#cc-fruit3)"/>
   <g transform="translate(32 -6) rotate(-12)">${leaf}</g>
   <path d="M15 26L16 26M22 20L23 20M27 14L28 14M-29 12L-28 12" stroke="#e39935" stroke-width="5"/>`,
  `<circle r="38" fill="url(#cc-fruit4)"/>
   <path d="M-28-24Q-14-7 12-19Q31-30 34-13M-20 25Q-6 20 9 24" stroke="#aff5dd" stroke-width="6" fill="none"/>
   <path d="M-32-6C-67 21-42 38 14 18Q54 3 45-14Q43-18 35-17Q74-20 29 14Q-16 48-44 30Q-61 13-32-6" fill="#e4fbaa" stroke-width="2"/>
   <g transform="translate(2 -4) rotate(12)">${leaf}</g>
   <g transform="translate(3 -4) scale(-.9 .85)">${leaf}</g>`,
  `<path d="M-38-21Q-25-41-5-41L12-43Q31-40 36-25L44-3Q46 13 33 25L13 39Q-5 47-29 33Q-43 24-43 5Z" fill="url(#cc-fruit5)"/>
   <g stroke="#474066" stroke-width="2" fill="#ffebb9">
    <ellipse cx="-8" cy="-28" rx="5" ry="9" transform="rotate(-37 -8 -28)"/><ellipse cx="10" cy="-20" rx="4" ry="8" transform="rotate(37 10 -20)"/>
    <ellipse cx="31" cy="-9" rx="4" ry="7" transform="rotate(-20 31 -9)"/><ellipse cx="-27" cy="23" rx="4" ry="8" transform="rotate(-35 -27 23)"/>
    <ellipse cx="11" cy="29" rx="4" ry="7" transform="rotate(60 11 29)"/></g>`,
]

function face(index: number): string {
  const ink = index === 5 ? '#fff0be' : '#352b50'
  return `<g transform="translate(0 ${index === 4 ? -5 : 6})" stroke="${ink}" stroke-width="4" fill="none">
    <path d="M-15-3V2M15-3V2" stroke-width="7"/>
    <path d="M-5 6Q0 12 5 6"/>
    <path d="M-25 7L-21 7M20 7L24 7" stroke-width="6" stroke="#fa718d" opacity=".76"/>
    </g>`
}

const rocket = `<g id="cc-rocket" stroke="#232441" stroke-linejoin="round" stroke-linecap="round" stroke-width="4">
  <path d="M-25-10Q-39-17-54 1Q-39 13-24 10" fill="#ff9351"/>
  <path d="M-24-5Q-31-7-43 1Q-31 6-24 6" fill="#fff699" stroke="none"/>
  <path d="M-23-9Q-27-26-35-29Q-19-37 4-17L8 19Q-15 39-36 31Q-25 23-24 10" fill="#ff895c"/>
  <path d="M-31-10L-18-13V14L-32 11Z" fill="#89b9cf"/>
  <path d="M-24-15Q10-36 48 0Q16 33-24 16Q-30 0-24-15Z" fill="#fff8d7"/>
  <path d="M-22 10Q4 20 33 6Q11 25-22 14Z" fill="#a2d6e5" stroke="none"/>
  <path d="M25-15Q37-10 48 0Q37 11 24 15Q14 1 25-15Z" fill="#ff855e"/>
  <circle cx="4" cy="-2" r="11.5" fill="#69def9"/><path d="M-1-4L5-9" stroke="#fff"/>
  <path d="M-29 1L-12 1" stroke="#fb8561" stroke-width="7"/>
  </g>`

const packageArt = `<g id="cc-box" stroke="#402d4c" stroke-width="4" stroke-linejoin="round">
  <path d="M-40-21L-7-40L40-28L41 23L5 42L-40 28Z" fill="#ffb36c"/>
  <path d="M5-8L40-28L41 23L5 42Z" fill="#de795b"/>
  <path d="M-40-21L-7-40L40-28L5-8Z" fill="#ffe5a5"/>
  <path d="M-26-16L7-36L21-32L-12-12V3L-26-1Z" fill="#fff6d9" stroke-width="2"/>
  <path d="M-31 13L-14 18M-31 20L-21 23" stroke="#8c5451" stroke-width="3"/>
  <path d="M13 0L31-10V6L13 16Z" fill="#fff6d9" stroke-width="2"/>
  </g>
  <g id="cc-mail" stroke="#302844" stroke-linejoin="round" stroke-width="5">
   <path d="M-5 16V45H8V16" fill="#fbb071"/>
   <path d="M-40 26V-7Q-41-29-21-29H20Q40-29 40-8V26Z" fill="#80e6f5"/>
   <path d="M-40 24V-8Q-39-29-21-29Q-4-29-3-9V24Z" fill="#457399"/>
   <path d="M-32-6H-12" stroke-width="8"/><path d="M13 4V-45H40V-28H13" fill="#ff8568"/>
  </g>`

export const artwork = `<defs>
  ${paint.map((inks, i) => `<radialGradient id="cc-fruit${i}" cx="30%" cy="21%" r="80%">
    <stop stop-color="${inks[0]}"/><stop offset=".67" stop-color="${inks[1]}"/><stop offset="1" stop-color="${inks[2]}"/></radialGradient>`).join('')}
  ${fruits.map((fruit, i) => `<g id="cc-i${i}" stroke="#27233f" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">
    ${fruit}${face(i)}<path d="M-32-11Q-30-18-25-20" stroke="#fff" stroke-width="5" fill="none" opacity=".7"/>
    </g>`).join('')}
  <g id="cc-i6" stroke="#b5fbff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">
    <path d="M-38-6L44-31L18 35L-2 11Z" fill="#6cb9e0"/>
    <path d="M-38-6L44-31L-2 11Z" fill="#fff9dc" stroke="#fff9dc"/>
    <path d="M-20 18L-37 29M-9 31L-18 38" stroke-width="5"/>
  </g>
  ${rocket}${packageArt}
  <path id="cc-twinkle" d="M0-8Q1-1 7 0Q1 1 0 8Q-1 1-7 0Q-1-1 0-8"/>
  <path id="cc-check" d="M-5 0L-1 4L6-4" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="3" fill="none"/>
  </defs>`

export function stamp(id: string, x: number, y: number, scale: number): string {
  return `<use href="#cc-${id}" transform="translate(${x} ${y}) scale(${scale})"/>`
}
