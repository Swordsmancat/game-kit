import type { State } from './core/game'

export const names = ['甲', '乙', '丙', '丁']

export function star() {
  return `<svg viewBox="0 0 32 32" class="dp-star" aria-hidden="true"><path d="M16 2 21 11 31 13 24 20 26 30 16 25 6 30 8 20 1 13 11 11Z" fill="#ffc64d" stroke="#6f361a" stroke-width="2" stroke-linejoin="round"/><path fill="#ffef9f" d="m16 6 .3 11L6 14l7-1.5Z"/></svg>`
}

function logs() {
  return `<svg viewBox="0 0 46 36" class="dp-logs" aria-hidden="true"><g transform="rotate(-16 23 18)" stroke="#4c2722" stroke-width="2">
    <path d="M12 13h24q10 4 3 12l-30 3q-10-7 3-15Z" fill="#b66436"/>
    <path d="M16 6h22q9 4 2 12l-23 1Z" fill="#db8b49"/>
    <path d="M16 10h20m-17 9 13 3" stroke="#ffcf79"/>
    <g fill="#ffd58a"><circle cx="9" cy="19" r="6"/><circle cx="16" cy="12" r="6"/><circle cx="18" cy="24" r="6"/></g>
    <path d="M10 20h-2m8-9v2m2 10v2" stroke="#a25c30"/>
    <path d="M25 6q6 8 3 21l5-1q3-12-3-20Z" fill="#d6372a"/></g></svg>`
}

function board(x: number, w: number, paint: string) {
  return `<g transform="translate(${x} 6)">
    <path fill="#2a151a" d="M0 9 8 1H${w-8}l8 8v35l-8 8H8l-8-8Z"/>
    <path fill="${paint}" stroke="#381c21" stroke-width="2" d="M0 8 8 0H${w-8}l8 8v31l-8 8H8l-8-8Z"/>
    <path fill="none" stroke="#f7ba63" stroke-width="1.3" opacity=".7" d="M5 11 11 5H${w-11}l6 6v25l-6 6H11l-6-6Z"/>
    ${[14,w-14].map(px=>`<path d="M${px} -6V6" stroke="#472022" stroke-width="6"/><path d="M${px} -6V6" stroke="#e49b53" stroke-width="3"/><circle cx="${px}" cy="6" r="3" fill="#ffd77e"/>`).join('')}
  </g>`
}

function bench(x: number) {
  return `<g transform="translate(${x} 0)" stroke-linejoin="round">
    <rect x="0" y="108" width="104" height="437" rx="8" fill="#2d1720"/>
    <rect x="0" y="104" width="104" height="420" rx="7" fill="url(#dp-wood)" stroke="#492322" stroke-width="3"/>
    <path d="M5 506V110h94v396" stroke="#efaa61" stroke-width="2" fill="none" opacity=".65"/>
    <path d="M11 112q-3 67 3 90t-2 72q-2 45 4 54T9 495M90 128q7 54 0 110t0 90q5 86-3 160M48 112v396" stroke="#6f3326" stroke-width="2" fill="none" opacity=".48"/>
    ${[0,1,2].map(i=>`<g transform="translate(0 ${i*137})">
      <path d="M2 118h100v14H2Z" fill="#5f2e28" stroke="#3f2322" stroke-width="2"/>
      <path d="M6 120h92" stroke="#f3ab61"/><circle cx="8" cy="125" r="2.5" fill="#e1a560"/><circle cx="96" cy="125" r="2.5" fill="#e1a560"/>
      <path fill="#402022" opacity=".72" d="M9 203q41-16 86 0l7 24q-50 17-100 0Z"/>
      <path fill="${i===2?'#d58a22':'#84352e'}" stroke="#492322" stroke-width="2" d="M10 198q40-13 84 0l7 20v9q-49 14-98 0v-9Z"/>
      <path fill="${i===2?'#ffd75d':'#b54e3c'}" stroke="${i===2?'#ffeb93':'#dc7c50'}" stroke-width="2" d="M11 198q40-12 82 0l6 20q-47 13-94 0Z"/>
      <path fill="none" stroke="${i===2?'#d28a28':'#78342e'}" stroke-width="2" stroke-dasharray="5 4" d="M12 215q39 12 80 0"/>
      </g>`).join('')}
    <path fill="#703328" stroke="#e4a45a" stroke-width="1.5" d="M10 511H94l5 5v17l-5 5H10l-5-5v-17Z"/>
    <path d="m14 524 4-4 4 4-4 4ZM82 524l4-4 4 4-4 4Z" fill="#f5bd67"/>
  </g>`
}

function lamp(x: number) {
  return `<g transform="translate(${x} 54)" stroke="#53201e" stroke-width="2">
    <path d="M0 0v64" stroke="#cf833c" stroke-width="3"/>
    <path d="m0 50-4 19h8Z" fill="#ec5333"/><ellipse cy="29" rx="15" ry="21" fill="#c34132"/>
    <ellipse cy="29" rx="9" ry="21" stroke="#ee7440" fill="#ef5831"/>
    <ellipse cy="29" rx="5" ry="19" fill="#ff8c47" stroke="none"/>
    <path d="M-8 8H8v5H-8Zm0 38H8v5H-8Z" fill="#eda447"/>
  </g>`
}

export function shop(s: State) {
  return `<svg class="dp-room" width="800" height="560" viewBox="0 0 800 560" aria-hidden="true">
    <defs>
      <linearGradient id="dp-wood" x2="1" y2="0"><stop stop-color="#8c472f"/><stop offset=".36" stop-color="#c6723f"/><stop offset=".8" stop-color="#a55835"/><stop offset="1" stop-color="#78382a"/></linearGradient>
      <linearGradient id="dp-sun" x2=".4" y2="1"><stop stop-color="#f6b760"/><stop offset=".55" stop-color="#a75139"/><stop offset="1" stop-color="#6c3228"/></linearGradient>
      <pattern id="dp-lattice" width="32" height="40" patternUnits="userSpaceOnUse"><path d="M0 0h32v40H0ZM0 20 16 0l16 20-16 20Z" stroke="#70332a" stroke-width="5" fill="none"/></pattern>
      <pattern id="dp-brick" width="90" height="52" patternUnits="userSpaceOnUse"><path d="M0 0h90M0 26h90M0 52h90M45 0v26M0 26v26m90-26v26" stroke="#3a2020" stroke-width="4"/><path d="M2 29h86M2 3h41m5 0h41" stroke="#cc7350" opacity=".42" stroke-width="2"/></pattern>
      <radialGradient id="dp-oven"><stop stop-color="#e98239"/><stop offset="1" stop-color="#66302b"/></radialGradient>
    </defs>
    <rect width="800" height="560" fill="#43232a"/>
    <rect y="55" width="460" height="460" fill="url(#dp-sun)"/>
    <rect y="55" width="460" height="460" fill="url(#dp-lattice)"/>
    <rect y="150" width="460" height="410" fill="#381b21" opacity=".51"/>
    <path fill="#54292a" d="M0 495h455v65H0Z"/>
    ${names.map((_,i)=>bench(10+112*i)).join('')}
    <path d="M0 47h456v42Q434 106 412 89q-23 17-46 0-23 17-46 0-23 17-46 0-23 17-46 0-23 17-46 0-23 17-46 0-23 17-46 0-23 17-46 0Q22 106 0 89Z" fill="#8f3028" stroke="#3b1a1c" stroke-width="3"/>
    <path stroke="#f4af5a" stroke-width="2" d="M0 85Q22 102 44 85q23 17 46 0t46 0 46 0 46 0 46 0 46 0 46 0 46 0Q434 102 456 85" fill="none"/>
    <path d="M12 72l6-6 6 6-6 6Zm418 0 6-6 6 6-6 6Z" fill="#f4bd6d"/>
    <rect x="460" y="56" width="340" height="280" fill="url(#dp-oven)"/>
    <rect x="460" y="56" width="340" height="280" fill="url(#dp-brick)"/>
    <path d="M460 280 495 247H765L800 280v65H460Z" fill="#4b2929" stroke="#351b20" stroke-width="4"/>
    <path d="M461 282h339v55H461Z" fill="url(#dp-brick)"/>
    <path d="M460 350h340v210H460Z" fill="#753a2d"/>
    ${[344,383,422].map(y=>`<g transform="translate(460 ${y})"><path d="M0 0h340v39H0Z" fill="url(#dp-wood)" stroke="#502424" stroke-width="2"/><path d="M2 3h336" stroke="#db8650" stroke-width="2"/><path d="M0 24q160-13 286 2t54 0M44 11q36-4 63 1M263 14h53" fill="none" stroke="#703022" stroke-width="2" opacity=".55"/></g>`).join('')}
    <path d="M460 459h340v101H460Z" fill="#492428"/><path d="M460 456h340" stroke="#e09a56" stroke-width="4"/>
    <rect x="453" y="45" width="12" height="515" fill="url(#dp-wood)" stroke="#3f1a20" stroke-width="3"/>
    ${lamp(483)}${lamp(780)}
    <path d="M0 0h800v54H0Z" fill="#5b2927"/><path d="M0 3h800M0 48h800" stroke="#985538" stroke-width="3"/>
    ${board(9,130,'#703729')}${board(148,169,'#793527')}${board(326,127,'#653227')}${board(468,324,'#33534a')}
  </svg>
  <div class="dp-meter dp-fuel">${logs()}柴<b>${s.wood}</b><span>捆</span></div>
  <div class="dp-meter dp-served">已招呼<b>${s.served}</b><span>/12</span></div>
  <div class="dp-meter dp-score">${star()}口碑<b>${s.stars}</b></div>
  <div class="dp-meter dp-goal"><strong>11人过关</strong><span>12人满10星得金字招牌</span></div>
  <div class="dp-tip">点黄垫上的排头客<span>装不下整份会变灰</span></div>
  ${names.map((name,i)=>`<div class="dp-plaque" style="left:${10+112*i}px">${name}凳</div>`).join('')}`
}
