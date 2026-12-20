import type { State } from './core/game'
import { emblem, reef, report } from './reef'
import { sea } from './sea'
import { style } from './style'

const spool = `<svg width="48" height="56" viewBox="-24 -28 48 56" aria-hidden="true">
  <g transform="rotate(-24)" stroke-linejoin="round">
    <path d="M-11-16H11V15H-11Z" fill="#944931"/>
    <path d="M-15-19H15V-13H-15ZM-15 13H15V19H-15Z" fill="url(#u75-lip)" stroke="#ffdcaf" stroke-width="1.6"/>
    <rect x="-13" y="-12" width="26" height="24" rx="5" fill="url(#u75-gold)"/>
    <path d="M-12-6L12-10M-12-2L13-6M-12 2L13-2M-12 6L13 2M-12 10L13 6Q22 6 19 19" fill="none" stroke="#bf672a" stroke-width="2.2"/>
    <path d="M-11-7L12-11M-12-3L12-7M-12 1L12-3M-12 5L13 1M-12 9L13 5Q22 5 19 19" fill="none" stroke="#fff3ac" stroke-width="1.4"/>
    <use href="#u75-spark" transform="translate(-8 -5) scale(.58)"/>
  </g>
</svg>`

function header(s: State): string {
  const round = Math.min(5, s.history.length + 1)
  const knots = Array.from({ length: 5 }, (_, i) => {
    const saved = s.history[i]
    const state = saved === undefined ? (i === s.history.length ? 'now' : 'next') : saved ? 'saved' : 'lost'
    return `<i class="u75-${state}"></i>`
  }).join('')
  const deck = Array.from({ length: 6 }, (_, card) => {
    const danger = Boolean(s.strand.mask & (1 << card))
    const flipped = s.last?.card === card
    const rim = danger ? '#ff7267' : flipped ? '#ffdf87' : '#79c9bd'
    const fill = danger ? '#672b47' : flipped ? '#265a65' : '#103353'
    return `<g transform="translate(${487 + 50 * card} 11)">
      <g class="${danger ? 'u75-danger' : ''} ${flipped ? 'u75-flip' : ''}">
        <rect x="1" y="3" width="42" height="54" rx="8" fill="#04202f"/>
        <rect x="1" y="1" width="42" height="53" rx="7" fill="${fill}" stroke="${rim}" stroke-width="${danger || flipped ? 3.5 : 1.6}"/>
        <path d="M5 13V7Q5 5 8 5H14M30 5H36Q39 5 39 7V13M5 41V47Q5 50 8 50H14M30 50H36Q39 50 39 47V41" stroke="${rim}" fill="none"/>
        <g transform="translate(22 27) scale(1.06)">${emblem(card)}</g>
        ${danger ? '<path d="M15 48L22 42L29 48L22 54Z" fill="#ff7267"/><path d="M20 46L24 50M20 50L24 46" stroke="#fff4ce" stroke-width="1.6"/>' : ''}
        ${flipped ? '<use href="#u75-spark" transform="translate(21 54) scale(.78)"/>' : ''}
      </g>
    </g>`
  }).join('')
  return `<div class="u75-round">${spool}<div>第 <b>${round}</b> / 5 趟<div class="u75-knots">${knots}</div></div></div>
    <div class="u75-score">
      <div>已存 <strong>${s.total}</strong> / 30 分</div>
      <div class="u75-tiers"><span>铜 30</span><span>银 45</span><span>金 65</span></div>
    </div>
    <div class="u75-rule">随机翻潮牌<span>抽中红边断线</span></div>
    <svg class="u75-layer" aria-hidden="true" width="800" height="80">${deck}</svg>`
}

function tally(s: State): string {
  const strand = s.strand
  let rope = 'M25 16'
  let beads = ''
  for (let i = 0; i < 8; i++) {
    const x = 54 + 60 * i
    const shell = s.offers ? strand.shells[i] : undefined
    rope += 'q30 12 60 0'
    const group = shell?.pearls === 3 ? [-15, 0, 15] : [0]
    beads += shell ? `<g transform="translate(${x} 22) scale(.81)">
      <g class="${i === strand.shells.length - 1 ? 'u75-swell' : ''}">
      ${group.map(offset => `<use href="#u75-pearl" x="${offset}"/>`).join('')}
      </g></g>` : `<circle cx="${x}" cy="22" r="4" stroke="#f8cd79" stroke-width="1.6" fill="#215264"/>`
  }
  const ready = Boolean(s.offers && strand.score)
  const value = s.offers ? strand.score : 0
  return `<div class="u75-foot">
    <svg width="530" height="45" aria-hidden="true">
      <g class="u75-line">
        <path d="${rope}" stroke="#a75e2c" stroke-width="4" fill="none"/>
        <path d="${rope}" stroke="#ffdf80" stroke-width="2.5" fill="none"/>
        ${beads}<use href="#u75-spark" x="25" y="16"/><use href="#u75-spark" x="505" y="16"/>
      </g>
    </svg>
    <div class="u75-values">本串珍珠 <b>${s.offers ? strand.pearls : 0}</b><i>+</i>连串奖励 <b>${s.offers ? strand.score - strand.pearls : 0}</b><span>断线本串清零</span></div>
    <button class="u75-reel" ${ready ? 'data-play="reel"' : 'disabled'} aria-label="收线，存入${value}分">
      <svg width="214" height="46" viewBox="0 0 214 46" aria-hidden="true">
        <path d="M19 2Q16 17 7 23Q16 29 19 44Q22 29 31 23Q22 17 19 2ZM195 2Q192 17 183 23Q192 29 195 44Q198 29 207 23Q198 17 195 2Z" fill="#ab6227"/>
        <use href="#u75-spark" x="19" y="23"/><use href="#u75-spark" x="195" y="23"/>
      </svg>
      <span>收线</span><b>${value}</b><span>分</span>
    </button>
  </div>`
}

export function render(s: State): string {
  return `<style>${style}</style><div class="u75-stage">${sea}${header(s)}${reef(s)}${report(s)}${tally(s)}</div>`
}
