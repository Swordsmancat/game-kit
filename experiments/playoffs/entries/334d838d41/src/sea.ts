import { artwork, wash } from './illustrations'

function reef(left: number, bottom: number, scale: number, color: string, edge: string): string {
  return `<g transform="translate(${left} ${bottom}) scale(${scale} ${Math.abs(scale)})">
    <path d="M0 0Q27-22 3-52T6-115M13-35Q32-31 41-66Q68-66 67-88M-2-68Q-27-61-32-93M-22-75Q-42-70-49-81M7-98Q24-95 29-111M43-66L39-94" fill="none" stroke="${color}" stroke-width="12"/>
    <path d="M-3-61Q-14-81 2-109M15-39Q33-43 35-61M48-69Q60-73 63-85M-32-88L-30-84" stroke="${edge}" stroke-width="3" fill="none"/>
    <path d="M-27 2Q-26-67-68-54Q-51-43-27 2M-23 2Q-74-20-68-39Q-31-34-23 2M34-3Q38-46 81-53Q71-22 34-3M24 0Q23-31 30-39Q42-19 24 0" fill="${color}"/>
  </g>`
}

function grass(x: number, y: number, size: number): string {
  return `<g transform="translate(${x} ${y}) scale(${size})">
    ${[-42, -23, -7, 11, 29, 49].map((a, i) => `<g transform="rotate(${a}) scale(${i % 2 ? 0.78 : 1})">
      <path d="M0 0C-38-62 11-99-12-148C31-121-2-63 10-48Q12-28 0 0" fill="${i % 2 ? '#126672' : '#1c8989'}"/>
      <path d="M-3-15C-11-68 5-96-8-134" fill="none" stroke="#61c2ac" opacity=".5" stroke-width="3"/>
    </g>`).join('')}
  </g>`
}

function bubbles(x: number, y: number, size: number): string {
  return `<g transform="translate(${x} ${y}) scale(${size})"><g class="pc-bubbles">
    <use href="#pc-bubble"/><use href="#pc-bubble" transform="translate(-14 -25) scale(.45)"/>
    <use href="#pc-bubble" transform="translate(12 -48) scale(.75)"/>
    <circle cx="4" cy="-65" r="2.7" fill="#c1fff5"/>
  </g></g>`
}

const seaPaint = `${wash('ocean', '073c54 156a80 18798b 104968 082c48 051e35')}
  ${wash('floor', '457e8a 16495c 0a3247 07273a')}
  ${wash('stone', '68b1a7 427e86 235069 203755')}
  ${wash('mint', 'bcfff3 5de2cc 39cbbb')}
  ${wash('honey', 'fffcca ffe995 ffc562')}
  <radialGradient id="pc-light"><stop stop-color="#b9f8e9" stop-opacity=".4"/><stop offset="1" stop-color="#7ee8d0" stop-opacity="0"/></radialGradient>
  <radialGradient id="pc-sun"><stop stop-color="#ffd769" stop-opacity=".75"/><stop offset="1" stop-color="#ffcc54" stop-opacity="0"/></radialGradient>
  <linearGradient id="pc-fade" x2="0" y2="1"><stop stop-color="#041d33" stop-opacity=".92"/><stop offset="1" stop-color="#041d33" stop-opacity="0"/></linearGradient>
  <g id="pc-bubble"><circle r="10" fill="#b8f4ff" fill-opacity=".07" stroke="#87e1db" stroke-width="1.4"/><path d="M-7 0Q-7-6-1-7" fill="none" stroke="#e1fffb" stroke-width="2"/><circle cx="6" cy="4" r="1.3" fill="#bcffff"/></g>
  <path id="pc-fish" d="M-28 1Q-11-9-6-5L1-11L5-7Q20-10 28 1Q16 8 1 7L-3 11L-7 6Q-14 5-16 3L-29 7L-24 1L-29-6Z"/>
  <g id="pc-rock">
    <path d="M-93 26Q-106 3-69-12L-36-20Q-14-34 18-25L45-21Q69-23 91 3L84 26L54 42L2 47L-47 41Z" fill="url(#pc-stone)" stroke="#12374f" stroke-width="4"/>
    <path d="M-91 12L-67-9L-36-17L-13-23Q10-26 33-20L61-16L77-5L39 0L23 11L-11 7L-48 17Z" fill="#6fb6a3" opacity=".6"/>
    <path d="M-92 10L-67-10L-48-14M53-17L64-14L78-6M-57 20L-39 15M32 9L50 4" stroke="#99d4b6" fill="none" stroke-width="3" opacity=".65"/>
    <path d="M-66 13L-51 23L-52 35M53 7L44 16L46 25L30 37" fill="none" stroke="#285570" stroke-width="3"/>
  </g>`

const distance = `<rect width="800" height="560" fill="url(#pc-ocean)"/>
  <ellipse cx="389" cy="77" rx="502" ry="317" fill="url(#pc-light)"/>
  <g fill="#adfff0" opacity=".1">
    <path d="M134 0H207L46 320H-44ZM238 0H264L132 351H64ZM304 0H426L330 428H98ZM493 0H529L491 377H434ZM610 0H718L705 419H529Z"/>
    <path d="M0 98Q78 121 136 93T301 96T511 85T746 94L800 84Q713 99 664 110Q582 89 476 108T297 104Q217 86 140 102T0 98"/>
  </g>
  <g fill="#07516b" opacity=".53">
    <use href="#pc-fish" transform="translate(533 139) scale(.63)"/><use href="#pc-fish" transform="translate(569 126) scale(.34)"/>
    <use href="#pc-fish" transform="translate(590 154) scale(.55)"/><use href="#pc-fish" transform="translate(620 143) scale(.33)"/>
    <use href="#pc-fish" transform="translate(138 165) scale(-.42 .42)"/><use href="#pc-fish" transform="translate(110 179) scale(-.28 .28)"/>
  </g>
  <path fill="#13556c" d="M0 177Q56 189 98 235L146 259L179 255Q255 306 426 259T638 242L678 203L695 204L735 174L800 167V411H0Z"/>
  ${reef(205, 278, .68, '#175a70', '#267588')}${reef(626, 271, -.76, '#18586e', '#367c88')}
  <path fill="#103e59" d="M0 254Q69 241 104 283Q172 322 318 294Q388 279 577 286Q746 273 800 218V438H0Z"/>
  ${grass(17, 309, 1.12)}${grass(778, 314, .98)}${reef(22, 344, .89, '#dc747b', '#ffb595')}${reef(783, 342, -.8, '#cf667c', '#ffad95')}
  ${bubbles(41, 184, .8)}${bubbles(747, 192, 1)}${bubbles(324, 181, .58)}${bubbles(469, 211, .43)}
  <path fill="url(#pc-floor)" d="M0 338Q88 312 212 335T459 328Q635 314 800 331V560H0Z"/>
  ${[100, 250, 400, 550, 700].map((x, i) => `<use href="#pc-rock" transform="translate(${x} 350) rotate(${[3, -4, 1, 4, -2][i]})"/>`).join('')}
  <path d="M0 425Q146 395 276 415T482 419Q731 408 800 426V560H0Z" fill="#062739" opacity=".65"/>
  ${grass(7, 531, .68)}${grass(810, 522, .71)}${reef(17, 551, .81, '#784878', '#bf7096')}${reef(767, 551, -.9, '#934b76', '#ec838d')}
  <path fill="#041e31" d="M0 493Q59 477 97 542L218 560H0ZM800 470Q775 472 765 503Q717 489 688 551L595 560H800Z"/>
  <rect width="800" height="120" fill="url(#pc-fade)"/>`

export const sea = `<defs>${artwork}${seaPaint}</defs>${distance}`
