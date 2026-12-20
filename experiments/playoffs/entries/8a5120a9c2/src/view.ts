import type { State } from './core/game'
import { pointer, portrait, sauces, spice, type Guest } from './art'
import { names, shop } from './shop'
import { stove } from './stove'
import { style } from './style'

function order(g: Guest) {
  return `<div class="dp-order" style="--sauce:${sauces[g.sauce].color}">
    <strong>${g.size}</strong><span>只</span>${spice(g.sauce)}<b>${g.sauce}</b>
  </div>`
}

function seat(s: State, g: Guest, row: number) {
  const move = 'seat-' + g.bench
  const front = row === 0
  const active = front && s.actions.includes(move)
  const label = `${names[g.bench]}凳，${g.size}只${sauces[g.sauce].name}`
  const moving = s.last.kind === 'pick' && s.last.guest.bench === g.bench
  const css = `dp-seat ${front ? (active ? 'dp-ready' : 'dp-dim') : 'dp-back'}${moving ? ' dp-advance' : ''}`
  const attrs = `class="${css}" style="left:${10+g.bench*112}px;top:${374-row*137}px"`
  const contents = `${portrait(g)}${order(g)}`
  if (!active) {
    return `<div ${attrs} role="img" aria-label="${label}${front?'，装不下':''}">${contents}</div>`
  }
  return `<button type="button" ${attrs} data-play="${move}" aria-label="招呼${label}">${contents}${s.hint===move?pointer():''}</button>`
}

function controls(s: State) {
  const action = (move: string) => s.actions.includes(move) ? `data-play="${move}"` : 'disabled'
  const resetText = !s.resets ? '机会已用完' : s.resetUsed ? '本锅已用过' : '每锅限一次 · 免柴'
  return `<div class="dp-controls">
    <button type="button" class="dp-reset" ${action('reset')} aria-label="重排，剩${s.resets}次，${resetText}">
      <strong>重排 <span>×${s.resets}</span></strong><small>${resetText}</small>
    </button>
    <button type="button" class="dp-cook" ${action('cook')} aria-label="开煮，消耗一捆柴，招呼${s.waiting.length}人">
      <strong>开煮</strong><small>每锅用 1 捆柴</small>${s.hint==='cook'?pointer():''}
    </button>
  </div>`
}

export function render(s: State): string {
  return `<style>${style}</style><div class="dp-shop">
    ${shop(s)}
    ${s.benches.map(line=>line.map((guest,row)=>seat(s,guest,row)).join('')).join('')}
    ${stove(s)}
    ${controls(s)}
  </div>`
}
