import type { State } from './core/game'
import { paintings } from './art'
import { monster, scenery } from './slope'
import { styles } from './styles'

type Step = State['options'][number]
const names = { snow: '雪地', powder: '雪堆', wall: '木墙', cave: '石洞', cliff: '悬崖' }
const effects = { snow: '滚过雪地', powder: '雪堆 +2', wall: '破墙 −3', cave: '钻过石洞', cliff: '悬崖' }
const positions = [
  { y: 333, span: 192, height: 91 },
  { y: 244, span: 167, height: 76 },
  { y: 166, span: 145, height: 67 },
  { y: 97, span: 126, height: 58 },
]

function header(s: State) {
  const balls = Array.from({ length: 6 }, (_, i) => {
    const on = i < s.size
    const changed = s.last && on !== (i < s.last.before)
    return `<g transform="translate(${594 + i * 32} 31)">
      <circle r="12" fill="#0c2037" stroke="#507693" stroke-width="2"/>
      <circle r="9.5" class="${changed ? (on ? 'fl-grow' : 'fl-shed') : ''}" fill="${on || changed ? (i >= 3 ? '#c6ec9b' : '#98e4f1') : 'none'}"/>
      ${on ? '<path d="M-6 -2Q-5 -6 0 -6" fill="none" stroke="white" stroke-width="2.8" stroke-linecap="round"/>' : ''}
    </g>`
  }).join('')
  return `<g fill="var(--ink)" font-size="20" font-weight="700">
    <path fill="var(--bg)" d="M0 0H800V64H0Z"/>
    <path stroke="#4f7590" stroke-width="1.5" d="M0 63H800M232 14V49M467 14V49"/>
    <g transform="translate(47 33)" stroke-linejoin="round">
      <path stroke="#f7f8e8" stroke-width="2.5" d="M0 -22V-5"/>
      <path fill="#ff8054" d="M0 -23L17 -18L0 -12Z"/>
      <path fill="#6a9aba" d="M-25 15L-12 -6L-7 -3L0 -12L9 1L15 -5L26 15Z"/>
      <path fill="#eefefe" d="M-25 15L-12 -6L-7 -3L0 -12L9 1L15 -5L26 15L15 4L9 11L0 -2L-2 7L-6 3L-10 5L-12 1Z"/>
    </g>
    <text x="83" y="39">下山</text>
    <text x="154" y="41" text-anchor="middle" font-size="29" fill="var(--main)">${s.passed}</text>
    <text x="176" y="39" font-size="18">/ 20 排</text>
    <use href="#fl-scarf" transform="translate(265 29) rotate(-12) scale(1.04)"/>
    <text x="297" y="39">围巾</text>
    <text x="365" y="41" text-anchor="middle" font-size="29" fill="#ffac78">${s.scarves}</text>
    <text x="388" y="39" font-size="18">/ 20 条</text>
    <text x="494" y="39">体型</text>
    <text x="556" y="41" text-anchor="middle" font-size="29" fill="var(--alt)">${s.size}</text>
    ${balls}
  </g>`
}

function blocked(step: Step, size: number): string {
  if (step.terrain === 'cliff') return '悬崖'
  if (step.across && size < 3) return '横滚需 ≥3'
  const prefix = step.across ? '甩后需' : '体型需'
  return prefix + (step.terrain === 'wall' ? ' ≥4' : ' ≤3')
}

function cross(step: Step) {
  if (!step.across || step.terrain === 'cliff') return ''
  const side = step.lane === 2 ? 1 : -1
  return `<g transform="translate(-64 -24)">
    <rect x="-22" y="-20" width="44" height="42" rx="12" fill="#203e60"/>
    <path transform="scale(${side} 1)" stroke="#ffa677" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round" d="M-13 -3Q1 -21 13 -4L6 -5M13 -4L14 -12"/>
    <text y="16" font-size="19" font-weight="900" fill="#ffae80">−2</text>
  </g>`
}

function label(step: Step, size: number) {
  const legal = !!step.action
  return `<g transform="translate(0 25)">
    <rect x="-64" y="-15" width="128" height="31" rx="15.5" fill="${legal ? '#153e54' : '#365470'}"/>
    ${legal ? `<path fill="#c0ed86" d="M-47 5L-40 -6L-33 5Z"/>
      <text x="-4" y="7" fill="#fffae7" font-size="19" font-weight="700">落地</text>
      <text x="35" y="9" fill="#d9ff98" font-size="25" font-weight="900">${step.size}</text>`
    : `<text y="7" font-size="18" font-weight="700" fill="#ffe2d1">${blocked(step, size)}</text>`}
  </g>${cross(step)}`
}

function tile(s: State, depth: number, lane: number) {
  const { span, height } = positions[depth]!
  const row = s.course[s.passed + depth]!
  const terrain = row.tiles[lane]!
  const step = depth === 0 ? s.options[lane] : undefined
  const legal = !!step?.action
  const scarf = row.scarf === lane
  const scale = depth === 0 ? 1 : span / 173
  const half = span / 2 - 6
  const h = height / 2
  const shape = `M${-half + 20} ${-h}H${half - 20}Q${half - 5} ${-h} ${half - 4} ${-h + 14}L${half} ${h - 15}Q${half + 1} ${h} ${half - 14} ${h}H${-half + 14}Q${-half - 1} ${h} ${-half} ${h - 15}L${-half + 4} ${-h + 14}Q${-half + 5} ${-h} ${-half + 20} ${-h}Z`
  const description = step ? `${['左','中','右'][lane]}道${names[terrain]}${scarf ? '，围巾' : ''}${step.across ? '，横滚减二' : ''}，落地体型${step.size}` : ''
  return `<g transform="translate(${(lane - 1) * span} 0)" ${legal ? `class="fl-choice" role="button" tabindex="0" data-play="${step.action}" aria-label="${description}"` : ''}>
    ${legal ? `<rect x="${-half - 4}" y="${-h - 2}" width="${span - 4}" height="${height + 6}" fill="transparent"/>` : ''}
    <g class="fl-painted" style="--shift:${(lane - 1) * ((positions[depth + 1]?.span ?? 110) - span)}px">
      <path d="${shape}" transform="translate(0 ${step ? 5 : 3})" fill="${legal ? '#c27933' : '#689fbf'}" opacity="${legal ? 1 : .68}"/>
      <path class="fl-rim" d="${shape}" stroke-width="${legal ? 4 : 2}" stroke="${legal ? '#ff9e50' : '#e2f7ff'}" fill="${legal ? 'url(#fl-path)' : step ? '#a3c7dc' : '#c5e6f3'}"/>
      <g transform="translate(0 ${step ? -13 : 0}) scale(${scale})">
        <use href="#fl-${terrain}"/>
        ${scarf ? '<g transform="translate(51 -10) scale(.97)"><g class="fl-float"><use href="#fl-scarf"/></g></g>' : ''}
      </g>
      ${step ? label(step, s.size) : ''}
    </g>
  </g>`
}

function rows(s: State) {
  return positions.map(({ y, span }, depth) => {
    const number = s.passed + depth + 1
    const above = positions[depth + 1]
    const scroll = s.last ? `class="fl-scroll" style="--up:${(above?.y ?? 36) - y}px;--shrink:${(above?.span ?? 110) / span}"` : ''
    if (number > 21) return ''
    return `<g transform="translate(400 ${y})" text-anchor="middle">
      ${number === 21 ? finish(span) : `
      <g transform="translate(${-1.5 * span - 17} 0)" pointer-events="none">
        <circle r="15" fill="#234d70" stroke="white" stroke-width="2"/>
        <text y="6" font-weight="800" font-size="16" fill="white">${number}</text>
      </g>
      <g ${scroll}>${[0, 1, 2].map(lane => tile(s, depth, lane)).join('')}</g>`}
    </g>`
  }).reverse().join('')
}

function finish(span: number) {
  return `<g transform="scale(${span / 152})">
    <path stroke="#74434a" stroke-width="8" d="M-179 28V-29M179 28V-29"/>
    <path fill="#a92836" d="M-181 -23L-207 -13L-199 -2L-207 12L-179 7M181 -23L207 -13L199 -2L207 12L179 7"/>
    <path fill="#e84537" stroke="#8b3139" stroke-width="2.5" d="M-183 -26Q0 -11 183 -26V8Q0 25 -183 8Z"/>
    <text y="9" fill="#fffae3" font-size="24" font-weight="900">山　脚</text>
    ${[-1, 1].map(side => `<g transform="scale(${side} 1)" fill="#ffe9bd"><path d="M70 -10L84 -11L90 -2L84 7L70 8L76 -2ZM94 -11L108 -12L114 -3L108 6L94 7L100 -3Z"/></g>`).join('')}
  </g>`
}

function report(s: State) {
  const last = s.last
  const left = s.lane === 1 ? 595 : 400
  const line1 = last ? `${last.across ? '横滚 −2　' : ''}${effects[last.terrain]}` : '围巾每条 100 分'
  const line2 = last ? `体型 ${last.before} → ${s.size}${last.scarf ? '　围巾 +1' : ''}` : '到达山脚再奖 500 分'
  return `<g transform="translate(${left} 424)" text-anchor="middle" font-weight="800">
    <path d="M-104 11Q-112 -19 -86 -24Q-39 -30 70 -27Q112 -26 102 18Q99 36 22 31Q-96 39 -104 11Z" fill="#f7ffff" opacity=".87"/>
    <text font-size="19" fill="#235071" y="-3">${line1}</text>
    <text font-size="18" fill="${last?.scarf ? '#b5392f' : '#295678'}" y="22">${line2}</text>
  </g>`
}

function footer(s: State) {
  const across = s.options.some(step => step.across && step.terrain !== 'cliff')
  const tip = across ? '横滚需体型 ≥3，先甩掉 2 层，跳过中道' : s.last ? '到山脚拿一星，集 14 / 18 条围巾拿二星 / 三星' : '点亮格滑到山脚，格内数字是落地体型'
  return `<g fill="var(--ink)" font-size="18" font-weight="700">
    <path d="M0 480H800V560H0Z" fill="var(--bg)"/>
    <path d="M0 480H800" stroke="#6bbbd6" stroke-width="3"/>
    <text x="400" y="509" text-anchor="middle" font-size="20">${tip}<tspan fill="var(--main)">　每排最后 +1，上限 6</tspan></text>
    <use href="#fl-powder" transform="translate(66 539) scale(.41)"/><text x="96" y="545">雪堆另 +2</text>
    <use href="#fl-wall" transform="translate(234 539) scale(.42)"/><text x="265" y="545">木墙 ≥4，撞后 −3</text>
    <use href="#fl-cave" transform="translate(466 539) scale(.45)"/><text x="501" y="545">石洞 ≤3</text>
    <use href="#fl-cliff" transform="translate(634 539) scale(.42)"/><text x="671" y="545">悬崖禁入</text>
  </g>`
}

export function render(s: State): string {
  return `${styles}<svg class="fl-field" width="800" height="560" viewBox="0 0 800 560" xmlns="http://www.w3.org/2000/svg">
    ${paintings}${scenery}${rows(s)}${monster(s)}${report(s)}${header(s)}${footer(s)}
  </svg>`
}
