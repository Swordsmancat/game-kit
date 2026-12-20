import type { Mask, Seat, Slot, State } from './core/game'
import { order, preview, seats } from './core/game'
import { face, names } from './faces'
import { actor, cardBand, finger, sign, travel } from './props'
import { theatre } from './theatre'
import { styles } from './styles'

const scenes = ['深夜失窃', '封锁宫门', '真假证人', '追上屋顶', '魔法审讯', '集体越狱', '月下对质', '替月亮加冕']
const position = ['左侧', '中间', '右侧'] as const
const centers = [176, 400, 624] as const

function header(s: State) {
  const result = s.result
  let recap = '谁偷了月亮'
  if (result) {
    const stars = seats.map(i => {
      const star = `<svg width="15" height="15" viewBox="-11 -11 22 22" aria-hidden="true" style="opacity:${result.hits[i] ? 1 : .26}"><use href="#mtq-star"/></svg>`
      return `<span style="display:flex">${result.bonus === i ? star : star + star}</span>`
    }).join('')
    recap = `<span>${s.done ? '末幕' : '上幕'} <b>+${result.points}</b></span><span style="display:flex;justify-content:center;gap:8px">${stars}</span>`
  }
  return `<div class="mtq-header">
    <span class="mtq-act">第 ${s.act} / 8 幕</span><strong class="mtq-scene">${scenes[s.act - 1]}</strong>
    <div class="mtq-previous">${recap}</div>
    <div class="mtq-score">掌声 <strong>${s.applause}</strong><span>/ 40</span><em class="${s.applause >= 28 ? 'mtq-won' : ''}">28 点过关</em></div>
  </div>`
}

function column(s: State, i: Seat, guide: Mask | null) {
  const mask = s.stage[i]
  const doll = actor(s.actors[i], mask)
  const oldSeat = s.stunt ? order[s.stunt.mask][i] : i
  const from = centers[oldSeat] - centers[i]
  const layout = `style="left:${centers[i] - 105}px;--lag:${-i * 1.31}s;--from:${from}px;--jump:${Math.abs(from) > 224 ? -36 : -9}px"`
  if (s.picked === null) {
    return `<div class="mtq-column" ${layout}>${doll}<span class="mtq-caption">${names[mask]}</span></div>`
  }
  const after = preview(s, s.picked, i)
  const lineup = after.map((m, j) => `<span class="${m === s.roles[j] ? 'mtq-hit' : ''}">${face(m, 40)}</span>`).join('')
  const label = `给${position[i]}${names[mask]}戴上${names[s.hand[s.picked]]}，之后从左到右是${after.map(m => names[m]).join('、')}`
  return `<button type="button" data-play="actor-${i}" aria-label="${label}" class="mtq-column" ${layout}>
    ${doll}<span class="mtq-preview">${lineup}</span>${guide === s.hand[s.picked] && i === 0 ? finger : ''}
  </button>`
}

function card(s: State, slot: Slot, guide: Mask | null) {
  const mask = s.hand[slot]
  const last = s.stunt !== null || s.done
  const clickable = s.picked === null && !s.done
  const active = s.picked === slot
  const style = `class="mtq-card ${clickable ? '' : active ? 'mtq-picked' : 'mtq-dim'}" style="left:${slot ? 215 : 28}px;--angle:${slot ? 1.5 : -1.5}deg"`
  const art = `<span class="mtq-art">${face(mask, 92)}</span><span class="mtq-name">${names[mask]}</span>${cardBand(mask, last)}`
  if (!clickable) return `<div ${style}>${art}</div>`
  const label = `选择${names[mask]}，${last ? '换脸后原位定格' : travel[mask].effect}`
  return `<button type="button" data-play="card-${slot}" aria-label="${label}" ${style}>${art}${guide === mask ? finger : ''}</button>`
}

function direction(s: State) {
  const last = s.stunt !== null
  const pick = s.picked === null ? null : s.hand[s.picked]
  let step = pick ? '点演员换脸' : '点一张牌锁定面具'
  let effect = '首次换脸后，演员按牌面箭头换位'
  let note = '摘下的面具回到手中，马上就能再用'
  if (s.done) {
    step = '八幕演完'
    effect = `最后一幕获得 ${s.result?.points} 点掌声`
    note = '《谁偷了月亮》'
  } else if (s.stunt) {
    const { mask, returned, seat } = s.stunt
    effect = '最后一次换脸，演员会乖乖站好'
    note = pick ? `已选<strong>${names[pick]}</strong> · 演员脚下预览最终站位`
      : `${position[seat]}换上<strong>${names[mask]}</strong>${travel[mask].line}，${names[returned]}回到手中`
  } else if (pick) {
    effect = travel[pick].effect
    note = `已选<strong>${names[pick]}</strong> · 演员脚下预览换位结果`
  }
  return `<div class="mtq-cue">
    <div class="mtq-task">换脸两次后，对上头顶的面具每星得 1 点</div>
    <div class="mtq-instruction"><b class="${last ? 'mtq-last' : ''}">${s.done ? '谢幕' : last ? '第 2 次' : '第 1 次'}</b>${step}</div>
    <div class="mtq-effect">${effect}</div><div class="mtq-note">${note}</div>
  </div>`
}

export function render(s: State): string {
  const guide = !s.guided ? null : !s.stunt ? 'fox'
    : s.stunt.mask === 'fox' && s.stunt.seat === 0 ? 'witch' : null
  const mode = s.picked !== null ? '' : s.stunt ? 'mtq-arrive' : 'mtq-open'
  const goals = seats.map(i => sign(s.roles[i], s.bonus === i, s.stage[i] === s.roles[i], centers[i])).join('')
  return `${styles}<div class="mtq ${mode}">${theatre}${goals}${header(s)}
    ${seats.map(i => column(s, i, guide)).join('')}
    ${card(s, 0, guide)}${card(s, 1, guide)}${direction(s)}
  </div>`
}
