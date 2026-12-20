import type { State } from './core/game'

const pines = [
  [16, 273, 0.92], [76, 251, 0.65], [115, 218, 0.44], [172, 163, 0.26],
  [162, 178, 0.38], [134, 219, 0.49], [100, 234, 0.37], [792, 266, 0.93],
  [721, 244, 0.61], [677, 228, 0.57], [647, 178, 0.36], [629, 153, 0.24],
  [26, 310, 1.27], [91, 291, 0.73], [61, 337, 1.04], [690, 287, 0.74],
  [748, 308, 1.06], [783, 324, 1.25], [5, 395, 1.78], [60, 412, 1.13],
  [759, 374, 1.33], [803, 435, 2.23], [733, 403, 0.86], [2, 479, 1.8], [788, 510, 1.68],
]

function boundary(side: number) {
  return `<g transform="translate(${side === 1 ? 0 : 800} 0) scale(${side} 1)">
    <path fill="#7cb7d2" d="M0 410L42 359L102 307L139 214L203 64H273L100 480H0Z"/>
    <path fill="#f6ffff" d="M15 480Q47 416 62 392L53 399L99 314L133 220L189 105L207 64H232L75 480Z"/>
    <path fill="#b0d5ea" d="M43 447L75 355L77 375L128 254L82 398Z"/>
    ${[91, 157, 244, 333, 441].map((y, i) => `<g transform="translate(${207 - (y - 64) * .388} ${y}) rotate(-8) scale(${.6 + i * .13})">
      <ellipse rx="11" ry="4" fill="#8bb3cc"/>
      <path d="M-3 0L-4 -37L4 -37L3 0Z" stroke="#713c38" stroke-width="1.7" fill="#e59761"/>
      <path fill="#fff9eb" d="M-3 -26L3 -21V-14L-3 -19Z"/>
      <path fill="#e83c37" stroke="#8f2836" stroke-width="1.7" d="M-3 -35L-33 -42L-24 -32L-30 -25L-3 -21Z"/>
      <path fill="#ffe0a5" d="M-9 -36L-14 -37L-14 -23L-9 -22Z"/>
      <ellipse cy="-37" rx="6" ry="3.3" fill="#f5ffff"/>
    </g>`).join('')}
  </g>`
}

const flakes = Array.from({ length: 47 }, (_, i) => {
  const x = ((i * 43) % 151) + (i % 2 ? 646 : 0)
  const y = 69 + (i * 83) % 379
  return `<circle class="fl-flake" style="animation-delay:-${i % 11 * .4}s" cx="${x}" cy="${y}" r="${1 + (i % 5) * .36}"/>`
}).join('')

export const scenery = `
  <path fill="url(#fl-sky)" d="M0 50H800V316H0Z"/>
  <path fill="#aef9d0" opacity=".4" d="M0 124Q40 71 184 70L132 83Q75 80 0 150M688 64Q753 73 800 112V102L770 78L792 85L747 62Z"/>
  <circle fill="#ffe8aa" opacity=".23" cx="722" cy="108" r="35"/>
  <circle fill="#fff4d5" cx="722" cy="108" r="24"/>
  <path fill="#a9cee5" d="M0 181L99 117L127 129L165 92L219 153L557 184L654 105L675 121L724 158L793 112L800 136V272H0Z"/>
  <path fill="#718fb2" d="M0 154L105 115L87 145L153 110L142 153L614 191L654 105L664 136L685 152L672 129L757 152L800 120V260H0Z"/>
  <path fill="#35608b" d="M0 155L56 98L128 183L164 155L210 229H599L682 162L705 176L764 119L800 150V351H0Z"/>
  <path fill="#5085aa" d="M0 155L56 98L27 156L49 142L32 180L90 163L120 189L164 155L135 210L79 235H0ZM712 181L764 119L748 172L770 161L800 191V234L654 221L682 162L692 187Z"/>
  <path fill="#fff3df" d="M0 150L56 98L98 151L74 139L62 122L57 142L51 119L34 141L36 131ZM112 141L165 92L190 130L166 112L165 121L158 108L143 132L145 118ZM616 137L654 105L693 139L657 120L654 130L649 119L625 139ZM705 180L764 119L800 150V159L777 145L768 136L758 153L758 140L745 160L746 149Z"/>
  <path fill="#689cbf" d="M0 243L195 178L583 148L800 228V485H0Z"/>
  ${pines.map(([x, y, scale]) => `<use href="#fl-tree" transform="translate(${x} ${y}) scale(${scale})"/>`).join('')}
  ${boundary(1)}${boundary(-1)}
  <path fill="url(#fl-ice)" d="M215 64H585L748 480H52Z"/>
  <g fill="none" stroke-linecap="round">
    <path stroke="#f7ffff" stroke-width="4" d="M214 65L55 480M586 65L745 480"/>
    <path stroke="#76b7d4" stroke-width="3" opacity=".54" stroke-dasharray="10 8" d="M339 64L285 480M461 64L515 480"/>
    <path stroke="#fff" stroke-width="3" opacity=".68" d="M133 345L115 398M668 346L683 394M294 400L288 453M503 414L510 463M168 230L157 256M631 230L639 256M196 202L162 291"/>
  </g>
  <g fill="#fff">${flakes}</g>
  <use href="#fl-glint" x="33" y="97"/><use href="#fl-glint" x="122" y="88"/>
  <use href="#fl-glint" x="690" y="81"/><use href="#fl-glint" x="773" y="106"/>`

const face = `
  <g class="fl-horns" fill="#f6a351" stroke="#253a55" stroke-width="3" stroke-linejoin="round">
    <path d="M-18 -29Q-37 -35 -30 -50Q-26 -40 -12 -39Z"/>
    <path d="M18 -29Q37 -35 30 -50Q26 -40 12 -39Z"/>
  </g>
  <path fill="url(#fl-fur)" stroke="#244c6c" stroke-width="3.5" stroke-linejoin="round" d="M-40 6Q-45 -3 -38 -13Q-38 -27 -22 -34Q-15 -43 -7 -40L0 -46L5 -41Q23 -41 29 -29Q41 -24 39 -11Q46 0 40 6Q41 19 32 24Q27 35 16 35Q8 43 -1 39Q-14 42 -21 34Q-32 35 -35 23Q-44 19 -40 6Z"/>
  <path fill="#bcdfeb" d="M-27 -14Q-25 -21 -16 -25L-14 -19L1 -28L6 -20L14 -24Q24 -19 28 -11L14 -18L6 -14L0 -20L-15 -14L-17 -19Z"/>
  <g fill="#172e49">
    <ellipse cx="-15" cy="-5" rx="5.2" ry="7.5"/><ellipse cx="15" cy="-5" rx="5.2" ry="7.5"/>
    <path d="M-10 5Q-2 9 10 5Q9 18 0 18Q-9 18 -10 5Z"/>
  </g>
  <g fill="white"><circle cx="-16" cy="-8" r="2.1"/><circle cx="14" cy="-8" r="2.1"/>
    <path d="M-7 6L-4 12L-2 7M7 6L4 12L2 7"/></g>
  <path d="M-5 14Q0 10 5 14Q0 20 -5 14" fill="#ff805e"/>
  <g fill="#fd947c"><ellipse cx="-24" cy="5" rx="6" ry="3.6"/><ellipse cx="24" cy="5" rx="6" ry="3.6"/></g>
  <path fill="#f6feff" stroke="#244c6c" stroke-width="3" d="M-32 9Q-33 17 -44 15Q-53 12 -49 5Q-54 -2 -47 -3Q-46 -11 -40 -6Q-35 -4 -34 1M32 9Q33 17 44 15Q53 12 49 5Q54 -2 47 -3Q46 -11 40 -6Q35 -4 34 1"/>
  ${[-1, 1].map(side => `<g transform="scale(${side} 1) rotate(21 20 32)">
    <ellipse cx="20" cy="32" rx="11" ry="14" fill="#d3f2ff" stroke="#274969" stroke-width="3"/>
    <ellipse cx="20" cy="36" rx="6.5" ry="6" fill="#5479a1"/>
    <g fill="#5479a1"><circle cx="15" cy="28" r="2.2"/><circle cx="20" cy="25" r="2.2"/><circle cx="25" cy="27" r="2.2"/></g>
  </g>`).join('')}`

function chips() {
  return Array.from({ length: 13 }, (_, i) => `<g transform="rotate(${i * 28})">
    <path class="fl-chip" style="--burst:${56 + i % 4 * 11}px" d="M-5 0L-2 -18L1 -13L4 -20L4 0Z" fill="${i % 2 ? '#e78b38' : '#cc5930'}" stroke="#793734" stroke-width="1.5"/>
  </g>`).join('')
}

export function monster(state: State) {
  const { lane, size, last } = state
  const x = 400 + (lane - 1) * 216
  const dx = last ? (last.from - lane) * 216 : 0
  const scale = .51 + size * .08
  const oldScale = .51 + (last?.before ?? size) * .08
  const rolling = last ? `fl-roll${last.terrain === 'cave' ? ' fl-duck' : ''}` : ''
  return `<g transform="translate(${x} 429)">
    <path fill="#95c6df" opacity=".58" d="M-22 35Q-56 46 -65 95H0L-4 35M17 38Q-5 58 1 90H51L33 35Z"/>
    ${last?.across ? `<g transform="scale(${Math.sign(dx)} 1)">
      <path class="fl-spray" fill="none" stroke="#fff" stroke-width="16" stroke-linecap="round" d="M428 8Q180 78 0 3"/>
      <path class="fl-spray" fill="none" stroke="#66accd" stroke-width="4" d="M416 22Q180 86 0 12"/>
    </g>` : ''}
    <g class="${rolling}" style="--dx:${dx}px;--spin:${dx < 0 ? -360 : 360}deg;--ratio:${oldScale / scale}">
      <ellipse cy="36" rx="${scale * 57}" ry="10" fill="#72acc7"/>
      <ellipse cy="36" rx="${scale * 39}" ry="6" fill="#4e849e"/>
      <g transform="translate(0 ${37 - 41 * scale}) scale(${scale})">
        <g class="fl-tumble"><g class="fl-breathe">${face}</g></g>
      </g>
    </g>
    ${last?.terrain === 'wall' ? chips() : ''}
    ${last ? Array.from({ length: 12 }, (_, i) => `<g transform="translate(0 30) rotate(${i * 16 + 90})">
      <circle class="fl-puff" r="${3 + i % 4 * 2}" fill="#fff" style="--burst:${54 + i % 5 * 10}px"/>
    </g>`).join('') : ''}
    ${last?.scarf ? `<g transform="translate(${lane === 2 ? -55 : 55} -5)"><g class="fl-pickup"><use href="#fl-scarf"/></g></g>` : ''}
  </g>`
}
