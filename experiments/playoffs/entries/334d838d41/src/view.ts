import type { State } from './core/game'
import { goal, points, rules, span, star } from './core/game'
import { sea } from './sea'
import { styles } from './style'

const x = (i: number) => 100 + 150 * i
const frame = 'width="800" height="560" viewBox="0 0 800 560" aria-hidden="true"'

function meter(s: State): string {
  const fill = Math.min(1, s.score / goal)
  const pearls = [[-23,-8],[0,-7],[23,-8],[-13,-18],[13,-18],[0,-27]]
  const gain = s.last?.count
  return `<g transform="translate(57 51) scale(.87)"><g class="${gain ? 'pc-score-hit' : ''}">
    <use href="#pc-basket"/>
    ${pearls.slice(0, Math.ceil(pearls.length * fill)).map(([a, b]) => `<use href="#pc-goldPearl" transform="translate(${a} ${b}) scale(.59)"/>`).join('')}
    <path d="M-37-5Q-2 10 37-5" stroke="#ffcf74" fill="none" stroke-width="5"/>
  </g></g>
  <g text-anchor="start">
    <text x="101" y="51" fill="#ffdf85" font-size="32">${s.score}<tspan font-size="19" fill="var(--ink)"> / ${goal}分</tspan></text>
    <path d="M105 67H218" stroke="#062132" stroke-width="13"/>
    <path d="M105 67H218" stroke="#437581" stroke-width="7"/>
    ${fill ? `<path d="M105 67H${105 + fill * 113}" stroke="#ffd574" stroke-width="8"/><circle cx="${105 + fill * 113}" cy="67" r="5" fill="#fff3b4"/>` : ''}
  </g>
  <text x="400" y="40" font-size="25" fill="#fff5cf">点蚌养珠，满三变金</text>
  <text x="400" y="71" font-size="18" fill="#b7ffed">点金蚌收整串，连几只就乘几倍</text>
  <g transform="translate(686 45)">
    <path d="M-64-53L-58-22M64-53L60-22" stroke="#d39c62" stroke-width="5"/>
    <path d="M-81-21Q-76-26-64-26Q-5-23 65-27Q83-24 82-15L79 19Q76 27 61 26L-70 27Q-84 25-82 12Z" fill="#0c394b" stroke="#062535" stroke-width="6"/>
    <path d="M-78-19Q-77-23-58-22L64-23Q77-23 78-16L76 18Q74 23 61 22L-68 24Q-78 24-78 15Z" fill="none" stroke="#6abdae" stroke-width="3"/>
    <circle cx="-67" cy="0" r="3" fill="#ffda8d"/><circle cx="67" cy="0" r="3" fill="#ffda8d"/>
    <text y="9" fill="var(--ink)" font-size="20">还剩 <tspan fill="${s.left <= 4 ? 'var(--hot)' : 'var(--main)'}" font-size="29">${s.left}</tspan> 手</text>
  </g>`
}

function warning(s: State): string {
  const now = x(star(s.phase))
  const next = x(star(s.phase + 1))
  const dir = Math.sign(next - now)
  const last = star(s.phase - 1)
  return `<g fill="none" stroke-linejoin="round">
    <path d="M100 151H700" stroke="#b1eee1" opacity=".32" stroke-width="2.5" stroke-dasharray="3 9"/>
    ${s.shells.map((_, i) => `<circle cx="${x(i)}" cy="151" r="5" fill="#a6e8dc" opacity=".53"/>`).join('')}
    ${s.left > 1 ? `<g transform="translate(${now} 151) scale(${dir} 1)" stroke="#ffcfaa" stroke-width="3.5">
      <path d="M50 0H108" stroke-dasharray="5 7"/><path d="M98-7L108 0L98 7"/>
      <path d="M150 12V43" stroke-dasharray="4 7"/><path d="M142 35L150 43L158 35"/>
    </g><text x="${next}" y="139" fill="#ffdfbd" class="pc-outlined" font-size="17">下一手</text>` : ''}
  </g>
  <g transform="translate(${now} 141)">
    <ellipse rx="73" ry="67" fill="url(#pc-sun)" opacity=".46"/>
    <g class="${s.last ? 'pc-swim' : ''}" style="--pc-back:${x(last) - now}px">
      <g transform="scale(.84)"><use class="pc-sway" href="#pc-star"/></g>
    </g>
    <path d="M-15 44L0 59L15 44L7 44V37H-7V44Z" stroke="#5f2b44" stroke-width="6" fill="#ff9a7e"/>
    <path d="M-15 44L0 59L15 44L7 44V37H-7V44Z" stroke="#ffdfaa" stroke-width="2" fill="#ff8462"/>
  </g>`
}

function shell(s: State, i: number): string {
  const n = s.shells[i]!
  const gold = n === 3
  const id = gold ? 'amber' : 'lilac'
  const event = s.last
  const claimed = event !== null && i >= event.from && i < event.from + event.count
  const bit = event !== null && event.lost > 0 && i === star(s.phase - 1)
  const grew = event && (event.grown & (1 << i))
  const delay = claimed ? (i - event.from) * 48 : bit ? 210 : event?.count ? 135 : 0
  const active = claimed || bit || grew
  const pearls = n === 1 ? [[0,-4]] : n === 2 ? [[-20,-3],[20,-3]] : [[-21,-1],[21,-1],[0,-31]]
  return `<g transform="translate(${x(i)} 292)" style="--pc-lag:${delay}ms">
    <ellipse cy="52" rx="71" ry="14" fill="#052034" opacity=".65"/>
    <ellipse cy="-7" rx="80" ry="91" fill="url(#pc-${gold ? 'sun' : 'light'})"/>
    <g class="pc-shell">
      <g class="${active ? 'pc-clap' : ''}"><use href="#pc-${id}-lid"/></g>
      <use href="#pc-${id}-base"/>
      <g class="${active ? 'pc-bloom' : ''}">
        ${pearls.map(([px, py]) => `<use href="#pc-${gold ? 'gold' : 'white'}Pearl" transform="translate(${px} ${py})"/>`).join('')}
      </g>
      ${gold ? `<g class="pc-glint" style="animation-delay:-${i * 370}ms"><use href="#pc-flash" x="-39" y="-25"/><use href="#pc-flash" transform="translate(35 -45) scale(.6)"/></g>` : ''}
    </g>
    ${bit ? `<g class="pc-bite"><path d="M-38-58L-51-70M-24-66L-30-83M-6-65L-4-82" stroke="#ffac90" stroke-width="5"/><text x="0" y="-29" class="pc-outlined" fill="#ffa694" font-size="27">−${event.lost}</text></g>` : ''}
  </g>`
}

function control(s: State, move: string): string {
  const i = Number(move.slice(-1))
  const count = span(s.shells, i)
  const width = Math.max(1, count) * 150
  const origin = x(i) - 75
  const indices = Array.from({ length: Math.max(1, count) }, (_, k) => i + k)
  const caption = count > 1 ? `收 ${3 * count} × ${count} = ${points(count)} 分` : count ? '收 3 分' : '养 +1'
  const danger = !count && i === star(s.phase)
  const aria = count ? `从第${i + 1}只起，收${count}只金蚌，得${points(count)}分` : `第${i + 1}只，已有${s.shells[i]}珠，养一珠${danger ? '，本手将被海星吃到剩一珠' : ''}`
  const half = width / 2 - 14
  return `<button class="pc-pick" data-play="${move}" aria-label="${aria}" style="left:${origin}px;width:${width}px">
    <svg width="${width}" height="216" viewBox="${origin} 203 ${width} 216" aria-hidden="true">
      ${count > 1 ? `<path d="M${x(i)} 306h${width - 150}" stroke="#d48039" stroke-width="12"/><path d="M${x(i)} 305h${width - 150}" stroke="#fff19b" stroke-width="6"/>` : ''}
      ${indices.map(j => shell(s, j)).join('')}
      <g transform="translate(${origin + width / 2} 383)">
        <path d="M${-half + 17}-20Q${-half - 7}-18 ${-half} 8Q${-half + 2} 23 ${-half + 19} 23H${half - 19}Q${half + 4} 23 ${half} 0Q${half + 1}-20 ${half - 14}-20Z" stroke="#0b2a3d" stroke-width="6" fill="${count ? '#b97036' : '#16797e'}"/>
        <rect x="${-half}" y="-22" width="${2 * half}" height="41" rx="18" fill="url(#pc-${count ? 'honey' : 'mint'})"/>
        <path d="M${-half + 15}-17H${half - 17}" stroke="#fffde1" opacity=".7" stroke-width="2.5"/>
        ${count > 1 ? `<use href="#pc-flash" x="${-half + 23}"/><use href="#pc-flash" x="${half - 23}"/>` : ''}
        <text y="7" font-size="22" fill="${count ? '#683424' : '#0b394a'}">${caption}</text>
      </g>
    </svg>
  </button>`
}

function shower(s: State): string {
  const last = s.last
  if (!last?.count) return ''
  return Array.from({ length: 3 * last.count }, (_, k) => {
    const i = last.from + Math.floor(k / 3)
    const px = x(i) + [-21, 21, 0][k % 3]!
    const py = k % 3 === 2 ? 261 : 291
    return `<g transform="translate(${px} ${py})"><g class="pc-fly" style="--pc-x:${57 - px}px;--pc-y:${41 - py}px;animation-delay:${k * 19}ms"><use href="#pc-goldPearl"/></g></g>`
  }).join('')
}

function receipt(s: State): string {
  const event = s.last
  if (!event) return '<span>连收两只得 12 分，四只就有 48 分！</span>'
  const taken = event.count
  const reward = taken ? `${taken > 1 ? `连收 ${taken} 只` : '单收'}　+${points(taken)} 分` : `第 ${event.from + 1} 只养了 1 珠`
  const bite = event.lost ? `海星吃掉 ${event.lost} 珠` : '海星扑空了'
  return `<span class="${taken ? 'pc-prize' : ''}">${reward}</span><span class="${event.lost ? 'pc-loss' : ''}">${bite}</span>`
}

export function render(s: State): string {
  return `<style>${styles}</style><div class="pc-ocean">
    <svg ${frame}>${sea}${meter(s)}${s.left ? warning(s) : s.shells.map((_, i) => shell(s, i)).join('')}</svg>
    ${rules.moves(s).map(action => control(s, action)).join('')}
    <div class="pc-receipt" aria-live="polite">${receipt(s)}</div>
    <div class="pc-info"><div>收过的蚌剩 1 珠，其余没满的各长 1 珠</div>
      <div>出手后，<b>海星</b>把它下方的蚌吃到剩 1 珠，再挪一格</div></div>
    <svg class="pc-effects" ${frame}>${shower(s)}</svg>
  </div>`
}
