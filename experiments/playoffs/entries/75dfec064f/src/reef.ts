import type { State } from './core/game'

type Strand = State['strand']
type Shell = Strand['shells'][number]
const labels = ['红珊瑚', '蓝海星', '黄海螺', '紫水母', '平潮', '平潮']
const rows = [[154, 164, 155, 147, 159, 165, 151, 155], [307, 299, 302, 313, 306, 299, 302, 312]] as const
const centers = [60, 157, 254, 351, 448, 545, 642, 739]
const lean = [-7, 4, -3, 6, -5, 2, -7, 5]

export function emblem(card: number, y = 0): string {
  return `<use href="#u75-mark${Math.min(4, card)}" y="${y}"/>`
}

function open(shell: Shell, full: boolean): string {
  const beads = shell.pearls === 1 ? [0] : [-19, 0, 19]
  return `<use href="#u75-back"/>${emblem(shell.mark, -21)}
    ${full ? beads.map(x => `<use href="#u75-pearl" x="${x}" y="${x === 0 ? 4 : 2}"/>`).join('') : ''}
    <use href="#u75-lip"/>`
}

function rope(strand: Strand, broken: boolean): string {
  let path = 'M-10 232'
  let y = 232
  for (let i = 0; i < strand.shells.length; i++) {
    const x = centers[i]!
    const next = rows[strand.shells[i]!.lane][i]! + 6
    path += `C${x - 48} ${y + 19} ${x - 57} ${next + 20} ${x} ${next}`
    y = next
  }
  const tail = centers[strand.shells.length - 1]!
  path += `q31 7 45 -3`
  return `<g class="u75-line" stroke-linecap="round" fill="none">
    <path d="${path}" stroke="#5d311f" stroke-width="7"/>
    <path d="${path}" stroke="#ffba37" stroke-width="5.3"/>
    <path d="${path}" stroke="#fff8bc" stroke-width="2" stroke-dasharray="4 2"/>
    <circle cx="${tail + 45}" cy="${y - 3}" r="4" fill="#fff9bf" stroke="#ffc64b" stroke-width="2"/>
    ${broken ? `<path class="u75-flare" d="${path}" pathLength="1" stroke="#ff4648" stroke-width="8"/>
      <path class="u75-flare" d="${path}" pathLength="1" stroke="#ffedb9" stroke-width="2.5"/>` : ''}
  </g>`
}

function trace(last: Exclude<State['last'], null | { kind: 'pass' }>): string {
  const snap = last.kind === 'snap'
  const shells = last.strand.shells
  return `<g class="u75-trace">${rope(last.strand, snap)}
    ${shells.map(({ mark, lane, pearls }, i) => {
      const x = centers[i]!
      const y = rows[lane][i]!
      const delay = (shells.length - i - 1) * 42
      const beads = pearls === 1 ? [0] : [-18, 0, 18]
      return `<g transform="translate(${x} ${y})">
        ${snap && mark === last.card ? `<g class="u75-slam" style="animation-delay:${delay}ms">
          <use href="#u75-shut"/><circle r="21" cy="-6" fill="#641a37" stroke="#ff7a6e" stroke-width="4"/>
          ${emblem(mark, -6)}
        </g>` : ''}
        ${beads.map(dx => `<g style="--dx:${snap ? (dx || (i % 2 ? -11 : 11)) * 3 : 650 - x}px;--dy:${snap ? 255 : 498 - y}px;animation-delay:${delay}ms" class="${snap ? 'u75-drop' : 'u75-store'}">
          <use href="#u75-pearl" x="${dx}" y="4"/>
        </g>`).join('')}
      </g>`
    }).join('')}
  </g>`
}

export function reef(s: State): string {
  const depth = s.strand.shells.length
  let bed = ''
  let choices = ''
  const last = s.last
  for (let i = 0; i < s.board.length; i++) {
    const x = centers[i]!
    const chosen = s.strand.shells[i]
    for (const shell of s.board[i]!) {
      const lane = shell.lane
      const y = rows[lane][i]!
      if (i === depth && s.offers) {
        const offer = s.offers[lane]
        const label = `${lane === 0 ? '上' : '下'}方${labels[shell.mark]}，${shell.pearls}颗珍珠，加${offer.gain}分，断线概率${offer.risk}/6`
        bed += `<ellipse cx="${x}" cy="${y - 5}" rx="81" ry="74" fill="url(#u75-halo)"/>`
        choices += `<button class="u75-pick" style="left:${x - 56}px;top:${y - 54}px" data-play="${lane === 0 ? 'upper' : 'lower'}" aria-label="${label}">
          <svg width="112" height="94" viewBox="-56 -54 112 94" aria-hidden="true">
            <g class="u75-awake">${open(shell, true)}</g>
            <use class="u75-wink" href="#u75-spark" x="-41" y="-34"/>
            <use class="u75-wink" href="#u75-spark" x="43" y="-7"/>
          </svg>
          <span class="u75-odds"><strong>+${offer.gain}</strong><span>断 ${offer.risk}/6</span></span>
        </button>`
      } else if (chosen?.lane === lane && !(last?.kind === 'snap' && last.card === chosen.mark)) {
        bed += `<g transform="translate(${x} ${y}) scale(.88)"><g class="u75-taken">
          ${open(shell, false)}<use href="#u75-spark" x="-32" y="-26"/>
        </g></g>`
      } else {
        const past = i < depth
        const recent = i === depth - 1 && s.offers
        const tilt = lean[i]! * (lane ? -1 : 1)
        bed += `<g transform="translate(${x} ${y}) rotate(${tilt}) scale(${past ? .71 : .85})" opacity="${past ? .49 : .94}">
          <ellipse rx="44" ry="8" cy="35" fill="#052b46" opacity=".48"/>
          <use href="#u75-shut"${recent ? ' class="u75-close"' : ''}/>
        </g>`
      }
    }
  }
  const passed = last?.kind === 'pass'
  const change = last && last.kind !== 'pass' ? trace(last) : ''
  return `<svg class="u75-layer" aria-hidden="true" width="800" height="560">
    ${bed}${depth && s.offers ? rope(s.strand, false) : ''}
    ${passed ? `<g transform="translate(${centers[depth - 1]} ${rows[s.strand.shells[depth - 1]!.lane][depth - 1]})">
      <g class="u75-catch"><use href="#u75-pearl" y="4"/><use href="#u75-spark" x="8" y="-5"/></g>
    </g>` : ''}
    ${change}
  </svg>${choices}`
}

export function report(s: State): string {
  const last = s.last
  let text: string
  if (!last) text = '点一只蚌，第一颗安全'
  else if (last.kind === 'pass') {
    text = last.card === null
      ? `<strong>+${last.gain}</strong>　同纹不增加危险，随时收线保住珍珠`
      : `<strong>${labels[last.card]}平安通过　+${last.gain}</strong>　每多穿一只，额外奖励多 1 分`
  } else if (last.kind === 'snap') {
    text = `<b>${labels[last.card!]}撞纹，断线丢了 ${last.strand.score} 分</b>${s.offers ? '　新一趟首只安全' : ''}`
  } else {
    text = `<strong>${last.card === null ? '' : '满串自动'}收线，存入 ${last.strand.score} 分</strong>${s.offers ? '　新一趟首只安全' : ''}`
  }
  return `<div class="u75-report" role="status">${text}</div>`
}
