import type { State } from './core/game'
import { customer, foodShapes } from './diners'
import { scenery } from './shop'
import { styles } from './style'

const skin = ['', '薄皮', '中皮', '厚皮']
const centres = [163, 400, 637]

const wood = `<svg width="40" height="40" viewBox="-24 -24 48 48" aria-hidden="true" stroke="#49222b" stroke-width="2.5" stroke-linejoin="round">
  <g transform="rotate(-21)"><rect x="-18" y="-12" width="37" height="11" rx="5" fill="#c87b40"/><rect x="-18" y="0" width="37" height="11" rx="5" fill="#d08044"/>
  <circle cx="-15" cy="-6" r="6" fill="#ffc16c"/><circle cx="-15" cy="5" r="6" fill="#ffc16c"/><path d="M2-11V10M6-11V10" stroke="#f9dda1" stroke-width="3.5"/></g></svg>`
const fire = `<svg width="53" height="58" viewBox="-28 -32 56 62" aria-hidden="true" stroke-linejoin="round">
  <path d="M-15 22Q-31 12-16-13L-12-5Q0-8-3-28Q12-20 13-3L19-10Q32 12 13 23Q0 31-15 22Z" fill="#f05431" stroke="#6c2930" stroke-width="3.6"/>
  <path d="M-7 21Q-13 15-6 6Q4 0 3-8Q18 12 8 20Q1 26-7 21" fill="#ffdf73"/>
  <path d="M-1 21Q-8 17 1 10Q9 18-1 21" fill="#fff7cf"/></svg>`
const ladle = `<svg width="62" height="58" viewBox="-33 -30 66 60" stroke="#492934" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M-6 9L24-23" stroke-width="10"/><path d="M-6 9L24-23" stroke="#acdcce" stroke-width="5"/>
  <path d="M11-9L24-23" stroke-width="13"/><path d="M11-9L24-23" stroke="#cf7746" stroke-width="7"/>
  <path d="M-29 5Q-29 26-7 24Q13 25 15 6" fill="#699b94" stroke-width="3"/>
  <ellipse cx="-7" cy="6" rx="22" ry="12" fill="#f6edbd" stroke-width="3"/><ellipse cx="-7" cy="6" rx="17" ry="8" fill="#9ac3ba" stroke="none"/>
  <path d="M-17 5h1m8 4h1m0-7h1m8 4h1" fill="none" stroke-width="4"/></svg>`

function ledger(s: State) {
  const needed = s.fuel < s.reserve || (s.fuel === s.reserve && s.guests.some(g => g.left >= 0))
  const note = s.table === 4 ? '最后一桌' : `后桌留 ${s.reserve} 把`
  return `<div class="dpTop">
    <span>午市　<b>${s.table}</b> / 4 桌</span><i></i>
    <span><svg width="48" height="40" viewBox="-75 -55 150 110" aria-hidden="true"><use href="#dp-meal"/></svg>已送 <b>${s.served}</b> 碗<small>目标 11 碗</small></span><i></i>
    <span>${wood}余柴 <b>${s.fuel}</b> 把<small class="${needed ? 'dpShort' : ''}">${note}</small></span>
  </div>`
}

function order(s: State, i: number, live: boolean, ready: number) {
  const { left, skin: thickness } = s.guests[i]!
  const raw = left === thickness
  const busy = left > 0 && !raw
  const hot = left === 0
  const served = left === -1
  const label = skin[thickness]!
  let ticket = `<span class="dpLabel dpWaiting">破皮了，客人走了</span>`
  if (raw) ticket = `<span class="dpLabel"><em>下锅</em>${label}<b>${thickness} 滚</b></span>`
  if (busy) ticket = `<span class="dpLabel dpWaiting">${label}还差 ${left} 滚</span>`
  if (hot) ticket = `<span class="dpLabel dpReady">浮了！快捞</span>`
  if (served) ticket = '<span class="dpLabel dpWaiting">吃上啦！</span>'
  const color = raw ? '#ffe9ab' : hot ? '#9e3728' : served ? '#33685e' : '#55333a'
  const art = `<svg aria-hidden="true" viewBox="0 0 204 100" stroke-linejoin="round" stroke-linecap="round">
    <ellipse cx="102" cy="90" rx="93" ry="9" fill="#50242a" opacity=".48"/>
    <path d="M7 42Q17 28 102 30Q188 28 197 42L194 84Q193 96 179 96H23Q10 96 9 83Z" fill="#aa5b37" stroke="#4b262b" stroke-width="4"/>
    <ellipse cx="102" cy="43" rx="95" ry="14" fill="#de9555" stroke="#69322d" stroke-width="3"/>
    <ellipse cx="102" cy="42" rx="84" ry="9" fill="#8a4530"/>
    ${raw ? '<use href="#dp-helping" transform="translate(102 28) scale(.97)"/>' : ''}
    ${served ? '<use href="#dp-meal" transform="translate(102 25) scale(.72)"/>' : ''}
    ${busy || hot ? `<g transform="translate(102 28) scale(.6)"><use href="#dp-vapour" class="dpSteam"/></g>` : ''}
    <path d="M9 53Q100 48 195 52V81L187 91H17L9 82Z" fill="${color}" stroke="${raw ? '#ffca65' : '#ad764b'}" stroke-width="3"/>
    <path d="M15 58V69M189 57V68" stroke="#c67b4b" stroke-width="3"/>
    ${raw ? '<path d="M6 35q0-10 10-10t14 9q1 10-10 10H12Q4 43 6 35ZM174 35q0-10 10-10t14 9q1 10-10 10h-8q-8-1-6-9Z" fill="#ffedc5" stroke="#56302b" stroke-width="3"/>' : ''}
  </svg>${ticket}`
  const control = raw && live
    ? `<button class="dpAct dpTicket" data-play="drop-${i}" aria-label="第${i + 1}位客人，${label}下锅，共需${thickness}滚，全锅滚一次${ready ? `，会煮破${ready}份` : ''}">${art}</button>`
    : `<div class="dpTicket">${art}</div>`
  return `<div class="dpSeat" style="left:${centres[i]! - 105}px">${customer(s.table, i, left, hot || s.fuel <= s.reserve + 1)}${control}</div>`
}

const sparkle = `<path d="M0-13L4-3L12 0L4 3L0 14L-4 3L-12 0L-4-3Z" fill="#fff68e" stroke="#fffce3" stroke-width="2"/>`

function portion(s: State, i: number) {
  const guest = s.guests[i]!
  const { skin: thickness, left } = guest
  const freshlyAdded = !s.last?.changedTable && s.last?.move === `drop-${i}`
  const x = [184, 400, 616][i]!
  const y = i === 1 ? 323 : 320
  let image = ''
  if (left === thickness) {
    image = `<ellipse rx="78" ry="29" stroke="#e8ffd5" stroke-width="3" stroke-dasharray="12 10" opacity=".57" fill="#235e60" fill-opacity=".29"/>
      <g class="dpArrow"><path d="M-23-9L0 5L23-9M-14 5L0 14L14 5" fill="none" stroke="#e9ffda" opacity=".8" stroke-width="5"/></g>`
  } else if (left > 0) {
    image = `<g class="${freshlyAdded ? 'dpDrop' : ''}">
      <ellipse rx="78" ry="26" fill="#306e68" opacity=".44"/>
      <use href="#dp-helping" transform="translate(0 2) scale(1.06)" opacity="${left === 1 ? .92 : .73}"/>
      <path d="M-84 9Q-64 3-43 10T0 10T43 10T84 8Q63 35 0 36Q-62 35-84 9" fill="#61b3a4" opacity=".83"/>
      <path d="M-83 9Q-64 3-43 10T0 10T43 10T84 8M-39 25q15-3 26 0m25-3h10" stroke="#dcffe5" stroke-width="4" fill="none"/>
      <g transform="translate(0 -18) scale(.7)"><use href="#dp-vapour" class="dpSteam"/></g>
    </g>`
  } else if (left === 0) {
    image = `<ellipse rx="87" ry="33" stroke="#fff6b5" stroke-width="5" fill="#e2d467" fill-opacity=".55"/>
      <g class="${freshlyAdded ? 'dpDrop' : 'dpPop'}"><g class="dpFloat">
        <use href="#dp-helping" transform="translate(0 -9) scale(1.17)"/>
        <path d="M19-16l8 7-7 6 9 8" fill="none" stroke="#ffdf9f" stroke-width="8"/>
        <path d="M19-16l8 7-7 6 9 8" fill="none" stroke="#e44932" stroke-width="4"/>
      </g></g>
      <g class="dpGlint"><g transform="translate(-73 -32)">${sparkle}</g><g transform="translate(77 -18) scale(.8)">${sparkle}</g></g>
      <path d="M-26 29Q0 37 24 29M-85-12l-12-6m189 24l12-5" fill="none" stroke="#fffed0" stroke-width="5"/>`
  } else {
    image = `<path d="M-52 9Q-4 25 61 7M-39-7Q-1-19 32-11" fill="none" stroke="#b5efd0" opacity=".7" stroke-width="3"/>`
  }
  const previous = s.last?.before[i]
  if (previous?.left === 0) {
    image += s.last?.move === 'scoop'
      ? `<g class="dpDelivery" style="animation-delay:${i * .045}s"><use href="#dp-meal"/><g transform="translate(0 -29)"><use href="#dp-vapour"/></g></g>`
      : `<g class="dpBurst" fill="#fff3ba" stroke="#d47742" stroke-width="3"><path d="M-58 5q18-41 44-28l-4 15 8 11-9 14Z M64 2Q45-28 17-27l5 13-11 11 7 17Z"/><circle r="6" fill="#a7402b"/><circle cy="17" cx="-6" r="4" fill="#ac4f2c"/></g>`
  }
  return `<g transform="translate(${x} ${y})" stroke-linecap="round" stroke-linejoin="round">${image}</g>`
}

function report(s: State, ready: number) {
  const last = s.last
  let line = '先下厚皮，试试让三碗一起浮！'
  let accent = ''
  if (last) {
    const count = last.before.filter(g => g.left === 0).length
    const next = last.changedTable ? '下一桌来啦！' : '余下的火候没变'
    if (last.move === 'scoop') {
      accent = count > 1 ? 'dpGreat' : ''
      line = `${count === 3 ? '三碗齐上！' : `一勺送出 ${count} 碗，`}${next}`
    } else if (count > 0) {
      line = `再滚煮破 ${count} 份！${last.changedTable ? '下一桌小心火候' : ready ? `另有 ${ready} 份浮起` : '下次浮起先捞'}`
      accent = 'dpLoss'
    } else if (ready) {
      accent = 'dpGreat'
      line = ready === 3 ? '三碗齐浮！一勺全捞上来！' : `${ready} 份浮起，快捞！再滚会破皮`
    } else {
      line = last.move === 'boil' ? '只滚了一次，锅里的饺子还没浮' : `${skin[last.before[Number(last.move[5])]!.skin]}下锅，全锅滚了一次`
    }
  }
  return `<div class="dpReport ${accent}" aria-live="polite">${line}</div>`
}

function tools(s: State, live: boolean, ready: number) {
  const canBoil = live && s.guests.some(g => g.left >= 0 && g.left < g.skin)
  const boilText = ready ? `会煮破 ${ready} 份` : canBoil ? '不下新饺子' : '下锅后可用'
  const scoopText = ready ? `捞起 ${ready} 碗` : '捞饺子'
  const boilArt = `${fire}<span>只滚一次<small>${boilText}</small></span>`
  const scoopArt = `${ladle}<span>${scoopText}<small>${ready ? '全送上桌，不滚' : '浮起后可捞'}</small></span>`
  return `<div class="dpBottom">
    ${canBoil ? `<button class="dpTool dpAct ${ready ? 'dpDanger' : ''}" data-play="boil" aria-label="只滚一次，${boilText}">${boilArt}</button>` : `<div class="dpTool dpIdle">${boilArt}</div>`}
    <div class="dpRules"><b>点客单下锅，全锅滚一次</b><br><strong>${ready ? `再下锅也会煮破 ${ready} 份！` : '浮起就捞，再滚会破皮'}</strong><br>每点一次用 1 把柴</div>
    ${live && ready ? `<button class="dpTool dpScoop dpAct" data-play="scoop" aria-label="${scoopText}送客，不滚">${scoopArt}</button>` : `<div class="dpTool dpScoop dpIdle">${scoopArt}</div>`}
  </div>`
}

export function render(s: State): string {
  const ready = s.guests.filter(g => g.left === 0).length
  const live = s.fuel > 0 && s.broken < 2 && s.guests.some(g => g.left >= 0)
  return `${styles}<div class="dp">${foodShapes}${scenery}${ledger(s)}
    ${s.guests.map((_, i) => order(s, i, live, ready)).join('')}
    <svg class="dpPot" aria-hidden="true" width="800" height="560" viewBox="0 0 800 560">
      ${s.guests.map((_, i) => portion(s, i)).join('')}
    </svg>${report(s, ready)}${tools(s, live, ready)}</div>`
}
