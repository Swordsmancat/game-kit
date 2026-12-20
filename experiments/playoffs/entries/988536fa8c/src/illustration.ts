import type { Fork } from './core/game'

export const hero = `<g id="snCub" stroke="#153651" stroke-width="3" fill="url(#snFur)">
  <g class="sn-scarf">
    <path d="M-29 10Q-50-4-66 5T-94-1L-85 15-94 22Q-76 30-63 22T-26 27Z" fill="#fa643e"/>
    <path d="M-74 9L-70 25M-65 7L-61 21" stroke="#ffcf69" stroke-width="4"/>
  </g>
  <ellipse cx="-20" cy="40" rx="12" ry="10" transform="rotate(20 -20 40)" fill="#347290"/>
  <ellipse cx="24" cy="37" rx="13" ry="10" transform="rotate(-34 24 37)" fill="#347290"/>
  <circle r="49"/>
  <path d="M-41-26Q-56-34-48-53Q-42-41-23-44L-17-30M28-37Q47-41 47-55Q57-39 42-24" fill="#ffac55"/>
  <path d="M-45-46L-41-40M37-39L43-43" stroke="#ffe799" stroke-width="4"/>
  <path d="M-39-28Q-35-41-17-44L-22-51Q-9-53-5-47Q0-57 16-54L11-49Q26-49 34-35" fill="#fffefa"/>
  <path d="M-41 12Q-17 30 33 15L37 26Q-12 46-43 23Z" fill="#f5643d"/>
  <path d="M-33 19Q-5 32 29 22" fill="none" stroke="#ffbd59" stroke-width="4"/>
  <path d="M-29-9Q-24-31-8-26L2-22Q21-34 32-16Q45 8 22 17Q11 22-10 17Q-33 14-29-9Z" fill="#347799"/>
  <path d="M-24-10Q-19-24-6-20L3-17Q21-28 30-12Q20-17 12-10Q6-6-1-11Q-9-16-24-10" fill="#275875" stroke="none"/>
  <g class="sn-blink" fill="#152b43" stroke="none">
    <ellipse cx="-10" cy="-7" rx="5" ry="7"/><ellipse cx="20" cy="-9" rx="5" ry="7"/>
    <circle cx="-9" cy="-10" r="2" fill="white"/><circle cx="21" cy="-12" r="2" fill="white"/>
  </g>
  <path d="M-4 3Q4 6 14 1Q10 18-4 3Z" fill="#ff967f" stroke-width="2.4"/>
  <path d="M3 5L7 10 9 4" fill="white" stroke="none"/>
  <path d="M-23 2L-16 1M23-1L29-2" stroke="#ffab93" stroke-width="4"/>
  <path d="M-32 13Q-45 5-51 15Q-57 24-45 25Q-36 35-27 23M35 10Q39 2 49 4Q57 10 49 17Q46 26 34 23"/>
  <path d="M-48 18L-45 20M45 12L48 10M-38-13L-36-17M-18 38L-11 40" stroke="#8fbfd9" stroke-width="3.5"/>
</g>`

export function heap(x: number, y: number, scale = 1): string {
  return `<g transform="translate(${x} ${y})scale(${scale})">
    <ellipse cy="4" rx="20" ry="5" fill="#4f8aaf"/>
    <path d="M-20 0Q-19-11-12-10Q-7-23 4-18Q12-17 13-8Q20-8 21 1Q3 8-20 0Z" stroke="#35648a" stroke-width="2.7" fill="#fffefa"/>
    <path d="M-12-2Q-6 0 0-6Q7 0 14-2" fill="none" stroke="#b0e1f1" stroke-width="3"/>
  </g>`
}

function crag(x: number, side: number): string {
  return `<g transform="translate(${x} 309) scale(${side} 1)">
    <path d="M-1 5L-43 14-33-63-19-80H-4Z" fill="#3c5572" stroke="#1c3956" stroke-width="4"/>
    <path d="M-8 0L-19-19-12-35-26-40-19-64-7-72ZM-40 6L-30-30-24-11-27 9Z" fill="#718ea1"/>
    <path d="M-30-47L-18-42-24-31M-16-22L-7-14" stroke="#253e59" stroke-width="3" fill="none"/>
    <path d="M0-86V6" stroke="#ff8a57" stroke-width="5"/>
    <path d="M0-82V5" stroke="#fff2bd" stroke-dasharray="8 14" stroke-width="5"/>
    <path d="M-48 10Q-40-5-31 0Q-21-8-12 2L2 2Q-18 15-48 10" fill="#effaff"/>
  </g>`
}

export function obstacle(f: Fork, unit: number): string {
  const span = f.width * unit
  const left = 586 - span / 2
  const right = left + span
  const gap = f.obstacle === 'gap'
  const ticks = Array.from({length: f.width + 1}, (_, i) => `M${left + unit * i} 349v${i % 5 ? 7 : 11}`).join('')
  const rift = `<g transform="translate(${left} 0)scale(${span / 100} 1)">
    <path d="M-26 237L15 250 27 271 60 273 86 258 124 255 114 274 99 284 100 326 109 336 97 382 124 409 119 439 98 460 0 463-4 424 2 408-12 384 7 359 0 325 0 288 6 270Z" fill="url(#snDeep)"/>
    <path d="M-26 237L15 250 27 271 60 273 86 258 124 255 114 274 103 261 88 312 81 285 74 300 69 285 42 303 38 331 31 287 27 296 23 277 12 294 6 270Z" fill="#4486ad"/>
    <path d="M-22 238L14 246 33 264 57 266 82 255 128 247 124 258 88 264 61 280 24 274 13 256Z" fill="#e6fcff"/>
    <path d="M0 326L17 350 13 393 24 399 7 454H0L-7 424 1 407-14 382 5 353ZM100 326L89 353 95 390 88 407 103 452 124 439 124 409 97 382 109 336Z" fill="#559ac2"/>
    <path d="M5 325L-8 310-19 273 2 295ZM98 326L114 312 125 283 99 296Z" fill="#d7faff"/>
    <path d="M0 283V326M100 283V326" stroke="#ff8a57" stroke-width="6" vector-effect="non-scaling-stroke"/>
    <path d="M0 283V326M100 283V326" stroke="#fff2bd" stroke-dasharray="8 11" stroke-width="6" vector-effect="non-scaling-stroke"/>
    <path d="M30 377L34 407M69 395L61 424M74 384L72 392" stroke="#75c6e1" stroke-width="3"/>
  </g>`
  const door = `<ellipse cx="586" cy="316" rx="${span / 2 + 51}" ry="20" fill="#355a82" opacity=".47"/>
    <path d="M${left - 5} 305V210H${right}V305Z" fill="#305575" opacity=".4"/>
    <path d="M${left} 302L579 256H607L${right} 302Z" fill="#c8eef4"/>
    ${crag(left, 1)}${crag(right, -1)}
    <path d="M${left - 40} 235L${left - 47} 204 542 192 633 190 ${right + 41} 205 ${right + 35} 234 613 227 560 230Z" fill="#577089" stroke="#1c3956" stroke-width="4"/>
    <path d="M${left - 49} 208Q${left - 56} 191 534 186Q562 174 592 181Q634 170 ${right + 38} 191Q${right + 57} 198 ${right + 42} 210L${right + 35} 207Q${right + 21} 225 ${right + 19} 208L600 202Q572 217 545 204Z" fill="#fff9e9" stroke="#35648a" stroke-width="3"/>
    <path d="M563 210L575 219 570 229M622 207L610 215 618 220" stroke="#304c66" stroke-width="3" fill="none"/>`
  return `${gap ? rift : door}
    <g fill="none" stroke="#183752" stroke-width="5"><path d="M${left} 350H${right}${ticks}"/></g>
    <path d="M${left} 350H${right}${ticks}" fill="none" stroke="#ffecb7" stroke-width="2.5"/>
    <g transform="translate(586 143)">
      <path d="M-87-24L85-26 102-2 90 26-88 26-99 2Z" fill="#152d46" stroke="#fff6dc" stroke-width="3"/>
      <text text-anchor="middle" y="8" font-size="22" fill="#fff9eb">${gap ? '冰缝' : '石门'}<tspan dx="10" fill="#ffb888">${gap ? '至少' : '至多'} ${f.width} 格</tspan></text>
      <path d="M-10 25L0 35 10 25" fill="#fff6dc"/>
    </g>`
}
