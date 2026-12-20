import { maskDefs } from './faces'

const stars = Array.from({ length: 48 }, (_, i) => {
  const x = 55 + (i * 157) % 690
  const y = 78 + (i * i * 31 + i * 71) % 194
  const scale = [0.25, 0.45, 0.18, 0.7, 0.17][i % 5]
  return `<use href="#mt-star" transform="translate(${x} ${y}) scale(${scale})" opacity="${i % 2 ? 0.42 : 0.88}"/>`
}).join('')

const definitions = `<defs>
  ${maskDefs}
  <linearGradient id="mt-sky" x2="0" y2="1">
    <stop stop-color="#171732"/><stop offset=".48" stop-color="#38406a"/><stop offset="1" stop-color="#c16a8a"/>
  </linearGradient>
  <radialGradient id="mt-halo"><stop offset=".35" stop-color="#ffc675" stop-opacity=".72"/><stop offset="1" stop-color="#ffcb81" stop-opacity="0"/></radialGradient>
  <linearGradient id="mt-moon" x2=".3" y2="1"><stop stop-color="#fff8cc"/><stop offset=".7" stop-color="#ffce82"/><stop offset="1" stop-color="#ed9361"/></linearGradient>
  <linearGradient id="mt-silk" x2=".3" y2="1"><stop stop-color="#dd4560"/><stop offset=".45" stop-color="#a92450"/><stop offset="1" stop-color="#520f39"/></linearGradient>
  <linearGradient id="mt-board" x2="0" y2="1"><stop stop-color="#f6a064"/><stop offset=".22" stop-color="#af4c42"/><stop offset="1" stop-color="#542336"/></linearGradient>
  <linearGradient id="mt-paper" x2=".14" y2="1"><stop stop-color="#fff7d6"/><stop offset=".72" stop-color="#ffe4b0"/><stop offset="1" stop-color="#f8bd79"/></linearGradient>
  <linearGradient id="mt-brass" x2=".2" y2="1"><stop stop-color="#ffedaa"/><stop offset=".53" stop-color="#f8ac48"/><stop offset="1" stop-color="#a35135"/></linearGradient>
  <path id="mt-star" d="M0-9Q1-1 7 0Q1 1 0 9Q-1 1-7 0Q-1-1 0-9Z" fill="#fff0b1"/>
  <g id="mt-cloud" fill="none" stroke-linecap="round" stroke-width="3">
    <path d="M-3 9H74Q95 7 86-4Q77-15 71-5Q69 1 76 0M44 3H11Q-3 2 2-8Q6-15 16-11C17-28 43-30 49-16Q66-22 71-11"/>
    <path d="M101 9H139M23 15H119M64 3H100M12-4H38Q48-4 43-12Q39-18 34-12"/>
  </g>
  <g id="mt-pine" fill="#302441"><path d="M1 4L-1-37L-12-51L-2-44L0-86L5-45L19-65L5-35L6 0Z"/>
    <path d="M0-94Q-1-81-21-72L-4-72Q-10-61-31-55L-7-54Q-14-43-34-39L-14-34L-6-37L-29-21L-2-27L26-20L15-33L38-31Q14-43 10-53L28-49L8-69L21-66Z"/></g>
  <g id="mt-rose" stroke="#5a1d3d" stroke-width="2.6" stroke-linejoin="round">
    <path fill="#59c6ac" d="M-3 3Q-17 0-21 6Q-17 14-6 14L-3 22L4 13Q15 16 21 2Q9 1 5 5Z"/>
    <path fill="#df3156" d="M-11 8Q-23-5-12-10Q-9-20 1-16Q11-19 14-8Q22-2 12 9Q0 19-11 8Z"/>
    <path fill="#ff7c86" d="M-11-10Q0-15 7-9L3-3L-4-6L-1 2Q10 1 14-8Q18 8 0 10Q-13 5-11-10Z"/>
    <path d="M-6-8Q-1-11 2-8" stroke="#ffe1ae" fill="none" stroke-width="2"/>
  </g>
  <g id="mt-drape">
    <path fill="#260f30" opacity=".55" d="M0 17H195Q166 83 111 95Q125 170 45 218L77 328L0 329Z"/>
    <path fill="url(#mt-silk)" d="M0 0H153Q140 119 101 165Q73 199 41 210Q68 237 83 343H0Z"/>
    <path fill="#6d123d" d="M7 2H58Q59 141 14 203Q33 254 25 343H1ZM74 0H107Q104 115 31 192Q81 97 74 0Z"/>
    <path fill="#f15b69" opacity=".62" d="M42 25L27 170Q57 116 42 25M93 75Q87 124 57 159Q77 122 93 75M34 222Q64 283 52 341H45Q50 300 34 222"/>
    <path d="M145 23Q125 175 34 204Q72 245 80 340" fill="none" stroke="#f1af63" stroke-width="5"/>
    <path d="M137 23Q118 168 23 198M31 211Q60 252 70 339" fill="none" stroke="#ff8581" stroke-width="2.5"/>
    <path d="M0 196Q18 207 46 198L49 213Q29 224 0 212Z" fill="url(#mt-brass)" stroke="#6b2638" stroke-width="3"/>
    <path d="M42 204Q65 207 65 239M65 237L57 272Q66 280 76 272L66 238" stroke="#ffce71" stroke-width="4" fill="#cf543e"/>
    <circle cx="65" cy="238" r="7" fill="#ffe195" stroke="#8a3933" stroke-width="3"/>
    <path fill="url(#mt-silk)" stroke="#441330" stroke-width="4" d="M0-5H402V28Q301 100 185 57Q66 133 0 70Z"/>
    <path fill="#73173e" d="M0 40Q53 95 188 26Q301 70 400 5V23Q293 94 185 50Q74 121 0 60Z"/>
    <path d="M0 71Q65 135 186 57Q302 99 402 28" fill="none" stroke="#ffbc67" stroke-width="5"/>
    <path d="M0 56Q52 117 183 43M32 97V124M108 92V135M87 97V112" fill="none" stroke="#ffce77" stroke-width="2.2"/>
    <use href="#mt-star" transform="translate(108 140) scale(1.55)"/><use href="#mt-star" x="87" y="116"/>
  </g>
</defs>`

const landscape = `
  <rect width="800" height="357" fill="url(#mt-sky)"/>
  <circle cx="555" cy="215" r="216" fill="url(#mt-halo)"/>
  <circle cx="555" cy="215" r="127" fill="url(#mt-moon)" stroke="#ffdfa0" stroke-width="4"/>
  <circle cx="555" cy="215" r="136" fill="none" stroke="#ffdfa6" opacity=".51" stroke-width="2"/>
  <g fill="#dc945c" opacity=".22"><circle cx="475" cy="153" r="18"/><circle cx="499" cy="130" r="6"/><circle cx="631" cy="220" r="23"/><circle cx="657" cy="195" r="9"/></g>
  <g class="mt-sparkles">${stars}</g>
  <g stroke="#ffcf93" opacity=".52"><use href="#mt-cloud" x="85" y="211"/><use href="#mt-cloud" transform="translate(695 164) scale(-.76 .76)"/><use href="#mt-cloud" transform="translate(325 126) scale(.7)"/></g>
  <path fill="#916181" d="M0 216L89 247L156 190L224 252L310 214L363 262L436 229L483 272L527 246L585 283L659 219L800 267V346H0Z"/>
  <path fill="#553962" d="M0 254L105 235L195 266L233 231L303 272L385 231L473 292L541 259L587 266L700 218L800 249V341H0Z"/>
  <path fill="#453052" d="M0 276Q97 253 180 299Q294 233 405 293Q528 253 626 289Q725 242 800 264V327H0Z"/>
  <path fill="#312440" d="M0 312L93 277L181 302Q287 272 330 308Q450 279 589 307L711 266L800 299V345H0Z"/>
  <use href="#mt-pine" transform="translate(104 304) scale(1.35)"/><use href="#mt-pine" transform="translate(147 310) scale(.81)"/>
  <use href="#mt-pine" transform="translate(660 313) scale(.8)"/><use href="#mt-pine" transform="translate(713 313) scale(1.36)"/>
  <path d="M175 70L15 333H410L296 70Z" fill="#ffe3af" opacity=".14"/>
  <ellipse cx="228" cy="296" rx="192" ry="183" fill="url(#mt-halo)" opacity=".55"/>
  <rect x="0" y="310" width="800" height="45" fill="url(#mt-board)"/>
  <path stroke="#722839" stroke-width="3.2" opacity=".7" d="M0 321H800M0 338H800M101 310L68 354M180 310L153 354M308 310L294 354M397 310V354M495 310L509 354M614 310L638 354M729 310L757 354"/>
  <ellipse cx="235" cy="325" rx="104" ry="12" fill="#f5af6b" opacity=".7"/>
  <use href="#mt-drape"/><use href="#mt-drape" transform="translate(800 0) scale(-1 1)"/>
`

const footlights = Array.from({ length: 16 }, (_, i) => {
  const x = 20 + i * 51
  return `<circle cx="${x}" cy="404" r="26" fill="url(#mt-halo)"/><circle cx="${x}" cy="404" r="5" fill="#ffffcf"/>`
}).join('')

const wings = `<path d="M0 423Q73 412 168 475L154 560H0Z" fill="#491e3c"/>
  <path d="M-5 445Q40 446 53 493Q95 446 148 511L167 574H0Z" fill="#1c1228"/>
  <path fill="#22605f" stroke="#181931" stroke-width="3" d="M-5 540Q32 511 5 473Q45 478 48 524L71 451Q90 498 65 529Q84 494 125 486Q123 518 84 534Q125 515 163 541L132 569H0Z"/>
  <path stroke="#7abaa1" stroke-width="2" fill="none" d="M68 476L52 542M20 493L45 540M107 502L65 541M91 544L132 540"/>
  <use href="#mt-rose" transform="translate(37 527) rotate(-28) scale(1.64)"/>
  <use href="#mt-rose" transform="translate(88 502) rotate(16) scale(1.22)"/>
  <use href="#mt-rose" transform="translate(97 553) rotate(27) scale(1.85)"/>
  <use href="#mt-star" x="34" y="446"/><use href="#mt-star" x="123" y="463"/>
`

export const stage = `${definitions}${landscape}
  <path d="M0 354H800V560H0Z" fill="#291632"/>
  <path fill="#482038" d="M0 353H800V394H0Z"/>
  <path d="M0 352H800M0 395H800" stroke="url(#mt-brass)" stroke-width="5"/>
  ${footlights}${wings}<g transform="translate(800 0) scale(-1 1)">${wings}</g>`
