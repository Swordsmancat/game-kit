import type { State } from './core/game'
import { colors, names, stamp } from './art'
import { board, center } from './board'
import { styles } from './styles'

function manifests(s: State): string {
  const cards = s.order.map((id, index) => {
    const sent = index < s.ship.delivered
    const active = index === s.ship.delivered
    const icon = sent ? stamp('check', 0, 0, 2) : stamp('box', 0, 0, .51)
    return `<div class="cc-tag ${active ? 'cc-selected' : sent ? 'cc-sent' : ''}" style="--fruit:${colors[id]}">
      <svg width="29" height="31" viewBox="-26 -26 52 52" aria-hidden="true">${icon}</svg>
      <span>${names[id]}</span></div>`
  }).join('')
  return `<div class="cc-list"><div class="cc-total">按序送达<strong>${s.ship.delivered} / 4</strong></div>${cards}</div>`
}

function controls(s: State, flying: boolean): string {
  let spots = ''
  let keys = ''
  for (const [index, choice] of s.options.entries()) {
    const name = names[index]!
    const star = s.stars[index]
    const enabled = flying && choice.inside
    const label = `${name}，预计落点（${choice.x}，${choice.y}）${choice.inside ? '' : '，出界'}`
    const attributes = `aria-label="${label}" ${enabled ? `data-play="${choice.move}"` : 'disabled'}`
    const target = s.order[s.ship.delivered] === index
    const selected = index === (s.reversed?.via ?? s.ship.via)
    if (star) {
      const { x, y } = center(star)
      spots += `<button type="button" class="cc-spot cc-act-${index}" style="left:${x - 27}px;top:${y - 27}px" ${attributes}></button>`
    }
    keys += `<button type="button" class="cc-key cc-act-${index} ${target ? 'cc-target' : ''} ${selected ? 'cc-last' : ''}" style="--fruit:${colors[index]}" ${attributes}>
      <svg width="39" height="40" viewBox="-51 -51 102 102" aria-hidden="true">${stamp(`i${index}`, 0, 0, .96)}</svg>
      <span>${name}</span><span class="cc-pos">(${choice.x},${choice.y})</span></button>`
  }
  return `${spots}<div class="cc-rail">
    <div class="cc-head"><b>点选借力</b><span>预计落点</span></div>
    <div class="cc-keys">${keys}</div>
    <div class="cc-note">
      <div>向星球横纵各加速 <b>1</b> 格</div>
      <div>各限 <b>2</b> 格 · 滑行不变</div>
      <div class="cc-precise">落在目标星才算送达</div>
    </div></div>`
}

function message(s: State): string {
  const { ship, history, reversed } = s
  if (ship.delivered === 4) return '四件包裹全部签收！'
  if (s.halted) {
    const why = s.remaining === 0 ? '飞行机会已用尽' : '所有落点都出界了'
    return why + (s.undos && !s.retired ? '，可撤销上一步继续送。' : '。')
  }
  const next = names[s.order[ship.delivered]!]!
  const previous = history[history.length - 1]
  const delivered = previous && ship.delivered > previous.delivered
  const receipt = delivered ? `${names[s.order[ship.delivered - 1]!]}已签收！` : ''
  if (reversed) return `已撤销上一步 · 返还 1 次飞行 · 目标 <b>${next}</b>`
  if (s.seed === 0 && !previous) return '<b>蜜桃星</b>　点它，借引力送出第一件！'
  if (s.seed === 0 && history.length === 1) return `${receipt}看看虚影，哪颗星能帮你转弯？`
  if (!previous) return `先送到 <b>${next}</b> · 虚影标出每种选择的落点`
  if (delivered) return `${receipt}下一站 <b>${next}</b>`
  const action = ship.via === 6 ? '滑行' : `借${names[ship.via!]}引力`
  const stopped = !ship.vx && !ship.vy
  return `${action} · ${stopped ? '已刹停' : `落在 (${ship.x},${ship.y})`} · 目标 <b>${next}</b>`
}

function instruments(s: State): string {
  const canUndo = s.undos > 0 && s.history.length > 0 && !s.retired && s.ship.delivered < 4
  const settle = s.halted && canUndo
  const { vx, vy } = s.ship
  const pips = Array.from({ length: 14 }, (_, i) => `<i${i < s.remaining ? ' class="cc-live"' : ''}></i>`).join('')
  return `<div class="cc-status" aria-live="polite">${message(s)}</div>
    <div class="cc-instruments">
      <div class="cc-chances ${s.remaining < 4 ? 'cc-low' : ''}"><div>剩余飞行 <strong>${s.remaining}</strong> 次</div><div class="cc-pips">${pips}</div></div>
      ${settle ? `<button type="button" class="cc-finish" data-play="finish" aria-label="结束航行并结算">结束航行</button>` :
        `<div class="cc-speed">速度 <strong>(${vx},${vy})</strong></div>`}
      <button type="button" class="cc-undo" aria-label="撤销上一步，剩余${s.undos}次" ${canUndo ? 'data-play="undo"' : 'disabled'}>
        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4L3 9L8 14M4 9H14Q21 9 21 15Q21 20 15 20H9" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>
        撤销 <strong>${s.undos}</strong></button>
    </div>`
}

export function render(s: State): string {
  const flying = !s.halted && s.ship.delivered < s.order.length
  return `<style>${styles}</style><div class="cc-scene">
    ${board(s, flying)}${manifests(s)}${controls(s, flying)}${instruments(s)}
    </div>`
}
