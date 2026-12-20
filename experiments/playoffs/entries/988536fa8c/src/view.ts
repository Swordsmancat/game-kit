import type { State, Position, Lane, Roll } from './core/game'
import { current, finish, limit, margin } from './core/game'
import { hero, heap, obstacle } from './illustration'
import { definitions, foreground, mountain } from './scenery'
import { styles } from './styles'

const curves = {
  upper: 'M102 242C183 167 265 175 351 204Q430 224 480 304',
  lower: 'M102 242C148 351 208 390 291 383Q401 379 480 304',
}

function laneArt(p: Position, unit: number, lane: Lane, interactive: boolean): string {
  const f = current(p)
  const snow = f[lane]
  const size = p.size + snow
  const radius = size * unit / 2
  const above = lane === 'upper'
  const labelY = above ? 193 : 379
  const ghostY = above ? 211 : 365
  const label = snow ? '积雪' : '蓝冰'
  const path = curves[lane]
  const action = interactive ? `class="sn-choice" data-play="${lane}" tabindex="0" role="button" aria-label="${above ? '上' : '下'}方${label}道，增加${snow}格，滚到${size}格宽"` : ''
  const piles = Array.from({ length: snow }, (_, i) => heap(236 + (i - (snow - 1) / 2) * 32, labelY - 23 - i % 2 * 5, .97)).join('')
  return `<g ${action}>
    <g fill="none">
      <path d="${path}" transform="translate(0 7)" stroke="#6493b2" stroke-width="79"/>
      <path d="${path}" class="sn-edging" stroke="#3c7096" stroke-width="78"/>
      <path d="${path}" stroke="${snow ? '#fffef5' : 'url(#snIce)'}" stroke-width="69"/>
      <path d="${path}" stroke="${snow ? '#bfdee5' : '#4faacf'}" stroke-width="4" stroke-dasharray="9 17"/>
      <path d="${path}" stroke="transparent" stroke-width="100"/>
    </g>
    <g transform="translate(372 ${ghostY})">
      <circle r="${radius}" fill="#d8f9ff" fill-opacity=".83" stroke="#356888" stroke-dasharray="7 6" stroke-width="3"/>
      <path d="M${-radius} 0h${radius * 2}M${-radius} -6v12M${radius} -6v12" stroke="#265375" stroke-width="3"/>
      <text class="sn-printed" font-size="21" y="7" text-anchor="middle">宽 ${size} 格</text>
    </g>
    ${piles}
    <g transform="translate(236 ${labelY})">
      <g class="sn-mark">
        <path d="M-59-19L46-24 65 0 45 24-58 24-51 3Z" fill="#143752" stroke="#143752" stroke-width="7" transform="translate(0 4)"/>
        <path d="M-59-19L46-24 65 0 45 24-58 24-51 3Z" fill="${snow ? '#ff9c64' : '#93ddeb'}" stroke="#143752" stroke-width="4"/>
        <path d="M-50-14L41-18" stroke="${snow ? '#ffd59f' : '#e6fdff'}" stroke-width="4"/>
        <text text-anchor="middle" y="9" font-size="23" fill="#112e47">${label} +${snow}</text>
      </g>
    </g>
  </g>`
}

function rolling(r: Roll, unit: number): string {
  const f = current(r)
  const size = r.size + f[r.lane]
  const start = r.size * unit / 100
  const end = size * unit / 100
  const fit = margin(f, size) >= 0
  const impact = f.obstacle === 'gap' ? 'fall' : 'stuck'
  const spray = Array.from({length: 14}, (_, i) => {
    const dir = i % 2 ? 1 : -1
    return `<circle class="sn-spray" style="--sn-x:${dir * (19 + i * 4)}px;--sn-y:${-20 - (i * 19) % 58}px" cx="${586 + dir * f.width * unit / 2}" cy="304" r="${i % 4 + 3}" fill="${fit ? '#fffdf0' : '#ff9a60'}"/>`
  }).join('')
  return `<g style="--sn-from:${start};--sn-to:${end};--sn-half:${(start + end) / 2};--sn-mid:${r.lane === 'upper' ? '184px' : '381px'};--sn-rise:${300 - end * 25}px">
    <path class="sn-wake" d="${curves[r.lane]}L586 305" pathLength="1" fill="none" stroke="#6fc7dd" stroke-opacity=".66" stroke-width="${size * unit * .48}"/>
    <g class="sn-rolling sn-${fit ? 'pass' : impact}"><use href="#snCub"/></g>${spray}
  </g>`
}

function scene(p: Position, interactive: boolean, roll?: Roll): string {
  const { first, second, entry } = p.slope
  const unit = 154 / (entry + Math.max(first.upper, first.lower) + Math.max(second.upper, second.lower))
  const f = current(p)
  const diameter = p.size * unit
  const stage = Math.floor(p.cleared / 2)
  const under = 242 + diameter / 2
  return `${mountain(stage)}
    <path d="M-10 215L102 242M474 304Q655 295 820 361" stroke="#6a96b3" stroke-width="66" fill="none"/>
    <path d="M-10 215L102 242M474 304Q655 295 820 361" stroke="#ecfbff" stroke-width="57" fill="none"/>
    <path d="M-5 215L102 242" stroke="#7dbad3" stroke-width="${diameter * .42}"/>
    <path d="M713 315l11 11-14 6M730 320l11 11-14 6" fill="none" stroke="#588eaa" stroke-width="5"/>
    <use href="#snFlag" transform="translate(754 329)rotate(5)"/>
    ${laneArt(p, unit, 'upper', interactive)}${laneArt(p, unit, 'lower', interactive)}
    <g pointer-events="none">
      ${obstacle(f, unit)}
      ${roll ? rolling(roll, unit) : `<ellipse cx="103" cy="${under - 1}" rx="${diameter * .5}" ry="10" fill="#315f87" opacity=".42"/>
        <g transform="translate(103 242)scale(${diameter / 100})"><use href="#snCub" class="sn-breathe"/></g>
        <g transform="translate(100 ${under + 29})">
          <path d="M-64-17L-9-17 0-24 8-17 64-17 61 18-62 19Z" fill="#183652"/>
          <text font-size="21" text-anchor="middle" y="8" fill="#fff9eb">身宽 ${p.size} 格</text>
        </g>`}
    </g>`
}

function feedback(s: State): string {
  const r = s.last
  if (!r) return '蓝冰不长大。身宽和关口一样，刚好能过！'
  const f = current(r)
  const grown = r.size + f[r.lane]
  const room = margin(f, grown)
  const total = `${r.slope.entry}${r.cleared % 2 ? ` + ${r.size - r.slope.entry}` : ''} + ${f[r.lane]} = ${grown} 格`
  if (room < 0) {
    const fail = f.obstacle === 'gap' ? `掉进冰缝，还差 ${-room} 格` : `卡在石门，多了 ${-room} 格`
    return `${total}　${fail}，已退回本段起点。`
  }
  const pass = f.obstacle === 'gap' ? '架住冰缝' : '穿过石门'
  return `${total}　${room ? '顺利' : '刚好'}${pass}！${s.cleared % 2 ? '' : '这一段滑完啦。'}`
}

function status(s: State): string {
  const { second } = s.slope
  const preview = s.cleared % 2 === 0 && s.cleared < finish
  const pips = Array.from({ length: finish }, (_, i) => {
    const fill = i < s.cleared ? '#b5d98a' : i === s.cleared ? '#ff8a57' : '#3e617a'
    const x = 311 + 31 * i + Math.floor(i / 2) * 11
    return `<path transform="translate(${x} 34)" d="M-11 0L0-12 11 0 0 12Z" fill="${fill}" stroke="${i === s.cleared ? '#fff6d8' : '#93c3cf'}" stroke-width="2.5"/>`
  }).join('')
  const failed = s.last && s.cleared <= s.last.cleared
  const next = preview ? `下关积雪　+${second.upper} 或 +${second.lower}　→　${second.obstacle === 'gap' ? '冰缝至少' : '石门至多'} ${second.width} 格` :
    s.cleared === finish ? '抵达山脚' : s.cleared === finish - 1 ? '最后一关，山脚就在前面！' : '过了这关，就能滑到下一段！'
  return `<g pointer-events="none">
    <path d="M0 0H800V61Q662 68 531 62T274 64Q114 71 0 62Z" fill="#152d46"/>
    <text x="25" y="42" font-size="23" fill="#fff9eb">点雪道，过 8 关到山脚</text>
    ${pips}
    <text x="772" y="43" font-size="22" text-anchor="end" fill="#fff9eb">还剩 <tspan font-size="30" fill="${limit - s.steps <= finish - s.cleared + 2 ? '#ff9965' : '#93ddeb'}">${limit - s.steps}</tspan> 步</text>
    <text x="25" y="100" class="sn-outline" font-size="19" fill="#fff9eb">每堆雪长 1 格，失手退回本段起点</text>
    ${foreground}
    <text x="26" y="493" font-size="22" fill="#93ddeb">第 ${Math.min(4, Math.floor(s.cleared / 2) + 1)} / 4 段</text>
    <path d="M160 475L154 496" stroke="#48728b" stroke-width="4"/>
    <text x="185" y="493" font-size="22" fill="#fff9eb">${next}</text>
    <text x="26" y="535" font-size="19" fill="${failed ? '#ffab7d' : '#b5d98a'}">${feedback(s)}</text>
  </g>`
}

export function render(s: State): string {
  const won = s.cleared === finish
  const field = won ? s.last! : s
  return `${styles}<svg class="sn-scene" width="800" height="560" viewBox="0 0 800 560" stroke-linecap="round" stroke-linejoin="round">
    ${definitions}<defs>${hero}</defs>
    ${scene(field, !won && s.steps < limit)}
    ${s.last ? `<g class="sn-replay" aria-hidden="true" pointer-events="none">${scene(s.last, false, s.last)}</g>` : ''}
    ${status(s)}
  </svg>`
}
