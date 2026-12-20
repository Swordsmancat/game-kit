import type { State, Cue, Mask } from './core/game'
import { actors } from './actors'
import { mask } from './faces'
import { stage } from './stage'

const names = { lamb: '羊', wolf: '狼', owl: '鸮' }
const full = { lamb: '小羊', wolf: '灰狼', owl: '猫头鹰' }
const deck = ['lamb', 'wolf', 'owl'] as const

const style = `<style>
.playfield .mt-show {position:absolute;inset:0;overflow:hidden;background:var(--bg);isolation:isolate}
.playfield .mt-show svg {display:block;overflow:visible}
.playfield .mt-show text {font-family:system-ui,"Microsoft YaHei",sans-serif;font-weight:800;text-anchor:middle;user-select:none}
.playfield .mt-show .mt-ink {paint-order:stroke;stroke:#30182f;stroke-width:6;stroke-linejoin:round;fill:var(--ink)}
.playfield .mt-show .mt-hand {position:absolute;top:407px;width:166px;height:143px;transform:rotate(var(--lean));transition:transform .17s ease;touch-action:manipulation;outline-offset:3px;border-radius:20px}
.playfield .mt-show .mt-hand:enabled:hover,.playfield .mt-show .mt-hand:focus-visible {transform:translateY(-7px) rotate(0);z-index:1}
.playfield .mt-show .mt-hand:focus-visible {outline:4px solid var(--alt)}
.playfield .mt-show .mt-hand:enabled:active {transform:translateY(4px) scale(.97)}
.playfield .mt-show .mt-hand:disabled {cursor:default}
.playfield .mt-show .mt-hand:enabled:hover .mt-edge,.playfield .mt-show .mt-hand:focus-visible .mt-edge {fill:var(--alt)}
.playfield .mt-show .mt-hand svg {pointer-events:none}
.playfield .mt-show .mt-sparkles {animation:mtStars 3s ease-in-out alternate infinite}
.playfield .mt-show .mt-breathe {animation:mtBreath 2.8s ease-in-out alternate infinite}
.playfield .mt-show .mt-arrive {animation:mtArrive .74s both}
.playfield .mt-show .mt-old {opacity:0;transform-origin:561px 289px;animation:mtOld .74s both}
.playfield .mt-show .mt-fly {opacity:0;transform-origin:236px 200px;animation:mtFlight .74s both}
.playfield .mt-show .mt-bow {transform-origin:0 0;animation:mtPose .74s both}
.playfield .mt-show .mt-cheer {opacity:0;animation:mtCheer .86s .08s both}
.playfield .mt-show .mt-feedback {animation:mtLine .36s both}
@keyframes mtStars {to{opacity:.38}}
@keyframes mtBreath {to{transform:translateY(3px) rotate(1.9deg)}}
@keyframes mtArrive {0%,67%{opacity:0;transform:translateX(-14px)}100%{opacity:1;transform:translateX(0)}}
@keyframes mtOld {0%{opacity:1}25%,52%{opacity:1;transform:rotate(var(--partner))}78%,100%{opacity:0;transform:translateX(40px)}}
@keyframes mtPose {0%,100%{transform:none}25%,49%{transform:translateY(var(--lift)) rotate(var(--twist))}}
@keyframes mtFlight {0%{opacity:.7;transform:translateY(65px) scale(.72)}17%,47%{opacity:1;transform:translateY(var(--lift)) rotate(var(--twist))}69%{opacity:.9;transform:translate(164px,-65px) rotate(11deg) scale(.6)}94%,100%{opacity:0;transform:translate(325px,0) scale(1.1)}}
@keyframes mtCheer {0%{opacity:0;transform:translateY(47px)}35%,53%{opacity:1}100%{opacity:0;transform:translateY(-102px)}}
@keyframes mtLine {from{opacity:.2;transform:translateY(5px)}}
@media(prefers-reduced-motion:reduce){.playfield .mt-show *{animation:none!important;transition:none!important}}
</style>`

function label(x: number, y: number, text: string, size = 20, fill = '#fff3d9'): string {
  return `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}">${text}</text>`
}

function bill(cue: Cue, index: number): string {
  const now = index === 0
  const gold = cue.value === 2
  const width = now ? 110 : 72
  const height = now ? 44 : 34
  const frame = `M${-width + 12} ${-height}H${width - 12}q0 12 12 12V${height - 12}q-12 0-12 12H${-width + 12}q0-12-12-12V${-height + 12}q12 0 12-12Z`
  const x = now ? 250 : index === 1 ? 445 : 607
  const dark = '#391d37'
  const sub = gold ? '#ffdf75' : '#fff2d5'
  return `<g transform="translate(${x} 55)">
    <path d="${frame}" stroke="#29152b" stroke-width="10" fill="#321833" transform="translate(0 3)"/>
    <path d="${frame}" stroke="${gold ? '#ffd343' : now ? '#efab6e' : '#bd6470'}" stroke-width="${gold ? 7 : 4}" fill="${now ? 'url(#mt-paper)' : '#54223e'}"/>
    ${gold ? `<path d="${frame}" transform="scale(.93 .86)" fill="none" stroke="#eaa03b" stroke-width="2"/>` : ''}
    ${now ? `
      ${label(-70, -6, '本拍', 22, dark)}
      <use href="#mt-rose" transform="translate(-83 15) scale(.63)"/>${label(-54, 23, `+${cue.value}`, 21, '#922743')}
      <path d="M-33-32V32" stroke="#bd7450" stroke-width="2.5" stroke-dasharray="4 4"/>
      ${mask(cue.a, 4, 0, .66)}${mask(cue.b, 70, 0, .66)}
    ` : `
      ${label(-30, -9, index === 1 ? '下拍' : '再下拍', 16, sub)}
      <use href="#mt-rose" transform="translate(16 -15) scale(.48)"/>${label(40, -9, `+${cue.value}`, 17, sub)}
      ${mask(cue.a, -23, 12, .42)}${mask(cue.b, 23, 12, .42)}
    `}
  </g>`
}

function duet(a: Mask, b: Mask): string {
  if (a === b) return a === 'wolf' ? '双狼啸月' : a === 'lamb' ? '双羊顶角' : '双鸮展翅'
  if (a !== 'owl' && b !== 'owl') return '野狼追羊'
  if (a !== 'wolf' && b !== 'wolf') return '夜鸮护羊'
  return '狼鸮斗法'
}

function log(s: State): string {
  if (!s.last) return label(400, 381, '点一张面具牌，和影子凑齐本拍两张脸，不分左右', 21)
  const { cue, earned, partner } = s.last
  const required = names[cue.a] + names[cue.b]
  const acted = names[partner] + names[s.shadow]
  return `${label(170, 381, '点牌配对得花，不分左右', 19)}
    <path d="M331 361L340 374L331 387L322 374Z" fill="#f3a563"/>
    <g class="mt-feedback">
      ${earned ? `${label(463, 381, `上拍　${duet(partner, s.shadow)}`, 19, '#ffedbb')}
        ${label(632, 381, `${acted}合演`, 19, '#7de2d1')}
        <use href="#mt-rose" transform="translate(706 373) scale(.72)"/>${label(741, 381, `+${earned}`, 22, '#ffcd71')}`
        : `${label(452, 381, `上拍要${required}`, 19)}${label(588, 381, `演成${acted}`, 19)}${label(718, 381, '串角无花', 19, '#ff97a4')}`}
    </g>`
}

function cast(s: State): string {
  const name = full[s.shadow]
  return `
    <g class="mt-ink" font-size="20">
      <text x="236" y="341">台前的你</text><text x="561" y="341">${name}影</text>
      <text x="400" y="212" font-size="18">这拍戴的面具</text>
      <text x="400" y="238" font-size="19" style="fill:#ffde88">下拍变成影子</text>
    </g>
    <path d="M341 178Q395 149 459 178M442 178L460 178L450 163" stroke="#54233c" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M341 178Q395 149 459 178M442 178L460 178L450 163" stroke="#ffe49b" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    ${s.cues.map(bill).join('')}
    <g class="mt-ink">
      <text x="72" y="50" font-size="21">第 ${Math.min(s.played + 1, 12)} 拍</text>
      <text x="72" y="75" font-size="17" style="fill:#ffd489">共 12 拍</text>
      <use href="#mt-rose" transform="translate(707 40) scale(.84)"/>
      <text x="750" y="48" font-size="23">${s.flowers}/9</text>
      <text x="738" y="76" font-size="17" style="fill:#ffd489">${s.flowers >= 9 ? '已集满' : '集满获胜'}</text>
    </g>
    ${log(s)}`
}

function card(face: Mask, i: number, finished: boolean): string {
  const paint = ['#bd4e56', '#21606c', '#963a53'][i]
  const title = full[face]
  const position = `left:${138 + 179 * i}px;--lean:${(i - 1) * 4}deg`
  return `<button class="mt-hand" ${finished ? 'disabled' : `data-play="${face}"`} aria-label="戴${title}面具，下拍留下${title}影" style="${position}">
    <svg aria-hidden="true" width="166" height="143" viewBox="-83 -71 166 143">
      <rect x="-79" y="-65" width="158" height="134" rx="17" stroke="#180f25" stroke-width="7" fill="#a2533d"/>
      <rect class="mt-edge" x="-79" y="-69" width="158" height="132" rx="17" fill="url(#mt-brass)"/>
      <path d="M-59-62H59Q59-50 72-49V43Q59 43 59 56H-59Q-59 43-72 43V-49Q-59-49-59-62Z" stroke="${paint}" stroke-width="3" fill="url(#mt-paper)"/>
      <g fill="${paint}"><path d="M-58-42L-52-30L-58-17L-64-30ZM58-42L64-30L58-17L52-30Z"/>
        <circle cx="-58" cy="-9" r="2.6"/><circle cx="58" cy="-9" r="2.6"/></g>
      <ellipse cx="0" cy="26" rx="39" ry="5" fill="#bd7754" opacity=".44"/>
      ${mask(face, 0, -16, .9)}
      <path d="M-65 26L-44 28H44L65 26L57 41L65 56L45 55H-45L-65 56L-57 41Z" fill="${paint}" stroke="#552336" stroke-width="2.7"/>
      ${label(0, 49, title, 20)}
    </svg>
  </button>`
}

export function render(s: State): string {
  return `${style}<div class="mt-show">
    <svg width="800" height="560" viewBox="0 0 800 560" role="img" aria-label="第${Math.min(12, s.played + 1)}拍，${full[s.shadow]}影，已获${s.flowers}朵。${s.cues.map(c => `${full[c.a]}和${full[c.b]}得${c.value}朵`).join('，')}">
      ${stage}${actors(s)}${cast(s)}
    </svg>
    ${deck.map((face, i) => card(face, i, !s.cues.length)).join('')}
  </div>`
}
